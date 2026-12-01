import { estadosCosto as estados } from '../domain/costos-operativos.js';
export function CostosFiltros({ f, cambio, catalogos }) {
    return (
        <div
            className="catalogo-filtros costos-filtros"
        >
            <div className="catalogo-filtros-grid">
                {['desde', 'hasta'].map((name) => (
                    <label className="form-group" key={name}>
                        <span className="form-label">{name === 'desde' ? 'Desde' : 'Hasta'}</span>
                        <input
                            className="form-control"
                            required
                            type="date"
                            name={name}
                            value={f[name]}
                            onChange={cambio}
                        />
                    </label>
                ))}
                <label className="form-group">
                    <span className="form-label">Situación</span>
                    <select
                        className="form-select"
                        name="situacion"
                        value={f.situacion}
                        onChange={cambio}
                    >
                        <option value="">Todas</option>
                        {Object.entries(estados).map(([v, l]) => (
                            <option key={v} value={v}>
                                {l}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="form-group">
                    <span className="form-label">Concepto</span>
                    <select
                        className="form-select"
                        name="concepto"
                        value={f.concepto}
                        onChange={cambio}
                    >
                        <option value="">Todos</option>
                        {[
                            'VIATICO',
                            'PEAJE',
                            'MANTENIMIENTO',
                            'REPARACION',
                            'REMUNERACION',
                            'COMBUSTIBLE'
                        ].map((v) => (
                            <option key={v}>{v}</option>
                        ))}
                    </select>
                </label>
                {[
                    ['id_vehiculo', 'Vehículo', 'vehiculos', 'placa'],
                    ['id_chofer', 'Chofer', 'choferes', 'nombre']
                ].map(([name, label, source, key]) => (
                    <label className="form-group" key={name}>
                        <span className="form-label">{label}</span>
                        <select
                            className="form-select"
                            name={name}
                            value={f[name]}
                            onChange={cambio}
                        >
                            <option value="">Todos</option>
                            {catalogos[source].map((r) => (
                                <option key={r[name]} value={r[name]}>
                                    {r[key]}
                                </option>
                            ))}
                        </select>
                    </label>
                ))}
            </div>
        </div>
    );
}
