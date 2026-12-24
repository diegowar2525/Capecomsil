import { AccionCatalogoPie } from './AccionCatalogoPie.jsx';
import { AccionCatalogoFormulario } from './AccionCatalogoFormulario.jsx';
import { BotonAccionRegistro } from '../RowActions/BotonAccionRegistro.jsx';
import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';
import { Trash2 } from 'lucide-react';
import { actionIcons } from '../RowActions/actionIcons.js';
import { useEffect, useId, useRef, useState } from 'react';
import { accionesDeFila, accionDisponible } from '../../domain/acciones.js';
import { AccionDetalle } from './AccionDetalle.jsx';
import { AccionesRelacionadas } from './AccionesRelacionadas.jsx';
import { FotoSelector } from '../FotoSelector/FotoSelector.jsx';
import { guardarConFoto } from '../../services/guardar-con-foto.js';
import { Modal } from '../Modal/Modal.jsx';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';
import { useForm } from '../../hooks/useForm.js';
import { valoresIniciales, prepararCampos } from '../../domain/catalogo.js';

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
    onRefresh,
    embedded = false,
    onBusy,
    onAction,
    onBack,
    backLabel
}) {
    const { permisos } = useAuth();
    const formId = useId();
    const [resultado, setResultado] = useState(null);
    const [childBusy, setChildBusy] = useState(false);
    const [nestedFormOpen, setNestedFormOpen] = useState(false);
    const [foto, setFoto] = useState({ archivo: null, quitar: false });
    const savedId = useRef(id);
    const conVigencias = definition.vigencias || action.vigencias;
    const DeleteIcon = actionIcons[action.icon] ?? Trash2;
    const disponible = !conVigencias || accionDisponible(action, registro, permisos);
    const editable = action.id === 'create' || action.id === 'edit';
    const source = action.initial
        ? action.initial(registro ?? {})
        : definition.initial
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
            if (conVigencias && !accionDisponible(action, registro, permisos)) {
                throw new Error('Esta configuración ya no está disponible para la operación. Actualiza la lista.');
            }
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
            action.query ? setResultado(data) : onSaved(action.id, data)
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
        onSuccess: (data) => onSaved(directAction.current.id, data)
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
    const detailActions = action.id === 'detail' && onAction
        ? (definition.detailActions?.(registro, permisos) ??
            accionesDeFila(definition.actions ?? [], registro, permisos, { dentroDelDetalle: true }))
            .filter(item => item.id !== 'detail')
        : [];
    const headerActions = detailActions.length > 0 ? (
        <div className="catalogo-detalle__acciones" role="group" aria-label="Acciones del registro">
            {detailActions.map(item => (
                <BotonAccionRegistro
                    key={item.id}
                    action={item}
                    iconSize={20}
                    disabled={busy}
                    onClick={() => onAction(item, id, registro)}
                />
            ))}
        </div>
    ) : null;
    const footer = <AccionCatalogoPie
        {...{ action, embedded, busy, close, nestedFormOpen, formId, disponible, DeleteIcon, editable }}
        saving={form.saving}
    />;
    const content = (
        <>
            {form.error && <p role="alert">{form.error}</p>}
            {conVigencias && (!disponible || form.failure?.status === 409) && (
                <div role="status">
                    <p>La vigencia o sus referencias pueden haber cambiado. Actualiza la lista para consultar el estado actual.</p>
                    <button type="button" className="btn btn-outline" disabled={busy} onClick={onRefresh}>Actualizar lista</button>
                </div>
            )}
            {directForm.error && <p role="alert">{directForm.error}</p>}
            {action.readOnly && !action.query && action.message && <NotasDetalle texto={action.message} />}
            {definition.renderActionSummary?.({ action, registro: source })}
            {editable && definition.formMessage && (
                <NotasDetalle texto={definition.formMessage} />
            )}
            {action.readOnly && !action.query ? (
                <AccionDetalle
                    action={action}
                    definition={definition}
                    source={source}
                    registro={registro}
                    catalogos={catalogos}
                    extra={extra}
                    onBusy={setChildBusy}
                    headerActions={headerActions}
                    onSaved={onSaved}
                />
            ) : editable && definition.Form ? (
                <definition.Form
                    id={formId}
                    registro={registro}
                    catalogos={catalogos}
                    guardar={guardar}
                    onSaved={onSaved}
                    onBusy={setChildBusy}
                    onNestedFormChange={setNestedFormOpen}
                    action={action}
                />
            ) : (
                <AccionCatalogoFormulario {...{
                    action, definition, editable, embedded, form, formId, fields, displayFields,
                    registro, catalogos, busy, fotoSelector, setChildBusy, id, DeleteIcon, footer, resultado
                }} />
            )}
            {action.id === 'edit' && definition.renderEditFooter?.({
                registro,
                saving: busy,
                onBusy: setChildBusy,
                onSaved
            })}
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
                    onRefresh,
                    setChildBusy
                }}
            />
        </>
    );
    return embedded ? (
        <>
            {content}
        </>
    ) : (
        <Modal
            isOpen
            title={action.id === 'delete' ? (action.confirmTitle ?? '¿Eliminar este registro?') : action.label}
            onClose={close}
            onBack={onBack ? () => {
                if (!busy) directForm.closeWhenIdle(() => form.closeWhenIdle(onBack));
            } : undefined}
            backLabel={backLabel}
            backDisabled={busy}
            footer={footer}
            className={['modal-catalogo', action.id === 'delete' ? 'modal-eliminar' : definition.modalClassName].filter(Boolean).join(' ')}
        >
            {content}
        </Modal>
    );
}
