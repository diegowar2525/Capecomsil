import { periodoListado } from '../../domain/atajosResumen.js';
import { SeleccionCostosToolbar } from './components/SeleccionCostosToolbar.jsx';
import { avisarOperacion } from '../../services/avisos-operacion.js';
import { CostosFiltros } from './components/CostosFiltros.jsx';
import { useCostosOperativos } from './hooks/useCostosOperativos.js';
import {
    hoy,
    seleccionCostos,
    seleccionarClavesCostos,
    MAX_COSTOS_RESOLUCION
} from './domain/costos-operativos.js';
import { gestionColumns } from './costos-operativos.columns.js';
import { ejecutarCosto } from './services/costos-operativos.api.js';

import { useMemo } from 'react';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { Listado } from '../../components/Listado/Listado.jsx';
import { CatalogoPaginacion } from '../../components/CatalogoConectado/CatalogoPaginacion.jsx';
import { useCatalogoFiltros } from '../../hooks/useCatalogoFiltros.js';
import { CatalogoModal } from '../../components/CatalogoConectado/CatalogoModal.jsx';
import { RowActions } from '../../components/RowActions/RowActions.jsx';
import { accionesCosto } from './costos.actions.js';
import { catalogoCosto } from './costos.catalogo.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';

export function CostosViajePage() {
    const { permisos } = useAuth();
    const {
        f,
        setF,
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
        cambio,
        recargar
    } = useCostosOperativos();
    const puedeResolver =
        permisos.includes('gastos.crear') && permisos.includes('compras.crear');
    const modoSeleccion = puedeResolver && seleccionando;
    const costosVisibles = modoSeleccion ? rows.filter(r => r.situacion === 'PENDIENTE_RESOLVER' ||
        (r.situacion === 'RECIBO_MECHITA' && r.id_recibo_mechita)) : rows;
    const state = useCatalogoFiltros(costosVisibles, gestionColumns, 'clave', [], {}, undefined, {
        initialOrder: 'desc',
        compare: (a, b) => a.fecha.localeCompare(b.fecha) || a.clave.localeCompare(b.clave, 'es', { numeric: true })
    });
    const { disponibles, seleccionados, pendientes, vinculados, puedeAgruparConRecibo, recibosCompatibles, totalEstimado } = seleccionCostos(state.visible, seleccion);
    const cancelarSeleccion = () => { setSeleccion([]); setSeleccionando(false); };
    const reset = () => {
        state.reset();
        const mes = periodoListado('fecha', '');
        setF({ desde: mes.fecha_desde, hasta: mes.fecha_hasta, situacion: '', concepto: '', id_vehiculo: '', id_chofer: '' });
    };
    const cambiarFiltro = (event) => { state.setPage(1); cambio(event); };
    const cambiarBusqueda = (value) => { cancelarSeleccion(); state.setSearch(value); };
    const MAX_COSTOS = MAX_COSTOS_RESOLUCION;
    const pendientesPagina = state.pagination.rows.filter(r => r.situacion === 'PENDIENTE_RESOLVER');
    const clavesPagina = pendientesPagina.map(r => r.clave);
    const haySeleccionPagina = clavesPagina.some(k => seleccion.includes(k));
    const seleccionarGrupo = (checked) =>
        setSeleccion(actual => seleccionarClavesCostos(actual, clavesPagina, checked));
    const modal = useMemo(
        () =>
            dialog
                ? catalogoCosto(dialog, catalogos.proveedores, permisos)
                : null,
        [dialog, catalogos.proveedores, permisos]
    );
    const abrirResolver = (items) => {
        const reciboExistente = items.find(r => r.situacion === 'RECIBO_MECHITA' && r.id_recibo_mechita);
        setDialog(reciboExistente
            ? { type: 'agrupar', id: reciboExistente.clave, rows: items }
            : { type: 'resolver', rows: items });
    };
    return (
        <section className="costos-operativos">
            <PageHeader
                title="Costos operativos"
                subtitle="Gestión, resolución y seguimiento de los costos de operación."
            />
            <CostosFiltros
                {...{ f, catalogos, rows: costosVisibles, loading, error, recargar, reset }}
                cambio={cambiarFiltro}
                state={{ ...state, setSearch: cambiarBusqueda }}
                disabled={Boolean(dialog)}
            />

            {rows.some(r => r.situacion === 'PENDIENTE_ESTIMACION') && (
                <p role="status">Hay combustible pendiente de estimación. Un importe pendiente no equivale a cero.</p>
            )}
            {data?.pendientes_anteriores > 0 && (
                <button
                    className="btn btn-outline"
                    onClick={() => {
                        state.setPage(1);
                        const previo = {
                            ...f,
                            desde: '1900-01-01',
                            hasta: hoy(),
                            situacion: 'PENDIENTE_RESOLVER'
                        };
                        setF(previo);
                    }}
                >
                    {data.pendientes_anteriores} pendientes anteriores · Revisar
                </button>
            )}
            {puedeResolver && <SeleccionCostosToolbar
                {...{ modoSeleccion, loading, error, disponibles, seleccionados, totalEstimado,
                    MAX_COSTOS, pendientesPagina, clavesPagina, seleccion, haySeleccionPagina,
                    seleccionarGrupo, abrirResolver, cancelarSeleccion, pendientesSeleccionados: pendientes,
                    vinculadosSeleccionados: vinculados, puedeAgruparConRecibo, recibosCompatibles }}
                onIniciar={() => {
                    setSeleccion([]);
                    state.setPage(1);
                    if (f.situacion) setF({ ...f, situacion: '' });
                    setSeleccionando(true);
                }}
            />}
            <Listado
                columns={[
                    ...(modoSeleccion
                        ? [
                            {
                                key: 'seleccion',
                                label: 'Seleccionar',
                                table: true,
                                render: (r) =>
                                    (r.situacion === 'PENDIENTE_RESOLVER' || (r.situacion === 'RECIBO_MECHITA' && r.id_recibo_mechita)) ? (
                                        <input
                                            aria-label={
                                                'Seleccionar ' + r.clave
                                            }
                                            type="checkbox"
                                            disabled={loading || !!error || (!seleccion.includes(r.clave) && seleccion.length >= MAX_COSTOS)}
                                            checked={seleccion.includes(
                                                r.clave
                                            )}
                                            onChange={(e) =>
                                                setSeleccion(actual => seleccionarClavesCostos(actual, [r.clave], e.target.checked))
                                            }
                                        />
                                    ) : null
                            }
                        ]
                        : []),
                    ...gestionColumns,
                    {
                        key: 'actions',
                        label: 'Acciones',
                        render: (r) => (
                            <RowActions
                                actions={accionesCosto(r, permisos)}
                                onAction={(action) => {
                                    if (action.id === 'resolver')
                                        abrirResolver([r]);
                                    else if (r.factura)
                                        window.location.hash =
                                            '/facturas-proveedores?detalle=' +
                                            r.factura;
                                    else
                                        setDialog({
                                            type: r.situacion === 'RECIBO_MECHITA' && r.id_recibo_mechita
                                                ? 'corregir'
                                                : 'reabrir',
                                            id: r.clave
                                        });
                                }}
                            />
                        )
                    }
                ]}
                data={state.pagination.rows}
                pagination={<CatalogoPaginacion state={state} disabled={Boolean(dialog)} />}
                error={error}
                rowKey="clave"
                loading={loading}
                onRowClick={(r) => setDialog({ type: 'detail', id: r.clave })}
            />

            {modal && (
                <CatalogoModal
                    key={dialog.type + ':' + (dialog.id ?? 'batch')}
                    definition={modal.definition}
                    action={modal.action}
                    id={dialog.id}
                    ejecutar={ejecutarCosto}
                    onAction={(action, id, registro) => {
                        if (action.id === 'resolver') setDialog({ type: 'resolver', rows: [registro.costoOriginal], previous: dialog });
                        else if (action.id === 'edit' && registro.factura)
                            window.location.hash = '/facturas-proveedores?detalle=' + registro.factura;
                        else if (action.id === 'edit') setDialog({
                            type: registro.situacion_original === 'RECIBO_MECHITA' && registro.id_recibo_mechita
                                ? 'corregir'
                                : 'reabrir',
                            id,
                            previous: dialog
                        });
                    }}
                    onBack={dialog.previous ? () => setDialog(dialog.previous) : undefined}
                    backLabel="Volver al detalle"
                    onClose={() => setDialog(null)}
                    onSaved={(accion) => {
                        setDialog(null);
                        avisarOperacion(accion);
                        recargar();
                    }}
                />
            )}
        </section>
    );
}
