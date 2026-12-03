import { Trash2 } from 'lucide-react';
import { FotoMiniatura } from '../FotoMiniatura/FotoMiniatura.jsx';
import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';

export function ConfirmacionEliminar({ registro, id, Icon = Trash2, label = 'Registro que vas a eliminar', message = 'Esta acción es permanente y no se puede deshacer.' }) {
    const nombre = registro?.nombre || registro?.placa || registro?.numero_factura || registro?.descripcion || `Registro #${id}`;
    return <div className="confirmacion-eliminar">
        <div className="confirmacion-eliminar__registro">
            {registro?.imagen_url ? <FotoMiniatura url={registro.imagen_url} nombre={nombre} /> : <span className="confirmacion-eliminar__icono"><Icon size={26} aria-hidden="true" /></span>}
            <div><span className="confirmacion-eliminar__etiqueta">{label}</span><strong>{nombre}</strong></div>
        </div>
        <NotasDetalle texto={message} />
    </div>;
}
