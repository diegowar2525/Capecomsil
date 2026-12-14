export function CatalogoRegistroUnico({ loading, error, recargar, registro, Card, onEdit }) {
    return <>
        {loading && <p role="status">Cargando…</p>}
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
