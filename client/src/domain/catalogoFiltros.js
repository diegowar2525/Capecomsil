export const normalizar = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const ordenEtiquetas = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
export const compararOpciones = (a, b) =>
    ordenEtiquetas.compare(a.etiquetaOrden ?? a.label, b.etiquetaOrden ?? b.label)
    || ordenEtiquetas.compare(a.label, b.label);

export const filtroEstado = {
    name: 'estado', label: 'Estado', type: 'select',
    options: [{ value: 'true', label: 'Activo' }, { value: 'false', label: 'Inactivo' }]
};

export function opcionesFiltro(filter, data) {
    if (filter.options) return filter.options;
    const opciones = new Map();
    for (const row of data) {
        const value = row[filter.field ?? filter.name];
        if (value === null || value === undefined || value === '') continue;
        opciones.set(String(value), String(row[filter.labelKey] ?? value));
    }
    return [...opciones].map(([value, label]) => ({ value, label }))
        .sort(compararOpciones);
}

export function filtrarOrdenarCatalogo(data, { columns, rowKey, filters = [], search = '', values = {}, order = 'desc', compare }) {
    const query = normalizar(search);
    return data.filter((row) => {
        if (query && !columns.some(({ key }) => normalizar(row[key]).includes(query))) return false;
        return filters.every((filter) => {
            const selected = values[filter.name];
            if (selected === '' || selected == null) return true;
            if (filter.matches) return filter.matches(row, selected);
            const actual = row[filter.field ?? filter.name];
            if (filter.operator === 'presence') return String(actual !== null && actual !== undefined && String(actual).trim() !== '') === String(selected);
            if (filter.type === 'date' || filter.type === 'month') {
                const date = String(actual ?? '').slice(0, 10);
                if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
                const value = filter.type === 'month' ? date.slice(0, 7) : date;
                if (filter.operator === 'from') return value >= selected;
                if (filter.operator === 'to') return value <= selected;
                return value === selected;
            }
            if (filter.operator === 'min' || filter.operator === 'max') {
                if (actual === null || actual === undefined || actual === '') return false;
                if (!Number.isFinite(Number(actual)) || !Number.isFinite(Number(selected))) return false;
                return filter.operator === 'min' ? Number(actual) >= Number(selected) : Number(actual) <= Number(selected);
            }
            return filter.type === 'text' ? normalizar(actual).includes(normalizar(selected)) : String(actual) === String(selected);
        });
    }).sort((a, b) => (compare ? compare(a, b) : Number(a[rowKey]) - Number(b[rowKey])) * (order === 'asc' ? 1 : -1));
}

export function paginarCatalogo(data, page = 1, size = 10) {
    const pageSize = [10, 25, 50].includes(Number(size)) ? Number(size) : 10;
    const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
    const currentPage = Math.min(totalPages, Math.max(1, Math.trunc(Number(page)) || 1));
    const start = (currentPage - 1) * pageSize;
    return {
        rows: data.slice(start, start + pageSize), currentPage, totalPages, pageSize,
        from: data.length ? start + 1 : 0, to: Math.min(start + pageSize, data.length), total: data.length
    };
}
