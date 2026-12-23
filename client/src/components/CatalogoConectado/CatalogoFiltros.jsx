import { mostrarFecha, mostrarPeriodoMensual } from '../../domain/fechas.js';
import { NumericInput } from '../NumericInput/NumericInput.jsx';
import { numericOptions } from '../NumericInput/numeric.js';
import { useId } from 'react';
import { BrushCleaning, RefreshCw } from 'lucide-react';
import { opcionesFiltro } from '../../domain/catalogoFiltros.js';
import { SelectField } from '../FormField/SelectField.jsx';

function FilterField({ filter, data, state, id, symbol }) {
    return (
        <div className="form-group">
            <label className="form-label" htmlFor={id} aria-label={symbol ? filter.label : undefined}>{symbol ?? filter.label}</label>
            {filter.type === 'number' ? (
                <NumericInput id={id} name={filter.name}
                    {...numericOptions({ ...filter, step: filter.step ?? 'any' })}
                    min={filter.min} max={filter.max} step={filter.step ?? 'any'}
                    value={state.values[filter.name] ?? ''}
                    onChange={event => state.change(filter.name, event.target.value)} />
            ) : ['text', 'date', 'month'].includes(filter.type) ? (
                <input
                    id={id}
                    type={filter.type}
                    min={filter.min}
                    step={filter.type === 'number' ? 'any' : undefined}
                    className="form-control"
                    value={state.values[filter.name] ?? ''}
                    onChange={(event) => state.change(filter.name, event.target.value)}
                />
            ) : (
                <SelectField
                    id={id}
                    label={filter.label}
                    searchable
                    options={opcionesFiltro(filter, data)}
                    emptyLabel={filter.allLabel ?? 'Todos'}
                    value={state.values[filter.name] ?? ''}
                    onChange={(event) => state.change(filter.name, event.target.value)}
                />
            )}
        </div>
    );
}

export function CatalogoFiltros({
    title,
    data,
    filters,
    state,
    loading,
    error,
    refreshDisabled,
    onRefresh,
    showClearFilters = true,
    orderKeyLabel = 'ID'
}) {
    const id = useId();
    const { fecha_desde, fecha_hasta, desde, hasta, periodo_desde, periodo_hasta } = state.values;
    const inicio = fecha_desde ?? desde;
    const fin = fecha_hasta ?? hasta;
    const periodo = inicio || fin
        ? [inicio && mostrarFecha(inicio), fin && mostrarFecha(fin)].filter(Boolean).join(' – ')
        : mostrarPeriodoMensual(periodo_desde, periodo_hasta);
    const primary = filters.filter((filter) => filter.primary ?? filter.name === 'estado');
    const additional = filters.filter((filter) => !(filter.primary ?? filter.name === 'estado'));
    const fields = Map.groupBy(additional, filter => filter.rangeLabel ? `rango:${filter.field}` : filter.name);
    const activeCount = state.count + Number(Boolean(state.search.trim()));
    const clearTitle = activeCount
        ? `Limpiar filtros (${activeCount} ${activeCount === 1 ? 'activo' : 'activos'})`
        : 'Limpiar filtros';
    const orderLabel = `Orden actual: ${orderKeyLabel} ${state.order === 'asc' ? 'ascendente' : 'descendente'}. Cambiar a ${state.order === 'asc' ? 'descendente' : 'ascendente'}`;
    return (
        <div className="catalogo-filtros" role="group" aria-label={`Filtros de ${title}`}>
            <div className="catalogo-filtros-toolbar">
                <label className="form-group catalogo-search" htmlFor={`${id}-search`}>
                    <span className="form-label">Buscar</span>
                    <input
                        id={`${id}-search`}
                        type="search"
                        className="form-control"
                        placeholder="Buscar registro…"
                        value={state.search}
                        onChange={(event) => state.setSearch(event.target.value)}
                    />
                </label>
                {primary.map((filter) => (
                    <FilterField
                        key={filter.name}
                        filter={filter}
                        data={data}
                        state={state}
                        id={`${id}-${filter.name}`}
                    />
                ))}
                <button
                    type="button"
                    className="btn btn-outline catalogo-order"
                    title={orderLabel}
                    aria-label={orderLabel}
                    onClick={() => state.setOrder(state.order === 'asc' ? 'desc' : 'asc')}
                >
                    <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <path
                            d={
                                state.order === 'asc'
                                    ? 'M6 19V5m-4 4 4-4 4 4'
                                    : 'M6 5v14m-4-4 4 4 4-4'
                            }
                        />
                        <path d="M13 6h3m-3 6h5m-5 6h8" />
                    </svg>
                </button>
            </div>
            {additional.length > 0 && (
                <details className="catalogo-filtros-more">
                    <summary>Más filtros{periodo && <small> · {periodo}</small>}</summary>
                    <div className="catalogo-filtros-grid">
                        {[...fields].map(([key, group]) => group.length === 2 ? (
                            <div key={key} className="catalogo-filtro-rango" role="group" aria-label={group[0].rangeLabel}>
                                <span className="form-label">{group[0].rangeLabel}</span>
                                <div className="catalogo-filtro-rango-limites">
                                    {group.map(filter => <FilterField key={filter.name} filter={filter} data={data} state={state}
                                        id={`${id}-${filter.name}`} symbol={filter.operator === 'min' ? '≥' : '≤'} />)}
                                </div>
                            </div>
                        ) : group.map(filter => (
                            <FilterField
                                key={filter.name}
                                filter={filter}
                                data={data}
                                state={state}
                                id={`${id}-${filter.name}`}
                            />
                        )))}
                    </div>
                </details>
            )}
            <div className="toolbar-filters">
                <div className="record-actions">
                    {showClearFilters && (
                        <button type="button" className="btn-icon btn-icon-clear" title={clearTitle} aria-label={clearTitle} onClick={state.reset}>
                            <BrushCleaning size={18} aria-hidden="true" />
                            {activeCount > 0 && <span className="btn-icon-count" aria-hidden="true">{activeCount}</span>}
                        </button>
                    )}
                    <button
                        type="button"
                        className="btn-icon btn-icon-refresh"
                        title="Actualizar listado"
                        aria-label="Actualizar listado"
                        disabled={loading || refreshDisabled}
                        onClick={onRefresh}
                    >
                        <RefreshCw size={18} aria-hidden="true" />
                    </button>
                </div>
                {!loading && !error && (
                    <span role="status">
                        {state.visible.length} de {data.length} registros
                    </span>
                )}
            </div>
        </div>
    );
}
