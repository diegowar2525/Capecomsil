import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useAbastecimientos } from './hooks/useAbastecimientos.js';
import { definition } from './abastecimientos-combustible.definition.js';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { cambiarAbastecimiento } from './domain/abastecimientos-combustible.js';

function FormularioAbastecimiento({ form, catalogos, saving, action }) {
    return (
        <CatalogoForm
            fields={action?.fields ?? definition.fields}
            values={form.values}
            catalogos={catalogos}
            saving={saving}
            change={event => cambiarAbastecimiento(event, form.change, catalogos.id_proveedor)}
        />
    );
}

export function AbastecimientosPage() {
    const query = new URLSearchParams(window.location.hash.split('?')[1]);
    const preset =
        query.get('crear') === '1'
            ? {
                  openOnLoad: { action: 'create' },
                  initial: (row) => ({
                      id_vehiculo: query.get('vehiculo') ?? '',
                      fecha_hora: query.get('fecha') ?? '',
                      ...row
                  })
              }
            : {};
    return (
        <CatalogoConectado
            definition={{
                ...definition,
                renderForm: FormularioAbastecimiento,
                ...preset,
                initialFilters: query.get('vehiculo')
                    ? { id_vehiculo: query.get('vehiculo') }
                    : {}
            }}
            controller={useAbastecimientos()}
        />
    );
}
