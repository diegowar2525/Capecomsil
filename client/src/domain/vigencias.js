import { mostrarFechaHora } from './fechas.js';
import { crudActions } from '../components/CatalogoConectado/catalogo.actions.js';

export const mensajeNuevaVigencia = 'La nueva configuración entrará en vigencia inmediatamente y finalizará la configuración anterior. Al editar se crea una nueva versión; se conservan los importes y referencias históricos.';
const camposAmbito = ['id_gasolinera', 'id_terminal', 'capacidad_galones', 'id_trayecto'];
const calendario = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

// TIMESTAMP civil de Ecuador: comparar sin interpretarlo en la zona del navegador
// y sin perder los microsegundos que entrega PostgreSQL.
export function instanteCivil(value) {
    const match = String(value ?? '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?$/);
    return match ? `${match[1]} ${match[2]}.${(match[3] ?? '').padEnd(6, '0')}` : null;
}

export const compararIniciosVigencia = (a, b) =>
    (instanteCivil(a) ?? '').localeCompare(instanteCivil(b) ?? '');

export function instanteEcuador(ahora = new Date()) {
    const partes = Object.fromEntries(calendario.formatToParts(ahora).map(({ type, value }) => [type, value]));
    return `${partes.year}-${partes.month}-${partes.day} ${partes.hour}:${partes.minute}:${partes.second}.${String(ahora.getUTCMilliseconds()).padStart(3, '0')}000`;
}

export function estadoVigencia(row, ahora = new Date()) {
    const instante = instanteEcuador(ahora);
    const desde = instanteCivil(row?.vigente_desde);
    const hasta = instanteCivil(row?.vigente_hasta);
    if (!desde || (row?.vigente_hasta != null && !hasta)) return 'Sin información';
    if (instante < desde) return 'Futura';
    if (hasta && instante >= hasta) return 'Finalizada';
    return 'Vigente';
}

export const vigenciaEditable = row => estadoVigencia(row) === 'Vigente' && row?.estado !== false;

export function mostrarInstante(value) {
    const instante = instanteCivil(value);
    if (!instante) return 'Sin registrar';
    return mostrarFechaHora(instante);
}

export function columnasVigencia(columns) {
    const temporales = [
        { key: 'vigente_desde', label: 'Desde (Ecuador)', table: true, render: row => mostrarInstante(row.vigente_desde) },
        { key: 'vigente_hasta', label: 'Hasta (Ecuador)', table: true, render: row => row.vigente_hasta == null ? 'Sin fecha de fin' : mostrarInstante(row.vigente_hasta) },
        { key: 'situacion', label: 'Vigencia', table: true, render: row => estadoVigencia(row) }
    ].map(column => ({ ...column, renderDetail: column.render }));
    return [...columns.filter(column => !['fecha_inicio', 'fecha_fin', 'estado'].includes(column.key)), ...temporales];
}

export function configurarVigencias(definition) {
    return {
        ...definition,
        vigencias: true,
        formMessage: mensajeNuevaVigencia,
        successMessages: { delete: 'Vigencia finalizada correctamente. El registro se conserva en el historial.' },
        actions: (definition.actions ?? crudActions).map(action => {
            if (!['edit', 'delete'].includes(action.id)) return action;
            return {
                ...action,
                available: row => vigenciaEditable(row) && (!action.available || action.available(row)),
                ...(action.id === 'delete' ? {
                    label: 'Cerrar vigencia', icon: 'ban',
                    confirmTitle: '¿Cerrar esta vigencia?',
                    confirmLabel: 'Configuración cuya vigencia vas a cerrar',
                    message: 'La configuración se conservará en el historial. Dejará de estar disponible para nuevos registros que la requieran hasta que se cree una nueva.'
                } : { message: undefined })
            };
        }),
        formFields: (values, catalogos, registro) => definition.fields.map(field => ({
            ...field, disabled: field.disabled || Boolean(registro && camposAmbito.includes(field.name))
        })),
        prepare: (values, catalogos, registro, action) => {
            const data = definition.prepare(values, catalogos, registro, action);
            for (const key of ['fecha_inicio', 'fecha_fin', 'vigente_desde', 'vigente_hasta', 'estado']) delete data[key];
            if (registro) for (const key of camposAmbito) {
                if (Object.hasOwn(data, key)) data[key] = registro[key];
            }
            return data;
        },
        filters: [
            ...(definition.filters ?? []).filter(filter => filter.name !== 'estado'),
            {
                name: 'vigencia', label: 'Vigencia', type: 'select',
                options: ['Vigente', 'Finalizada', 'Futura'].map(value => ({ value, label: value })),
                matches: (row, value) => estadoVigencia(row) === value
            }
        ]
    };
}
