import { RecorridoDetalle } from './components/RecorridoDetalle.jsx';
import { filtrosMes } from '../../domain/atajosResumen.js';
import { useAsignacionChofer } from '../../hooks/useAsignacionChofer.js';
import { cambiarVehiculoChofer } from '../../domain/choferHabitual.js';
import { filters, opcionesPorViaje } from './viajes.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { ViajeOperacionForm } from './components/ViajeOperacionForm.jsx';
import { columns } from './viajes.columns.js';
import { actions as declaredActions } from './viajes.actions.js';
import { api } from './services/viajes.api.js';
import { useViajes } from './hooks/useViajes.js';

const actions = declaredActions.map((action) => ({
    ...action,
    tables: action.tables?.map(table => table.name === 'tramos' ? { ...table, Component: RecorridoDetalle } : table),
    permission: `viajes.${{ edit: 'editar', annul: 'anular', costosAnulacion: 'editar' }[action.id] ?? 'consultar'}`
}));

const definition = {
    filters,
    prepareAction: (action, values, registro) => ({
        ...values,
        kilometraje_efectivo: values.conservar_costos === false ? null : values.kilometraje_efectivo,
        version: registro.version
    }),
    page: {
        title: 'Gestión de viajes',
        subtitle: 'Despachos, entregas y recorrido automático',
        actionLabel: 'Registrar viaje'
    },
    columns,
    actions,
    api,
    fields: [],
    detailFields: viaje => viaje.estado === 'ANULADO' ? [
        {
            name: 'motivo_anulacion',
            label: 'Motivo de anulación',
            type: 'textarea'
        }
    ] : [],
    rowKey: 'id_viaje',
    permissionResource: 'viajes',
    Form: ViajeOperacionForm
};
export function Viajes() {
    const { catalogos, error } = useAsignacionChofer();
    const controller = useViajes();
    const opcionesMultiples = {
        combustible: 'combustibles_transportados',
        id_gasolinera_destino: 'gasolineras_destino'
    };
    const localDefinition = {
        ...definition,
        initialFilters: filtrosMes(),
        transformFilterChange: (actual, campo, value) =>
            cambiarVehiculoChofer(
                actual,
                campo,
                value,
                catalogos.vehiculos,
                catalogos.choferes
            ),
        filters: filters.map((f) =>
            f.name === 'id_chofer'
                ? {
                      ...f,
                      options: catalogos.choferes.map((r) => ({
                          value: String(r.id_chofer),
                          label: r.nombre
                      }))
                  }
                : opcionesMultiples[f.name] ? { ...f, options: opcionesPorViaje(controller.data, opcionesMultiples[f.name]) } : f
        )
    };
    return (
        <>
            {error && (
                <p role="alert">
                    No se pudo cargar la asignación de choferes: {error}
                </p>
            )}
            <CatalogoConectado
                definition={localDefinition}
                controller={controller}
            />
        </>
    );
}
