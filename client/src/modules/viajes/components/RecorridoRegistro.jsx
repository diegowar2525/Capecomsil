import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { avisarOperacion } from '../../../services/avisos-operacion.js';
import { BackButton } from '../../../components/BackButton/BackButton.jsx';
import { useMemo } from 'react';
import { CatalogoModal } from '../../../components/CatalogoConectado/CatalogoModal.jsx';
import { fields as trayectoFields } from '../../trayectos/trayectos.fields.js';
import { prepare as prepararTrayecto } from '../../trayectos/domain/trayectos.js';
import { api as trayectosApi } from '../../trayectos/services/trayectos.api.js';
import { fields as peajeFields } from '../../configuraciones-peaje-trayecto/configuraciones-peaje-trayecto.fields.js';
import { prepare as prepararPeaje } from '../../configuraciones-peaje-trayecto/domain/configuraciones-peaje-trayecto.js';
import { api as peajesApi } from '../../configuraciones-peaje-trayecto/services/configuraciones-peaje-trayecto.api.js';
import { extremosTrayecto } from '../domain/peajes.js';

export function RecorridoRegistro({ dialog, busy, onBusy, onClose, onTrayecto, onPeaje }) {
    const esTrayecto = dialog.tipo === 'trayecto';
    const definition = useMemo(() => {
        const initial = esTrayecto ? extremosTrayecto(dialog.tramo) : { id_trayecto: String(dialog.tramo.id_trayecto) };
        return {
            fields: esTrayecto ? trayectoFields : peajeFields,
            api: esTrayecto ? trayectosApi : peajesApi,
            prepare: esTrayecto ? prepararTrayecto : prepararPeaje,
            initial: () => initial
        };
    }, [dialog, esTrayecto]);
    const guardar = async (_id, values) => {
        const row = esTrayecto ? await trayectosApi.crear(values) : await trayectosApi.configurarPeaje(values);
        if (esTrayecto) onTrayecto(row, dialog.tramo.clave);
        else onPeaje(row);
        return row;
    };
    return <section className="viaje-registro-conexion" aria-label={esTrayecto ? 'Crear trayecto' : 'Configurar peaje'}>
        <BackButton disabled={busy} onClick={onClose} label="Volver al viaje" />
        <h3>{esTrayecto ? 'Crear trayecto' : 'Configurar peaje'}</h3>
        <NotasDetalle items={[<>{esTrayecto ? 'Completa la conexión y continúa con el viaje.' : 'El importe entrará en vigencia inmediatamente y finalizará la configuración anterior. No cubre fechas anteriores del viaje. Si no hay peaje, indica 0.'}</>]} />
        <CatalogoModal embedded definition={definition} action={{ id: 'create', label: esTrayecto ? 'Crear trayecto' : 'Configurar peaje' }}
            guardar={guardar} onBusy={onBusy} onSaved={(accion) => { onClose(); avisarOperacion(accion); }} />
    </section>;
}
