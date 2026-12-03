// Formato de presentación. No utilizar para enviar fechas a la API.
const zona = 'America/Guayaquil';
const calendario = new Intl.DateTimeFormat('es-EC', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const civil = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;
const fechaISO = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/;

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
