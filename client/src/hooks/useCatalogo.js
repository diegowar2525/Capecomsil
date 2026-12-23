import { periodoListado, fechasConsulta } from '../domain/atajosResumen.js';
import { useEffect, useState } from 'react';

export function useCatalogo(api, rowKey) {
    const [state, setState] = useState({ data: [], loading: true, error: '' });
    const [periodo, setPeriodo] = useState(() => periodoListado(api.periodo));
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const filtros = fechasConsulta(periodo);
        if ((filtros.fecha_hasta && filtros.fecha_desde > filtros.fecha_hasta) ||
            filtros.periodo_desde > filtros.periodo_hasta) {
            setState({ data: [], loading: false, error: 'La fecha inicial debe ser anterior o igual a la final.' });
            return;
        }
        api.listar(controller.signal, filtros).then((data) => {
            if (!Array.isArray(data)) throw new Error('El servidor no devolvió un listado válido.');
            if (!controller.signal.aborted) setState({ data, loading: false, error: '' });
        }).catch((error) => {
            if (!controller.signal.aborted) setState({ data: [], loading: false, error: error.message });
        });
        return () => controller.abort();
    }, [api, revision, periodo]);
    const cambiarPeriodo = (name, value) => {
        setState({ data: [], loading: true, error: '' });
        setPeriodo(prev => name ? { ...prev, [name]: value } :
            Object.fromEntries(Object.keys(prev).map(key => [key, ''])));
    };
    const recargar = () => {
        setState({ data: [], loading: true, error: '' });
        setRevision((value) => value + 1);
    };
    const guardar = async (id, data) => {
        const registro = id ? await api.actualizar(id, data) : await api.crear(data);
        setState((previous) => ({ ...previous, data: id
            ? previous.data.map((item) => item[rowKey] === id ? registro : item)
            : [registro, ...previous.data] }));
        return registro;
    };
    const eliminar = async (id, registro) => {
        await api.eliminar(id, registro);
        setState((previous) => ({ ...previous, data: previous.data.filter((item) => item[rowKey] !== id) }));
    };
    const ejecutar = (accion, id, values) => api.ejecutar(accion, id, values);
    const actualizarRegistro = (registro) => setState(previous => ({ ...previous,
        data: previous.data.map(item => item[rowKey] === registro[rowKey] ? { ...item, ...registro } : item)
    }));
    return { ...state, periodo, cambiarPeriodo, recargar, guardar, eliminar, ejecutar, actualizarRegistro };
}
