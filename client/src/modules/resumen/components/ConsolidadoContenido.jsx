import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { KpisResumen } from './KpisResumen.jsx';
import { importeVisual, ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { nombreMes } from '../../../domain/fechas.js';
import { importeCierre } from '../domain/importe-cierre.js';

const columnasPeriodo = [
    { key: 'mes', label: 'Mes', format: nombreMes },
    { key: 'cantidad_viajes', label: 'Viajes', numeric: true },
    ...[['ingresos_viajes', 'Ingresos'], ['total_costos', 'Costos y gastos'],
    ['resultado', 'Resultado'], ['cobros', 'Total cobrado'], ['desembolsos', 'Desembolsos'], ['flujo_registrado', 'Flujo neto']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : importeVisual })),
    { key: 'cobros_pendientes', label: 'Por cobrar', numeric: true, format: (value, row) => importeCierre(value, row.cobros_inciertos) },
    { key: 'proveedores_pendiente_cierre', label: 'Por pagar', numeric: true, format: (value, row) => importeCierre(value, row.proveedores_inciertos) }
];

const gruposConsolidado = [
    { label: 'Actividad', span: 2 },
    { label: 'Operación', span: 3 },
    { label: 'Movimientos de dinero', span: 3 },
    { label: 'Saldos', span: 2 }
];

export function ConsolidadoContenido({ data, onVerMes }) {
    const { meses, totales } = data;
    const columnas = columnasPeriodo.map(column => column.key === 'mes' && onVerMes
        ? { ...column, format: mes => <button type="button" className="resumen-enlace-mes"
            onClick={() => onVerMes(mes)}>{nombreMes(mes)}</button> }
        : column);
    const signo = valor => Number(valor) < 0 ? 'rojo' : Number(valor) > 0 ? 'verde' : undefined;
    return <div className="resumen-consolidado">
        <KpisResumen estados={{
            'Resultado del período': { color: signo(totales.resultado) },
            'Flujo neto': { color: signo(totales.flujo_registrado) }
        }} items={[
            ['Ingresos por viajes', ingresoVisual(totales.ingresos_viajes)],
            ['Costos y gastos', salidaVisual(totales.total_costos)],
            ['Resultado del período', importeVisual(totales.resultado)],
            ['Flujo neto', importeVisual(totales.flujo_registrado)]
        ]} />
        <section className="resumen-panel">
            <h2>Totales del período</h2>
            <TablaInforme columns={columnas} groups={gruposConsolidado} rows={meses}
                totals={{ ...totales, cobros_pendientes: null, proveedores_pendiente_cierre: null }} />
        </section>
    </div>;
}
