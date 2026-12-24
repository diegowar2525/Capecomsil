import { CatalogoDetalle } from './CatalogoDetalle.jsx';
import { DataTable } from '../DataTable/DataTable.jsx';
export function AccionDetalle({
    action,
    definition,
    source,
    registro,
    catalogos,
    extra,
    headerActions,
    onSaved,
    onBusy
}) {
    return (
        <>
            {action.id === 'detail' &&
                definition.renderDetailHeader?.({ registro: source })}
            {definition.renderReadOnly?.({ action, registro: source })}
            {action.id === 'detail' && (
                <CatalogoDetalle
                    columns={definition.detailColumns ?? definition.columns}
                    fields={
                        typeof definition.detailFields === 'function'
                            ? definition.detailFields(source)
                            : (definition.detailFields ?? definition.fields)
                    }
                    registro={source}
                    rowKey={definition.rowKey}
                    headerActions={headerActions}
                    showHeader
                    catalogos={catalogos}
                />
            )}
            {action.id === 'detail' &&
                definition.renderDetailFooter?.({ registro: source, onSaved, onBusy })}
            {action.tables?.map((table) => (
                <section key={table.name} className="catalogo-detalle-tabla">
                    {table.Component ? <table.Component onSaved={onSaved} onBusy={onBusy} rows={extra?.[table.name] ?? registro?.[table.name] ?? []} /> : <>
                    <h3>{table.label}</h3>
                    <DataTable
                        columns={table.columns}
                        totals={table.totals?.(source)}
                        data={
                            table.transform
                                ? table.transform(
                                      extra?.[table.name] ??
                                          registro?.[table.name] ??
                                          [],
                                      source
                                  )
                                : (extra?.[table.name] ??
                                  registro?.[table.name] ??
                                  [])
                        }
                        rowKey={table.rowKey}
                    />
                    </>}
                </section>
            ))}
        </>
    );
}
