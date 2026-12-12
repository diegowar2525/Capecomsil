const assert = require('node:assert/strict');
const { centavos } = require('./paquete');

// Cada importe se comprueba también contra su destino, no solo contra el JSON.
const importes = {
    viaje: ['transporte_esperado', 'detalle_viaje', 'valor_transporte', 'id_viaje'],
    remuneracion_diaria: ['total_esperado', 'remuneracion_chofer', 'total', 'id_remuneracion_chofer'],
    gasto: ['monto', 'gasto', 'monto', 'id_gasto'],
    movimiento_financiero_historico: ['monto', 'movimiento_financiero_historico', 'monto', 'id_movimiento_financiero_historico'],
    combustible_historico: ['monto', 'combustible_desembolso_historico', 'monto', 'id_combustible_historico'],
    mantenimiento: ['monto', 'mantenimiento', 'monto', 'id_mantenimiento'],
    pago_mantenimiento: ['monto', 'pago_mantenimiento_directo', 'monto', 'id_pago_mantenimiento'],
    pago: ['monto', 'pago', 'monto', 'id_pago'],
    pago_proveedor: ['monto', 'pago_proveedor', 'monto', 'id_pago_proveedor'],
    documento_cliente: ['total', 'factura', 'valor_neto', 'id_factura'],
    documento_proveedor: ['total', 'factura_proveedor', 'total', 'id_factura_proveedor'],
    liquidacion: ['total_esperado', 'liquidacion', 'total_liquidacion', 'id_liquidacion'],
    factura_liquidacion: ['valor_neto', 'factura', 'valor_neto', 'id_factura'],
    resolucion_costo: ['importe_real', 'costo_resolucion', 'importe_real', 'id_resolucion']
};
async function conciliar(c, p, creados) {
    const resumen = {};
    for (const m of p.movimientos) {
        if (!Object.hasOwn(importes, m.tipo)) continue;
        const [campo, tabla, columna, pk] = importes[m.tipo];
        const registro = creados.find(r => r.clave === m.clave);
        const total = (await c.query(`SELECT sum(${columna})::text total FROM ${tabla} WHERE ${pk}=$1`, [registro.id])).rows[0].total;
        const importe = total ?? (m.tipo === 'viaje' && m.datos.estado === 'ANULADO' && m.datos.detalles.length === 0 ? '0' : null);
        assert.equal(centavos(importe), centavos(m.datos[campo]), `Diferencia en destino: ${m.clave}`);
        const grupo = resumen[m.tipo] ||= { cantidad: 0, centavos: 0 };
        grupo.cantidad++;
        grupo.centavos += centavos(importe);
    }
    for (const [tipo, grupo] of Object.entries(resumen)) {
        const campo = importes[tipo][0];
        const control = p.controles.sumas.find(x => x.tipo === tipo && x.campo === campo);
        assert(control, `Falta control económico independiente: ${tipo}.${campo}`);
        assert.equal(grupo.centavos, centavos(control.total), `Total SQL no conciliado: ${tipo}`);
        grupo.total = (grupo.centavos / 100).toFixed(2);
        delete grupo.centavos;
    }
    return resumen;
}
module.exports = { conciliar, importes };
