import { useEffect, useState } from 'react';
import { cambiarVehiculoChofer } from '../../../domain/choferHabitual.js';
import { hoy, resumirCostos } from '../domain/costos-operativos.js';
import {
    consultarCostos,
    cargarCatalogosCostos
} from '../services/costos-operativos.api.js';
export function useCostosOperativos() {
    const [f, setF] = useState({
        desde: hoy(),
        hasta: hoy(),
        situacion: '',
        id_vehiculo: '',
        id_chofer: '',
        concepto: ''
    });
    const [consulta, actualizarConsulta] = useState(f);
    const [data, setData] = useState(null),
        [error, setError] = useState(''),
        [loading, setLoading] = useState(true);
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
        consultarCostos(consulta, abort.signal)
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
    }, [consulta, version]);
    const iniciarConsulta = () => {
        setLoading(true);
        setError('');
        setSeleccion([]);
    };
    const setConsulta = (values) => {
        iniciarConsulta();
        actualizarConsulta({ ...values });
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
        consulta,
        setConsulta,
        data,
        error,
        loading,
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
