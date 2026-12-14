import { ArrowUpRight, FileText } from 'lucide-react';

export function Kpis({ items, estados = {}, configuracion = {}, mostrarIconos = true }) {
    return <div className="resumen-kpis">{items.map(([label, value, action]) => {
        const Icon = configuracion[label]?.icon ?? FileText;
        const estado = estados[label];
        const color = configuracion[label]?.color;
        const Tag = action?.href ? 'a' : action?.onClick ? 'button' : 'div';
        return <Tag className={`resumen-kpi${action ? ' resumen-kpi-atajo' : ''}${color ? ` resumen-kpi--${color}` : ''}`} key={label}
            {...(action?.href ? { href: action.href } : action?.onClick ? { type: 'button', onClick: action.onClick } : {})}
            title={action?.title}>
            <span className="resumen-kpi-cabecera">{mostrarIconos && <span className="resumen-kpi-icono"><Icon size={20} aria-hidden="true" /></span>}<span>{label}</span></span>
            <strong>{value}</strong>
            {estado?.texto && <span className="resumen-kpi-estado">{estado.texto}</span>}
            {action && <ArrowUpRight className="resumen-kpi-flecha" size={16} aria-hidden="true" />}
        </Tag>;
    })}</div>;
}
