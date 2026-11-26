import { InformeImpresion, TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { resumenLiquidacion } from '../domain/impresion.js';
import '../../../styles/components/informe-impresion.css';

const numero = (n, digits = 2) => Number(n ?? 0).toLocaleString('es-EC', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const dinero = n => `$${numero(n)}`;
const fecha = value => value ? value.slice(0, 10).split('-').reverse().join('/') : '—';
const estados = { BORRADOR: 'Borrador', PREPARADA: 'Preparada', CONFIRMADA: 'Confirmada', ANULADA: 'Anulada' };

export function LiquidacionDocumento({ registro: r }) {
    const data = resumenLiquidacion(r.detalles);
    const columnas = [{ key: 'fecha', label: 'Fecha', format: fecha },
    ...data.productos.map(([key, label]) => ({ key, label, numeric: true, format: v => numero((v ?? 0) / 100) })),
    { key: 'total', label: 'Total galones', numeric: true, format: v => numero(v / 100) }];
    return <div className="liquidacion-documento">
        <div className="liquidacion-documento__columnas">
            <section className="liquidacion-documento__diario">
                <h2>Resumen diario de galones</h2>
                <TablaInforme columns={columnas} rows={data.dias} totals={data.totales} />
            </section>
            <section className="liquidacion-documento__resumen">
                <div className="liquidacion-documento__datos">
                    <div><strong>Empresa / Cliente</strong><p>{r.nombre_empresa ?? '—'}</p></div>
                    <div><strong>RUC</strong><p>{r.ruc_empresa ?? '—'}</p></div>
                    <div><strong>Estación de servicio</strong><p>{r.nombre_gasolinera}</p></div>
                    <div><strong>Estado</strong><p className={`liquidacion-documento__estado estado-${r.estado}`}>{estados[r.estado] ?? r.estado}</p></div>
                </div>
                {r.direccion_gasolinera && <p>{r.direccion_gasolinera}</p>}
                {r.estado === 'ANULADA' && <div className="liquidacion-documento__nota"><strong>Liquidación anulada — sin vigencia</strong><p>Motivo: {r.motivo_anulacion ?? '—'}</p></div>}
                <h2>Transporte por terminal</h2>
                {data.terminales.map((t, i) => <section key={i}>
                    <h3>{t.nombre}</h3>
                    <TablaInforme columns={[
                        { key: 'producto', label: 'Producto' },
                        { key: 'galones', label: 'Galones', numeric: true, format: v => numero(v / 100) },
                        { key: 'tarifa', label: 'Tarifa / galón', numeric: true, format: v => `$${numero(v, 4)}` },
                        { key: 'importe', label: 'Importe', numeric: true, format: v => dinero(v / 100) }
                    ]} rows={t.filas} totals={t.filas.reduce((a, v) => ({ galones: a.galones + v.galones, importe: a.importe + v.importe }), { galones: 0, importe: 0 })} />
                </section>)}
                {r.recargos?.length > 0 && <section><h2>Recargos</h2><TablaInforme columns={[
                    { key: 'concepto', label: 'Concepto' }, { key: 'importe', label: 'Importe', numeric: true, format: dinero }
                ]} rows={r.recargos} /></section>}
                <section className="liquidacion-documento__totales">
                    <p><span>Total transportado</span><strong>{numero(r.total_galones)} galones</strong></p>
                    <p><span>Transporte</span><strong>{dinero(r.valor_transporte)}</strong></p>
                    <p><span>Retención ({numero(Number(r.tasa_retencion ?? 0) * 100, 0)}% sobre transporte)</span><strong>− {dinero(r.retencion)}</strong></p>
                    <p><span>Recargos</span><strong>{dinero(r.recargo)}</strong></p>
                    <p className="liquidacion-documento__neto"><span>Total a cobrar</span><strong>{dinero(r.total_liquidacion)}</strong></p>
                </section>
                {r.observacion && <section className="liquidacion-documento__nota"><h2>Observaciones</h2><p>{r.observacion}</p></section>}
                <div className="liquidacion-documento__firmas"><span>Elaborado por</span><span>Recibido por</span></div>
            </section>
        </div>
    </div>;
}

export function LiquidacionImpresion({ registro, preview = false, autoPrint = false, onPrinted }) {
    return <>
        <InformeImpresion autoPrint={autoPrint} onPrinted={onPrinted} title="Liquidación de transporte de combustible"
            subtitle={`N.º ${registro.id_liquidacion} · ${fecha(registro.periodo_inicio)} — ${fecha(registro.periodo_fin)}`}
            generatedAt={new Date().toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })}
            heading="LIQUIDACIÓN" footer={`Liquidación N.º ${registro.id_liquidacion} · ${estados[registro.estado] ?? registro.estado}`}>
            <LiquidacionDocumento registro={registro} />
        </InformeImpresion>
        {preview && <LiquidacionDocumento registro={registro} />}
    </>;
}
