import { useId } from 'react';
import { ClipboardList } from 'lucide-react';

export function CatalogoPanel({ enabled, children }) {
    const titleId = useId();
    if (!enabled) return children;
    return (
        <div className="catalogo-form-background">
            <section className="catalogo-form-panel" aria-labelledby={titleId}>
                <header className="catalogo-form-panel-header">
                    <ClipboardList size={19} aria-hidden="true" />
                    <h3 id={titleId}>Datos del registro</h3>
                </header>
                <div className="catalogo-form-panel-body">{children}</div>
            </section>
        </div>
    );
}
