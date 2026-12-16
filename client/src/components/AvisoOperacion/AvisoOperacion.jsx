import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { eventoAvisoOperacion } from '../../services/avisos-operacion.js';

export function AvisoOperacion() {
    const [aviso, setAviso] = useState(null);

    useEffect(() => {
        let tiempo;
        const mostrar = ({ detail }) => {
            clearTimeout(tiempo);
            setAviso({ mensaje: detail });
            tiempo = setTimeout(() => setAviso(null), 1500);
        };
        window.addEventListener(eventoAvisoOperacion, mostrar);
        return () => {
            clearTimeout(tiempo);
            window.removeEventListener(eventoAvisoOperacion, mostrar);
        };
    }, []);

    return <div className="aviso-operacion" role="status" aria-atomic="true">
        {aviso && <div className="aviso-operacion-cuerpo">
            <CircleCheck size={18} aria-hidden="true" />
            <span>{aviso.mensaje}</span>
        </div>}
    </div>;
}
