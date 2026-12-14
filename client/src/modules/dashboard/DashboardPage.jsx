import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { enlaceMes } from '../../domain/atajosResumen.js';
import { dinero } from '../../domain/dinero.js';
import { nombreMes } from '../resumen/domain/resumen.js';
import { mesActual } from '../../domain/fechas.js';
import { useResumen } from '../resumen/hooks/useResumen.js';

const series = [
    ['ingresos_viajes', 'Ingresos', '#176f50'],
    ['total_costos', 'Costos y gastos', '#a24c23'],
    ['resultado', 'Resultado', '#6532c9']
];
const colors = ['#6532c9', '#16768e', '#a24c23', '#176f50', '#b34677', '#4964b9', '#816218'];

function Evolucion({ meses }) {
    const valores = meses.flatMap(row => series.map(([key]) => Number(row[key]) || 0));
    const max = Math.max(0, ...valores);
    const min = Math.min(0, ...valores);
    const rango = max - min || 1;
    const base = max === 0 && min === 0 ? 100 : max / rango * 100;
    return <>
        <div className="dashboard-columnas">
            {meses.map(row => <a key={row.mes} href={enlaceMes('/resumen-periodo', row.mes)}
                aria-label={[nombreMes(row.mes), ...series.map(([key, label]) => `${label}: ${dinero(row[key])}`)].join(', ')}>
                <div className="dashboard-barras" style={{ '--base': `${base}%` }}>
                    {series.map(([key, label, color]) => {
                        const valor = Number(row[key]) || 0;
                        const altura = Math.abs(valor) / rango * 100;
                        return <span key={key} className="dashboard-barra">
                            <span title={`${label}: ${dinero(valor)}`}
                                style={{ backgroundColor: color, top: `${valor > 0 ? base - altura : base}%`, height: `${altura}%` }} />
                        </span>;
                    })}
                </div>
                <span>{nombreMes(row.mes)}</span>
            </a>)}
        </div>
        <ul className="dashboard-leyenda">{series.map(([key, label, color]) =>
            <li key={key}><i style={{ backgroundColor: color }} />{label}</li>)}</ul>
    </>;
}

function Saldos({ clientes, desde, hasta }) {
    const top = [...clientes].filter(row => Number(row.saldo) > 0)
        .sort((a, b) => Number(b.saldo) - Number(a.saldo)).slice(0, 6);
    if (!top.length) return <p>Sin saldos pendientes en el período.</p>;
    return <ul className="dashboard-saldos">{top.map(row =>
        <li key={row.id_empresa}>
            <a href={enlaceMes('/cuentas-por-cobrar', hasta, { desde, cliente: row.id_empresa, nombre: row.empresa, estado: 'pendiente' })}>
                <span>{row.empresa} <strong>{dinero(row.saldo)}</strong></span>
                <div className="dashboard-saldo-pista" aria-hidden="true">
                    <div style={{ width: `${row.saldo / top[0].saldo * 100}%` }}>
                        <div style={{ width: `${Math.min(100, row.vencido / row.saldo * 100)}%` }} />
                    </div>
                </div>
                <small>Vencido {dinero(row.vencido)}</small>
            </a>
        </li>)}</ul>;
}

function Composicion({ conceptos }) {
    const datos = conceptos.filter(row => Number(row.importe) > 0);
    const total = datos.reduce((suma, row) => suma + Number(row.importe), 0);
    if (!total) return <p>Sin costos registrados en el mes.</p>;
    let fin = 0;
    const segmentos = datos.map((row, index) => {
        const inicio = fin;
        const porcentaje = Number(row.importe) / total * 100;
        fin += porcentaje;
        const color = colors[index % colors.length];
        return { ...row, porcentaje, color, sector: `${color} ${inicio}% ${Math.min(fin, 100)}%` };
    });
    return <div className="dashboard-composicion">
        <div className="dashboard-dona" aria-hidden="true" style={{ background: `conic-gradient(${segmentos.map(row => row.sector).join(', ')})` }} />
        <ul className="dashboard-leyenda">{segmentos.map(row => <li key={row.concepto}>
            <i style={{ backgroundColor: row.color }} />
            <span>{row.concepto} <strong>{dinero(row.importe)}</strong> · {row.porcentaje.toFixed(1)}%</span>
        </li>)}</ul>
    </div>;
}

export function DashboardPage() {
    const hasta = mesActual();
    const [year, month] = hasta.split('-').map(Number);
    const inicio = new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 7);
    const desdeCuentas = `${year - 1}-01`;
    const evolucion = useResumen('mensual', inicio, hasta);
    const cuentas = useResumen('cuentas', desdeCuentas, hasta);
    const actual = evolucion.data?.meses.at(-1);
    return <section className="resumen-page">
        <PageHeader title="Panel de inicio" subtitle="Ingresos, costos y saldos de clientes" />
        <div className="dashboard-graficos">
            <section className="resumen-panel dashboard-evolucion">
                <h2>Evolución mensual</h2>
                {evolucion.loading && <p role="status">Cargando evolución…</p>}
                {evolucion.error && <p role="alert">{evolucion.error}</p>}
                {evolucion.data && <Evolucion meses={evolucion.data.meses} />}
            </section>
            <section className="resumen-panel">
                <h2>Clientes con mayor saldo pendiente</h2>
                <p>Facturas de {nombreMes(desdeCuentas)} a {nombreMes(hasta)}</p>
                {cuentas.loading && <p role="status">Cargando saldos…</p>}
                {cuentas.error && <p role="alert">{cuentas.error}</p>}
                {cuentas.data && <Saldos clientes={cuentas.data.clientes} desde={desdeCuentas} hasta={hasta} />}
            </section>
            <section className="resumen-panel">
                <h2>Costos y gastos de {nombreMes(hasta)}</h2>
                {evolucion.loading && <p role="status">Cargando costos…</p>}
                {evolucion.error && <p role="alert">{evolucion.error}</p>}
                {actual && <Composicion conceptos={actual.conceptos ?? []} />}
            </section>
        </div>
    </section>;
}
