import { useEffect, useId, useRef, useState } from 'react';
import { AccionDetalle } from './AccionDetalle.jsx';
import { AccionesRelacionadas } from './AccionesRelacionadas.jsx';
import { FotoSelector } from '../FotoSelector/FotoSelector.jsx';
import { guardarConFoto } from '../../services/guardar-con-foto.js';
import { Modal } from '../Modal/Modal.jsx';
import { DataTable } from '../DataTable/DataTable.jsx';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';
import { useForm } from '../../hooks/useForm.js';
import { valoresIniciales, prepararCampos } from '../../domain/catalogo.js';
import { CatalogoForm } from './CatalogoForm.jsx';
import { CatalogoDetalle } from './CatalogoDetalle.jsx';
import { CatalogoPanel } from './CatalogoPanel.jsx';

export function AccionCatalogo({
    definition,
    id,
    action,
    registro,
    catalogos,
    extra,
    guardar,
    eliminar,
    ejecutar,
    actualizarRegistro,
    onClose,
    onSaved,
    embedded = false,
    onBusy
}) {
    const { permisos } = useAuth();
    const formId = useId();
    const [resultado, setResultado] = useState(null);
    const [childBusy, setChildBusy] = useState(false);
    const [foto, setFoto] = useState({ archivo: null, quitar: false });
    const savedId = useRef(id);
    const editable = action.id === 'create' || action.id === 'edit';
    const source = definition.initial
        ? definition.initial(registro ?? {})
        : (registro ?? {});
    const fields = action.fields ?? (editable ? definition.fields : []);
    const form = useForm({
        initialValues: valoresIniciales(fields, source),
        prepare: (values) =>
            editable
                ? definition.prepare(values, catalogos, registro, action)
                : definition.prepareAction
                  ? definition.prepareAction(action, values, registro)
                  : prepararCampos(fields, values),
        onSubmit: (values) => {
            if (action.query) setResultado(null);
            if (editable && definition.foto)
                return guardarConFoto({
                    id: savedId.current,
                    data: values,
                    foto,
                    api: definition.foto,
                    rowKey: definition.rowKey,
                    guardar,
                    actualizarRegistro,
                    recordarRegistro: (value) => {
                        savedId.current = value;
                    }
                });
            return action.id === 'delete'
                ? eliminar(id, registro)
                : editable
                  ? guardar(id, values)
                  : ejecutar(action.id, id, values);
        },
        onSuccess: (data) =>
            action.query ? setResultado(data) : onSaved(action.id)
    });
    const directAction = useRef(null);
    const directForm = useForm({
        initialValues: {},
        onSubmit: () => {
            const item = directAction.current;
            const values = definition.prepareAction
                ? definition.prepareAction(item, {}, registro)
                : {};
            return ejecutar(item.id, id, values);
        },
        onSuccess: () => onSaved(directAction.current.id)
    });
    const busy = form.saving || directForm.saving || childBusy;
    useEffect(() => {
        onBusy?.(busy);
    }, [busy, onBusy]);
    const displayFields =
        editable && definition.formFields
            ? definition.formFields(form.values, catalogos, registro)
            : fields;
    const close = () => {
        if (!childBusy)
            directForm.closeWhenIdle(() => form.closeWhenIdle(onClose));
    };
    const fotoSelector =
        editable && definition.foto ? (
            <FotoSelector
                actual={form.values.imagen_url}
                value={foto}
                onChange={(value) => {
                    setFoto(value);
                    form.clearError();
                }}
                disabled={busy}
                variant={definition.fotoVariant}
            />
        ) : null;
    const footer = (
        <>
            {!embedded && (
                <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={close}
                >
                    Cerrar
                </button>
            )}
            {(!action.readOnly || action.query) && (
                <button
                    type="submit"
                    form={formId}
                    className="btn btn-primary"
                    disabled={busy}
                >
                    {form.saving
                        ? 'Procesando…'
                        : action.query
                          ? 'Consultar'
                          : action.id === 'delete'
                            ? 'Eliminar registro'
                            : action.id === 'annul'
                              ? 'Anular registro'
                              : !editable
                                ? action.label
                                : 'Guardar cambios'}
                </button>
            )}
        </>
    );
    const content = (
        <>
            {form.error && <p role="alert">{form.error}</p>}
            {directForm.error && <p role="alert">{directForm.error}</p>}
            {action.message && <p>{action.message}</p>}
            {definition.renderActionSummary?.({ action, registro: source })}
            {editable && definition.formMessage && (
                <p>{definition.formMessage}</p>
            )}
            {action.readOnly && !action.query ? (
                <AccionDetalle
                    action={action}
                    definition={definition}
                    source={source}
                    registro={registro}
                    catalogos={catalogos}
                    extra={extra}
                />
            ) : editable && definition.Form ? (
                <definition.Form
                    id={formId}
                    registro={registro}
                    catalogos={catalogos}
                    guardar={guardar}
                    onSaved={onSaved}
                    onBusy={setChildBusy}
                    action={action}
                />
            ) : (
                <form
                    id={formId}
                    onSubmit={form.submit}
                    aria-busy={form.saving}
                >
                    <CatalogoPanel enabled={editable}>
                        {!definition.renderForm && fotoSelector}
                        {action.id === 'delete' ? (
                            <p>
                                ¿Eliminar{' '}
                                <strong>
                                    {registro?.nombre ?? registro?.placa ?? id}
                                </strong>
                                ? Esta operación no se puede deshacer.
                            </p>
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
                    </CatalogoPanel>
                    {action.query && resultado && (
                        <>
                            <CatalogoDetalle
                                columns={action.columns ?? []}
                                fields={[]}
                                registro={resultado}
                            />
                            {action.tables?.map((table) => (
                                <section key={table.name}>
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
                </form>
            )}
            <AccionesRelacionadas
                {...{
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
                    setChildBusy
                }}
            />
        </>
    );
    return embedded ? (
        <>
            {content}
            <div className="record-actions">{footer}</div>
        </>
    ) : (
        <Modal
            isOpen
            title={action.label}
            onClose={close}
            footer={footer}
            className={definition.modalClassName}
        >
            {content}
        </Modal>
    );
}
