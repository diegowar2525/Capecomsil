import { mostrarFecha, mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
export const fecha = value => mostrarFecha(value, 'Sin vencimiento');

export function sumarImportes(rows, keys) {
    return Object.fromEntries(keys.map(key => [key,
        rows.reduce((suma, row) => suma + Math.round(Number(row[key] ?? 0) * 100), 0) / 100
    ]));
}

export function totalesFacturacionMensual(data) {
    const filas = data.facturacion ?? [];
    return {
        viajes: data.cantidad_viajes,
        ...sumarImportes(filas, ['galones']),
        ...sumarImportes(filas.filter(fila => fila.principal !== false),
            ['subtotal_factura', 'retencion', 'total_cobrable', 'total_cobrado', 'pendiente', 'incierto'])
    };
}

export function resultadoOperaciones(ingresos, costos) {
    return (Math.round(Number(ingresos) * 100) - Math.round(Number(costos) * 100)) / 100;
}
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
const mesMovimiento = (desde, hasta = desde) => mostrarPeriodoMensual(desde, hasta).toLocaleLowerCase('es-EC');

export function filasOtrosPagos(data) {
    const pagos = (data.pagos_por_mes_anterior ?? []).map(({ mes, importe }) => ({
        concepto: mesMovimiento(mes), importe
    }));
    if (Number(data.anticipos_sueldo) > 0) pagos.push({ concepto: 'Anticipos de sueldo', importe: data.anticipos_sueldo });
    return [...pagos, { concepto: 'Otros egresos registrados', importe: data.gastos_pagados }];
}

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
