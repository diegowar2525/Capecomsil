import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';
import { ConfirmacionEliminar } from './ConfirmacionEliminar.jsx';
import { DataTable } from '../DataTable/DataTable.jsx';
import { CatalogoForm } from './CatalogoForm.jsx';
import { CatalogoDetalle } from './CatalogoDetalle.jsx';
import { CatalogoPanel } from './CatalogoPanel.jsx';

export function AccionCatalogoFormulario({
    action, definition, editable, embedded, form, formId, fields, displayFields,
    registro, catalogos, busy, fotoSelector, setChildBusy, id, DeleteIcon, footer, resultado, onSaved
}) {
    const ActionForm = action.Form;
    return (
        <form
            id={formId}
            onSubmit={form.submit}
            aria-busy={form.saving}
        >
            <CatalogoPanel enabled={editable || action.panel || (action.id !== 'delete' && !definition.renderActionForm)} title={editable ? 'Datos del registro' : action.label}>
                {action.id !== 'delete' && action.message && <NotasDetalle texto={action.message} />}
                {!definition.renderForm && fotoSelector}
                {action.id === 'delete' ? (
                    <ConfirmacionEliminar registro={registro} id={id} Icon={DeleteIcon} label={action.confirmLabel} message={action.confirmLabel ? action.message : undefined} />
                ) : !editable && ActionForm ? (
                    <ActionForm form={form} catalogos={catalogos} saving={busy}
                        fields={displayFields} onBusy={setChildBusy} />
                ) : !editable && definition.renderActionForm ? (
                    definition.renderActionForm({
                        form,
                        registro,
                        catalogos,
                        action,
                        saving: busy,
                        fields
                    })
                ) : definition.renderForm && editable ? (
                    definition.renderForm({
                        form,
                        registro,
                        catalogos,
                        action,
                        saving: busy,
                        fotoSelector,
                        onSaved,
                        onBusy: setChildBusy
                    })
                ) : (
                    <CatalogoForm
                        fields={
                            editable && definition.foto
                                ? displayFields.filter(
                                      (field) =>
                                          field.name !== 'imagen_url'
                                  )
                                : displayFields
                        }
                        values={form.values}
                        change={form.change}
                        saving={busy}
                        catalogos={catalogos}
                    />
                )}
                {embedded && <div className="form-actions">{footer}</div>}
                {action.query && resultado && (
                    <>
                        <CatalogoDetalle
                            columns={action.columns ?? []}
                            fields={[]}
                            registro={resultado}
                        />
                        {action.tables?.map((table) => (
                            <section key={table.name} className="catalogo-detalle-tabla">
                                <h3>{table.label}</h3>
                                <DataTable
                                    columns={table.columns}
                                    data={resultado[table.name] ?? []}
                                    rowKey={table.rowKey}
                                />
                            </section>
                        ))}
                    </>
                )}
            </CatalogoPanel>
        </form>
    );
}
