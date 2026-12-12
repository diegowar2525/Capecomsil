import { useId, useState } from 'react';
import { Pencil, Plus, Power, PowerOff, Save, Settings2, Trash2 } from 'lucide-react';
import { SelectField } from '../FormField/SelectField.jsx';
import { ConfirmacionEliminar } from '../CatalogoConectado/ConfirmacionEliminar.jsx';

const normal = text => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function Selector({ label, rows, value, onSelect, onCreate, onUpdate, onDelete, disabled, required, permisos, parentReady = true, parentLabel = 'una marca' }) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [action, setAction] = useState('');
    const [nombre, setNombre] = useState('');
    const current = rows.find(row => String(row.value) === String(value));
    const crear = permisos.includes('catalogos.crear');
    const editar = permisos.includes('catalogos.editar');
    const eliminar = permisos.includes('catalogos.eliminar');
    const tipo = label.toLowerCase();
    const options = rows.filter(row => row.registro.estado || String(row.value) === String(value))
        .map(row => ({ value: row.value, label: row.registro.estado ? row.label : row.label + ' (inactivo)' }));
    const duplicate = action === 'crear' && rows.find(row => normal(row.label) === normal(nombre));
    const bloqueado = disabled || !parentReady;
    const puedeCrear = !bloqueado && crear;
    const puedeEditar = !bloqueado && editar && Boolean(current);
    const puedeEliminar = !bloqueado && eliminar && Boolean(current);
    const estadoActivo = !current || current.registro.estado;

    const seleccionar = value => {
        onSelect(value);
        setAction('');
    };
    const iniciar = next => {
        setNombre(next === 'editar' ? current.label : '');
        setAction(next);
    };
    const guardar = async () => {
        const name = nombre.trim();
        const ok = action === 'crear' ? await onCreate(name) : await onUpdate(current, { nombre: name });
        if (ok) setAction('');
    };
    return <fieldset className="marca-modelo__selector">
        <legend>{label}{required ? '' : ' (opcional)'}</legend>
        <div className="marca-modelo__selection">
            <SelectField id={`${id}-select`} label={label} searchable emptyLabel="Seleccionar…" options={options}
                value={value ?? ''} required={required} disabled={disabled || !parentReady}
                onChange={event => seleccionar(event.target.value)} />
            <button type="button" className="record-action-btn" title={`Más opciones de ${tipo}`}
                aria-label={`Más opciones de ${tipo}`} aria-expanded={open}
                aria-controls={open ? `${id}-acciones` : undefined}
                onClick={() => { setOpen(!open); setAction(''); }}><Settings2 size={18} aria-hidden="true" /></button>
        </div>
        {!parentReady && <small>Selecciona primero {parentLabel}.</small>}
        {open && <div className="marca-modelo__admin" id={`${id}-acciones`}>
            <div className="record-actions marca-modelo__acciones">
                <button type="button" className="btn btn-outline" disabled={!puedeCrear} onClick={() => iniciar('crear')}>
                    <Plus size={16} aria-hidden="true" />Crear
                </button>
                <button type="button" className="record-action-btn record-action-edit" title={`Editar ${tipo}`} disabled={!puedeEditar}
                    aria-label={`Editar ${tipo}`} onClick={() => iniciar('editar')}><Pencil size={18} aria-hidden="true" /></button>
                <button type="button" className="record-action-btn" title={estadoActivo ? 'Desactivar' : 'Reactivar'} disabled={!puedeEditar}
                    aria-label={estadoActivo ? 'Desactivar' : 'Reactivar'}
                    onClick={() => onUpdate(current, { estado: !estadoActivo })}>
                    {estadoActivo ? <PowerOff size={18} aria-hidden="true" /> : <Power size={18} aria-hidden="true" />}
                </button>
                <button type="button" className="record-action-btn record-action-delete" title={`Eliminar ${tipo}`} disabled={!puedeEliminar}
                    aria-label={`Eliminar ${tipo}`} onClick={() => iniciar('eliminar')}><Trash2 size={18} aria-hidden="true" /></button>
            </div>
            {((action === 'crear' && puedeCrear) || (action === 'editar' && puedeEditar)) && <>
                <label htmlFor={`${id}-nombre`}>{action === 'crear' ? 'Nuevo nombre de ' : 'Nombre de '}{tipo}</label>
                <input id={`${id}-nombre`} className="form-control" value={nombre} maxLength={100}
                    onChange={event => setNombre(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
                {duplicate && <small>{duplicate.registro.estado ? 'Ese nombre ya existe.' : 'Ese nombre ya existe y está inactivo.'}</small>}
                <div className="record-actions marca-modelo__acciones">
                    <button type="button" className="btn btn-outline" onClick={() => setAction('')}>Cancelar</button>
                    {duplicate && !duplicate.registro.estado ? (
                        <button type="button" className="btn btn-outline" onClick={() => seleccionar(duplicate.value)}>Seleccionar registro inactivo</button>
                    ) : (
                        <button type="button" className="btn btn-outline" disabled={!nombre.trim() || Boolean(duplicate)} onClick={guardar}>
                            <Save size={16} aria-hidden="true" />{action === 'crear' ? `Crear ${tipo}` : 'Guardar nombre'}
                        </button>
                    )}
                </div>
            </>}
            {action === 'eliminar' && puedeEliminar && <>
                <ConfirmacionEliminar registro={current.registro} id={current.value} />
                <div className="record-actions marca-modelo__acciones">
                    <button type="button" className="btn btn-outline" onClick={() => setAction('')}>Cancelar</button>
                    <button type="button" className="btn btn-outline" onClick={async () => {
                        if (await onDelete(current)) { setOpen(false); setAction(''); }
                    }}><Trash2 size={16} aria-hidden="true" />Confirmar eliminación</button>
                </div>
            </>}
        </div>}
    </fieldset>;
}
