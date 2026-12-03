import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { CostosFiltros } from './components/CostosFiltros.jsx';
import { useCostosOperativos } from './hooks/useCostosOperativos.js';
import { dinero } from '../resumen/domain/resumen.js';
import {
    hoy,
    seleccionCostos,
    resumirCostos
} from './domain/costos-operativos.js';
import { columns, combustibleColumns } from './costos-operativos.columns.js';
import { ejecutarCosto } from './services/costos-operativos.api.js';
import { CostosImpresion } from './components/CostosImpresion.jsx';

import { useMemo } from 'react';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { DataTable } from '../../components/DataTable/DataTable.jsx';
import { CatalogoModal } from '../../components/CatalogoConectado/CatalogoModal.jsx';
import { RowActions } from '../../components/RowActions/RowActions.jsx';
import { accionesCosto } from './costos.actions.js';
import { catalogoCosto } from './costos.catalogo.jsx';
import { TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';

export function CostosViajePage() {
    const { permisos } = useAuth();
    const {
        f,
        setF,
        consulta,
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
    } = useCostosOperativos();
    const puedeResolver =
        permisos.includes('gastos.crear') && permisos.includes('compras.crear');
    const { disponibles, seleccionados, totalEstimado } = seleccionCostos(rows, seleccion);
    const modoSeleccion = puedeResolver && seleccionando;
    const costosVisibles = modoSeleccion ? disponibles : rows;
    const totalesVisibles = modoSeleccion
        ? resumirCostos({ rows: disponibles }).totals
        : totals;
    const cancelarSeleccion = () => { setSeleccion([]); setSeleccionando(false); };
    const modal = useMemo(
        () =>
            dialog
                ? catalogoCosto(dialog, catalogos.proveedores, permisos)
                : null,
        [dialog, catalogos.proveedores, permisos]
    );
    const abrirResolver = (items) =>
        setDialog({ type: 'resolver', rows: items });
    const fuel = (
        <section className="costos-combustible-panel">
            <h2>Estimado de viajes vs. combustible adquirido</h2>
            <NotasDetalle texto="La diferencia incluye combustible que queda en el tanque o fue comprado en otro período, no mide por sí sola un exceso de consumo." />
            <TablaInforme
                columns={combustibleColumns}
                rows={data?.combustible ?? []}
                totals={fuelTotals}
            />
        </section>
    );
    return (
        <section className="costos-operativos">
            <PageHeader
                title="Costos operativos"
                subtitle="Estimaciones, importes reales y seguimiento de pagos. Los viáticos son diarios por chofer y se distribuyen entre sus viajes."
            />
            <CostosFiltros
                {...{ f, cambio, catalogos }}
            />
            {error && <p role="alert">{error}</p>}
            {rows.some(r => r.situacion === 'PENDIENTE_ESTIMACION') && (
                <p role="status">Hay combustible pendiente de estimación. Los totales calculados son parciales; un importe pendiente no equivale a cero.</p>
            )}
            {data?.pendientes_anteriores > 0 && (
                <button
                    className="btn btn-outline"
                    onClick={() => {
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
            {puedeResolver && (
                <div className={`resumen-toolbar${seleccionando ? ' costos-seleccion' : ''}`}>
                    {!seleccionando ? (
                        <button type="button" className="btn btn-outline"
                            disabled={loading || !!error || !disponibles.length}
                            onClick={() => { setSeleccion([]); setSeleccionando(true); }}>
                            Seleccionar costos
                        </button>
                    ) : <>
                        <span role="status" className="costos-seleccion__resumen">
                            {seleccionados.length} seleccionados · Total estimado: {dinero(totalEstimado)}
                        </span>
                        <button type="button" className="btn btn-outline" disabled={loading || !!error || !disponibles.length}
                            onClick={() => setSeleccion(seleccionados.length === disponibles.length ? [] : disponibles.map(r => r.clave))}>
                            {seleccionados.length === disponibles.length && disponibles.length ? 'Deseleccionar todos' : 'Seleccionar todos los disponibles'}
                        </button>
                        <button type="button" className="btn btn-primary" disabled={!seleccionados.length || loading || !!error}
                            onClick={() => abrirResolver(seleccionados)}>
                            Resolver seleccionados ({seleccionados.length})
                        </button>
                        <button type="button" className="btn btn-outline" onClick={cancelarSeleccion}>Cancelar</button>
                    </>}
                </div>
            )}
            <DataTable
                columns={[
                    ...(modoSeleccion
                        ? [
                            {
                                key: 'seleccion',
                                label: 'Seleccionar',
                                table: true,
                                render: (r) =>
                                    r.situacion === 'PENDIENTE_RESOLVER' ? (
                                        <input
                                            aria-label={
                                                'Seleccionar ' + r.clave
                                            }
                                            type="checkbox"
                                            disabled={loading || !!error}
                                            checked={seleccion.includes(
                                                r.clave
                                            )}
                                            onChange={(e) =>
                                                setSeleccion(
                                                    e.target.checked
                                                        ? [
                                                            ...seleccion,
                                                            r.clave
                                                        ]
                                                        : seleccion.filter(
                                                            (k) =>
                                                                k !==
                                                                r.clave
                                                        )
                                                )
                                            }
                                        />
                                    ) : null
                            }
                        ]
                        : []),
                    ...columns,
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
                                            type: 'reabrir',
                                            id: r.clave
                                        });
                                }}
                            />
                        )
                    }
                ]}
                data={costosVisibles}
                totals={totalesVisibles}
                rowKey="clave"
                loading={loading}
                onRowClick={(r) => setDialog({ type: 'detail', id: r.clave })}
            />

            {data && !loading && (
                <>
                    <NotasDetalle texto="Sin costo = $0. Pendiente de resolver = importe real todavía desconocido. Peajes y viáticos en $0 se establecen automáticamente sin costo." />
                    {fuel}
                    <CostosImpresion
                        consulta={consulta}
                        catalogos={catalogos}
                        rows={rows}
                        totals={totals}
                        combustible={data.combustible ?? []}
                        fuelTotals={fuelTotals}
                        disabled={Boolean(error)}
                    />
                </>
            )}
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
                        else if (action.id === 'edit') setDialog({ type: 'reabrir', id, previous: dialog });
                    }}
                    onBack={dialog.previous ? () => setDialog(dialog.previous) : undefined}
                    backLabel="Volver al detalle"
                    onClose={() => setDialog(null)}
                    onSaved={() => {
                        setDialog(null);
                        recargar();
                    }}
                />
            )}
        </section>
    );
}
