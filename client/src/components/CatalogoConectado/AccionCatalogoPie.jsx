export function AccionCatalogoPie({
    action, embedded, busy, close, nestedFormOpen, formId, disponible, DeleteIcon, saving, editable
}) {
    return (
        <>
            {!embedded && (
                <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={close}
                >
                    {action.id === 'delete' ? 'Cancelar' : 'Cerrar'}
                </button>
            )}
            {!nestedFormOpen && (!action.readOnly || action.query) && (
                <button
                    type="submit"
                    form={formId}
                    className={action.id === 'delete' ? 'btn btn-danger' : 'btn btn-primary'}
                    disabled={busy || !disponible}
                >
                    {action.id === 'delete' && <DeleteIcon size={18} aria-hidden="true" />}
                    {saving
                        ? 'Procesando…'
                        : action.submitLabel ?? (action.query
                          ? 'Consultar'
                          : action.id === 'delete'
                            ? action.label
                            : action.id === 'annul'
                              ? 'Anular registro'
                              : !editable
                                ? action.label
                                : 'Guardar cambios')}
                </button>
            )}
        </>
    );
}
