import { CostosFiltros } from './components/CostosFiltros.jsx';
import { useCostosOperativos } from './hooks/useCostosOperativos.js';
import { hoy } from './domain/costos-operativos.js';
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
    } = useCostosOperativos();
    const puedeResolver =
        permisos.includes('gastos.crear') && permisos.includes('compras.crear');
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
        <>
            <h2>Estimado de viajes vs. combustible adquirido</h2>
            <p>
                La diferencia incluye combustible que queda en el tanque o fue
                comprado en otro período; no mide por sí sola un exceso de
                consumo.
            </p>
            <TablaInforme
                columns={combustibleColumns}
                rows={data?.combustible ?? []}
                totals={fuelTotals}
            />
        </>
    );
    return (
        <section className="resumen-page costos-operativos">
            <PageHeader
                title="Costos operativos"
                subtitle="Estimaciones, importes reales y seguimiento de pagos. Los viáticos son diarios por chofer y se distribuyen entre sus viajes."
            />
            <CostosFiltros
                {...{ f, setConsulta, cambio, catalogos, loading }}
            />
            {error && <p role="alert">{error}</p>}
            {data?.pendientes_anteriores > 0 && (
                <button
                    className="btn btn-outline"
                    onClick={() => {
                        const previo = {
                            ...f,
                            desde: '1900-01-01',
                            hasta: hoy(),
                            situacion: ''
                        };
                        setF(previo);
                        setConsulta(previo);
                    }}
                >
                    {data.pendientes_anteriores} pendientes anteriores · Revisar
                </button>
            )}
            <div className="resumen-toolbar">
                {puedeResolver && (
                    <button
                        className="btn btn-primary"
                        disabled={!seleccion.length || loading}
                        onClick={() =>
                            abrirResolver(
                                rows.filter((r) => seleccion.includes(r.clave))
                            )
                        }
                    >
                        Resolver seleccionados ({seleccion.length})
                    </button>
                )}
            </div>
            <DataTable
                columns={[
                    ...(puedeResolver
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
                data={rows}
                totals={totals}
                rowKey="clave"
                loading={loading}
                onRowClick={(r) => setDialog({ type: 'detail', id: r.clave })}
            />

            {data && !loading && (
                <>
                    <p>
                        El total real suma únicamente importes conocidos. Sin
                        costo = real $0. Pendiente de resolver = importe real
                        todavía desconocido. Remuneraciones automáticas; no
                        requieren resolución.
                    </p>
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
