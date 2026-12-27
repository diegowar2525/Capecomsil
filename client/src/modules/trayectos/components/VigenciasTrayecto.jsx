import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Route } from 'lucide-react';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { mostrarInstante } from '../../../domain/vigencias.js';
import { dineroPeaje } from '../domain/peajes.js';
import { vigenciasApi } from '../services/trayectos.api.js';
import { VistaPreviaVigencias } from './VistaPreviaVigencias.jsx';
import '../../../styles/modules/trayectos/vigencias.css';

const aInput = valor => valor?.replace(' ', 'T').slice(0, 23) ?? '';
const opciones = [
    { value: 'completar', label: 'Completar un hueco' },
    { value: 'dividir', label: 'Dividir vigencia' },
    { value: 'corregir', label: 'Corregir vigencia' }
];

function Editor({ ruta, concepto, puedeCrear, puedeEditar, pie, onBusy, onSaved }) {
    const formularioId = useId();
    const [datos, setDatos] = useState(null);
    const [errorCarga, setErrorCarga] = useState('');
    const [errorGuardado, setErrorGuardado] = useState('');
    const [form, setForm] = useState({ operacion: 'completar', id_vigencia: '', desde: '', hasta: '', importe: '', motivo: '' });
    const [resultado, setResultado] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const [intento, setIntento] = useState(0);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const abort = new AbortController();
        vigenciasApi.listar(ruta.id_trayecto, concepto, abort.signal).then(result => {
            setDatos(result);
        }).catch(e => { if (!abort.signal.aborted) setErrorCarga(e.message); });
        return () => abort.abort();
    }, [ruta.id_trayecto, concepto, intento]);

    const editar = puedeCrear && datos?.ruta.estado;
    const seleccionarVigencia = form.operacion !== 'completar';
    const vigenciaSeleccionada = datos?.vigencias.find(v => String(v.id) === form.id_vigencia);
    const { motivo, ...cambio } = form;
    const consulta = editar && cambio.desde && cambio.importe !== '' && (!seleccionarVigencia || cambio.id_vigencia)
        ? JSON.stringify({ ...cambio, concepto }) : '';
    const previa = consulta && resultado?.consulta === consulta ? resultado : null;
    const vista = previa?.vista;
    const puedeGuardar = Boolean(vista && motivo.trim() && !guardando);

    useEffect(() => {
        if (!consulta) return;
        const abort = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const vista = await vigenciasApi.previsualizar(ruta.id_trayecto, JSON.parse(consulta), abort.signal);
                if (!abort.signal.aborted) setResultado({ consulta, vista });
            } catch (e) {
                if (!abort.signal.aborted) setResultado({ consulta, error: e.message });
            }
        }, 320);
        return () => { clearTimeout(timer); abort.abort(); };
    }, [ruta.id_trayecto, consulta, revision]);

    function cambiar(campos) {
        const editados = Object.keys(campos).filter(campo => campos[campo] !== form[campo]);
        if (!editados.length) return;
        setForm(previo => ({ ...previo, ...campos }));
        setErrorGuardado('');
        if (editados.some(campo => campo !== 'motivo')) setResultado(null);
    }

    function seleccionar(id, operacion = form.operacion) {
        const fila = datos.vigencias.find(v => v.id === Number(id));
        cambiar({
            operacion, id_vigencia: id, desde: operacion === 'corregir' ? fila?.desde ?? '' : '',
            hasta: operacion === 'completar' ? '' : fila?.hasta ?? '', importe: fila?.importe ?? ''
        });
    }

    async function guardar(event) {
        event.preventDefault();
        if (!puedeGuardar) return;
        setGuardando(true);
        onBusy(true);
        setErrorGuardado('');
        try {
            onSaved(await vigenciasApi.guardar(ruta.id_trayecto, { ...form, concepto, version: vista.version }));
        } catch (e) {
            if (e.status === 409) {
                setResultado(null);
                setRevision(n => n + 1);
            }
            setErrorGuardado(e.message);
        } finally {
            onBusy(false);
            setGuardando(false);
        }
    }

    if (errorCarga) return <><p role="alert">{errorCarga}</p><button type="button" className="btn btn-outline"
        onClick={() => { setErrorCarga(''); setIntento(n => n + 1); }}>Reintentar</button></>;
    if (!datos) return <IndicadorCarga etiqueta="Cargando vigencias…" />;
    const cambia = event => cambiar({ [event.target.name]: event.target.value });
    const fechaConsulta = vista?.propuesta.desde ?? (form.desde || vigenciaSeleccionada?.desde || datos.ruta.ahora);
    return <>
        <h3 className="vigencias-trayecto-ruta"><Route size={19} aria-hidden="true" />{ruta.nombre}</h3>
        <div className="vigencias-trayecto-editor">
            {editar && <form id={formularioId} className="catalogo-form-panel" onSubmit={guardar}>
                <header className="catalogo-form-panel-header"><CalendarClock size={19} aria-hidden="true" /><h3>Editar vigencia histórica</h3></header>
                <fieldset className="catalogo-form-panel-body" aria-label="Datos de la vigencia histórica" disabled={guardando}>
                    <FormField name="operacion" label="Operación" type="select" searchable={false} value={form.operacion}
                        options={puedeEditar && datos.vigencias.length ? opciones : opciones.slice(0, 1)}
                        onChange={e => { if (e.target.value) seleccionar('', e.target.value); }} />
                    <FormField name="id_vigencia" label="Vigencia a editar" type="select" value={form.id_vigencia}
                        disabled={!seleccionarVigencia} required={seleccionarVigencia}
                        options={datos.vigencias.map(v => ({ value: String(v.id), label: `${mostrarInstante(v.desde)} · ${dineroPeaje(v.importe)}` }))}
                        onChange={e => seleccionar(e.target.value)} />
                    <FormField name="desde" label="Desde (Ecuador)" type="datetime-local" step="any" value={aInput(form.desde)} onChange={cambia} required />
                    <FormField name="hasta" label="Hasta (Ecuador, opcional)" type="datetime-local" step="any"
                        value={aInput(form.hasta)} onChange={cambia} disabled={form.operacion === 'dividir'} />
                    {form.operacion === 'completar' && <FormNotice>Si dejas el fin vacío, se usará el inicio de la siguiente vigencia, si existe.</FormNotice>}
                    <FormField name="importe" label="Importe en USD" type="money" step="0.01" min="0" value={form.importe} onChange={cambia} required />
                    <FormField name="motivo" label="Motivo de la corrección (obligatorio para guardar)" type="textarea" value={form.motivo} onChange={cambia} maxLength={500} rows={3} required />
                    {errorGuardado && <FormNotice variant="error">{errorGuardado}</FormNotice>}
                </fieldset>
            </form>}
            <VistaPreviaVigencias vigencias={vista?.antes ?? datos.vigencias} vista={vista}
                fecha={fechaConsulta}
                editable={editar} cargando={Boolean(consulta && !previa)} error={previa?.error} />
        </div>
        {editar && pie && createPortal(
            <div className="vigencias-trayecto-confirmacion">
                {vista && !motivo.trim() && <span>Escribe el motivo para guardar.</span>}
                <button type="submit" form={formularioId} className="btn btn-primary vigencias-trayecto-guardar" disabled={!puedeGuardar}>
                    {guardando ? 'Guardando…' : 'Guardar vigencia'}
                </button>
            </div>, pie
        )}
    </>;
}

export function VigenciasTrayecto({ registro, onClose, onSaved, onBack }) {
    const { usuario, permisos } = useAuth();
    const [sentido, setSentido] = useState('0');
    const [concepto, setConcepto] = useState('peaje');
    const [busy, setBusy] = useState(false);
    const [pie, setPie] = useState(null);
    const ruta = registro.sentidos[Number(sentido)];
    const admiteViatico = ruta.id_terminal_origen && ruta.id_gasolinera_destino;
    const puedeCrear = usuario?.rol === 'JEFE' && permisos.includes('configuraciones.crear');
    return <Modal isOpen className="modal-vigencias-trayecto" title="Vigencias del trayecto"
        onClose={() => { if (!busy) onClose(); }} onBack={onBack ? () => { if (!busy) onBack(); } : undefined} backDisabled={busy}
        backLabel="Volver al detalle" footer={puedeCrear && ruta.estado ? <div ref={setPie} /> : null}>
        <div className="vigencias-trayecto-ambito">
            <FormField name="sentido" label="Sentido" type="select" searchable={false} value={sentido} disabled={busy}
                options={registro.sentidos.map((_, i) => ({ value: String(i), label: i ? 'Vuelta' : 'Ida' }))}
                onChange={e => {
                    if (!e.target.value) return;
                    const nuevo = registro.sentidos[Number(e.target.value)];
                    setSentido(e.target.value);
                    if (!nuevo.id_terminal_origen || !nuevo.id_gasolinera_destino) setConcepto('peaje');
                }} />
            <FormField name="concepto" label="Concepto" type="select" searchable={false} value={concepto} disabled={busy}
                options={[{ value: 'peaje', label: 'Peaje' }, ...(admiteViatico ? [{ value: 'viatico', label: 'Viático por viaje' }] : [])]}
                onChange={e => { if (e.target.value) setConcepto(e.target.value); }} />
        </div>
        <Editor key={`${ruta.id_trayecto}-${concepto}`} ruta={ruta} concepto={concepto}
            puedeCrear={puedeCrear} puedeEditar={permisos.includes('configuraciones.editar')}
            pie={pie} onBusy={setBusy} onSaved={onSaved} />
    </Modal>;
}
