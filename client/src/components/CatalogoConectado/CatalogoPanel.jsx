import { useId } from 'react';
import { ClipboardList } from 'lucide-react';

export function CatalogoPanel({ enabled, children, title = 'Datos del registro', Icon = ClipboardList }) {
    const titleId = useId();
    if (!enabled) return children;
    return (
        <div className="catalogo-form-background">
            <section className="catalogo-form-panel" aria-labelledby={titleId}>
                <header className="catalogo-form-panel-header">
                    <Icon size={19} aria-hidden="true" />
                    <h3 id={titleId}>{title}</h3>
                </header>
                <div className="catalogo-form-panel-body">{children}</div>
            </section>
        </div>
    );
}
