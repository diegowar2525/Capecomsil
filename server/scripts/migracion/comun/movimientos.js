const assert = require('node:assert/strict');
const path = require('node:path');
const { resolver } = require('./referencias');
const { centavos, periodo } = require('./paquete');
const { vencimientoCliente } = require('./vencimiento-cliente');
const documentos = require('../../../src/models/documento_historico.model');
const { validateData } = require('../../../src/utils/validators/documento_historico.validators');
const liquidaciones = require('../../../src/models/liquidacion.model');
const detalles = require('../../../src/models/detalle_liquidacion.model');
const { validateRecargos } = require('../../../src/utils/validators/liquidacion.validators');

// SQL limitado a contratos de importación conocidos; nunca aceptar tablas/columnas del paquete.
const contratos = {
    gasto: { tabla: 'gasto', campos: 'fecha monto descripcion numero_comprobante observacion', refs: { id_vehiculo: 'vehiculo', id_proveedor: 'proveedor' }, fecha: 'fecha' },
    movimiento_financiero_historico: { tabla: 'movimiento_financiero_historico', campos: 'fecha concepto beneficiario monto numero_cheque numero_comprobante observacion', refs: {}, fecha: 'fecha' },
    combustible_historico: { tabla: 'combustible_desembolso_historico', pk: 'id_combustible_historico', campos: 'fecha monto descripcion numero_comprobante observacion', refs: { id_vehiculo: 'vehiculo', id_proveedor: 'proveedor' }, fecha: 'fecha' },
    mantenimiento: { tabla: 'mantenimiento', campos: 'fecha_inicio tipo monto descripcion observacion', refs: { id_vehiculo: 'vehiculo', id_proveedor: 'proveedor' }, fecha: 'fecha_inicio' },
    pago_mantenimiento: { tabla: 'pago_mantenimiento_directo', pk: 'id_pago_mantenimiento', campos: 'fecha monto numero_comprobante descripcion observacion', refs: { id_mantenimiento: 'mantenimiento' }, fecha: 'fecha' },
    pago: { tabla: 'pago', campos: 'fecha_pago monto forma_pago banco numero_comprobante observacion', refs: { id_factura: 'factura' }, fecha: 'fecha_pago' },
    pago_proveedor: { tabla: 'pago_proveedor', campos: 'fecha_pago monto forma_pago numero_cheque numero_comprobante observacion', refs: { id_factura_proveedor: 'factura_proveedor' }, fecha: 'fecha_pago' }
};
const configuraciones = {
    configuracion_viatico: { campos: 'importe_diario', refs: {} },
    configuracion_remuneracion: { campos: 'importe_diario adicional_dia_especial observacion', refs: {} },
    configuracion_combustible: { campos: 'precio_por_galon consumo_galones_km', refs: {} },
    configuracion_peaje_trayecto: { campos: 'importe observacion', refs: { id_trayecto: 'trayecto' } },
    tarifa: { campos: 'valor_por_galon', refs: { id_terminal: 'terminal', id_gasolinera: 'gasolinera' } },
    tarifa_capacidad: { campos: 'capacidad_galones valor_por_galon', refs: { id_gasolinera: 'gasolinera' } },
    modalidad_tarifa_gasolinera: { campos: 'modalidad', refs: { id_gasolinera: 'gasolinera' } }
};
function campos(d, contrato, mapa) {
    const permitidos = new Set([...contrato.campos.split(' '), ...Object.keys(contrato.refs)]);
    assert(Object.keys(d).every(k => permitidos.has(k)), 'Campos no admitidos: ' + Object.keys(d).filter(k => !permitidos.has(k)).join(', '));
    const result = {};
    for (const [k, v] of Object.entries(d)) result[k] = contrato.refs[k] && v != null ? resolver(mapa, v, contrato.refs[k]) : v;
    return result;
}
async function insertar(c, tabla, valores, pk = 'id_' + tabla) {
    const keys = Object.keys(valores);
    return (await c.query(`INSERT INTO ${tabla}(${keys.join(',')}) VALUES(${keys.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING ${pk}`, Object.values(valores))).rows[0][pk];
}
async function crear(c, m, mapa, p) {
    const d = m.datos;
    if (m.tipo === 'remuneracion_diaria') {
        assert(/^\d{4}-\d{2}-\d{2}$/.test(d.fecha) && d.fecha.startsWith(p.periodo + '-') &&
            d.fecha >= periodo(p.periodo).inicio && d.fecha <= periodo(p.periodo).fin, 'Remuneración fuera del mes');
        const idChofer = resolver(mapa, d.chofer, 'chofer');
        const remuneracion = require('../../../src/models/remuneracion_chofer.model');
        const id = await remuneracion.recalcular(c, idChofer, d.fecha);
        if (Object.hasOwn(d, 'adicional_historico')) {
            assert(centavos(d.adicional_historico) > 0, 'El adicional histórico debe ser positivo');
            assert(typeof d.numero_comprobante === 'string' && d.numero_comprobante.trim() &&
                typeof m.justificacion === 'string' && m.justificacion.trim(), 'Adicional histórico sin comprobante o justificación');
            const cambio = await c.query(`UPDATE remuneracion_chofer
                SET adicional_historico = $2
                WHERE id_remuneracion_chofer = $1 AND trabajo_realizado AND adicional_historico IS NULL`, [id, d.adicional_historico]);
            assert.equal(cambio.rowCount, 1, 'El adicional histórico requiere un día trabajado sin otro adicional histórico');
            await remuneracion.recalcular(c, idChofer, d.fecha);
        }
        const row = (await c.query('SELECT total::text FROM remuneracion_chofer WHERE id_remuneracion_chofer=$1', [id])).rows[0];
        assert(row, 'El flujo operativo no genera remuneración para ese chofer/día');
        assert.equal(centavos(row.total), centavos(d.total_esperado), 'Remuneración no conciliada');
        return { tabla: 'remuneracion_chofer', id };
    }
    if (Object.hasOwn(contratos, m.tipo)) {
        const contrato = contratos[m.tipo];
        const valores = campos(d, contrato, mapa);
        assert(typeof d[contrato.fecha] === 'string' && d[contrato.fecha].startsWith(p.periodo + '-'), `Fecha fuera del mes: ${m.clave}`);
        centavos(d.monto);
        if (m.tipo === 'gasto') assert(m.clasificacion === 'ADICIONAL' && m.justificacion?.trim(), 'Gasto adicional sin clasificación justificada');
        if (m.tipo === 'mantenimiento') valores.clase = 'CORRECTIVO';
        if (m.tipo === 'combustible_historico') valores.origen = `${p.periodo}:${m.clave}`;
        return { tabla: contrato.tabla, id: await insertar(c, contrato.tabla, valores, contrato.pk) };
    }
    if (Object.hasOwn(configuraciones, m.tipo)) {
        assert(m.justificacion?.trim(), 'Vigencia histórica sin justificación');
        const limites = periodo(p.periodo);
        assert(typeof d.vigente_desde === 'string' && typeof d.vigente_hasta === 'string', 'Declare ambos instantes históricos');
        for (const instante of [d.vigente_desde, d.vigente_hasta]) assert.match(instante, /^\d{4}-\d{2}-\d{2} (0\d|1\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?$/, 'Use hora civil YYYY-MM-DD HH:mm:ss, sin zona');
        assert(d.vigente_desde >= limites.inicio && d.vigente_hasta > d.vigente_desde && d.vigente_hasta <= limites.siguiente + ' 00:00:00', 'Vigencia fuera del mes o intervalo inválido');
        const valores = campos(d, { ...configuraciones[m.tipo], campos: configuraciones[m.tipo].campos + ' vigente_desde vigente_hasta' }, mapa);
        return { tabla: m.tipo, id: await insertar(c, m.tipo, valores, m.tipo === 'modalidad_tarifa_gasolinera' ? 'id_modalidad_tarifa' : 'id_' + m.tipo) };
    }
    if (m.tipo === 'documento_cliente' || m.tipo === 'documento_proveedor') {
        const cliente = m.tipo === 'documento_cliente', tipo = cliente ? 'CLIENTE' : 'PROVEEDOR';
        const titular = cliente ? 'empresa' : 'proveedor';
        const fuente = p.fuentes.find(f => f.clave === m.fuente.archivo);
        const data = campos(d, { campos: 'numero_factura fecha_emision fecha_vencimiento fecha_corte total importe_pagado_previo retencion', refs: { ['id_' + titular]: titular } }, mapa);
        if (cliente && !data.fecha_vencimiento) data.fecha_vencimiento = await vencimientoCliente(c, data.fecha_emision);
        const validado = validateData({ ...data, archivo_origen: path.basename(fuente.archivo), huella_origen: fuente.sha256, hoja_origen: m.fuente.hoja, fila_origen: m.fuente.fila }, tipo);
        const row = await (cliente ? documentos.createCliente : documentos.createProveedor)(c, validado);
        const tabla = cliente ? 'factura' : 'factura_proveedor';
        return { tabla, id: row['id_' + tabla] };
    }
    if (m.tipo === 'liquidacion') {
        assert(['BORRADOR', 'CONFIRMADA'].includes(d.estado), 'Estado de liquidación no admitido');
        const limites = periodo(p.periodo);
        assert(d.periodo_inicio >= limites.inicio && d.periodo_fin <= limites.fin && d.periodo_inicio <= d.periodo_fin, 'Liquidación fuera del mes');
        assert(Array.isArray(d.entregas) && d.entregas.length, 'Liquidación sin entregas');
        const id_gasolinera = resolver(mapa, d.gasolinera, 'gasolinera');
        assert(d.recargos === undefined || Array.isArray(d.recargos), 'Declare los recargos como una lista');
        const recargos = validateRecargos(d.recargos?.map(r => ({
            ...r, id_viaje: r.id_viaje == null ? null : resolver(mapa, r.id_viaje, 'viaje')
        })));
        assert(!recargos.length || m.justificacion?.trim(), 'Recargos históricos sin justificación');
        for (const r of recargos) {
            assert(r.id_viaje == null || await liquidaciones.viajeAnuladoDeGasolinera(c, r.id_viaje, id_gasolinera),
                'El viaje del recargo debe estar anulado y tener una entrega para la gasolinera');
        }
        const liq = await liquidaciones.create(c, { id_gasolinera, periodo_inicio: d.periodo_inicio, periodo_fin: d.periodo_fin, recargos, observacion: `Reconstrucción histórica ${p.periodo}: ${m.clave}. ${d.observacion || ''}` });
        for (const ref of d.entregas) await detalles.create(c, liq.id_liquidacion, resolver(mapa, ref, 'detalle_viaje'));
        await liquidaciones.recalcularTotales(c, liq.id_liquidacion);
        if (d.estado === 'CONFIRMADA') {
            assert(m.justificacion?.trim(), 'Confirmación histórica sin evidencia');
            for (const [anterior, nuevo, version] of [['BORRADOR', 'PREPARADA', 2], ['PREPARADA', 'CONFIRMADA', 3]]) {
                await liquidaciones.cambiarEstado(c, liq.id_liquidacion, nuevo);
                await liquidaciones.registrarTransicion(c, liq.id_liquidacion, anterior, nuevo, null, version);
            }
        }
        const real = await liquidaciones.findById(liq.id_liquidacion, c);
        assert.equal(centavos(real.total_liquidacion), centavos(d.total_esperado), 'Liquidación no conciliada');
        return { tabla: 'liquidacion', id: liq.id_liquidacion };
    }
    if (m.tipo === 'factura_liquidacion') {
        assert(Array.isArray(d.liquidaciones) && d.liquidaciones.length, 'Factura sin liquidaciones');
        const valores = campos(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'liquidaciones')), { campos: 'numero_factura fecha_emision subtotal retencion valor_neto', refs: { id_empresa: 'empresa' } }, mapa);
        valores.fecha_vencimiento = await vencimientoCliente(c, valores.fecha_emision);
        const id = await insertar(c, 'factura', valores);
        for (const ref of d.liquidaciones) await c.query('INSERT INTO factura_liquidacion(id_factura,id_liquidacion) VALUES($1,$2)', [id, resolver(mapa, ref, 'liquidacion')]);
        return { tabla: 'factura', id };
    }
    if (m.tipo === 'resolucion_costo') {
        const { evidencias, viatico_sin_viaje, ...camposResolucion } = d;
        const data = campos(camposResolucion, { campos: 'importe_real motivo', refs: { id_viaje: 'viaje', id_viatico_chofer: 'viatico_chofer', id_factura_proveedor: 'factura_proveedor' } }, mapa);
        assert(m.justificacion?.trim() && Array.isArray(evidencias), 'Resolución sin evidencia o justificación');
        assert.equal(evidencias.reduce((n, e) => n + centavos(e.monto), 0), centavos(d.importe_real), 'Evidencias no conservan importe real');
        if (viatico_sin_viaje != null) {
            assert(data.id_viaje == null && data.id_viatico_chofer == null, 'El viático sin viaje es un origen exclusivo');
            const { chofer, fecha } = viatico_sin_viaje;
            const limites = periodo(p.periodo);
            assert(/^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= limites.inicio && fecha <= limites.fin, 'Viático diario fuera del período');
            const idChofer = resolver(mapa, chofer, 'chofer');
            const viajes = require('../../../src/models/viaje.model');
            const viaticos = require('../../../src/models/viatico_chofer.model');
            const configuraciones = require('../../../src/models/configuracion_viatico.model');
            assert.equal(Number(await viajes.countRegistradosByChoferFecha(c, idChofer, fecha)), 0, 'Use la referencia al viático automático del día con viajes');
            let diario = await viaticos.findByChoferFechaForUpdate(c, idChofer, fecha);
            if (!diario) {
                const { rows: [{ instante }] } = await c.query('SELECT instante_para_fecha($1::date)::text instante', [fecha]);
                const config = await configuraciones.findVigenteForShare(c, instante);
                assert(config, 'Falta configuración histórica de viático');
                diario = await viaticos.create(c, idChofer, fecha, config);
                await viaticos.updateTotalPorViajes(c, diario.id_viatico_chofer, 0);
            }
            data.id_viatico_chofer = diario.id_viatico_chofer;
        }
        assert((data.id_viaje != null) !== (data.id_viatico_chofer != null), 'Indique viaje (peaje) o viático diario');
        const estimado = data.id_viaje != null
            ? (await c.query("SELECT sum(valor)::text importe FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='PEAJE'", [data.id_viaje])).rows[0].importe
            : (await c.query('SELECT total::text importe FROM viatico_chofer WHERE id_viatico_chofer=$1', [data.id_viatico_chofer])).rows[0]?.importe;
        assert(estimado != null, 'Costo operativo ausente');
        const id = await insertar(c, 'costo_resolucion', { ...data, estimado, historico: true }, 'id_resolucion');
        for (const [i, e] of evidencias.entries()) {
            const valores = campos(e, { campos: 'fecha monto numero_comprobante descripcion observacion', refs: { id_vehiculo: 'vehiculo', id_proveedor: 'proveedor' } }, mapa);
            assert(e.fecha?.startsWith(p.periodo + '-'), 'Evidencia de costo fuera del período');
            await insertar(c, 'costo_resolucion_legado', { ...valores, id_resolucion: id, origen: `${p.periodo}:${m.clave}:${i}`, estado: 'REGISTRADO' }, 'id_legado');
        }
        return { tabla: 'costo_resolucion', id };
    }
    throw new Error(`Tipo de movimiento no admitido: ${m.tipo}`);
}
const tipos = new Set([...Object.keys(contratos), ...Object.keys(configuraciones), 'viaje', 'remuneracion_diaria', 'documento_cliente', 'documento_proveedor', 'liquidacion', 'factura_liquidacion', 'resolucion_costo']);
module.exports = { crear, tipos, contratos, configuraciones };

