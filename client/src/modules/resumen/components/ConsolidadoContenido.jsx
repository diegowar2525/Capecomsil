import { PanelInforme } from '../../../components/PanelInforme/PanelInforme.jsx';
import { TablaInforme } from '../../../components/TablaInforme/TablaInforme.jsx';
import { KpisResumen } from './KpisResumen.jsx';
import { importeFactura, importeVisual, ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { nombreMes } from '../../../domain/fechas.js';
import { importeCierre } from '../domain/importe-cierre.js';
import { resultadoOperaciones, sumarImportes, totalesFacturacionMensual, totalesFacturasCobrosMes } from '../domain/resumen.js';

const columnasPeriodo = [
    { key: 'mes', label: 'Mes', format: nombreMes },
    { key: 'cantidad_viajes', label: 'Viajes', numeric: true },
    ...[['ingresos', 'Ingresos'], ['total_costos', 'Costos globales'],
    ['resultado', 'Resultado'], ['cobros', 'Cobrado en el mes'], ['desembolsos', 'Desembolsos'], ['flujo_registrado', 'Flujo neto']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : importeVisual })),
    { key: 'valor_factura', label: 'Valor emitido', numeric: true, format: importeFactura('verde') },
    { key: 'retencion', label: 'Retención', numeric: true, format: importeFactura('morado') },
    { key: 'valor_neto', label: 'Neto emitido', numeric: true, format: importeFactura('verde') },
    { key: 'pendiente', label: 'Pendiente al cierre', numeric: true, format: (value, row) =>
        importeCierre(Number(value) - Number(row.saldo_incierto ?? 0), row.saldo_incierto) },
    { key: 'proveedores_pendiente_cierre', label: 'Por pagar al fin del mes siguiente', numeric: true, format: (value, row) => importeCierre(value, row.proveedores_inciertos) }
];

const gruposConsolidado = [
    { label: 'Actividad', span: 2, tone: 'actividad' },
    { label: 'Operación', span: 3, tone: 'operacion' },
    { label: 'Movimientos de dinero', span: 3, tone: 'movimientos' },
    { label: 'Facturas emitidas y cobros del mes', span: 4, tone: 'saldos' },
    { label: 'Proveedores', span: 1, tone: 'proveedores' }
];

export function ConsolidadoContenido({ data, onVerMes }) {
    const { meses, totales } = data;
    const filas = meses.map(mes => {
        const facturacion = totalesFacturacionMensual(mes);
        const ingresos = facturacion.total_cobrable;
        const costos = mes.costos_globales ?? mes.total_costos;
        return { ...mes, ...totalesFacturasCobrosMes(mes.facturas_cobros_mes),
            ingresos, total_costos: costos, resultado: resultadoOperaciones(ingresos, costos) };
    });
    const totalesResumen = sumarImportes(filas, ['total_costos', 'ingresos', 'resultado', 'valor_factura', 'retencion', 'valor_neto']);
    const columnas = columnasPeriodo.map(column => column.key === 'mes' && onVerMes
        ? { ...column, format: mes => <button type="button" className="resumen-enlace-mes"
            onClick={() => onVerMes(mes)}><span>{nombreMes(mes)}</span></button> }
        : column);
    const signo = valor => Number(valor) < 0 ? 'rojo' : Number(valor) > 0 ? 'verde' : undefined;
    return <div className="resumen-consolidado">
        <KpisResumen estados={{
            'Resultado del período': { color: signo(totalesResumen.resultado) },
            'Flujo neto': { color: signo(totales.flujo_registrado) }
        }} items={[
            ['Ingresos', ingresoVisual(totalesResumen.ingresos)],
            ['Costos globales', salidaVisual(totalesResumen.total_costos)],
            ['Resultado del período', importeVisual(totalesResumen.resultado)],
            ['Flujo neto', importeVisual(totales.flujo_registrado)]
        ]} />
        <PanelInforme title="Totales del período">
            <TablaInforme columns={columnas} groups={gruposConsolidado} rows={filas}
                totals={{ ...totales, ...totalesResumen }} />
        </PanelInforme>
    </div>;
}
