export function mesesPeriodo(desde, hasta) {
    const patron = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/;
    if (!patron.test(desde) || !patron.test(hasta) || desde > hasta)
        throw new Error('Selecciona un período válido: el mes inicial debe ser anterior o igual al final.');
    const meses = [];
    let [year, month] = desde.split('-').map(Number);
    while (true) {
        const mes = year + '-' + String(month).padStart(2, '0');
        if (mes > hasta) break;
        meses.push(mes);
        if (++month > 12) { year++; month = 1; }
    }
    return meses;
}
const camposTotales = ['ingresos_viajes', 'total_costos', 'resultado', 'cobros_pendientes', 'cobros_inciertos',
    'proveedores_total_cierre', 'proveedores_pagado_cierre', 'proveedores_pendiente_cierre', 'proveedores_inciertos',
    'cobros', 'desembolsos', 'flujo_registrado', 'galones', 'cantidad_viajes'];
export function totalesPeriodo(meses) {
    return Object.fromEntries(camposTotales.map(key => [key, meses.reduce((sum, mes) =>
        sum + Math.round(Number(mes[key] ?? 0) * 100), 0) / 100]));
}
