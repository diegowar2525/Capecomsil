import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
export function CatalogoRegistroUnico({ loading, error, recargar, registro, Card, onEdit }) {
    return <>
        {loading && <IndicadorCarga etiqueta="Cargando…" />}
        {error && (
            <div>
                <p role="alert">{error}</p>
                <button type="button" className="btn btn-outline" onClick={recargar}>
                    Volver a consultar
                </button>
            </div>
        )}
        {registro && Card && <Card registro={registro} onEdit={onEdit} />}
    </>;
}
