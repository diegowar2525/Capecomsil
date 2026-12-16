const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });
const { leer, huella, centavos } = require('./comun/paquete');
const { ejecutar, instantanea, conservar } = require('./comun/motor');
const { crear } = require('./comun/movimientos');
const { cerrarCostos } = require('./comun/cierre-costos');
const { completarCoberturaAnual } = require('./comun/cobertura-anual-costos');
const { lock } = require('../../src/utils/transaction.lock');

const raiz = path.resolve(__dirname, '../../../.local-migracion');
const archivoEnero = path.join(raiz, 'enero-2026-anulados-costos', 'importacion.json');
const archivoBancarizacion = path.join(raiz, '2026/03/informes/COMPLEMENTO_BANCARIZACION_ENERO_FEBRERO.json');
const archivosMensuales = [
    '2026/02/validacion-febrero-cierre.json',
    '2026/03/validacion-marzo-cierre.json',
    '2026/04/validacion-abril-final.json'
].map(f => path.join(raiz, f));
const sql = { host: process.env.DB_HOST, port: process.env.DB_PORT || 5432, user: process.env.DB_USER, password: process.env.DB_PASSWORD };
const altas = {
    proveedor: new Set(['CEPSA SA.', 'GERMAN YAGUACHI DUCHE', 'ARCH']),
    vehiculo: new Set(['ABA9099']),
    chofer: new Set(['RICARDO'])
};
const mismoValor = (a, b) => a == null || b == null ? a == null && b == null : String(a) === String(b);

function guardar(archivo, valor) {
    fs.writeFileSync(archivo, JSON.stringify(valor, null, 2) + '\n', { flag: 'wx' });
}

async function transaccion(c, trabajo) {
    await c.query('BEGIN');
    try {
        await lock(c);
        const resultado = await trabajo();
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
        await c.query('COMMIT');
        return resultado;
    } catch (error) {
        await c.query('ROLLBACK');
        throw error;
    }
}

function reconstruirEnero(base, archivo) {
    const resultado = spawnSync(process.execPath, [
        path.join(__dirname, 'perfiles/enero-2026/importar-enero.js'),
        '--base', base, '--datos', archivo, '--crear', '--reconstruir'
    ], { encoding: 'utf8' });
    if (resultado.error) throw resultado.error;
    assert.equal(resultado.status, 0, resultado.stderr || resultado.stdout || 'Falló la reconstrucción de enero');
    const informe = path.join(path.dirname(archivo), 'RESULTADO_RECONSTRUCCION.json');
    assert(fs.existsSync(informe), 'Enero no produjo el informe de reconstrucción');
}

async function buscar(c, tabla, identidad) {
    // Los nombres de tablas y campos proceden del contrato de referencias, validado antes de llegar aquí.
    const campos = Object.entries(identidad);
    const where = campos.map(([campo], i) => `${campo} IS NOT DISTINCT FROM $${i + 1}`).join(' AND ');
    return (await c.query(`SELECT to_jsonb(t) datos FROM ${tabla} t WHERE ${where}`, campos.map(([, valor]) => valor))).rows;
}

async function agregarCatalogo(c, tabla, identidad) {
    if (tabla === 'trayecto') {
        const { id_terminal_origen, id_gasolinera_origen, id_terminal_destino, id_gasolinera_destino, kilometros } = identidad;
        await c.query(`INSERT INTO trayecto(nombre, id_terminal_origen, id_gasolinera_origen, id_terminal_destino, id_gasolinera_destino, kilometros, observacion)
            VALUES('Trayecto histórico', $1, $2, $3, $4, $5, 'Alta desde un paquete mensual conciliado')`,
        [id_terminal_origen, id_gasolinera_origen, id_terminal_destino, id_gasolinera_destino, kilometros]);
    } else if (tabla === 'proveedor' && altas.proveedor.has(identidad.nombre)) {
        await c.query('INSERT INTO proveedor(nombre) VALUES($1)', [identidad.nombre]);
    } else if (tabla === 'vehiculo' && altas.vehiculo.has(identidad.placa)) {
        await c.query('INSERT INTO vehiculo(placa, capacidad_transporte) VALUES($1, $2)', [identidad.placa, identidad.capacidad_transporte]);
    } else if (tabla === 'chofer' && altas.chofer.has(identidad.nombre)) {
        await c.query('INSERT INTO chofer(nombre, tipo_remuneracion, fecha_inicio_trabajo, fecha_fin_trabajo) VALUES($1, $2, $3, $3)',
            [identidad.nombre, identidad.tipo_remuneracion, identidad.fecha_inicio_trabajo]);
    }
}

async function resolverReferencias(c, paquete, ids) {
    const { tablas } = require('./comun/referencias');
    const dependientes = new Set(['trayecto', 'factura_proveedor', 'viaje']);
    const referencias = [...paquete.referencias].sort((a, b) => Number(dependientes.has(a.tabla)) - Number(dependientes.has(b.tabla)));
    for (const ref of referencias) {
        const { tabla } = ref;
        const campos = tablas[tabla];
        assert(campos && Object.keys(ref.identidad).length === campos.length && campos.every(k => Object.hasOwn(ref.identidad, k)),
            `Identidad incompleta o tabla no admitida: ${ref.clave}`);
        const identidad = { ...ref.identidad };
        for (const campo of campos.filter(k => k.startsWith('id_'))) {
            const entidad = campo.replace(/^id_/, '').replace(/_(origen|destino)$/, '');
            identidad[campo] = ids.get(`${entidad}:${identidad[campo]}`) ?? identidad[campo];
        }
        let encontrados;
        if (tabla === 'viaje') {
            const enlace = ref.clave.match(/^viaje-marzo:(TRANSP!\d+)$/);
            assert(enlace, `Viaje histórico sin clave de origen: ${ref.clave}`);
            encontrados = (await c.query(`SELECT to_jsonb(v) datos FROM viaje v JOIN migracion_mensual_origen o
                ON o.id_destino=v.id_viaje AND o.tabla='viaje' WHERE o.periodo='2026-03' AND o.clave=$1`, [enlace[1]])).rows;
        } else {
            encontrados = await buscar(c, tabla, identidad);
            if (!encontrados.length) {
                await agregarCatalogo(c, tabla, identidad);
                encontrados = await buscar(c, tabla, identidad);
            }
        }
        assert.equal(encontrados.length, 1, `Referencia ausente o ambigua: ${ref.clave}`);
        const destino = encontrados[0].datos;
        assert(campos.every(k => mismoValor(destino[k], identidad[k])), `Identidad distinta: ${ref.clave}`);
        ids.set(`${tabla}:${ref.id}`, destino['id_' + tabla]);
        ref.id = destino['id_' + tabla];
        ref.identidad = identidad;
    }
}

async function cargarBancarizacion(c, evidencia) {
    const antes = await instantanea(c);
    const [{ datos: proveedor }] = await buscar(c, 'proveedor', { nombre: 'Mechita' });
    const pagos = [];
    for (const r of evidencia.movimientos) {
        const [hoja, celda] = r.origen.split('!');
        const clave = 'bancarizacion:' + r.origen;
        const fuente = { archivo: 'cheques', hoja, fila: r.fila };
        const p = { periodo: r.fecha.slice(0, 7), fuentes: [{ clave: 'cheques', archivo: evidencia.archivo, sha256: evidencia.sha256 }] };
        const mapa = new Map([['proveedor', { tabla: 'proveedor', id: proveedor.id_proveedor }]]);
        const existente = await buscar(c, 'pago_proveedor', { numero_cheque: r.cheque });
        assert.equal(existente.length, 0, `Cheque ya registrado: ${r.cheque}`);
        const facturas = await buscar(c, 'factura_proveedor', { id_proveedor: proveedor.id_proveedor, numero_factura: r.numero_factura });
        assert.equal(facturas.length, 0, `Factura de bancarización ya registrada: ${r.numero_factura}`);
        assert.equal(centavos(r.total_factura), centavos(r.importe), `Importe no conciliado: ${celda}`);
        const factura = await crear(c, { tipo: 'documento_proveedor', fuente, datos: {
            id_proveedor: { ref: 'proveedor' }, numero_factura: r.numero_factura, fecha_emision: r.fecha_emision,
            fecha_corte: p.periodo + '-01', total: r.total_factura
        } }, mapa, p);
        mapa.set('factura', factura);
        const pago = await crear(c, { tipo: 'pago_proveedor', fuente, datos: {
            id_factura_proveedor: { ref: 'factura' }, fecha_pago: r.fecha, monto: r.importe, forma_pago: 'CHEQUE',
            numero_cheque: r.cheque, observacion: [r.origen, r.evidencia_correccion].filter(Boolean).join(' | ')
        } }, mapa, p);
        await c.query('INSERT INTO importacion_origen VALUES ($1,$2,$3),($4,$5,$6)',
            [clave + ':factura', factura.tabla, factura.id, clave, pago.tabla, pago.id]);
        pagos.push({ ...r, factura: factura.id, pago: pago.id });
    }
    conservar(antes, await instantanea(c));
    return pagos;
}

async function verificarTotales(c) {
    const viajes = (await c.query(`SELECT to_char(fecha_inicio,'YYYY-MM') periodo, estado, count(*)::int viajes
        FROM viaje GROUP BY 1,2 ORDER BY 1,2`)).rows;
    assert.deepEqual(viajes.map(r => r.viajes), [9, 135, 97, 1, 116, 133]);
    const entregas = (await c.query(`SELECT to_char(v.fecha_inicio,'YYYY-MM') periodo, count(*)::int entregas,
        sum(d.galones)::text galones, sum(d.valor_transporte)::text transporte
        FROM detalle_viaje d JOIN viaje v USING(id_viaje) GROUP BY 1 ORDER BY 1`)).rows;
    assert.deepEqual(entregas.map(r => r.entregas), [327, 214, 285, 326]);
    assert.deepEqual(entregas.map(r => centavos(r.transporte)), [2559200, 1956850, 2322900, 2966275]);
    const bancarizacion = (await c.query("SELECT count(*)::int pagos, sum(monto)::text importe FROM pago_proveedor WHERE numero_cheque = ANY($1::text[])",
        [['820', '821', '822', '826', '827', '833', '834', '835', '836', '847', '854', '855', '857']])).rows[0];
    assert.deepEqual(bancarizacion, { pagos: 13, importe: '23880.46' });
    return { viajes, entregas, bancarizacion };
}

async function main(base, { continuar = false } = {}) {
    assert.match(base || '', /^capecomsil_ensayo_enero_[a-z0-9_]{1,30}$/, 'Indique un nombre nuevo capecomsil_ensayo_enero_*');
    assert.notEqual(base, process.env.DB_NAME, 'Indique una base distinta de la base configurada');
    const paquetes = archivosMensuales.map(leer);
    const evidencia = JSON.parse(fs.readFileSync(archivoBancarizacion, 'utf8'));
    evidencia.archivo = path.resolve(__dirname, '../../..', evidencia.archivo);
    assert.equal(huella(fs.readFileSync(evidencia.archivo)), evidencia.sha256, 'Cambió el archivo de bancarización');
    assert.equal(evidencia.movimientos.length, 10);
    assert(evidencia.movimientos.every(r => r.estado === 'CONCILIADO_FUENTE'));
    const admin = new Client({ ...sql, database: 'postgres' });
    await admin.connect();
    try {
        assert.equal((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [base])).rowCount, 0, `La base ya existe: ${base}`);
    } finally { await admin.end(); }

    const carpeta = path.join(raiz, 'revisiones', base);
    fs.mkdirSync(path.dirname(carpeta), { recursive: true });
    fs.mkdirSync(carpeta);
    const enero = path.join(carpeta, 'enero');
    fs.mkdirSync(enero);
    for (const nombre of ['importacion.json', 'DECISIONES_AGRUPACION.json']) {
        fs.copyFileSync(path.join(path.dirname(archivoEnero), nombre), path.join(enero, nombre), fs.constants.COPYFILE_EXCL);
    }
    reconstruirEnero(base, path.join(enero, 'importacion.json'));
    console.log('Enero reconstruido.');
    const c = new Client({ ...sql, database: base });
    await c.connect();
    try {
        const ids = new Map(), informes = [];
        let bancarizacion;
        for (const { paquete, ruta } of paquetes) {
            await transaccion(c, () => resolverReferencias(c, paquete, ids));
            paquete.fuentes = paquete.fuentes.map(f => ({ ...f, archivo: path.relative(carpeta, path.resolve(path.dirname(ruta), f.archivo)) }));
            const archivo = path.join(carpeta, paquete.periodo + '.json');
            guardar(archivo, paquete);
            const { hash } = leer(archivo);
            const informe = await ejecutar(c, paquete, hash);
            const repeticion = await ejecutar(c, paquete, hash);
            assert(informe.anteriores_conservados && repeticion.repeticion_sin_inserciones);
            informes.push({ periodo: paquete.periodo, conciliacion: informe.conciliacion, repeticion_sin_inserciones: true });
            if (paquete.periodo === '2026-02') bancarizacion = await transaccion(c, () => cargarBancarizacion(c, evidencia));
            console.log(paquete.periodo + ' cargado y verificado.');
        }
        const cierre_costos = await cerrarCostos(c, { desde: '2026-01', hasta: paquetes.at(-1).paquete.periodo });
        const cobertura_anual_costos = await completarCoberturaAnual(c, 2026, { indefinida: !continuar });
        const totales = await verificarTotales(c);
        const informe = path.join(carpeta, 'RESULTADO_REVISION.json');
        guardar(informe, { base, totales, informes, movimientos_bancarizacion_enero_febrero: bancarizacion, cierre_costos, cobertura_anual_costos });
        console.log(JSON.stringify({ base, informe }, null, 2));
    } finally { await c.end(); }
}

if (require.main === module) main(process.argv[2], { continuar: process.argv.includes('--continuar') }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
