import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { FormField } from '../../components/FormField/FormField.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { requestJson } from '../../services/http.js';
import '../../styles/modules/trayectos/alta-historica.css';

export function AltaHistorica({ ruta, concepto, saving, onBusy, onSaved }) {
    const { usuario, permisos } = useAuth();
    const formId = useId();
    const [aviso, setAviso] = useState('');
    const [importe, setImporte] = useState('');
    const [corregir, setCorregir] = useState(false);
    const [guardando, setGuardando] = useState(false);
    if (usuario?.rol !== 'JEFE' || !permisos.includes('configuraciones.crear') || !ruta.estado) return null;
    const puedeCorregir = concepto === 'viatico' && permisos.includes('configuraciones.editar');

    async function guardar(event) {
        event.preventDefault();
        event.stopPropagation();
        if (saving || guardando) return;
        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        setGuardando(true);
        onBusy?.(true);
        setAviso('');
        try {
            const alta = await requestJson(`/api/trayectos/${ruta.id_trayecto}/historico`, {
                method: 'POST', data: { ...data, concepto, importe, corregir: puedeCorregir && corregir }
            });
            onSaved(alta);
        } catch (error) {
            setAviso(error.message);
        } finally {
            setGuardando(false);
            onBusy?.(false);
        }
    }

    return <details className="alta-historica">
        <summary>Completar vigencia histórica de {concepto === 'viatico' ? 'viático' : 'peaje'}</summary>
        <NotasDetalle texto={corregir
            ? 'La corrección aplica desde la fecha seleccionada hasta el fin de esa vigencia cerrada. Los viajes guardados conservan sus importes.'
            : 'Solo para períodos sin configurar. La vigencia termina al comenzar la siguiente y queda abierta si no hay otra. Los viajes guardados conservan sus importes.'} />
        <p>Guarda primero cualquier otro cambio del trayecto. Al guardar la vigencia, se cierra la edición.</p>
        {/* Los controles pertenecen a un formulario independiente para evitar anidarlo en la edición. */}
        {createPortal(<form id={formId} onSubmit={guardar} />, document.body)}
        <fieldset className="form-grid" disabled={saving || guardando}>
            <FormField name="desde" label="Desde (hora de Ecuador)" form={formId} type="datetime-local" required />
            <FormField name="importe" label="Importe en USD" form={formId} type="money"
                min="0" step="0.01" required value={importe} onChange={event => setImporte(event.target.value)} />
            <FormField name="motivo" label="Motivo" form={formId} required maxLength={500} />
            {puedeCorregir && <FormField name="corregir" label="Corregir una vigencia cerrada" type="checkbox" form={formId}
                checked={corregir} onChange={event => setCorregir(event.target.checked)} />}
        </fieldset>
        <button type="submit" form={formId} className="btn btn-primary" disabled={saving || guardando}>Guardar vigencia histórica</button>
        {aviso && <p role="alert">{aviso}</p>}
    </details>;
}
