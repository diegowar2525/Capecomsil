const resumenModel = require('../models/resumen.model');
const { validateMes, validateCuentas } = require('../utils/validators/resumen.validators');

const getMensual = async query => {
    const datosValidados = validateMes(query);
    const [resumen, saldos, facturacion, pendientes] = await Promise.all([
        resumenModel.mensual(datosValidados),
        resumenModel.saldosAlCierre(datosValidados),
        resumenModel.facturacionAlCierre(datosValidados),
        require('../models/costos_operativos.model').listar({
            desde: datosValidados.fecha_desde, hasta: datosValidados.fecha_hasta, situacion:'PENDIENTE_RESOLVER'
        })
    ]);
    return {...resumen,...saldos,facturacion,costos_por_resolver:pendientes.length,
        estimado_por_resolver:pendientes.reduce((s,r)=>s+Math.round(Number(r.estimado)*100),0)/100};
};
const getCuentasPorCobrar = query => {
    const periodo = validateCuentas(query);
    return resumenModel.cuentasPorCobrar(undefined, periodo);
};
module.exports = { getMensual, getCuentasPorCobrar };
