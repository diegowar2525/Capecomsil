import { estadosCosto as estados } from '../domain/costos-operativos.js';
export function CostosFiltros({ f, setConsulta, cambio, catalogos, loading }) {
    return (
        <form
            className="resumen-toolbar"
            onSubmit={(e) => {
                e.preventDefault();
                setConsulta({ ...f });
            }}
        >
            {['desde', 'hasta'].map((name) => (
                <label className="resumen-mes" key={name}>
                    {name === 'desde' ? 'Desde' : 'Hasta'}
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
            <label>
                Situación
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
            <label>
                Concepto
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
                <label key={name}>
                    {label}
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
            <button className="btn btn-primary" disabled={loading}>
                Consultar
            </button>
        </form>
    );
}
