const assert = require('node:assert/strict');
const { validar } = require('./paquete');
const { conciliar } = require('./conciliacion');
const { confirmar } = require('./referencias');
const movimientos = require('./movimientos');
const viajes = require('./viajes');
const { lock } = require('../../../src/utils/transaction.lock');

const protegidas = ['viaje', 'detalle_viaje', 'tramo_viaje', 'costo_viaje', 'viatico_chofer', 'remuneracion_chofer',
    'factura', 'factura_proveedor', 'liquidacion', 'detalle_liquidacion', 'costo_resolucion', 'costo_resolucion_legado',
    ...Object.values(movimientos.contratos).map(x => x.tabla), ...Object.keys(movimientos.configuraciones)];
const pk = tabla => ({ modalidad_tarifa_gasolinera: 'id_modalidad_tarifa', costo_viaje: 'id_costo', costo_resolucion: 'id_resolucion', costo_resolucion_legado: 'id_legado', combustible_desembolso_historico: 'id_combustible_historico', pago_mantenimiento_directo: 'id_pago_mantenimiento' }[tabla] || 'id_' + tabla);
// Las columnas opcionales sin valor conservan las huellas de los lotes previos.
const columnasOpcionales = { remuneracion_chofer: 'adicional_historico', movimiento_financiero_historico: 'numero_comprobante',
    mantenimiento: 'id_tipo_trabajo_mantenimiento' };
const huellaFila = tabla => {
    const columna = columnasOpcionales[tabla];
    return columna
        ? `md5((CASE WHEN to_jsonb(t)->>'${columna}' IS NULL THEN to_jsonb(t)-'${columna}' ELSE to_jsonb(t) END)::text)`
        : 'md5(to_jsonb(t)::text)';
};
async function instantanea(c) {
    const result = [];
    for (const tabla of protegidas) {
        if (tabla === 'movimiento_financiero_historico' &&
            !(await c.query("SELECT to_regclass('movimiento_financiero_historico') tabla")).rows[0].tabla) continue;
        const rows = (await c.query(`SELECT ${pk(tabla)} id, ${huellaFila(tabla)} hash FROM ${tabla} t ORDER BY ${pk(tabla)}`)).rows;
        result.push({ tabla, rows });
    }
    return result;
}
function conservar(antes, despues) {
    for (const { tabla, rows } of antes) {
        const actuales = new Map(despues.find(x => x.tabla === tabla).rows.map(r => [r.id, r.hash]));
        for (const r of rows) assert.equal(actuales.get(r.id), r.hash, `La carga alteraría un registro anterior: ${tabla} ${r.id}`);
    }
}
async function instalar(c) {
    await c.query(`CREATE TABLE IF NOT EXISTS migracion_mensual_lote (
        periodo text PRIMARY KEY CHECK(periodo ~ '^\\d{4}-(0[1-9]|1[0-2])$'),
        hash text NOT NULL, paquete jsonb NOT NULL, informe jsonb,
        creado timestamp with time zone NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS migracion_mensual_origen (
        periodo text NOT NULL REFERENCES migracion_mensual_lote,
        clave text NOT NULL, tabla text NOT NULL, id_destino integer NOT NULL, huella text NOT NULL,
        PRIMARY KEY(periodo,clave));`);
}
async function verificarRepeticion(c, periodo) {
    const origenes = (await c.query('SELECT * FROM migracion_mensual_origen WHERE periodo=$1', [periodo])).rows;
    const permitidas = new Set([...protegidas, ...Object.values(movimientos.contratos).map(x => x.tabla), 'liquidacion', 'factura', 'factura_proveedor', 'costo_resolucion']);
    for (const o of origenes) {
        assert(permitidas.has(o.tabla), 'Tabla de trazabilidad desconocida');
        const actual = (await c.query(`SELECT ${huellaFila(o.tabla)} hash FROM ${o.tabla} t WHERE ${pk(o.tabla)}=$1`, [o.id_destino])).rows[0];
        assert.equal(actual?.hash, o.huella, `Registro importado modificado o eliminado: ${o.clave}; requiere revisión explícita`);
    }
}
// El llamador es dueño de la conexión; cada lote es una única transacción.
async function ejecutar(c, p, hash, { simular = false } = {}) {
    validar(p);
    assert.match(hash || '', /^[a-f0-9]{64}$/, 'Huella inválida');
    for (const m of p.movimientos) assert(movimientos.tipos.has(m.tipo), `Tipo no admitido: ${m.tipo}`);
    await c.query('BEGIN');
    try {
        await lock(c);
        if (p.movimientos.some(m => m.tipo === 'movimiento_financiero_historico')) {
            assert((await c.query("SELECT to_regclass('movimiento_financiero_historico') tabla")).rows[0].tabla,
                'Aplique la migración 059 para importar movimientos financieros históricos');
        }
        await instalar(c);
        const previo = (await c.query('SELECT * FROM migracion_mensual_lote WHERE periodo=$1', [p.periodo])).rows[0];
        if (previo) {
            assert.equal(previo.hash, hash, 'El período ya tiene otro paquete; no se sobrescribe ni se reimporta automáticamente');
            assert(previo.informe, 'Lote sin informe completo');
            await verificarRepeticion(c, p.periodo);
            await c.query('ROLLBACK');
            return { ...previo.informe, repeticion_sin_inserciones: true, simulacion: simular };
        }
        // Enero legado no tiene registro mensual: impedir una segunda carga del mismo mes.
        const existentes = (await c.query("SELECT count(*)::int n FROM viaje WHERE to_char(fecha_inicio,'YYYY-MM')=$1", [p.periodo])).rows[0].n;
        assert.equal(existentes, 0, 'El mes ya contiene viajes ajenos a este lote; conciliar antes de cargar');
        const antes = await instantanea(c);
        const { mapa, informe: referencias } = await confirmar(c, p.referencias);
        await c.query('INSERT INTO migracion_mensual_lote(periodo,hash,paquete) VALUES($1,$2,$3)', [p.periodo, hash, JSON.stringify(p)]);
        await c.query("SET LOCAL capecomsil.carga_historica = 'on'");
        const creados = [];
        for (const m of p.movimientos) {
            let registro;
            try { registro = await (m.tipo === 'viaje' ? viajes.crear(c, m, mapa, p.periodo) : movimientos.crear(c, m, mapa, p)); }
            catch (error) { error.message = `${m.clave}: ${error.message}`; throw error; }
            assert(!creados.some(r => r.tabla === registro.tabla && r.id === registro.id), `Dos movimientos representan el mismo registro: ${m.clave}`);
            mapa.set(m.clave, registro);
            creados.push({ clave: m.clave, tipo: m.tipo, ...registro });
        }
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
        const conciliacion = await conciliar(c, p, creados);
        const despues = await instantanea(c);
        conservar(antes, despues);
        // Registrar también detalles y costos automáticos, ya con los repartos diarios definitivos.
        const rastreados = new Map(creados.map(x => [`${x.tabla}:${x.id}`, x]));
        for (const { tabla, rows } of despues) {
            const previos = new Set(antes.find(x => x.tabla === tabla).rows.map(x => x.id));
            for (const r of rows) if (!previos.has(r.id) && !rastreados.has(`${tabla}:${r.id}`)) rastreados.set(`${tabla}:${r.id}`, { clave: `automatico/${tabla}/${r.id}`, tabla, id: r.id });
        }
        for (const r of rastreados.values()) {
            const digest = (await c.query(`SELECT ${huellaFila(r.tabla)} hash FROM ${r.tabla} t WHERE ${pk(r.tabla)}=$1`, [r.id])).rows[0].hash;
            await c.query('INSERT INTO migracion_mensual_origen VALUES($1,$2,$3,$4,$5)', [p.periodo, r.clave, r.tabla, r.id, digest]);
        }
        const acumulado = (await c.query("SELECT to_char(fecha_inicio,'YYYY-MM') periodo,estado,count(*)::int cantidad FROM viaje GROUP BY 1,2 ORDER BY 1,2")).rows;
        const informe = { periodo: p.periodo, hash, referencias, creados, controles: p.controles, conciliacion, decisiones: p.decisiones, exclusiones: p.exclusiones,
            acumulado, anteriores_conservados: true, repeticion_sin_inserciones: false, simulacion: simular };
        await c.query('UPDATE migracion_mensual_lote SET informe=$2 WHERE periodo=$1', [p.periodo, JSON.stringify(informe)]);
        await c.query(simular ? 'ROLLBACK' : 'COMMIT');
        return informe;
    } catch (error) { await c.query('ROLLBACK'); throw error; }
}
module.exports = { ejecutar, instantanea, conservar, pk };

