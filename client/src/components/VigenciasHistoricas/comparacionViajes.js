import { dinero } from '../../domain/dinero.js';

const monto = valor => valor == null ? 'Sin vigencia' : dinero(Number(valor));

export const comparacionViajes = {
    pendiente: 'Viaje pendiente',
    guardados: 'Comparar viajes guardados',
    nota: 'Los viajes guardados conservan sus importes y la vigencia aplicada.',
    vacio: 'Los importes según la propuesta coinciden con los de los viajes guardados.',
    sinVigencias: 'Todavía no hay vigencias para esta configuración.',
    rowKey: 'id',
    columnas: [
        { key: 'id_viaje', label: 'Viaje' },
        { key: 'fecha', label: 'Fecha' },
        { key: 'guardado', label: 'Guardado', numeric: true, render: row => monto(row.guardado) },
        { key: 'propuesto', label: 'Según propuesta', numeric: true, render: row => monto(row.propuesto) }
    ]
};
