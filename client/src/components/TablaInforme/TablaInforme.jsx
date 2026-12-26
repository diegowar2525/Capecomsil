import { mostrarValorTemporal } from '../../domain/fechas.js';

export function TablaInforme({ columns, groups, rows, rowKey, totals, totalLabel = 'Total',
    fillHeight = false, className = '', empty = 'No hay registros para este período.' }) {
    const classes = ['informe-tabla-scroll', fillHeight && 'informe-tabla-rellena', className].filter(Boolean).join(' ');
    return <div className={classes}><table className="informe-tabla">
        {groups?.map(({ label, span, tone }) => <colgroup key={label} span={span} data-tono={tone} />)}
        <thead>{groups && <tr className="informe-grupos">{groups.map(({ label, span, tone }) =>
            <th key={label} colSpan={span} scope="colgroup" data-tono={tone}>{label}</th>)}</tr>}<tr>{columns.map(column => <th key={column.key} scope="col" className={column.numeric ? 'importe' : ''}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map((row, index) => <tr key={row[rowKey] ?? row.id_factura ?? row.id_gasolinera ?? `fila-${index}`}>
            {columns.map(column => {
                const colSpan = column.colSpan?.(row);
                if (colSpan === 0) return null;
                return <td key={column.key} colSpan={colSpan} className={column.numeric ? 'importe' : ''}>
                    {column.format ? column.format(row[column.key], row) : mostrarValorTemporal(column, row[column.key])}
                </td>;
            })}
        </tr>) : <tr><td colSpan={columns.length}>{empty}</td></tr>}
            {fillHeight && <tr className="informe-tabla-espacio" aria-hidden="true"><td colSpan={columns.length} /></tr>}
        </tbody>
        {totals && <tfoot className="reporte-totales"><tr>{columns.map((column, index) => <td key={column.key} className={column.numeric ? 'importe' : ''}>
            {column.totalLabel ?? (index === 0 ? totalLabel : totals[column.key] != null ? (column.format ? column.format(totals[column.key], totals) : totals[column.key]) : '—')}
        </td>)}</tr></tfoot>}
    </table></div>;
}
