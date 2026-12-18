import { useEffect, useState } from 'react';
import { Ban, CircleCheck, Pencil, Scale, Trash2 } from 'lucide-react';
import { eventoAvisoOperacion } from '../../services/avisos-operacion.js';

const iconos = { create: CircleCheck, edit: Pencil, delete: Trash2, annul: Ban, ajuste: Scale, 'ajuste-cierre': Scale };

export function AvisoOperacion() {
    const [aviso, setAviso] = useState(null);

    useEffect(() => {
        let tiempo;
        let secuencia = 0;
        const mostrar = ({ detail }) => {
            clearTimeout(tiempo);
            setAviso({ ...detail, id: ++secuencia });
            tiempo = setTimeout(() => setAviso(null), 1500);
        };
        window.addEventListener(eventoAvisoOperacion, mostrar);
        return () => {
            clearTimeout(tiempo);
            window.removeEventListener(eventoAvisoOperacion, mostrar);
        };
    }, []);

    const Icono = iconos[aviso?.accion] ?? CircleCheck;
    return <div className="aviso-operacion" role="status" aria-atomic="true">
        {aviso && <div key={aviso.id} className="aviso-operacion-cuerpo" data-accion={aviso.accion}>
            <Icono size={24} aria-hidden="true" />
            <span>{aviso.mensaje}</span>
        </div>}
    </div>;
}
