import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useAbastecimientos } from './hooks/useAbastecimientos.js';
import { definition } from './abastecimientos-combustible.definition.js';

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
                ...preset,
                initialFilters: query.get('vehiculo')
                    ? { id_vehiculo: query.get('vehiculo') }
                    : {}
            }}
            controller={useAbastecimientos()}
        />
    );
}
