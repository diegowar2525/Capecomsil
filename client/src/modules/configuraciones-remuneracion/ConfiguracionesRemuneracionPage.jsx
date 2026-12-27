import { conEditorVigencias } from '../../components/VigenciasHistoricas/conEditorVigencias.jsx';
import { dinero } from '../../domain/dinero.js';
import { filters } from './configuraciones-remuneracion.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './configuraciones-remuneracion.fields.js';
import { columns } from './configuraciones-remuneracion.columns.js';
import { page } from './configuraciones-remuneracion.config.js';
import { api, vigenciasApi } from './services/configuraciones-remuneracion.api.js';
import { prepare } from './domain/configuraciones-remuneracion.js';
import { useConfiguracionesRemuneracion } from './hooks/useConfiguracionesRemuneracion.js';
const monto = valor => valor == null ? 'Sin vigencia' : dinero(Number(valor));
const definition = conEditorVigencias({
    filters,
    fields,
    columns,
    page,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'configuraciones'
}, {
    api: vigenciasApi,
    titulo: 'Vigencias de remuneración',
    campos: [
        { name: 'importe_diario', label: 'Importe diario en USD', type: 'money', min: .01, step: .01 },
        { name: 'adicional_dia_especial', label: 'Adicional por domingo o feriado', type: 'money', min: 0, step: .01 }
    ],
    comparacion: {
        pendiente: 'Remuneración por generar', historial: 'Vigencias de remuneración', guardados: 'Comparar remuneraciones guardadas',
        nota: 'Las remuneraciones generadas conservan sus importes y la configuración aplicada.',
        vacio: 'Los importes según la propuesta coinciden con los de las remuneraciones guardadas.',
        sinVigencias: 'Todavía no hay vigencias de remuneración.', rowKey: 'id_remuneracion_chofer',
        adicionales: [{ key: 'adicional_dia_especial', label: 'Adicional por día especial', numeric: true,
            render: fila => monto(fila.adicional_dia_especial) }],
        columnas: [
            { key: 'fecha', label: 'Fecha' }, { key: 'chofer', label: 'Chofer' },
            { key: 'guardado', label: 'Guardado', numeric: true, render: row => monto(row.guardado) },
            { key: 'propuesto', label: 'Según propuesta', numeric: true, render: row => monto(row.propuesto) }
        ]
    }
});
export function ConfiguracionesRemuneracionPage({ integrado = false }) {
    return (
        <CatalogoConectado definition={definition} controller={useConfiguracionesRemuneracion()} headerLevel={integrado ? 'h2' : 'h1'} />
    );
}
