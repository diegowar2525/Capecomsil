import { dinero } from '../../../domain/dinero.js';

export function SeleccionCostosToolbar({
    modoSeleccion, loading, error, disponibles, seleccionados, totalEstimado,
    MAX_COSTOS, pendientesPagina, clavesPagina, seleccion, haySeleccionPagina,
    onIniciar, seleccionarGrupo, abrirResolver, cancelarSeleccion, pendientesSeleccionados = [],
    vinculadosSeleccionados = [], puedeAgruparConRecibo = false, recibosCompatibles = true
}) {
    return (
        <div className={`resumen-toolbar${modoSeleccion ? ' costos-seleccion' : ''}`}>
            {!modoSeleccion ? (
                <button
                    type="button"
                    className="btn btn-outline"
                    disabled={loading || !!error || !disponibles.length}
                    onClick={onIniciar}
                >
                    Seleccionar costos
                </button>
            ) : (
                <>
                    <span
                        role="status"
                        className="costos-seleccion__resumen"
                    >
                        {seleccionados.length} de {MAX_COSTOS} seleccionados
                        {' · '}
                        Total estimado: {dinero(totalEstimado)}
                    </span>

                    <button
                        type="button"
                        className="btn btn-outline"
                        disabled={
                            loading ||
                            !!error ||
                            !pendientesPagina.length ||
                            seleccionados.length >= MAX_COSTOS ||
                            clavesPagina.every(k => seleccion.includes(k))
                        }
                        onClick={() => seleccionarGrupo(true)}
                    >
                        Seleccionar página (hasta 10)
                    </button>

                    <button
                        type="button"
                        className="btn btn-outline"
                        disabled={loading || !!error || !haySeleccionPagina}
                        onClick={() => seleccionarGrupo(false)}
                    >
                        Deseleccionar página
                    </button>

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={!seleccionados.length || loading || !!error || (vinculadosSeleccionados.length > 0 && (!puedeAgruparConRecibo || !recibosCompatibles))}
                        onClick={() => abrirResolver(seleccionados)}
                    >
                        {vinculadosSeleccionados.length > 0
                            ? `Agregar ${pendientesSeleccionados.length} costo(s) al recibo existente`
                            : `Resolver juntos con un recibo (${seleccionados.length})`}
                    </button>

                    {vinculadosSeleccionados.length > 0 && !recibosCompatibles && (
                        <span role="alert">Selecciona costos vinculados a un solo recibo.</span>
                    )}
                    {vinculadosSeleccionados.length > 0 && pendientesSeleccionados.length === 0 && (
                        <span role="status">Selecciona al menos un costo pendiente para agregarlo al recibo.</span>
                    )}
                    <button
                        type="button"
                        className="btn btn-outline"
                        onClick={cancelarSeleccion}
                    >
                        Cancelar
                    </button>
                </>
            )}
        </div>
    );
}
