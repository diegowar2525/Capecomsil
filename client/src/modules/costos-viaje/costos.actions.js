export const detailAction = {
    id: 'detail',
    label: 'Detalle del costo',
    readOnly: true
};
export const reopenAction = {
    id: 'reabrir',
    label: 'Reabrir costo',
    fields: [
        {
            name: 'motivo',
            label: 'Motivo de la corrección',
            type: 'textarea',
            required: true,
            maxLength: 500
        }
    ]
};
export const correctReceiptAction = {
    id: 'corregir',
    label: 'Corregir importe del recibo',
    message: 'Se conservará el recibo de Mechita. El importe anterior quedará en el historial y se registrará una nueva resolución.',
    initial: r => ({ importe_real: r.costoOriginal?.importe_real ?? '', motivo: '' }),
    fields: [
        {
            name: 'importe_real',
            label: 'Importe real corregido',
            type: 'number',
            required: true,
            min: 0.01,
            step: 0.01
        },
        {
            name: 'motivo',
            label: 'Motivo de la corrección',
            type: 'textarea',
            required: true,
            maxLength: 500
        }
    ]
};
export function accionesCosto(row, permisos) {
    const pendiente = row.situacion === 'PENDIENTE_RESOLVER';
    const automatico = ['AUTOMATICO', 'CALCULADO'].includes(row.situacion);
    const puedeEditar = row.factura
        ? permisos.includes('compras.consultar')
        : row.situacion === 'RECIBO_MECHITA' && row.id_resolucion && row.id_recibo_mechita
          ? permisos.includes('gastos.crear')
        : row.situacion === 'SIN_COSTO' &&
          row.id_resolucion &&
          permisos.includes('gastos.crear');
    return [
        {
            id: pendiente ? 'resolver' : 'resuelto',
            icon: pendiente ? 'resolve' : 'resolved',
            label: pendiente ? 'Resolver' : 'Resuelto',
            disabled:
                !pendiente ||
                !permisos.includes('gastos.crear') ||
                !permisos.includes('compras.crear')
        },
        {
            id: 'edit',
            label: row.factura
                ? 'Corregir desde la factura'
                : row.situacion === 'RECIBO_MECHITA'
                    ? 'Corregir importe del recibo'
                    : 'Reabrir resolución',
            icon: 'pencil',
            disabled: automatico || pendiente || !puedeEditar
        }
    ];
}
