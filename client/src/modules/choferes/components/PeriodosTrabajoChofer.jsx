import { useEffect, useId, useState } from 'react';
import { CalendarDays, ChartNoAxesCombined, UserRound } from 'lucide-react';
import { DataTable } from '../../../components/DataTable/DataTable.jsx';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { dinero } from '../../../domain/dinero.js';
import { mostrarFecha } from '../../../domain/fechas.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { periodosTrabajoApi } from '../services/choferes.api.js';
import { LineaTiempoPeriodos } from './LineaTiempoPeriodos.jsx';
import '../../../styles/components/formularios/vigencias-historicas.css';
import '../../../styles/modules/choferes/periodos-trabajo.css';

const vacio = { operacion: 'agregar', periodo: '', fecha_inicio: '', fecha_fin: '', motivo: '' };
const operaciones = [
    { value: 'agregar', label: 'Agregar período' },
    { value: 'corregir', label: 'Corregir período' },
    { value: 'dividir', label: 'Dividir período' }
];
const columnasPeriodos = [
    { key: 'fecha_inicio', label: 'Inicio', render: row => mostrarFecha(row.fecha_inicio) },
    { key: 'fecha_fin', label: 'Último día', render: row => mostrarFecha(row.fecha_fin, 'Sin fecha de fin') }
];
const importe = valor => valor == null ? '—' : dinero(Number(valor));
const columnasImpacto = [
    { key: 'fecha', label: 'Fecha', render: row => mostrarFecha(row.fecha) },
    { key: 'viajes', label: 'Viajes guardados', render: row => row.viajes.join(', ') || '—' },
    { key: 'despues', label: 'Cobertura propuesta', render: row => row.despues ? 'Dentro del período' : 'Fuera del período' },
    { key: 'guardado', label: 'Remuneración guardada', numeric: true, render: row => importe(row.guardado) },
    { key: 'propuesto', label: 'Según propuesta', numeric: true, render: row => importe(row.propuesto) }
];

export function PeriodosTrabajoChofer({ registro, onClose, onBack, onSaved }) {
    const { permisos } = useAuth();
    const puedeEditar = permisos.includes('catalogos.editar');
    const formId = useId();
    const id = registro.id_chofer;
    const [periodos, setPeriodos] = useState(null);
    const [form, setForm] = useState(vacio);
    const [errorCarga, setErrorCarga] = useState('');
    const [errorGuardado, setErrorGuardado] = useState('');
    const [resultado, setResultado] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const [intento, setIntento] = useState(0);
    const [revision, setRevision] = useState(0);
    const { motivo, ...cambio } = form;
    const necesitaPeriodo = form.operacion !== 'agregar';
    const consulta = puedeEditar && form.fecha_inicio && (!necesitaPeriodo || form.periodo)
        ? JSON.stringify(cambio) : '';
    const previa = consulta && resultado?.consulta === consulta ? resultado : null;
    const vista = previa?.vista;
    const listo = Boolean(vista && motivo.trim() && !guardando);

    useEffect(() => {
        const abort = new AbortController();
        periodosTrabajoApi.listar(id, abort.signal).then(result => {
            if (!abort.signal.aborted) setPeriodos(result.periodos);
        }).catch(error => { if (!abort.signal.aborted) setErrorCarga(error.message); });
        return () => abort.abort();
    }, [id, intento]);

    useEffect(() => {
        if (!consulta) return;
        const abort = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const vista = await periodosTrabajoApi.previsualizar(id, JSON.parse(consulta), abort.signal);
                if (!abort.signal.aborted) setResultado({ consulta, vista });
            } catch (error) {
                if (!abort.signal.aborted) setResultado({ consulta, error: error.message });
            }
        }, 320);
        return () => { clearTimeout(timer); abort.abort(); };
    }, [id, consulta, revision]);

    function cambiar({ target: { name, value } }) {
        if (form[name] === value) return;
        if (name !== 'motivo') setResultado(null);
        setErrorGuardado('');
        if (name === 'operacion') {
            if (value) setForm({ ...vacio, operacion: value, motivo });
            return;
        }
        if (name === 'periodo') {
            const periodo = periodos.find(p => p.fecha_inicio === value);
            setForm({ ...form, periodo: value,
                fecha_inicio: form.operacion === 'corregir' ? periodo?.fecha_inicio ?? '' : '',
                fecha_fin: periodo?.fecha_fin ?? '' });
            return;
        }
        setForm({ ...form, [name]: value });
    }

    async function guardar(event) {
        event.preventDefault();
        if (!listo) return;
        setErrorGuardado('');
        setGuardando(true);
        try {
            onSaved(await periodosTrabajoApi.guardar(id, { ...form, version: vista.version }));
        } catch (error) {
            if (error.status === 409) {
                setResultado(null);
                setRevision(n => n + 1);
            }
            setErrorGuardado(error.message);
        } finally {
            setGuardando(false);
        }
    }

    const fechaReferencia = form.fecha_inicio || form.periodo;
    const impactos = vista?.impactos ?? [];
    const totalViajes = impactos.reduce((total, dia) => total + dia.viajes.length, 0);
    const diasTrabajados = impactos.filter(dia => dia.viajes.length).length;
    const diasLiquidados = impactos.filter(dia => dia.guardado != null).length;
    return <Modal isOpen className="modal-vigencias-historicas" title="Períodos de trabajo"
        onClose={() => { if (!guardando) onClose(); }}
        onBack={onBack ? () => { if (!guardando) onBack(); } : undefined}
        backDisabled={guardando} backLabel="Volver al detalle"
        footer={puedeEditar && periodos ? <div className="vigencias-historicas-confirmacion">
            {vista && !motivo.trim() && <span>Escribe el motivo para guardar.</span>}
            <button form={formId} type="submit" className="btn btn-primary vigencias-historicas-guardar" disabled={!listo}>
                {guardando ? 'Guardando…' : 'Guardar período'}
            </button>
        </div> : null}>
        <h3 className="vigencias-historicas-ruta"><UserRound size={19} aria-hidden="true" />{registro.nombre}</h3>
        {errorCarga && <><FormNotice variant="error">{errorCarga}</FormNotice>
            <button className="btn btn-outline" type="button" onClick={() => { setErrorCarga(''); setIntento(n => n + 1); }}>Reintentar</button></>}
        {!periodos && !errorCarga && <IndicadorCarga etiqueta="Cargando períodos…" />}
        {periodos && <div className="vigencias-historicas-editor">
            {puedeEditar && <form id={formId} className="catalogo-form-panel" onSubmit={guardar}>
                <header className="catalogo-form-panel-header"><CalendarDays size={19} aria-hidden="true" /><h3>Editar período de trabajo</h3></header>
                <fieldset className="catalogo-form-panel-body" aria-label="Datos del período de trabajo" disabled={guardando}>
                    <FormField name="operacion" label="Operación" type="select" searchable={false} value={form.operacion}
                        options={periodos.length ? operaciones : operaciones.slice(0, 1)} onChange={cambiar} />
                    <FormField name="periodo" label="Período a editar" type="select" value={form.periodo}
                        disabled={!necesitaPeriodo} required={necesitaPeriodo}
                        options={periodos.map(p => ({ value: p.fecha_inicio,
                            label: `${mostrarFecha(p.fecha_inicio)} → ${mostrarFecha(p.fecha_fin, 'Sin fecha de fin')}` }))} onChange={cambiar} />
                    <FormField name="fecha_inicio" label={form.operacion === 'dividir' ? 'Inicio de la segunda parte (Ecuador)' : 'Inicio (Ecuador)'}
                        type="date" required value={form.fecha_inicio} onChange={cambiar} />
                    <FormField name="fecha_fin" label="Último día (Ecuador, opcional)" type="date" value={form.fecha_fin}
                        disabled={form.operacion === 'dividir'} onChange={cambiar} />
                    <FormNotice>{form.operacion === 'dividir'
                        ? 'La primera parte termina el día anterior a la fecha de división.'
                        : form.operacion === 'agregar'
                            ? 'El último día se incluye. Si lo dejas vacío, el período llega hasta el día anterior al siguiente ingreso o queda abierto.'
                            : 'El último día se incluye. Puedes dejarlo vacío si este es el último período.'}</FormNotice>
                    <FormField name="motivo" label="Motivo (obligatorio para guardar)" type="textarea" rows={3}
                        value={motivo} onChange={cambiar} required maxLength={500} />
                    {errorGuardado && <FormNotice variant="error">{errorGuardado}</FormNotice>}
                </fieldset>
            </form>}
            <section className="vigencias-historicas-previa catalogo-form-panel" aria-label="Vista previa del período">
                <header className="catalogo-form-panel-header"><ChartNoAxesCombined size={19} aria-hidden="true" /><h3>Línea de tiempo</h3></header>
                <div className="catalogo-form-panel-body">
                    {puedeEditar && <FormField name="fecha_consulta" label="Fecha de referencia (Ecuador)" value={mostrarFecha(fechaReferencia, '')} disabled />}
                    <LineaTiempoPeriodos antes={vista?.antes ?? periodos} despues={vista?.despues} />
                    {previa?.error && <FormNotice variant="error">{previa.error}</FormNotice>}
                    {puedeEditar && !previa && <FormNotice>{consulta ? 'Actualizando vista previa…' : 'Indica las fechas para ver el historial propuesto.'}</FormNotice>}
                    {vista && <>
                        <FormNotice>Los viajes y las remuneraciones guardadas conservan sus importes. Los períodos propuestos se usarán para los días pendientes.</FormNotice>
                        <details open>
                            <summary>Períodos propuestos ({vista.despues.length})</summary>
                            <DataTable rowKey="fecha_inicio" columns={columnasPeriodos} data={vista.despues} />
                        </details>
                        <details>
                            <summary>Registros relacionados ({impactos.length} días)</summary>
                            <p>{totalViajes} viajes · {diasTrabajados} días con viajes · {diasLiquidados} remuneraciones guardadas</p>
                            <DataTable rowKey="fecha" columns={columnasImpacto} data={impactos}
                                emptyMessage="La propuesta no cambia la cobertura de fechas con registros guardados." />
                        </details>
                    </>}
                    <details>
                        <summary>Períodos guardados ({(vista?.antes ?? periodos).length})</summary>
                        <DataTable rowKey="fecha_inicio" columns={columnasPeriodos} data={vista?.antes ?? periodos}
                            emptyMessage="Este chofer todavía no tiene períodos de trabajo." />
                    </details>
                </div>
            </section>
        </div>}
    </Modal>;
}
