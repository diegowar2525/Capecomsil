import { useState } from 'react';
import { useAuth } from '../auth/hooks/useAuth.js';
import { requestJson } from '../../services/http.js';
import './AltaHistorica.css';

export function AltaHistorica({ ruta, sentido, saving, onBusy, onSaved }) {
    const { usuario, permisos } = useAuth();
    const [aviso, setAviso] = useState('');
    const [guardando, setGuardando] = useState(false);
    if (usuario?.rol !== 'JEFE' || !permisos.includes('configuraciones.crear') || !ruta.estado) return null;

    async function guardar(event) {
        event.preventDefault();
        if (saving || guardando) return;
        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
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
        <summary>Completar vigencia histórica{sentido && ` de ${sentido}`}</summary>
        <p>Solo para períodos sin configurar. La vigencia termina al comenzar la siguiente y queda abierta si no hay otra. Los viajes guardados conservan sus importes.</p>
        <p>Guarda primero cualquier otro cambio del trayecto. Al guardar la vigencia, se cierra la edición.</p>
        <form onSubmit={guardar}>
            <fieldset disabled={saving || guardando}>
                <label>Concepto<select name="concepto">
                    <option value="peaje">Peaje</option>
                    {ruta.id_terminal_origen && ruta.id_gasolinera_destino && <option value="viatico">Viático</option>}
                </select></label>
                <label>Desde (hora de Ecuador)<input name="desde" type="datetime-local" required /></label>
                <label>Importe en USD<input name="importe" type="number" min="0" step="0.01" required /></label>
                <label>Motivo<input name="motivo" required maxLength={500} /></label>
            </fieldset>
            <button type="submit" className="btn btn-primary" disabled={saving || guardando}>Guardar vigencia histórica</button>
            <p role="status">{aviso}</p>
        </form>
    </details>;
}
