export const dinero = value => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(Number(value ?? 0));
export const fecha = value => value ? value.slice(0, 10).split('-').reverse().join('/') : 'Sin vencimiento';
export const mesActual = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
export const nombreMes = mes => new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-01T12:00:00Z`));
export const columnasConceptos = [{ key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: dinero }];
export const columnasClientes = [
    { key: 'empresa', label: 'Empresa' }, { key: 'cantidad_facturas', label: 'Facturas', numeric: true },
    { key: 'cobrado', label: 'Abonado a estas facturas', numeric: true, format: dinero },
    { key: 'saldo', label: 'Saldo pendiente', numeric: true, format: dinero },
    { key: 'vencido', label: 'Vencido', numeric: true, format: dinero }
];
export const columnasFacturas = [
    { key: 'numero_factura', label: 'Factura' }, { key: 'fecha_emision', label: 'Emisión', format: fecha },
    { key: 'fecha_vencimiento', label: 'Vencimiento', format: fecha },
    { key: 'valor_neto', label: 'Neto cobrable', numeric: true, format: dinero },
    { key: 'cobrado', label: 'Abonado', numeric: true, format: dinero },
    { key: 'saldo', label: 'Pendiente', numeric: true, format: dinero }
];
export const movimientos = data => [
    { concepto: 'Cobros de clientes', importe: data.cobros },
    { concepto: 'Gastos pagados (incluye mantenimiento sin factura)', importe: data.gastos_pagados },
    { concepto: 'Pagos a proveedores', importe: data.pagos_proveedores },
    { concepto: 'Total desembolsado', importe: data.desembolsos },
    { concepto: 'Cobros menos desembolsos registrados', importe: data.flujo_registrado }
];
export const criterioMensual = 'Ingresos por transporte de viajes no anulados, según su fecha de inicio. Costos regularizados por fecha de factura y gastos adicionales por fecha del desembolso; remuneraciones por día calculado; mantenimientos por fecha de inicio. Los estimados de viáticos, combustible y peajes no se descuentan: si no cuentan con un registro real, se registran como $0. El resultado no representa el saldo bancario.';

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
export const camposTotales = ['ingresos_viajes', 'total_costos', 'resultado', 'cobros_pendientes', 'cobros', 'desembolsos', 'galones', 'cantidad_viajes'];
export function totalesPeriodo(meses) {
    return Object.fromEntries(camposTotales.map(key => [key, meses.reduce((sum, mes) =>
        sum + Math.round(Number(mes[key] ?? 0) * 100), 0) / 100]));
}
