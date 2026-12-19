const resumenModel = require('../models/resumen.model');
const { validateMes, validateCuentas } = require('../utils/validators/resumen.validators');

const getMensual = async query => {
    const datosValidados = validateMes(query);
    const [resumen, saldos, facturacion, seguimiento_facturacion, pagos_proveedores_mes, pendientes] = await Promise.all([
        resumenModel.mensual(datosValidados),
        resumenModel.saldosAlCierre(datosValidados),
        resumenModel.facturacionAlCierre(datosValidados),
        resumenModel.seguimientoFacturacion(datosValidados),
        resumenModel.pagosProveedoresDelMes(datosValidados),
        require('../models/costos_operativos.model').listar({
            desde: datosValidados.fecha_desde, hasta: datosValidados.fecha_hasta, situacion:'PENDIENTE_RESOLVER'
        })
    ]);
    return {...resumen,...saldos,facturacion,seguimiento_facturacion,pagos_proveedores_mes,costos_por_resolver:pendientes.length,
        estimado_por_resolver:pendientes.reduce((s,r)=>s+Math.round(Number(r.estimado)*100),0)/100};
};
const getCuentasPorCobrar = query => {
    const periodo = validateCuentas(query);
    return resumenModel.cuentasPorCobrar(undefined, periodo);
};
module.exports = { getMensual, getCuentasPorCobrar };
