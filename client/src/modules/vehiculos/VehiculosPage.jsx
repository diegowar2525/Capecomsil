import { useState } from 'react';
import { useAuth } from '../auth/hooks/useAuth.js';
import { useCombustible } from './hooks/useCombustible.js';
import { NivelCombustible } from './components/NivelCombustible.jsx';
import { CombustiblePanel } from './components/CombustiblePanel.jsx';
import { MarcaModeloForm } from '../../components/MarcaModeloForm/MarcaModeloForm.jsx';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { crudActions } from '../../components/CatalogoConectado/catalogo.actions.js';
import { useVehiculos } from './hooks/useVehiculos.js';
import { columns } from './vehiculos.columns.js';
import { fields } from './vehiculos.fields.js';
import { page } from './vehiculos.config.js';
import { relatedAction } from './vehiculos.actions.js';
import { filters } from './vehiculos.filters.js';
import { api } from './services/vehiculos.api.js';
import { prepararVehiculo } from './domain/vehiculo.js';
import { fotoVehiculoApi } from '../../services/fotos.api.js';

const definition = {
    renderForm: (props) => (
        <MarcaModeloForm {...props} fields={fields} ambito="VEHICULO" />
    ),
    detailFields: fields.filter(
        (field) =>
            !['id_marca', 'id_modelo', 'id_chofer_habitual'].includes(
                field.name
            )
    ),
    page,
    columns,
    fields,
    filters,
    api,
    rowKey: 'id_vehiculo',
    prepare: prepararVehiculo,
    foto: fotoVehiculoApi,
    actions: [
        ...crudActions,
        {
            ...relatedAction,
            parent: 'detail',
            query: true,
            message:
                'Deja la fecha vacía para consultar el kilometraje hasta el momento actual.'
        }
    ],
    formMessage:
        'Indica juntos el kilometraje base y la fecha de inicio del control, o deja ambos vacíos.'
};

export function VehiculosPage() {
    const controller = useVehiculos();
    const { permisos } = useAuth();
    const puedeVer = permisos.includes('abastecimientos.consultar');
    const { data: fuel, error, recargar } = useCombustible(puedeVer);
    const [seleccion, setSeleccion] = useState(null);
    const fuelFor = (id) =>
        fuel.find((r) => String(r.id_vehiculo) === String(id));
    const localDefinition = {
        ...definition,
        detailColumns: columns,
        columns: columns.map((col) =>
            col.key === 'marca'
                ? {
                      ...col,
                      label: 'Marca / modelo',
                      render: (r) =>
                          [r.marca, r.modelo].filter(Boolean).join(' / ') || '—'
                  }
                : ['modelo', 'anio', 'imagen_url'].includes(col.key)
                  ? { ...col, table: false }
                  : col.key === 'capacidad_transporte'
                    ? { ...col, label: 'Capacidad de transporte (gal)' }
                    : col
        )
    };
    if (puedeVer)
        localDefinition.columns.splice(4, 0, {
            key: 'combustible',
            label: 'Combustible',
            table: true,
            render: (r) => (
                <NivelCombustible
                    row={fuelFor(r.id_vehiculo)}
                    onOpen={() => setSeleccion(r)}
                />
            )
        });
    return (
        <>
            {error && (
                <p role="alert">No se pudo cargar el combustible: {error}</p>
            )}
            <CatalogoConectado
                definition={localDefinition}
                controller={{
                    ...controller,
                    recargar: () => {
                        controller.recargar();
                        recargar();
                    }
                }}
            />
            {seleccion && (
                <CombustiblePanel
                    key={seleccion.id_vehiculo}
                    row={
                        fuelFor(seleccion.id_vehiculo) ?? {
                            id_vehiculo: seleccion.id_vehiculo,
                            placa: seleccion.placa
                        }
                    }
                    permisos={permisos}
                    onClose={() => setSeleccion(null)}
                    onSaved={recargar}
                />
            )}
        </>
    );
}
