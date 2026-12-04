const assert = require('node:assert/strict');

// Identidad comprobada, además del ID: un mismo número puede designar otra entidad en otra base.
const tablas = {
    vehiculo: ['placa', 'capacidad_transporte'], chofer: ['nombre', 'tipo_remuneracion', 'fecha_inicio_trabajo'],
    empresa: ['nombre', 'ruc'], gasolinera: ['nombre', 'id_empresa'], terminal: ['nombre'],
    producto_transportado: ['nombre'], proveedor: ['nombre'],
    trayecto: ['id_terminal_origen', 'id_gasolinera_origen', 'id_terminal_destino', 'id_gasolinera_destino', 'kilometros'],
    factura: ['numero_factura', 'id_empresa', 'fecha_emision', 'valor_neto'],
    factura_proveedor: ['numero_factura', 'id_proveedor', 'fecha_emision', 'total'],
    detalle_viaje: ['id_viaje', 'id_gasolinera', 'id_terminal', 'galones'],
    viaje: ['id_vehiculo', 'id_chofer', 'fecha_inicio'],
    viatico_chofer: ['id_chofer', 'fecha', 'importe_diario_aplicado'],
    mantenimiento: ['id_vehiculo', 'fecha_inicio', 'monto']
};
async function confirmar(c, referencias) {
    const mapa = new Map(), informe = [];
    for (const ref of referencias) {
        assert(Object.hasOwn(tablas, ref.tabla), `Referencia no admitida: ${ref.tabla}`);
        assert(Number.isInteger(ref.id) && ref.id > 0, `ID pendiente: ${ref.clave}`);
        assert(typeof ref.confirmado_por === 'string' && ref.confirmado_por.trim(), `Sin confirmar: ${ref.clave}`);
        assert(ref.identidad && tablas[ref.tabla].every(k => Object.hasOwn(ref.identidad, k)), `Identidad incompleta: ${ref.clave}`);
        const row = (await c.query(`SELECT to_jsonb(t) datos FROM ${ref.tabla} t WHERE id_${ref.tabla}=$1 FOR SHARE`, [ref.id])).rows[0]?.datos;
        assert(row, `Referencia inexistente: ${ref.clave}`);
        for (const campo of tablas[ref.tabla]) assert.equal(row[campo] == null ? null : String(row[campo]), ref.identidad[campo] == null ? null : String(ref.identidad[campo]), `Identidad distinta: ${ref.clave}.${campo}`);
        mapa.set(ref.clave, { tabla: ref.tabla, id: ref.id });
        informe.push({ clave: ref.clave, tabla: ref.tabla, id: ref.id, identidad: ref.identidad, confirmado_por: ref.confirmado_por });
    }
    return { mapa, informe };
}
function resolver(mapa, referencia, tabla) {
    assert(referencia && typeof referencia === 'object' && Object.keys(referencia).length === 1 && typeof referencia.ref === 'string', `Use una referencia confirmada a ${tabla}`);
    const encontrado = mapa.get(referencia.ref);
    assert(encontrado && encontrado.tabla === tabla, `Referencia pendiente o de otro tipo: ${referencia.ref} (${tabla})`);
    return encontrado.id;
}
module.exports = { tablas, confirmar, resolver };
