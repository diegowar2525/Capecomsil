import { Kpis } from '../../../components/Kpis/Kpis.jsx';
import { dinero } from '../../../domain/dinero.js';
import { importeVisual } from '../../../domain/importeVisual.js';
import { promedioFlujoCerrado, saldoClientes } from '../domain/tendencia.js';

function saldoConRango(valor, incierto) {
    if (valor == null) return '—';
    const minimo = Number(valor);
    const diferencia = Number(incierto ?? 0);
    return diferencia > 0 ? dinero(minimo) + ' a ' + dinero(minimo + diferencia) : importeVisual(minimo, 'pendiente');
}

export function IndicadoresDashboard({ meses, totales, clientes, mesEnCurso }) {
    const corte = meses.at(-1);
    const tendencia = promedioFlujoCerrado(meses, mesEnCurso);
    const pendientes = clientes ? saldoClientes(clientes) : null;
    const indicadores = [
        ['Resultado operativo', importeVisual(totales.resultado), totales.resultado < 0 ? 'rojo' : totales.resultado > 0 ? 'verde' : undefined],
        ['Flujo neto', importeVisual(totales.flujo_registrado), totales.flujo_registrado < 0 ? 'rojo' : totales.flujo_registrado > 0 ? 'verde' : undefined],
        ['Costos y gastos', dinero(totales.total_costos), 'rojo'],
        ['Saldo de clientes', pendientes == null ? '—' : dinero(pendientes), 'azul'],
        ['Saldo vencido', saldoConRango(corte.vencido_al_corte, corte.vencido_incierto), Number(corte.vencido_al_corte) + Number(corte.vencido_incierto ?? 0) > 0 ? 'rojo' : undefined],
        ['Por pagar', saldoConRango(corte.proveedores_pendiente_cierre, corte.proveedores_inciertos), Number(corte.proveedores_pendiente_cierre) + Number(corte.proveedores_inciertos ?? 0) > 0 ? 'rojo' : undefined],
        ['Tendencia de flujo', tendencia == null ? '—' : importeVisual(tendencia / 100), 'violeta']
    ];
    return <section className="dashboard-indicadores" aria-label="Indicadores del período">
        <Kpis mostrarIconos={false} items={indicadores.map(([label, valor]) => [label, valor])}
            configuracion={Object.fromEntries(indicadores.map(([label, , color]) => [label, { color }]))} />
    </section>;
}
