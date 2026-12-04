import { CatalogoFiltros } from '../../../components/CatalogoConectado/CatalogoFiltros.jsx';
import { estadosCosto } from '../domain/costos-operativos.js';

export function CostosFiltros({ f, cambio, catalogos, state, rows, loading, error, recargar, reset, disabled }) {
    const filters = [
        { name: 'situacion', label: 'Situación', primary: true, allLabel: 'Todas',
            options: Object.entries(estadosCosto).map(([value, label]) => ({ value, label })) },
        { name: 'concepto', label: 'Concepto', primary: true,
            options: ['VIATICO', 'PEAJE', 'MANTENIMIENTO', 'REPARACION', 'REMUNERACION', 'COMBUSTIBLE']
                .map(value => ({ value, label: value })) },
        { name: 'desde', label: 'Desde', type: 'date' },
        { name: 'hasta', label: 'Hasta', type: 'date' },
        { name: 'id_vehiculo', label: 'Vehículo',
            options: catalogos.vehiculos.map(r => ({ value: r.id_vehiculo, label: r.placa })) },
        { name: 'id_chofer', label: 'Chofer',
            options: catalogos.choferes.map(r => ({ value: r.id_chofer, label: r.nombre })) }
    ];
    return (
        <CatalogoFiltros
            title="Costos operativos"
            data={rows}
            filters={filters}
            state={{ ...state, values: f, change: (name, value) => cambio({ target: { name, value } }), reset }}
            loading={loading}
            error={error}
            refreshDisabled={disabled}
            onRefresh={recargar}
            orderKeyLabel="Fecha"
        />
    );
}
