import { mostrarFecha } from '../../../domain/fechas.js';
import { ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
export const dinero = value => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(Number(value ?? 0));
export const fecha = value => mostrarFecha(value, 'Sin vencimiento');
export const mesActual = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
export const nombreMes = mes => new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-01T12:00:00Z`));
export const columnasConceptos = [{ key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: salidaVisual }];
export const columnasClientes = [
    { key: 'empresa', label: 'Empresa' }, { key: 'cantidad_facturas', label: 'Facturas', numeric: true },
    { key: 'neto_facturas', label: 'Neto cobrable', numeric: true, format: ingresoVisual },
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
export const criterioMensual = 'Los ingresos se agrupan por fecha del viaje. Los costos incluyen peajes y viáticos resueltos por día operativo, fondos de Mechita para sueldos por fecha de pago, mantenimiento por fecha del trabajo, combustible por fecha de compra y gastos adicionales por fecha de desembolso. La caja recoge los pagos por su fecha efectiva. El resultado no representa el saldo bancario.';

export const estadosCobro = {
    todas: 'Todas', pendiente: 'Con saldo pendiente', pagada: 'Pagadas', vencida: 'Vencidas'
};

export function filtrarCuentas(data, empresa, estado) {
    if (!data || (!empresa && estado === 'todas')) return data;
    const coincideEmpresa = row => !empresa || String(row.id_empresa) === empresa;
    const tieneSaldo = row => Number(row.saldo) > 0;
    const coincideEstado = {
        todas: () => true,
        pendiente: tieneSaldo,
        pagada: row => row.saldo != null && Number(row.saldo) === 0,
        vencida: row => tieneSaldo(row) && row.vencida === true
    }[estado];
    const sumar = (rows, campo) => rows.reduce((total, row) => total + Math.round(Number(row[campo] ?? 0) * 100), 0) / 100;
    const clientes = data.clientes.filter(coincideEmpresa).map(cliente => {
        const facturas = cliente.facturas.filter(coincideEstado);
        return { ...cliente, facturas, cantidad_facturas: facturas.length,
            neto_facturas: sumar(facturas, 'valor_neto'), cobrado: sumar(facturas, 'cobrado'),
            saldo: sumar(facturas, 'saldo'), vencido: sumar(facturas.filter(row => row.vencida), 'saldo') };
    }).filter(cliente => cliente.cantidad_facturas)
        .sort((a, b) => b.saldo - a.saldo || a.empresa.localeCompare(b.empresa, 'es'));
    const facturas = clientes.flatMap(cliente => cliente.facturas);
    return { ...data, clientes, cantidad_facturas_periodo: facturas.length,
        cantidad_facturas: facturas.filter(tieneSaldo).length,
        cantidad_clientes: clientes.filter(tieneSaldo).length,
        total_neto: sumar(clientes, 'neto_facturas'), total_abonado: sumar(clientes, 'cobrado'),
        total_pendiente: sumar(clientes, 'saldo'), total_vencido: sumar(clientes, 'vencido'),
        saldos_a_favor: estado === 'todas' || estado === 'pagada'
            ? (data.saldos_a_favor ?? []).filter(coincideEmpresa) : [] };
}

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
export const camposTotales = ['ingresos_viajes', 'total_costos', 'resultado', 'cobros_pendientes', 'cobros_inciertos',
    'proveedores_total_cierre', 'proveedores_pagado_cierre', 'proveedores_pendiente_cierre', 'proveedores_inciertos',
    'cobros', 'desembolsos', 'galones', 'cantidad_viajes'];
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
