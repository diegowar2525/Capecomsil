import { useState } from 'react';
import { ChevronDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { CatalogoModal } from './CatalogoModal.jsx';
import { accionDisponible } from '../../domain/acciones.js';
export function AccionesRelacionadas({
    embedded,
    definition,
    action,
    registro,
    permisos,
    busy,
    directAction,
    directForm,
    formId,
    id,
    guardar,
    eliminar,
    ejecutar,
    onSaved,
    onRefresh,
    setChildBusy
}) {
    const [expanded, setExpanded] = useState(null);
    return (
        <>
            {!embedded && (
                <div className="record-actions">
                    {definition.actions
                        ?.filter(
                            (item) =>
                                item.direct &&
                                item.parent === action.id &&
                                accionDisponible(item, registro, permisos)
                        )
                        .map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className="btn btn-primary"
                                disabled={busy}
                                onClick={(event) => {
                                    if (busy || directAction.current) return;
                                    directAction.current = item;
                                    directForm.submit(event).finally(() => {
                                        directAction.current = null;
                                    });
                                }}
                            >
                                {item.direction === 'back' && (
                                    <ArrowLeft size={18} aria-hidden="true" />
                                )}
                                {directForm.saving ? 'Procesando…' : item.label}
                                {item.direction === 'forward' && (
                                    <ArrowRight size={18} aria-hidden="true" />
                                )}
                            </button>
                        ))}
                </div>
            )}
            {!embedded &&
                definition.actions
                    ?.filter(
                        (item) =>
                            !item.direct &&
                            item.parent === action.id &&
                            accionDisponible(item, registro, permisos)
                    )
                    .map((item) => (
                        <section
                            key={item.id}
                            className="catalogo-related-action"
                        >
                            <button
                                type="button"
                                className="btn btn-outline"
                                disabled={busy}
                                aria-expanded={expanded === item.id}
                                aria-controls={`${formId}-${item.id}`}
                                onClick={() =>
                                    setExpanded(
                                        expanded === item.id ? null : item.id
                                    )
                                }
                            >
                                <span>{item.label}</span>
                                <ChevronDown size={18} aria-hidden="true" />
                            </button>
                            <div id={`${formId}-${item.id}`}>
                                {expanded === item.id && (
                                    <CatalogoModal
                                        embedded
                                        definition={definition}
                                        id={id}
                                        action={item}
                                        guardar={guardar}
                                        eliminar={eliminar}
                                        ejecutar={ejecutar}
                                        onSaved={onSaved}
                                        onRefresh={onRefresh}
                                        onBusy={setChildBusy}
                                    />
                                )}
                            </div>
                        </section>
                    ))}
        </>
    );
}
