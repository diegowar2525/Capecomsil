import { mostrarFecha } from '../../../domain/fechas.js';
import { ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
export const dinero = value => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(Number(value ?? 0));
export const fecha = value => mostrarFecha(value, 'Sin vencimiento');
export const mesActual = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
export const nombreMes = mes => new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-01T12:00:00Z`));
export const columnasConceptos = [{ key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: salidaVisual }];
export const columnasClientes = [
    { key: 'empresa', label: 'Empresa' }, { key: 'cantidad_facturas', label: 'Facturas', numeric: true },
    { key: 'cobrado', label: 'Abonado a estas facturas', numeric: true, format: ingresoVisual },
    { key: 'saldo', label: 'Saldo pendiente', numeric: true, format: pendienteVisual },
    { key: 'vencido', label: 'Vencido', numeric: true, format: pendienteVisual }
];
export const columnasFacturas = [
    { key: 'numero_factura', label: 'Factura' }, { key: 'fecha_emision', label: 'Emisión', format: fecha },
    { key: 'fecha_vencimiento', label: 'Vencimiento', format: fecha },
    { key: 'valor_neto', label: 'Neto cobrable', numeric: true, format: ingresoVisual },
    { key: 'cobrado', label: 'Abonado', numeric: true, format: ingresoVisual },
    { key: 'saldo', label: 'Pendiente', numeric: true, format: pendienteVisual }
];
export const movimientos = data => [
    { concepto: 'Dinero cobrado a clientes', importe: data.cobros },
    { concepto: 'Desembolsos directos', importe: data.gastos_pagados },
    { concepto: 'Pagos a proveedores', importe: data.pagos_proveedores },
    { concepto: 'Total de salidas de dinero', importe: data.desembolsos },
    { concepto: 'Diferencia entre cobros y pagos', importe: data.flujo_registrado }
];
export const criterioMensual = 'Ingresos por fecha del viaje. Peajes y viáticos resueltos por día operativo; remuneraciones por día calculado; mantenimiento por fecha del trabajo; combustible adquirido por fecha de compra; adicionales por fecha de desembolso. Los costos pendientes de resolver no tienen un importe real conocido. La caja incluye únicamente pagos registrados por su fecha efectiva, separados de los costos y de las cuentas pendientes. El resultado no representa el saldo bancario.';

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

export function explicacionMovimientos(data) {
    const diferencia = Math.round(Number(data.flujo_registrado ?? 0) * 100) / 100;
    const periodo = data.mes ? nombreMes(data.mes).split(' de ')[0] : 'este período';
    if (diferencia < 0) return `Se pagaron ${dinero(Math.abs(diferencia))} más de lo que se cobró en ${periodo}.`;
    if (diferencia > 0) return `Se cobraron ${dinero(diferencia)} más de lo que se pagó en ${periodo}.`;
    if (Number(data.cobros) === 0 && Number(data.desembolsos) === 0) return `En ${periodo} no hay cobros ni pagos registrados.`;
    return `En ${periodo} se cobró lo mismo que se pagó.`;
}
