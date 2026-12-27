import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { Modal } from '../Modal/Modal.jsx';
import { EditorVigencias } from './EditorVigencias.jsx';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';

export function DialogoVigenciasCatalogo({ api, titulo, rotulo, campos, comparacion, recurso, filaInicial,
    onClose, onBack, onSaved }) {
    const { usuario, permisos } = useAuth();
    const [busy, setBusy] = useState(false);
    const [pie, setPie] = useState(null);
    const puedeCrear = usuario?.rol === 'JEFE' && permisos.includes(`${recurso}.crear`);
    return <Modal isOpen className="modal-vigencias-historicas" title={titulo}
        onClose={() => { if (!busy) onClose(); }}
        onBack={onBack ? () => { if (!busy) onBack(); } : undefined} backDisabled={busy}
        backLabel="Volver al detalle" footer={puedeCrear ? <div ref={setPie} /> : null}>
        {rotulo && <h3 className="vigencias-historicas-ruta"><CalendarRange size={19} aria-hidden="true" />{rotulo}</h3>}
        <EditorVigencias api={api} id={filaInicial?.id} campos={campos} comparacion={comparacion}
            filaInicial={filaInicial} puedeCrear={puedeCrear} puedeEditar={permisos.includes(`${recurso}.editar`)}
            pie={pie} onBusy={setBusy} onSaved={onSaved} />
    </Modal>;
}
