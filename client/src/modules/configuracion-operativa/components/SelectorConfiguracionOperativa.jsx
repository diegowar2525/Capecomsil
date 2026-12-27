import { enlaceOperativo } from '../configuracion-operativa.js';

export function SelectorConfiguracionOperativa({ secciones, activa }) {
    return <nav className="configuracion-operativa-selector" aria-label="Secciones de configuración operativa">
        {secciones.map(({ id, Icon, label }) => (
            <a key={id} href={enlaceOperativo(id)} aria-current={id === activa ? 'page' : undefined}>
                <Icon size={27} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
            </a>
        ))}
    </nav>;
}
