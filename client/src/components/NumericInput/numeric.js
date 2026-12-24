// Por defecto un separador único es decimal. Los campos que usan miles con punto
// reconocen grupos completos de tres dígitos.
export function parseNumeric(text, { dotThousands = false } = {}) {
    const raw = String(text).trim().replace(/^\$\s*/, '');
    if (!raw) return '';
    let normalized = raw;
    if (raw.includes(',') && raw.includes('.')) {
        const decimal = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? ',' : '.';
        const group = decimal === ',' ? '.' : ',';
        const [whole, fraction, extra] = raw.split(decimal);
        const parts = whole.split(group);
        if (extra !== undefined || !/^-?\d{1,3}$/.test(parts[0]) || parts.slice(1).some(p => !/^\d{3}$/.test(p)) || !/^\d+$/.test(fraction)) return null;
        normalized = parts.join('') + '.' + fraction;
    } else if (dotThousands && /^-?[1-9]\d{0,2}(?:\.\d{3})+$/.test(raw)) {
        normalized = raw.replaceAll('.', '');
    } else normalized = raw.replace(',', '.');
    return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) && Number.isFinite(Number(normalized)) ? normalized : null;
}

export function numericError(value, { required, min, max, decimals = 2, step } = {}) {
    if (value === '') return required ? 'Completa este campo.' : '';
    if (value === null) return 'Ingresa un número válido.';
    if ((value.split('.')[1] || '').length > decimals) return `Usa como máximo ${decimals} decimales.`;
    const number = Number(value);
    if (min != null && number < Number(min)) return `El valor mínimo es ${min}.`;
    if (max != null && number > Number(max)) return `El valor máximo es ${max}.`;
    if (step && step !== 'any') {
        const steps = (number - Number(min ?? 0)) / Number(step);
        if (Math.abs(steps - Math.round(steps)) > 1e-7) return `Ingresa un valor en incrementos de ${step}.`;
    }
    return '';
}

export function formatNumeric(value, decimals, money, grouping = true) {
    if (value === '' || value == null) return '';
    const [whole, fraction = ''] = String(value).split('.');
    const grouped = grouping ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : whole;
    const digits = money ? fraction.padEnd(decimals === 20 ? 2 : decimals, '0') : fraction.replace(/0+$/, '');
    // En campos de alta precisión, exponer el separador decimal al agrupar enteros.
    return grouped + (digits ? ',' + digits : decimals > 2 && grouped !== whole ? ',0' : '');
}

// Shared field semantics; explicit numeric options can override these defaults.
export function numericOptions({ name = '', step, numeric } = {}) {
    const field = name.replace(/_(min|max)$/, '');
    const integer = ['anio', 'numero_detalle'].includes(field);
    const money = /^(monto|importe|precio|valor)(_|$)/.test(field) || ['descuento', 'adicional_dia_especial'].includes(field);
    let unit;
    if (field === 'consumo_galones_km') unit = 'gal/km';
    else if (field.startsWith('porcentaje')) unit = '%';
    else if (/kilomet|(^|_)km($|_)/.test(field)) unit = 'km';
    else if (!money && /galones|capacidad_(transporte|combustible)|saldo_inicial|nivel_real/.test(field)) unit = 'gal';
    let decimals = integer ? 0 : 2;
    if (step === 'any' && !integer) decimals = 20;
    else if (step != null && step !== 'any') {
        const [mantissa, exponent = '0'] = String(step).toLowerCase().split('e');
        decimals = Math.max(0, (mantissa.split('.')[1] || '').length - Number(exponent));
    }
    const options = { money, unit, decimals, grouping: !integer, ...numeric };
    return { dotThousands: options.grouping && options.decimals <= 2, ...options };
}
