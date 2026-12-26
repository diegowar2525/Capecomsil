export function PanelInforme({ as: Element = 'section', title, subtitle, destacado = false,
    className = '', children, ...props }) {
    const variant = destacado ? 'panel-informe--destacado' : 'resumen-panel';
    const heading = title && <h2>{title}</h2>;
    const classes = ['panel-informe', variant, className].filter(Boolean).join(' ');

    return <Element {...props} className={classes}>
        {destacado ? <header className="panel-informe-encabezado">
            {heading}
            {subtitle && <p>{subtitle}</p>}
        </header> : heading}
        {children}
    </Element>;
}
