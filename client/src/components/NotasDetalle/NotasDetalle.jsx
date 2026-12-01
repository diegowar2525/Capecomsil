import '../../styles/components/notas-detalle.css';

// Solo texto explicativo estático; los importes y valores dinámicos se pasan como items.
export function NotasDetalle({ texto, items, className = '', role }) {
    const puntos = items ?? texto.split(/(?<=[.;])\s+/).filter(Boolean);
    return <ul className={`notas-detalle ${className}`} role={role}>{puntos.map((punto, index) => <li key={index}>{punto}</li>)}</ul>;
}
