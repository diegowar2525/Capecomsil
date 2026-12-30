import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { useEffect, useState } from 'react';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { dinero } from '../../../domain/dinero.js';
import { consultarFacturasRendicion } from '../services/costos-operativos.api.js';

export function FormularioResolucionCostos({ fields, form, saving, rows }) {
    const [facturas, setFacturas] = useState(null);
    const [error, setError] = useState('');
    const existente = form.values.resolucion === 'FACTURA_EXISTENTE';
    useEffect(() => {
        if (!existente) return;
        const ctrl = new AbortController();
        setFacturas(null);
        setError('');
        consultarFacturasRendicion(ctrl.signal).then(data => {
            if (!ctrl.signal.aborted) setFacturas(data);
        }).catch(e => { if (!ctrl.signal.aborted) setError(e.message); });
        return () => ctrl.abort();
    }, [existente]);

    const opciones = (facturas ?? []).map(f => ({
        value: String(f.id_factura_proveedor),
        label: `${f.proveedor} · ${f.numero_factura} · Por rendir ${dinero(f.saldo_por_rendir)}`
    }));
    const factura = existente && facturas?.find(f => String(f.id_factura_proveedor) === String(form.values.id_factura_proveedor));
    const lote = rows.reduce((suma, _, i) => suma + Math.round(Number(form.values[`importe_${i}`] || 0) * 100), 0) / 100;
    return <>
        {form.values.resolucion === 'RECIBO_MECHITA' ? <NotasDetalle
            texto="Se registrará un único recibo de Mechita para todos los costos seleccionados. Introduce el importe correspondiente a cada costo; la suma será el total respaldado por ese recibo. No resuelvas cada costo por separado." />
            : form.values.resolucion !== 'SIN_COSTO' && <NotasDetalle
            texto="El costo se reconoce en el mes del viaje o del viático. El desembolso aparece en el mes del pago registrado." />}
        {existente && (!facturas || !facturas.length) && (
            error ? <p role="alert">{error}</p>
                : facturas ? <p role="status">No hay facturas disponibles con saldo por rendir.</p>
                : <IndicadorCarga etiqueta="Cargando facturas…" compacto />
        )}
        <CatalogoForm fields={fields.map(f => f.name === 'id_factura_proveedor' ? { ...f, options: opciones } : f)}
            values={form.values} change={form.change} saving={saving} />
        {form.values.resolucion === 'RECIBO_MECHITA' && rows.length > 1 && (
            <p className="costo-lote-total" aria-live="polite">
                Total del único recibo: <strong>{dinero(lote)}</strong> para {rows.length} costos.
            </p>
        )}
        {factura && <div aria-live="polite">
            <p>Aplicado {dinero(factura.aplicado)} · Por rendir {dinero(factura.saldo_por_rendir)}</p>
            {lote > Number(factura.saldo_por_rendir)
                ? <p role="alert">Los costos seleccionados superan el saldo por rendir.</p>
                : <p>Saldo después de vincular {dinero(Number(factura.saldo_por_rendir) - lote)}</p>}
        </div>}
    </>;
}
