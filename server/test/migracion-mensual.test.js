const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { periodo, validar, huella, centavos } = require('../scripts/migracion/comun/paquete');
const { confirmar, tablas } = require('../scripts/migracion/comun/referencias');

test('Contrato mensual: períodos, centavos, claves y controles', () => {
    assert.equal(periodo('2026-02').fin, '2026-02-28');
    assert.equal(periodo('2024-02').fin, '2024-02-29');
    assert.equal(periodo('2026-12').siguiente, '2027-01-01');
    assert.throws(() => periodo('2026-13'));
    assert.equal(centavos('0.29'), 29);
    assert.throws(() => centavos('NaN'));
    const p = { version: 1, periodo: '2026-11', estado: 'REVISADO', fuentes: [{ clave: 'libro', archivo: 'fuentes/libro.xlsm', sha256: 'a'.repeat(64) }], referencias: [], movimientos: [{ clave: 'AGUA!1', tipo: 'gasto', datos: { monto: '2' }, fuente: { archivo: 'libro', hoja: 'AGUA', fila: 1 } }], decisiones: [], exclusiones: [], controles: { conteos: { gasto: 1 }, sumas: [{ tipo: 'gasto', campo: 'monto', total: '2' }] } };
    validar(p);
    assert.throws(() => validar({ ...p, estado: 'BORRADOR' }));
    assert.throws(() => validar({ ...p, movimientos: [...p.movimientos, p.movimientos[0]] }));
    assert.throws(() => validar({ ...p, controles: { conteos: { gasto: 2 }, sumas: [] } }));
});

test('Confirmar catálogos rechaza ID ausente, identidad distinta y confirmación pendiente', async () => {
    const c = { query: async () => ({ rows: [{ datos: { placa: 'ABC1234', capacidad_transporte: 8000 } }] }) };
    const ref = { clave: 'vehiculo', tabla: 'vehiculo', id: 1, identidad: { placa: 'ABC1234', capacidad_transporte: 8000 }, confirmado_por: 'Operador' };
    assert.equal((await confirmar(c, [ref])).mapa.get('vehiculo').id, 1);
    await assert.rejects(confirmar(c, [{ ...ref, confirmado_por: '' }]), /Sin confirmar/);
    await assert.rejects(confirmar(c, [{ ...ref, identidad: { ...ref.identidad, placa: 'OTRA' } }]), /Identidad distinta/);
    await assert.rejects(confirmar({ query: async () => ({ rows: [] }) }, [ref]), /inexistente/);
});

test('PostgreSQL: enero, noviembre, febrero; conservación, pagos cruzados, rollback e idempotencia', async () => {
    assert.match(process.env.DB_NAME || '', /^capecomsil_ensayo_/, 'Ejecutar mediante scripts/probar-ensayo.js');
    const pool = require('../src/config/database');
    const { ejecutar, instantanea } = require('../scripts/migracion/comun/motor');
    const c = await pool.connect();
    const esquema = `mensual_${process.pid}`;
    try {
        await c.query(`CREATE SCHEMA ${esquema}; SET search_path TO ${esquema},public`);
        await c.query('BEGIN');
        await c.query(fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8'));
        await c.query("SET LOCAL capecomsil.carga_historica = 'on'");
        await c.query(`INSERT INTO empresa(nombre) VALUES ('Empresa mensual');
            INSERT INTO gasolinera(nombre,id_empresa) VALUES ('Estación mensual',1);
            INSERT INTO terminal(nombre) VALUES ('Terminal mensual');
            INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('TEST2026',8000);
            INSERT INTO chofer(nombre,tipo_remuneracion,fecha_inicio_trabajo) VALUES ('Chofer mensual','DIA_TRABAJADO','2026-01-01');
            INSERT INTO producto_transportado(nombre) VALUES ('Diésel mensual');
            INSERT INTO proveedor(nombre) VALUES ('Proveedor mensual');
            INSERT INTO trayecto(id_terminal_origen,id_gasolinera_destino,kilometros) VALUES (1,1,100);`);
        await c.query('COMMIT');
        const refs = [];
        for (const tabla of ['empresa', 'gasolinera', 'terminal', 'vehiculo', 'chofer', 'producto_transportado', 'proveedor', 'trayecto']) {
            const row = (await c.query(`SELECT to_jsonb(t) d FROM ${tabla} t WHERE id_${tabla}=1`)).rows[0].d;
            refs.push({ clave: tabla, tabla, id: 1, confirmado_por: 'Fixture revisada', identidad: Object.fromEntries(tablas[tabla].map(k => [k, row[k]])) });
        }
        const ref = clave => ({ ref: clave });
        const paquete = mes => {
            const intervalo = periodo(mes), fecha = mes + '-10';
            const p = { version: 1, periodo: mes, estado: 'REVISADO', fuentes: [{ clave: 'libro', archivo: `${mes}.xlsm`, sha256: huella(mes) }], referencias: structuredClone(refs), decisiones: [], exclusiones: [], movimientos: [], controles: { conteos: {}, sumas: [] } };
            const add = (tipo, clave, datos, extra = {}) => p.movimientos.push({ tipo, clave, datos, fuente: { archivo: 'libro', hoja: 'DATOS', fila: p.movimientos.length + 1 }, ...extra });
            const config = (tipo, datos) => add(tipo, tipo, { ...datos, vigente_desde: intervalo.inicio + ' 00:00:00', vigente_hasta: intervalo.siguiente + ' 00:00:00' }, { justificacion: 'Configuración histórica documentada' });
            config('configuracion_viatico', { importe_diario: '12' });
            config('configuracion_remuneracion', { importe_diario: '35', adicional_dia_especial: '0' });
            config('configuracion_combustible', { precio_por_galon: '2', consumo_galones_km: '0.1' });
            config('configuracion_peaje_trayecto', { id_trayecto: ref('trayecto'), importe: '5' });
            // La modalidad inicial histórica ya cubre los tres meses: se reutiliza.
            config('tarifa', { id_gasolinera: ref('gasolinera'), id_terminal: ref('terminal'), valor_por_galon: '0.1' });
            const v = { fecha_inicio: fecha, estado: 'REGISTRADO', vehiculo: ref('vehiculo'), chofer: ref('chofer'), tramos: [ref('trayecto')], detalles: [{ terminal: ref('terminal'), gasolinera: ref('gasolinera'), producto: ref('producto_transportado'), galones: '100' }], transporte_esperado: '10' };
            add('viaje', 'TRANS!1', v);
            add('viaje', 'TRANS!2', { ...v, fecha_inicio: mes + '-11', estado: 'ANULADO', conservar_costos: true, motivo_anulacion: 'Incidencia documentada', kilometraje_efectivo: null });
            add('viaje', 'TRANS!3', { ...v, fecha_inicio: mes + '-12', estado: 'ANULADO', conservar_costos: false, motivo_anulacion: 'Sin costos documentado' });
            add('documento_proveedor', 'documento', { id_proveedor: ref('proveedor'), numero_factura: `HIST-${mes}`, fecha_emision: fecha, fecha_corte: intervalo.inicio, total: '17' });
            add('resolucion_costo', 'viatico', { id_viatico_chofer: ref('TRANS!1/viatico'), id_factura_proveedor: ref('documento'), importe_real: '12', motivo: 'Comprobante', evidencias: [{ fecha, monto: '12', numero_comprobante: '1' }] }, { justificacion: 'Alimentación comprobada' });
            add('resolucion_costo', 'peaje', { id_viaje: ref('TRANS!1'), id_factura_proveedor: ref('documento'), importe_real: '5', motivo: 'Comprobante', evidencias: [{ fecha, monto: '5', numero_comprobante: '1' }] }, { justificacion: 'Peaje comprobado' });
            add('pago_proveedor', 'pago_documento', { id_factura_proveedor: ref('documento'), fecha_pago: fecha, monto: '17', forma_pago: 'NO_DOCUMENTADA' });
            add('gasto', 'agua', { fecha, monto: '2', descripcion: 'Agua de oficina' }, { clasificacion: 'ADICIONAL', justificacion: 'Compra oficina' });
            add('combustible_historico', 'diesel', { fecha, monto: '20', id_vehiculo: ref('vehiculo') });
            add('mantenimiento', 'arreglo', { fecha_inicio: fecha, monto: '10', tipo: 'ARREGLO', id_vehiculo: ref('vehiculo') });
            add('pago_mantenimiento', 'pago_arreglo', { fecha, monto: '10', id_mantenimiento: ref('arreglo') });
            add('liquidacion', 'liq', { gasolinera: ref('gasolinera'), periodo_inicio: intervalo.inicio, periodo_fin: intervalo.fin, entregas: [ref('TRANS!1/detalle/1')], estado: 'CONFIRMADA', total_esperado: '10' }, { justificacion: 'Factura acredita confirmación; fechas de transición son de reconstrucción' });
            add('factura_liquidacion', 'factura', { id_empresa: ref('empresa'), numero_factura: `FACT-${mes}`, fecha_emision: fecha, subtotal: '10', retencion: '0', valor_neto: '10', liquidaciones: [ref('liq')] });
            add('pago', 'cobro', { id_factura: ref('factura'), fecha_pago: fecha, monto: '5' });
            return p;
        };
        const ajustar = p => {
            p.controles.conteos = {};
            for (const m of p.movimientos) p.controles.conteos[m.tipo] = (p.controles.conteos[m.tipo] || 0) + 1;
            const { importes } = require('../scripts/migracion/comun/conciliacion');
            p.controles.sumas = Object.entries(importes).filter(([tipo]) => p.movimientos.some(m => m.tipo === tipo)).map(([tipo, [campo]]) => ({ tipo, campo, total: (p.movimientos.filter(m => m.tipo === tipo).reduce((n, m) => n + centavos(m.datos[campo]), 0) / 100).toFixed(2) }));
            return p;
        };
        const correr = (p, opts) => ejecutar(c, ajustar(p), huella(JSON.stringify(p)), opts);
        const enero = await correr(paquete('2026-01'));
        assert.equal(enero.anteriores_conservados, true);
        const antes = await instantanea(c);
        const noviembre = paquete('2026-11');
        const factura = (await c.query("SELECT to_jsonb(f) d FROM factura f WHERE numero_factura='FACT-2026-01'")).rows[0].d;
        noviembre.referencias.push({ clave: 'factura_enero', tabla: 'factura', id: factura.id_factura, confirmado_por: 'Operador', identidad: Object.fromEntries(tablas.factura.map(k => [k, factura[k]])) });
        noviembre.movimientos.push({ tipo: 'pago', clave: 'cobro_enero', datos: { id_factura: ref('factura_enero'), fecha_pago: '2026-11-20', monto: '5' }, fuente: { archivo: 'libro', hoja: 'COBROS', fila: 100 } });
        assert.equal((await correr(noviembre, { simular: true })).simulacion, true);
        assert.deepEqual(await instantanea(c), antes);
        assert.equal((await correr(noviembre)).anteriores_conservados, true);
        assert.equal((await correr(noviembre)).repeticion_sin_inserciones, true);
        const cambiado = structuredClone(noviembre); cambiado.decisiones.push('Cambio');
        await assert.rejects(correr(cambiado), /otro paquete/);
        const febrero = paquete('2026-02');
        const incorrecto = structuredClone(febrero); incorrecto.referencias.find(r => r.tabla === 'vehiculo').identidad.placa = 'OTRA';
        await assert.rejects(correr(incorrecto), /Identidad distinta/);
        const falla = structuredClone(febrero); falla.movimientos.at(-1).datos.monto = '999';
        await assert.rejects(correr(falla));
        assert.equal((await c.query("SELECT count(*)::int n FROM viaje WHERE fecha_inicio BETWEEN '2026-02-01' AND '2026-02-28'")).rows[0].n, 0);
        await correr(febrero);
        assert.equal((await correr(noviembre)).repeticion_sin_inserciones, true);
        assert.equal((await c.query('SELECT count(*)::int n FROM vehiculo')).rows[0].n, 1);
        assert.equal((await c.query("SELECT count(*)::int n FROM costo_viaje c JOIN viaje v USING(id_viaje) WHERE v.estado='ANULADO' AND c.tipo_costo='COMBUSTIBLE'")).rows[0].n, 0);
        assert.equal((await c.query("SELECT count(*)::int n FROM costo_viaje c JOIN viaje v USING(id_viaje) WHERE v.estado='ANULADO' AND NOT v.conservar_costos")).rows[0].n, 0);
        assert.equal((await c.query('SELECT count(*)::int n FROM migracion_mensual_lote')).rows[0].n, 3);
        assert.equal((await c.query('SELECT count(*)::int n FROM viatico_chofer')).rows[0].n, 6);
    } finally {
        await c.query('ROLLBACK');
        await c.query(`SET search_path TO public; DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
        c.release(); await pool.end();
    }
});
