const zona = 'America/Guayaquil';
const calendario = new Intl.DateTimeFormat('es-EC', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const civil = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;
const fechaISO = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/;

export function fechaUnMesDespues(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return '';
    const fecha = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(fecha.getTime())) return '';
    const dia = fecha.getUTCDate();
    fecha.setUTCDate(1);
    fecha.setUTCMonth(fecha.getUTCMonth() + 1);
    const ultimoDia = new Date(fecha);
    ultimoDia.setUTCMonth(ultimoDia.getUTCMonth() + 1, 0);
    fecha.setUTCDate(Math.min(dia, ultimoDia.getUTCDate()));
    return fecha.toISOString().slice(0, 10);
}

export function mesActual(fecha = new Date()) {
    const { year, month } = Object.fromEntries(calendario.formatToParts(fecha).map(({ type, value }) => [type, value]));
    return `${year}-${month}`;
}

const formatoMes = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const nombreMes = mes => formatoMes.format(new Date(`${mes}-01T12:00:00Z`));

export function mostrarPeriodoMensual(desde, hasta) {
    const meses = [...new Set([desde, hasta].map(value => String(value ?? '').slice(0, 7))
        .filter(value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)))];
    return meses.map(value => {
        const partes = formatoMes.formatToParts(new Date(`${value}-01T12:00:00Z`));
        const mes = partes.find(({ type }) => type === 'month').value;
        const anio = partes.find(({ type }) => type === 'year').value;
        return `${mes[0].toUpperCase()}${mes.slice(1)} ${anio}`;
    }).join(' — ');
}

// Formato de presentación. No utilizar para enviar fechas a la API.
export function mostrarFecha(value, vacio = '—') {
    if (value == null || value === '') return vacio;
    const match = String(value).match(fechaISO);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
}

export function mostrarFechaHora(value, vacio = '—') {
    if (value == null || value === '') return vacio;
    const match = String(value).match(civil);
    if (match) return `${match[3]}/${match[2]}/${match[1]}${match[4] ? ` · ${match[4]}:${match[5]}` : ''}`;
    if (!(value instanceof Date) && !fechaISO.test(String(value))) return String(value);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const p = Object.fromEntries(calendario.formatToParts(date).map(({ type, value }) => [type, value]));
    return `${p.day}/${p.month}/${p.year} · ${p.hour}:${p.minute}`;
}

export function mostrarValorTemporal(column, value) {
    const key = column.key ?? column.name ?? '';
    if (column.type === 'datetime-local' || column.type === 'datetime' || /^(?:vigente_|modalidad_vigente_|fecha_(?:hora|creacion|actualizacion|generacion|confirmacion|envio|anulacion|reapertura|recepcion|inicio_control_km|expiracion|revocacion))/.test(key))
        return mostrarFechaHora(value);
    if (column.type === 'date' || /^(?:fecha(?:_|$)|periodo_(?:inicio|fin)$)/.test(key))
        return mostrarFecha(value);
    return value ?? '—';
}
