const assert = require('node:assert/strict');
const base = '../../../src/';
const { validateData } = require(base + 'utils/validators/viaje.validators');
const { instanteParaFecha } = require(base + 'utils/vigencias');
const preparacion = require(base + 'services/viajes_preparacion.service');
const viaje = require(base + 'models/viaje.model');
const tramo = require(base + 'models/tramo_viaje.model');
const detalle = require(base + 'models/detalle_viaje.model');
const remuneracion = require(base + 'models/remuneracion_chofer.model');
const costos = require(base + 'services/costos_viaje.service');
const viaticos = require(base + 'services/viaticos_chofer.service');
const costoModel = require(base + 'models/costo_viaje.model');
const combustible = require(base + 'models/configuracion_combustible.model');
const { resolver } = require('./referencias');

async function crear(c, m, mapa, periodo, { generarCostos = true } = {}) {
    const d = m.datos;
    assert(d.fecha_inicio?.startsWith(periodo + '-'), 'Viaje fuera del período');
    assert(['REGISTRADO', 'ANULADO'].includes(d.estado), 'Indique estado del viaje');
    const r = (ref, tabla) => resolver(mapa, ref, tabla);
    const datos = validateData({ fecha_inicio: d.fecha_inicio, id_vehiculo: r(d.vehiculo, 'vehiculo'), id_chofer: r(d.chofer, 'chofer'),
        detalles: d.detalles.map(x => ({ id_terminal: r(x.terminal, 'terminal'), id_gasolinera: r(x.gasolinera, 'gasolinera'), id_producto_transportado: r(x.producto, 'producto_transportado'), galones: x.galones })),
        tramos: d.tramos.map((x, i) => ({ id_trayecto: r(x, 'trayecto'), orden: i + 1 })) },
    { conservarEntregasHistoricas: true, permitirSinEntregas: d.estado === 'ANULADO' });
    datos.instante_configuracion = await instanteParaFecha(c, datos.fecha_inicio);
    const { recorrido, tarifas } = await preparacion.preparar(c, datos);
    const nuevo = await viaje.create(c, datos);
    const ids = [];
    for (const t of recorrido) await tramo.create(c, nuevo.id_viaje, t);
    for (const x of datos.detalles) ids.push((await detalle.create(c, nuevo.id_viaje, x, tarifas.get(x))).id_detalle_viaje);
    if (d.estado === 'ANULADO') {
        assert(typeof d.conservar_costos === 'boolean' && typeof d.motivo_anulacion === 'string' && d.motivo_anulacion.trim(), 'Anulación sin decisión de costos o motivo');
        assert(d.kilometraje_efectivo == null || (Number.isFinite(Number(d.kilometraje_efectivo)) && Number(d.kilometraje_efectivo) >= 0), 'Kilometraje efectivo inválido');
        assert(d.conservar_costos || d.kilometraje_efectivo == null, 'Anulado sin costos no admite kilometraje');
        await viaje.anular(c, nuevo.id_viaje, d.motivo_anulacion, d.conservar_costos, d.kilometraje_efectivo ?? null);
    }
    if (generarCostos) {
        await remuneracion.recalcular(c, datos.id_chofer, datos.fecha_inicio);
        if (d.estado === 'REGISTRADO') await costos.crearAutomaticos(c, nuevo.id_viaje, datos.fecha_inicio);
        else if (d.conservar_costos) {
            await costoModel.createPeaje(c, nuevo.id_viaje);
            if (d.kilometraje_efectivo != null && Number(d.kilometraje_efectivo) > 0) {
                const config = await combustible.findVigenteForShare(c, datos.instante_configuracion);
                assert(config, 'Falta configuración histórica de combustible');
                await costoModel.createCombustible(c, nuevo.id_viaje, config, d.kilometraje_efectivo);
            }
        }
        await viaticos.recalcular(c, datos.id_chofer, datos.fecha_inicio);
    }
    const total = await viaje.getTotales(c, nuevo.id_viaje);
    assert.equal(Number(total.valor_transporte), Number(d.transporte_esperado), `Transporte distinto del documento: ${m.clave}`);
    for (let i = 0; i < ids.length; i++) mapa.set(`${m.clave}/detalle/${i + 1}`, { tabla: 'detalle_viaje', id: ids[i] });
    const diario = (await c.query('SELECT id_viatico_chofer FROM viatico_chofer WHERE id_chofer=$1 AND fecha=$2', [datos.id_chofer, datos.fecha_inicio])).rows[0];
    if (diario) mapa.set(`${m.clave}/viatico`, { tabla: 'viatico_chofer', id: diario.id_viatico_chofer });
    return { tabla: 'viaje', id: nuevo.id_viaje };
}
module.exports = { crear };
