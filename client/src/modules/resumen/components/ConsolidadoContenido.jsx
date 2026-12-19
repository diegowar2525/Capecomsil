import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { KpisResumen } from './KpisResumen.jsx';
import { importeVisual, ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { nombreMes } from '../../../domain/fechas.js';
import { importeCierre } from '../domain/importe-cierre.js';
import { resultadoOperaciones, sumarImportes, totalesFacturacionMensual } from '../domain/resumen.js';

const columnasPeriodo = [
    { key: 'mes', label: 'Mes', format: nombreMes },
    { key: 'cantidad_viajes', label: 'Viajes', numeric: true },
    ...[['ingresos', 'Ingresos'], ['total_costos', 'Costos y gastos'],
    ['resultado', 'Resultado'], ['cobros', 'Cobrado en el mes'], ['desembolsos', 'Desembolsos'], ['flujo_registrado', 'Flujo neto']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : importeVisual })),
    { key: 'total_cobrable', label: 'Generado por los servicios del mes', numeric: true, format: ingresoVisual },
    { key: 'total_cobrado', label: 'Cobrado hasta el vencimiento', numeric: true, format: (value, row) => importeCierre(value, row.incierto, ingresoVisual) },
    { key: 'pendiente', label: 'Por cobrar', numeric: true, format: (value, row) => importeCierre(value, row.incierto) },
    { key: 'proveedores_pendiente_cierre', label: 'Por pagar al fin del mes siguiente', numeric: true, format: (value, row) => importeCierre(value, row.proveedores_inciertos) }
];

const gruposConsolidado = [
    { label: 'Actividad', span: 2, tone: 'actividad' },
    { label: 'Operación', span: 3, tone: 'operacion' },
    { label: 'Movimientos de dinero', span: 3, tone: 'movimientos' },
    { label: 'Facturación y cobros por servicio', span: 3, tone: 'saldos' },
    { label: 'Proveedores', span: 1, tone: 'proveedores' }
];

export function ConsolidadoContenido({ data, onVerMes }) {
    const { meses, totales } = data;
    const filas = meses.map(mes => {
        const facturacion = totalesFacturacionMensual(mes);
        const ingresos = facturacion.total_cobrable;
        return { ...mes, ...facturacion, ingresos, resultado: resultadoOperaciones(ingresos, mes.total_costos) };
    });
    const totalesServicios = sumarImportes(filas, ['total_cobrable', 'total_cobrado', 'pendiente', 'incierto', 'resultado']);
    const columnas = columnasPeriodo.map(column => column.key === 'mes' && onVerMes
        ? { ...column, format: mes => <button type="button" className="resumen-enlace-mes"
            onClick={() => onVerMes(mes)}><span>{nombreMes(mes)}</span></button> }
        : column);
    const signo = valor => Number(valor) < 0 ? 'rojo' : Number(valor) > 0 ? 'verde' : undefined;
    return <div className="resumen-consolidado">
        <KpisResumen estados={{
            'Resultado del período': { color: signo(totalesServicios.resultado) },
            'Flujo neto': { color: signo(totales.flujo_registrado) }
        }} items={[
            ['Ingresos', ingresoVisual(totalesServicios.total_cobrable)],
            ['Costos y gastos', salidaVisual(totales.total_costos)],
            ['Resultado del período', importeVisual(totalesServicios.resultado)],
            ['Flujo neto', importeVisual(totales.flujo_registrado)]
        ]} />
        <section className="resumen-panel">
            <h2>Totales del período</h2>
            <TablaInforme columns={columnas} groups={gruposConsolidado} rows={filas}
                totals={{ ...totales, ...totalesServicios, ingresos: totalesServicios.total_cobrable }} />
        </section>
    </div>;
}
