const fechaCampo = {
    name: 'fecha',
    label: 'Fecha de emisión',
    type: 'date',
    required: true
};

export function camposResolucionCosto(rows, proveedores, puedePagar, puedeConsultarFacturas) {
    const fields = [
        {
            name: 'resolucion',
            label: 'Resolución',
            type: 'select',
            required: true,
            defaultValue: 'RECIBO_MECHITA',
            options: [
                { value: 'RECIBO_MECHITA', label: 'Recibo de Mechita' },
                { value: 'FACTURA', label: 'Registrar factura' },
                ...(puedeConsultarFacturas ? [{ value: 'FACTURA_EXISTENTE', label: 'Vincular a factura existente' }] : []),
                { value: 'SIN_COSTO', label: 'Sin costo' }
            ]
        },
        { name: 'numero_recibo', label: 'N.º de recibo de Mechita', type: 'text', required: true, maxLength: 100 },
        { name: 'fecha_recibo', label: 'Fecha del recibo', type: 'date', required: true, defaultValue: rows[0]?.fecha },
        ...rows.map((r, i) => ({
            name: 'importe_' + i,
            label: rows.length === 1
                ? 'Importe real (IVA incluido)'
                : `Costo ${i + 1} · Importe real (IVA incluido)`,
            type: 'number',
            required: true,
            min: 0.01,
            step: 0.01,
            defaultValue: String(r.estimado ?? '')
        })),
        { name: 'id_factura_proveedor', label: 'Factura de proveedor', type: 'select', searchable: true, required: true },
        {
            name: 'id_proveedor',
            label: 'Proveedor',
            type: 'select',
            required: true,
            options: proveedores.map((p) => ({
                value: p.id_proveedor,
                label: p.nombre
            }))
        },
        { name: 'numero_factura', label: 'N.º factura', required: true },
        fechaCampo,
        { name: 'fecha_vencimiento', label: 'Vencimiento', type: 'date', unMesDespuesDe: 'fecha' },
        {
            name: 'pagado',
            label: 'Pagado',
            type: 'checkbox',
            defaultChecked: puedePagar,
            disabled: !puedePagar
        },
        {
            name: 'fecha_pago',
            label: 'Fecha del pago (vacío: fecha de emisión)',
            type: 'date'
        },
        {
            name: 'forma_pago',
            label: 'Forma de pago',
            type: 'select',
            required: true,
            defaultValue: 'EFECTIVO',
            options: ['EFECTIVO', 'TRANSFERENCIA', 'CHEQUE', 'OTRO'].map(
                (value) => ({ value, label: value })
            )
        },
        {
            name: 'comprobante_pago',
            label: 'Comprobante del pago',
            required: true
        },
        { name: 'numero_cheque', label: 'Número de cheque', required: true },
        {
            name: 'motivo',
            label: 'Motivo',
            type: 'textarea',
            required: true,
            maxLength: 500
        }
    ];
    const visibles = (values) =>
        fields.filter((f) => {
            if (f.name === 'resolucion') return true;
            if (values.resolucion === 'RECIBO_MECHITA') return f.name.endsWith('_recibo') || f.name.startsWith('importe_');
            if (f.name.endsWith('_recibo')) return false;
            if (values.resolucion === 'SIN_COSTO') return f.name === 'motivo';
            if (values.resolucion === 'FACTURA_EXISTENTE')
                return f.name === 'id_factura_proveedor' || f.name.startsWith('importe_');
            if (f.name === 'id_factura_proveedor') return false;
            if (f.name === 'motivo') return false;
            if (
                ['fecha_pago', 'forma_pago', 'comprobante_pago', 'numero_cheque'].includes(f.name) &&
                !values.pagado
            )
                return false;
            if (f.name === 'comprobante_pago')
                return values.forma_pago === 'TRANSFERENCIA';
            if (f.name === 'numero_cheque')
                return values.forma_pago === 'CHEQUE';
            return true;
        });
    return { fields, visibles };
}
