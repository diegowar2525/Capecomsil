import { useState } from 'react';
import { filtrarOrdenarCatalogo, paginarCatalogo } from '../domain/catalogoFiltros.js';

export function useCatalogoFiltros(data, columns, rowKey, filters, initialValues = {}, transformChange, options = {}, { periodo, cambiarPeriodo } = {}) {
    const [search, updateSearch] = useState('');
    const [local, setValues] = useState(initialValues);
    const values = periodo ? { ...local, ...periodo } : local;
    const [order, updateOrder] = useState(options.initialOrder ?? 'desc');
    const [page, setPage] = useState(1);
    const [pageSize, updatePageSize] = useState(10);
    const setSearch = (value) => { updateSearch(value); setPage(1); };
    const setOrder = (value) => { updateOrder(value); setPage(1); };
    const setPageSize = (value) => { updatePageSize(Number(value)); setPage(1); };
    const change = (name, value) => {
        if (periodo && Object.hasOwn(periodo, name)) cambiarPeriodo(name, value);
        else setValues(previous => transformChange ? transformChange(previous, name, value) : { ...previous, [name]: value });
        setPage(1);
    };
    const reset = () => {
        updateSearch('');
        setValues({});
        if (periodo) cambiarPeriodo();
        updateOrder(options.initialOrder ?? 'desc');
        setPage(1);
    };
    const count = filters.filter(({ name }) => (values[name] ?? '') !== '').length;
    const active = Boolean(search.trim() || count);
    const visible = filtrarOrdenarCatalogo(data, { columns, rowKey, filters, search, values, order, compare: options.compare });
    const pagination = paginarCatalogo(visible, page, pageSize);
    return { search, setSearch, values, change, order, setOrder, reset, active, count, visible, pagination, setPage, setPageSize };
}
