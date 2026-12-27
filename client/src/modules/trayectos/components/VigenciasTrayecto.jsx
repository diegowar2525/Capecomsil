import { useState } from 'react';
import { Route } from 'lucide-react';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { EditorVigencias } from '../../../components/VigenciasHistoricas/EditorVigencias.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { dineroPeaje } from '../domain/peajes.js';
import { vigenciasApi } from '../services/trayectos.api.js';

const campos = [{ name: 'importe', label: 'Importe en USD', type: 'money', min: 0, step: .01 }];
const monto = valor => valor == null ? 'Sin vigencia' : dineroPeaje(valor);
const comparacion = {
    pendiente: 'Viaje pendiente', guardados: 'Comparar viajes guardados', historial: 'Vigencias del trayecto',
    nota: 'Los viajes guardados conservan sus importes al aplicar esta vigencia.',
    vacio: 'La propuesta no cambia ningún importe de los viajes guardados.',
    sinVigencias: 'El trayecto todavía no tiene vigencias para este concepto.', rowKey: 'id_viaje',
    columnas: [
        { key: 'id_viaje', label: 'Viaje' }, { key: 'fecha', label: 'Fecha' }, { key: 'chofer', label: 'Chofer' },
        { key: 'guardado', label: 'Guardado', numeric: true, render: row => monto(row.guardado) },
        { key: 'propuesto', label: 'Según propuesta', numeric: true, render: row => monto(row.propuesto) }
    ]
};

export function VigenciasTrayecto({ registro, onClose, onSaved, onBack }) {
    const { usuario, permisos } = useAuth();
    const [sentido, setSentido] = useState('0');
    const [concepto, setConcepto] = useState('peaje');
    const [busy, setBusy] = useState(false);
    const [pie, setPie] = useState(null);
    const ruta = registro.sentidos[Number(sentido)];
    const admiteViatico = ruta.id_terminal_origen && ruta.id_gasolinera_destino;
    const puedeCrear = usuario?.rol === 'JEFE' && permisos.includes('configuraciones.crear');
    return <Modal isOpen className="modal-vigencias-historicas" title="Vigencias del trayecto"
        onClose={() => { if (!busy) onClose(); }} onBack={onBack ? () => { if (!busy) onBack(); } : undefined} backDisabled={busy}
        backLabel="Volver al detalle" footer={puedeCrear && ruta.estado ? <div ref={setPie} /> : null}>
        <div className="vigencias-historicas-ambito">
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
        <h3 className="vigencias-historicas-ruta"><Route size={19} aria-hidden="true" />{ruta.nombre}</h3>
        <EditorVigencias key={`${ruta.id_trayecto}-${concepto}`} api={vigenciasApi} id={ruta.id_trayecto}
            concepto={concepto} habilitada={ruta.estado} campos={campos} comparacion={comparacion}
            puedeCrear={puedeCrear} puedeEditar={permisos.includes('configuraciones.editar')}
            pie={pie} onBusy={setBusy} onSaved={onSaved} />
    </Modal>;
}
