import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock } from 'lucide-react';
import { FormField } from '../FormField/FormField.jsx';
import { FormNotice } from '../FormNotice/FormNotice.jsx';
import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
import { mostrarInstante } from '../../domain/vigencias.js';
import { dinero } from '../../domain/dinero.js';
import { VistaPreviaVigencias } from './VistaPreviaVigencias.jsx';
import '../../styles/components/formularios/vigencias-historicas.css';

const aInput = valor => valor?.replace(' ', 'T').slice(0, 23) ?? '';
const opciones = [
    { value: 'completar', label: 'Agregar período' },
    { value: 'dividir', label: 'Dividir vigencia' },
    { value: 'corregir', label: 'Corregir vigencia' }
];

export function EditorVigencias({ api, id, concepto, habilitada = true, puedeCrear, puedeEditar, pie, onBusy, onSaved,
    campos, comparacion, filaInicial }) {
    const formularioId = useId();
    const [datos, setDatos] = useState(null);
    const [errorCarga, setErrorCarga] = useState('');
    const [errorGuardado, setErrorGuardado] = useState('');
    const [form, setForm] = useState({ operacion: 'completar', id_vigencia: '', desde: '', hasta: '', ...Object.fromEntries(campos.map(campo => [campo.name, ''])), motivo: '' });
    const [resultado, setResultado] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const [intento, setIntento] = useState(0);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const abort = new AbortController();
        api.listar(id, concepto, abort.signal).then(result => {
            setDatos(result);
        }).catch(e => { if (!abort.signal.aborted) setErrorCarga(e.message); });
        return () => abort.abort();
    }, [api, id, concepto, intento]);

    const editar = Boolean(puedeCrear && habilitada && datos && datos.estado !== false);
    const seleccionarVigencia = form.operacion !== 'completar';
    const vigenciaSeleccionada = datos?.vigencias.find(v => String(v.id) === form.id_vigencia);
    const { motivo, ...cambio } = form;
    const consulta = editar && cambio.desde && campos.every(campo => cambio[campo.name] !== '') && (!seleccionarVigencia || cambio.id_vigencia)
        ? JSON.stringify({ ...cambio, concepto }) : '';
    const previa = consulta && resultado?.consulta === consulta ? resultado : null;
    const vista = previa?.vista;
    const puedeGuardar = Boolean(vista && motivo.trim() && !guardando);

    useEffect(() => {
        if (!consulta) return;
        const abort = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const vista = await api.previsualizar(id, JSON.parse(consulta), abort.signal);
                if (!abort.signal.aborted) setResultado({ consulta, vista });
            } catch (e) {
                if (!abort.signal.aborted) setResultado({ consulta, error: e.message });
            }
        }, 320);
        return () => { clearTimeout(timer); abort.abort(); };
    }, [api, id, consulta, revision]);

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
            hasta: operacion === 'completar' ? '' : fila?.hasta ?? '',
            ...Object.fromEntries(campos.map(campo => [campo.name, fila?.[campo.name] ?? '']))
        });
    }

    async function guardar(event) {
        event.preventDefault();
        if (!puedeGuardar) return;
        setGuardando(true);
        onBusy(true);
        setErrorGuardado('');
        try {
            onSaved(await api.guardar(id, { ...form, concepto, version: vista.version }));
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
    const fechaConsulta = vista?.propuesta.desde ?? (form.desde || vigenciaSeleccionada?.desde || filaInicial?.desde || datos.ahora);
    const formatoValor = comparacion.formatoValor ?? (v => dinero(Number(v.importe)));
    return <>
        <div className="vigencias-historicas-editor">
            {editar && <form id={formularioId} className="catalogo-form-panel" onSubmit={guardar}>
                <header className="catalogo-form-panel-header"><CalendarClock size={19} aria-hidden="true" /><h3>Editar vigencia histórica</h3></header>
                <fieldset className="catalogo-form-panel-body" aria-label="Datos de la vigencia histórica" disabled={guardando}>
                    <FormField name="operacion" label="Operación" type="select" searchable={false} value={form.operacion}
                        options={puedeEditar && datos.vigencias.length ? opciones : opciones.slice(0, 1)}
                        onChange={e => {
                            const operacion = e.target.value;
                            if (!operacion) return;
                            const fila = datos.vigencias.find(v => v.id === filaInicial?.id);
                            const id = operacion === 'completar' ? '' : form.id_vigencia || (fila ? String(fila.id) : '');
                            seleccionar(id, operacion);
                        }} />
                    <FormField name="id_vigencia" label="Vigencia a editar" type="select" value={form.id_vigencia}
                        disabled={!seleccionarVigencia} required={seleccionarVigencia}
                        options={datos.vigencias.map(v => ({ value: String(v.id), label: `${mostrarInstante(v.desde)} · ${formatoValor(v)}` }))}
                        onChange={e => seleccionar(e.target.value)} />
                    <FormField name="desde" label="Desde (Ecuador)" type="datetime-local" step="any" value={aInput(form.desde)} onChange={cambia} required />
                    <FormField name="hasta" label="Hasta (Ecuador, opcional)" type="datetime-local" step="any"
                        value={aInput(form.hasta)} onChange={cambia} disabled={form.operacion === 'dividir'} />
                    {form.operacion === 'completar' && <FormNotice>Si dejas el fin vacío, se usará el inicio de la siguiente vigencia, si existe.</FormNotice>}
                    {campos.map(campo => <FormField key={campo.name} {...campo} value={form[campo.name]} onChange={cambia} required />)}
                    <FormField name="motivo" label="Motivo de la corrección (obligatorio para guardar)" type="textarea" value={form.motivo} onChange={cambia} maxLength={500} rows={3} required />
                    {errorGuardado && <FormNotice variant="error">{errorGuardado}</FormNotice>}
                </fieldset>
            </form>}
            <VistaPreviaVigencias vigencias={vista?.antes ?? datos.vigencias} vista={vista}
                fecha={fechaConsulta} comparacion={comparacion}
                editable={editar} cargando={Boolean(consulta && !previa)} error={previa?.error} />
        </div>
        {editar && pie && createPortal(
            <div className="vigencias-historicas-confirmacion">
                {vista && !motivo.trim() && <span>Escribe el motivo para guardar.</span>}
                <button type="submit" form={formularioId} className="btn btn-primary vigencias-historicas-guardar" disabled={!puedeGuardar}>
                    {guardando ? 'Guardando…' : 'Guardar vigencia'}
                </button>
            </div>, pie
        )}
    </>;
}
