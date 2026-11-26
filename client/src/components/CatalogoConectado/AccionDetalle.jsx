import { CatalogoDetalle } from './CatalogoDetalle.jsx';
import { DataTable } from '../DataTable/DataTable.jsx';
export function AccionDetalle({
    action,
    definition,
    source,
    registro,
    catalogos,
    extra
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
                    catalogos={catalogos}
                />
            )}
            {action.id === 'detail' &&
                definition.renderDetailFooter?.({ registro: source })}
            {action.tables?.map((table) => (
                <section key={table.name} className="catalogo-detalle-tabla">
                    <h3>{table.label}</h3>
                    <DataTable
                        columns={table.columns}
                        data={
                            table.transform
                                ? table.transform(
                                      extra?.[table.name] ??
                                          registro?.[table.name] ??
                                          []
                                  )
                                : (extra?.[table.name] ??
                                  registro?.[table.name] ??
                                  [])
                        }
                        rowKey={table.rowKey}
                    />
                </section>
            ))}
        </>
    );
}
