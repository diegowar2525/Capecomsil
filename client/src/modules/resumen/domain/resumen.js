import { salidaVisual } from '../../../domain/importeVisual.js';

export const ordenFactura = new Intl.Collator('es-EC', { numeric: true });

export function sumarImportes(rows, keys) {
    return Object.fromEntries(keys.map(key => [key,
        rows.reduce((suma, row) => suma + Math.round(Number(row[key] ?? 0) * 100), 0) / 100
    ]));
}

export function totalesPagosProveedores(pagos) {
    const ultimosPorFactura = new Map();
    for (const pago of pagos) {
        const ultimo = ultimosPorFactura.get(pago.id_factura_proveedor);
        if (!ultimo || pago.fecha_pago > ultimo.fecha_pago ||
            (pago.fecha_pago === ultimo.fecha_pago && pago.id_pago_proveedor > ultimo.id_pago_proveedor)) {
            ultimosPorFactura.set(pago.id_factura_proveedor, pago);
        }
    }
    return {
        ...sumarImportes([...ultimosPorFactura.values()], ['total', 'abonado_antes_mes', 'ajustes_saldo', 'saldo_tras_pago']),
        ...sumarImportes(pagos, ['pagado'])
    };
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

export function totalesFacturasCobrosMes(facturas = [], incluirTodasLasFacturas = false) {
    return {
        ...sumarImportes(incluirTodasLasFacturas ? facturas : facturas.filter(fila => fila.emitida_en_mes),
            ['valor_factura', 'retencion', 'valor_neto']),
        ...sumarImportes(facturas, ['cobrado_mes', 'pendiente', 'saldo_incierto'])
    };
}

export function ingresosPorEmpresa(facturacion) {
    const empresas = new Map();
    for (const fila of facturacion) {
        const empresa = fila.empresa ?? fila.gasolinera ?? 'Sin empresa';
        const clave = fila.id_empresa ?? empresa;
        const grupo = empresas.get(clave) ?? { empresa, facturas: new Set(), idsViajes: new Set(), galones: null, generado: null };
        if (fila.numero_factura) grupo.facturas.add(String(fila.numero_factura));
        for (const viaje of fila.ids_viajes ?? []) grupo.idsViajes.add(viaje);
        if (fila.galones != null) grupo.galones = (grupo.galones ?? 0) + Number(fila.galones);
        if (fila.principal !== false && fila.total_cobrable != null) {
            grupo.generado = (grupo.generado ?? 0) + Math.round(Number(fila.total_cobrable) * 100);
        }
        empresas.set(clave, grupo);
    }
    return [...empresas.values()]
        .map(({ empresa, facturas, idsViajes, galones, generado }) => ({
            empresa, facturas: [...facturas].sort(ordenFactura.compare), viajes: idsViajes.size, galones,
            generado: generado === null ? null : generado / 100
        }))
        .sort((a, b) => Number(!a.facturas.length) - Number(!b.facturas.length)
            || ordenFactura.compare(a.facturas[0] ?? '', b.facturas[0] ?? '')
            || a.empresa.localeCompare(b.empresa, 'es'));
}

export function resultadoOperaciones(ingresos, costos) {
    return (Math.round(Number(ingresos) * 100) - Math.round(Number(costos) * 100)) / 100;
}
export const columnasConceptos = [{ key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: salidaVisual }];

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
