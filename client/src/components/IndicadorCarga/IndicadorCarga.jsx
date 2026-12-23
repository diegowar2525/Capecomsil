export function IndicadorCarga({ etiqueta = 'Cargando…', compacto = false }) {
    return (
        <span className={compacto ? 'indicador-carga indicador-carga--compacto' : 'indicador-carga'}
            role="status" aria-label={etiqueta}>
            <svg viewBox="0 0 48 48" fill="none" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
                <circle cx="24" cy="24" r="19" pathLength="100" stroke="#081b42" strokeDasharray="48 52" />
                <circle cx="24" cy="24" r="19" pathLength="100" stroke="#da1027" strokeDasharray="22 78" strokeDashoffset="-54" />
                <circle cx="24" cy="24" r="19" pathLength="100" stroke="#ff871c" strokeDasharray="12 88" strokeDashoffset="-82" />
            </svg>
        </span>
    );
}
