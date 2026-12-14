export function FiltrosRangoMes({ desde, hasta, onDesde, onHasta, max = '2199-12' }) {
    return <div className="resumen-filtros-rango" role="group" aria-label="Rango de meses">
        <label className="resumen-mes">
            Desde el mes
            <input type="month" min="1900-01" max={max} value={desde}
                onChange={event => onDesde(event.target.value)} />
        </label>
        <label className="resumen-mes">
            Hasta el mes
            <input type="month" min="1900-01" max={max} value={hasta}
                onChange={event => onHasta(event.target.value)} />
        </label>
    </div>;
}
