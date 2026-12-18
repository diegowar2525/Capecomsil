import { dinero } from '../../domain/dinero.js';
export const columns = [
    {
        "key": "numero_factura",
        "label": "N.º factura",
        table: true
    },
    {
        "key": "nombre_empresa",
        "label": "Empresa",
        table: true
    },
    {
        "key": "valor_neto",
        "label": "Total a cobrar",
        table: true,
        numeric: true,
        render: row => row.valor_neto == null ? '—' : dinero(Number(row.valor_neto))
    },
    {
        "key": "total_cobrado",
        "label": "Cobrado",
        table: true,
        numeric: true,
        render: row => row.total_cobrado == null ? '—' : dinero(Number(row.total_cobrado))
    },
    {
        "key": "saldo",
        "label": "Pendiente",
        table: true,
        numeric: true,
        render: row => row.saldo == null ? '—' : dinero(Number(row.saldo))
    },
    {
        "key": "estado_cobro",
        "label": "Cobranza",
        table: true,
        render: row => row.estado_cobro === 'LIQUIDADA_POR_AJUSTE' ? 'Liquidada por ajuste' : row.estado_cobro
    },
    { key: 'importe_ajuste_cierre', label: 'Ajuste de cierre', table: false,
        render: row => Number(row.importe_ajuste_cierre) > 0 ? dinero(row.importe_ajuste_cierre) : '—' },
    { key: 'motivo_ajuste_cierre', label: 'Motivo del ajuste', table: false },
    {
        "key": "fecha_emision",
        "label": "Emisión",
        table: true
    },
    {
        "key": "fecha_vencimiento",
        "label": "Vencimiento",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_factura",
        "label": "ID",
        table: false
    },
    {
        "key": "liquidaciones_resumen",
        "label": "Liquidaciones",
        table: false
    }
];
