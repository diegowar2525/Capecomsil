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
export function accionesCosto(row, permisos) {
    const pendiente = row.situacion === 'PENDIENTE_RESOLVER';
    const automatico = ['AUTOMATICO', 'CALCULADO'].includes(row.situacion);
    const puedeEditar = row.factura
        ? permisos.includes('compras.consultar')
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
                : 'Corregir resolución',
            icon: 'pencil',
            disabled: automatico || pendiente || !puedeEditar
        }
    ];
}
