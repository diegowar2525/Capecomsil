import { periodoDesdeHash } from '../../../domain/atajosResumen.js';
import { useEffect, useState } from 'react';
import { cambiarVehiculoChofer } from '../../../domain/choferHabitual.js';
import { hoy, resumirCostos } from '../domain/costos-operativos.js';
import {
    consultarCostos,
    cargarCatalogosCostos
} from '../services/costos-operativos.api.js';
export function useCostosOperativos() {
    const periodo = periodoDesdeHash();
    const [f, actualizarFiltros] = useState({
        desde: periodo?.fecha_desde ?? hoy(),
        hasta: periodo?.fecha_hasta ?? hoy(),
        situacion: !periodo || periodo.pendientes ? 'PENDIENTE_RESOLVER' : '',
        id_vehiculo: '',
        id_chofer: '',
        concepto: ''
    });
    const [data, setData] = useState(null),
        [error, setError] = useState(''),
        [loading, setLoading] = useState(true);
    const [seleccionando, setSeleccionando] = useState(false);
    const [version, setVersion] = useState(0),
        [seleccion, setSeleccion] = useState([]),
        [dialog, setDialog] = useState(null);
    const [catalogos, setCatalogos] = useState({
        vehiculos: [],
        choferes: [],
        proveedores: []
    });
    useEffect(() => {
        const abort = new AbortController();
        cargarCatalogosCostos(abort.signal)
            .then((value) => {
                if (!abort.signal.aborted) setCatalogos(value);
            })
            .catch((e) => {
                if (!abort.signal.aborted) setError(e.message);
            });
        return () => abort.abort();
    }, []);
    useEffect(() => {
        const abort = new AbortController();
        consultarCostos(f, abort.signal)
            .then((value) => {
                if (!abort.signal.aborted) setData(value);
            })
            .catch((e) => {
                if (!abort.signal.aborted) {
                    setError(e.message);
                    setData(null);
                }
            })
            .finally(() => {
                if (!abort.signal.aborted) setLoading(false);
            });
        return () => abort.abort();
    }, [f, version]);
    const iniciarConsulta = () => {
        setLoading(true);
        setError('');
        setSeleccion([]);
        setSeleccionando(false);
    };
    const setF = (values) => {
        iniciarConsulta();
        actualizarFiltros(values);
    };
    const recargar = () => {
        iniciarConsulta();
        setVersion((v) => v + 1);
    };
    const { rows, totals, fuelTotals } = resumirCostos(data);
    const cambio = (e) => {
        const { name, value } = e.target;
        setF((actual) =>
            cambiarVehiculoChofer(
                actual,
                name,
                value,
                catalogos.vehiculos,
                catalogos.choferes
            )
        );
    };
    return {
        f,
        setF,
        consulta: f,
        data,
        error,
        loading,
        seleccionando,
        setSeleccionando,
        seleccion,
        setSeleccion,
        dialog,
        setDialog,
        catalogos,
        rows,
        totals,
        fuelTotals,
        cambio,
        recargar
    };
}
