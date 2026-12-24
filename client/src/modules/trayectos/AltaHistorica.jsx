import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../components/FormField/FormField.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { requestJson } from '../../services/http.js';
import './AltaHistorica.css';

export function AltaHistorica({ ruta, saving, onBusy, onSaved }) {
    const { usuario, permisos } = useAuth();
    const formId = useId();
    const [aviso, setAviso] = useState('');
    const [importe, setImporte] = useState('');
    const [guardando, setGuardando] = useState(false);
    if (usuario?.rol !== 'JEFE' || !permisos.includes('configuraciones.crear') || !ruta.estado) return null;

    async function guardar(event) {
        event.preventDefault();
        event.stopPropagation();
        if (saving || guardando) return;
        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        data.importe = importe;
        setGuardando(true);
        onBusy?.(true);
        setAviso('');
        try {
            const alta = await requestJson(`/api/trayectos/${ruta.id_trayecto}/historico`, { method: 'POST', data });
            onSaved(alta);
        } catch (error) {
            setAviso(error.message);
        } finally {
            setGuardando(false);
            onBusy?.(false);
        }
    }

    return <details className="alta-historica">
        <summary>Completar vigencia histórica</summary>
        <NotasDetalle texto="Solo para períodos sin configurar. La vigencia termina al comenzar la siguiente y queda abierta si no hay otra. Los viajes guardados conservan sus importes." />
        <p>Guarda primero cualquier otro cambio del trayecto. Al guardar la vigencia, se cierra la edición.</p>
        {/* Los controles pertenecen a un formulario independiente para evitar anidarlo en la edición. */}
        {createPortal(<form id={formId} onSubmit={guardar} />, document.body)}
        <fieldset className="form-grid" disabled={saving || guardando}>
                <label className="form-group"><span className="form-label">Concepto</span>
                    <select className="form-control" name="concepto" form={formId}>
                    <option value="peaje">Peaje</option>
                    {ruta.id_terminal_origen && ruta.id_gasolinera_destino && <option value="viatico">Viático</option>}
                </select></label>
                <label className="form-group"><span className="form-label">Desde (hora de Ecuador)</span>
                    <input className="form-control" name="desde" form={formId} type="datetime-local" required /></label>
                <FormField name="importe" label="Importe en USD" form={formId} type="number"
                    numeric={{ money: true, dotThousands: true }} min="0" step="0.01" required
                    value={importe} onChange={event => setImporte(event.target.value)} />
                <label className="form-group"><span className="form-label">Motivo</span>
                    <input className="form-control" name="motivo" form={formId} required maxLength={500} /></label>
        </fieldset>
        <button type="submit" form={formId} className="btn btn-primary" disabled={saving || guardando}>Guardar vigencia histórica</button>
        {aviso && <p role="alert">{aviso}</p>}
    </details>;
}
