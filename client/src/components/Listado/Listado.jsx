import { DataTable } from '../DataTable/DataTable.jsx';

// La presentación no conoce endpoints, permisos ni reglas del módulo.
export function Listado({ toolbar, pagination, totals, columns, data, rowKey, loading, error, emptyMessage, onRowClick, canOpenRow }) {
    return <>
        {toolbar}
        <DataTable totals={totals} columns={columns} data={data} rowKey={rowKey} loading={loading} error={error} emptyMessage={emptyMessage} onRowClick={onRowClick} canOpenRow={canOpenRow} />
        {!loading && !error && pagination}
    </>;
}
