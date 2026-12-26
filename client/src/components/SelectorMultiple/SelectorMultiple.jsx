import { useId } from 'react';
import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';

export function OpcionSeleccion({ checked, disabled, onChange, label, details, ariaLabel, resaltar = true }) {
    return <label className={checked && resaltar ? 'selector-multiple__item is-selected' : 'selector-multiple__item'}>
        <input type="checkbox" checked={checked} disabled={disabled} aria-label={ariaLabel}
            onChange={event => onChange(event.target.checked)} />
        {label}
        {details && <span className="selector-multiple__detalle">{details}</span>}
    </label>;
}

export function ResumenSeleccion({ as: Element = 'footer', children }) {
    return <Element className="selector-multiple__resumen">{children}</Element>;
}

export function SelectorMultiple({ title, description, counter, anunciarContador = false, options, selected, onChange, onSelectAll,
    disabled, loading, selectAllDisabled, clearDisabled, fallback, summary }) {
    const titleId = useId();
    const heading = <h3 id={titleId}>{title}</h3>;

    return <section className="selector-multiple" aria-labelledby={titleId} aria-busy={loading}>
        <header className="selector-multiple__header">
            {description ? <div>{heading}<NotasDetalle texto={description} /></div> : heading}
            {anunciarContador ? <span className="selector-multiple__contador" role="status">{counter}</span> : <span>{counter}</span>}
        </header>
        {fallback ?? <>
            <div className="selector-multiple__acciones">
                <button type="button" className="btn btn-outline" disabled={disabled || selectAllDisabled}
                    onClick={onSelectAll}>Seleccionar todas</button>
                <button type="button" className="btn btn-outline" disabled={disabled || clearDisabled}
                    onClick={() => onChange([])}>Limpiar selección</button>
            </div>
            <div className="selector-multiple__lista">
                {options.map(({ id, ...option }) => <OpcionSeleccion key={id} {...option}
                    checked={selected.has(id)} disabled={disabled}
                    onChange={checked => onChange(checked ? [...selected, id] : [...selected].filter(value => value !== id))} />)}
            </div>
        </>}
        {summary && <ResumenSeleccion>{summary}</ResumenSeleccion>}
    </section>;
}
