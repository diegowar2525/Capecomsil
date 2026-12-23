import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
import { mostrarValorTemporal } from '../../domain/fechas.js';

import { Check, X } from 'lucide-react';
import { FotoMiniatura } from '../FotoMiniatura/FotoMiniatura.jsx';


export function DataTable({
    totals,
    columns = [],
    data = [],
    rowKey = 'id',
    onRowClick,
    canOpenRow = () => true,
    maxInfoColumns = 6,
    loading = false,
    error = null,
    emptyMessage = 'No hay registros disponibles'
}) {
    const listadoColumns = columns.filter(col => col.table !== false);
    const actionColumn = listadoColumns.find(
        (col) => col.key === 'actions'
    );

    const statusColumn = listadoColumns.find(
        (col) => col.key === 'estado'
    );

    const infoColumns = listadoColumns.filter(
        (col) => col.key !== 'actions' && col.key !== 'estado'
    );

    // Los listados resumen datos; las tablas de consulta sin acciones conservan sus columnas.
    const explicit = columns.some(col => typeof col.table === 'boolean');
    const limit = actionColumn && !explicit ? maxInfoColumns : infoColumns.length;
    const visibleColumns = [
        ...infoColumns.slice(0, limit),
        ...(statusColumn ? [statusColumn] : []),
        ...(actionColumn ? [actionColumn] : [])
    ];

    const getColumnClass = (key) => {
        if (columns.find(col => col.key === key)?.numeric) return 'table-cell-numeric';
        return [
            'id',
            rowKey,
            'estado',
            'actions'
        ].includes(key)
            ? 'table-cell-center'
            : '';
    };


    const renderCell = (col, row) => {
        if (col.render) return col.render(row);

        const value = row[col.key];
        if (col.type === 'image') return <FotoMiniatura url={value} nombre={row[col.labelKey]} rostro={col.rostro} />;

        // Mostrar iconos para el campo Estado
        if (col.key === 'estado' && typeof value === 'boolean') {
            return (
                <span
                    className={`table-status ${value ? 'is-active' : 'is-inactive'}`}
                    title={value ? 'Activo' : 'Inactivo'}
                    role="img"
                    aria-label={value ? 'Activo' : 'Inactivo'}
                >
                    {value
                        ? <Check size={20} strokeWidth={2.5} aria-hidden="true" />
                        : <X size={20} strokeWidth={2.5} aria-hidden="true" />
                    }
                </span>
            );
        }

        // Otros campos booleanos
        if (typeof value === 'boolean') {
            return value ? 'Sí' : 'No';
        }

        return mostrarValorTemporal(col, value);
    };


    return (
        <div className="table-wrapper" role="region" aria-label="Tabla de datos, desplazamiento horizontal" tabIndex={0}>
            <table className="data-table">
                <thead>
                    <tr>
                        {visibleColumns.map((col) => (
                            <th
                                key={col.key}
                                className={getColumnClass(col.key)}
                            >
                                {col.label}
                            </th>
                        ))}
                    </tr>
                </thead>

                <tbody>
                    {loading || error || data.length === 0 ? (
                        <tr>
                            <td
                                colSpan={visibleColumns.length || 1}
                                className="table-empty-state"
                            >
                                {loading ? <IndicadorCarga /> : (
                                    <span role={error ? 'alert' : 'status'}>{error || emptyMessage}</span>
                                )}
                            </td>
                        </tr>
                    ) : (
                        data.map((row, idx) => (
                            <tr
                                className={onRowClick && canOpenRow(row) ? 'data-row-clickable' : undefined}
                                tabIndex={onRowClick && canOpenRow(row) ? 0 : undefined}
                                aria-label={onRowClick && canOpenRow(row) ? 'Ver detalle del registro' : undefined}
                                onClick={event => {
                                    if (!onRowClick || !canOpenRow(row) || event.target.closest('button,a,input,select,textarea,label,[data-row-action]')) return;
                                    if (window.getSelection()?.toString()) return;
                                    onRowClick(row);
                                }}
                                onKeyDown={event => {
                                    if (event.target !== event.currentTarget || !onRowClick || !canOpenRow(row)) return;
                                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onRowClick(row); }
                                }}
                                key={
                                    (typeof rowKey === 'function'
                                        ? rowKey(row)
                                        : row[rowKey]) ?? idx
                                }
                            >
                                {visibleColumns.map((col, index) => {
                                    const content = renderCell(col, row);
                                    const showLabel = index === 0 && col.type !== 'image' && col.key !== 'actions' &&
                                        content != null && content !== '' && content !== '—';
                                    return <td key={col.key} className={getColumnClass(col.key)}>
                                        {showLabel ? <span className="data-table-row-label">{content}</span> : content}
                                    </td>;
                                })}
                            </tr>
                        ))
                    )}
                </tbody>
                {totals && !loading && !error && <tfoot className="reporte-totales"><tr>{visibleColumns.map((column, index) =>
                    <td key={column.key}>{index === 0 ? 'Total' : totals[column.key] != null ? (column.render ? column.render(totals) : totals[column.key]) : '—'}</td>
                )}</tr></tfoot>}
            </table>
        </div>
    );
}
