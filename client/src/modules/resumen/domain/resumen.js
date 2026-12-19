import { salidaVisual } from '../../../domain/importeVisual.js';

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

export function filasFacturacionMensual(data) {
    const serviciosDelMes = (data.facturacion ?? []).filter(fila => fila.principal && fila.mes_servicio === data.mes);
    const idsServicios = new Set(serviciosDelMes.map(fila => fila.id_factura));
    const seguimiento = (data.seguimiento_facturacion ?? [])
        .filter(fila => Number(fila.cobrado_mes) > 0 || idsServicios.has(fila.id_factura));
    const facturasIncluidas = new Set(seguimiento.map(fila => fila.id_factura));
    const servicios = serviciosDelMes
        .filter(fila => !facturasIncluidas.has(fila.id_factura))
        .map(fila => ({
            ...fila, mes_servicio_desde: fila.mes_servicio, valor_factura: fila.subtotal_factura,
            emitida_despues_del_cierre: fila.fecha_emision?.slice(0, 7) > data.mes
        }));
    return [...seguimiento, ...servicios];
}

export function resultadoOperaciones(ingresos, costos) {
    return (Math.round(Number(ingresos) * 100) - Math.round(Number(costos) * 100)) / 100;
}
export const columnasConceptos = [{ key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: salidaVisual }];
export function filasOtrosPagos(data) {
    const pagos = [];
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
