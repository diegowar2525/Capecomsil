import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { SelectorMultiple } from '../../../components/SelectorMultiple/SelectorMultiple.jsx';
import { mostrarFecha } from '../../../domain/fechas.js';

const numero = value => new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format(Number(value));
const dinero = value => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(Number(value));

export function SelectorEntregas({ entregas, seleccion, onChange, disabled, loading, error, ready }) {
    const ids = new Set(seleccion.map(String));
    const elegidas = entregas.filter(row => ids.has(String(row.id_detalle_viaje)));
    const fallback = loading ? <IndicadorCarga etiqueta="Consultando entregas…" compacto />
        : error ? <p role="alert">{error}</p>
            : !ready ? <NotasDetalle texto="Selecciona una gasolinera y el período para ver sus entregas." />
                : !entregas.length ? <NotasDetalle texto="No hay entregas disponibles para este período." /> : null;
    const options = entregas.map(row => ({
        id: String(row.id_detalle_viaje),
        ariaLabel: `Seleccionar entrega ${row.id_detalle_viaje}`,
        label: <span className="selector-multiple__datos">
            <strong>Entrega {row.id_detalle_viaje}{row.placa ? ` · ${row.placa}` : ''}</strong>
            <span>{[mostrarFecha(row.fecha_inicio, ''), row.id_viaje ? `Viaje ${row.id_viaje}` : null, row.nombre_producto_transportado].filter(Boolean).join(' · ')}</span>
            {row.nombre_terminal && <span>Origen: {row.nombre_terminal}</span>}
        </span>,
        details: <><strong>{dinero(row.valor_transporte)}</strong><span>{numero(row.galones)} galones</span></>
    }));

    return <SelectorMultiple title="Entregas disponibles"
        description="Marca las entregas que quieres incluir en la liquidación."
        counter={`${elegidas.length} de ${entregas.length} seleccionadas`} anunciarContador
        options={options} selected={ids} onChange={onChange} onSelectAll={() => onChange(options.map(option => option.id))}
        disabled={disabled} loading={loading} selectAllDisabled={elegidas.length === entregas.length}
        clearDisabled={!ids.size} fallback={fallback}
        summary={!fallback && <><span>Selección actual</span>
            <strong>{numero(elegidas.reduce((sum, row) => sum + Number(row.galones), 0))} galones</strong>
            <strong>{dinero(elegidas.reduce((sum, row) => sum + Number(row.valor_transporte), 0))}</strong></>} />;
}
