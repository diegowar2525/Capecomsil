import { enlaceMes } from '../../../domain/atajosResumen.js';
import { dinero } from '../../../domain/dinero.js';


const coloresComposicion = [
    'var(--accent-primary)',
    'var(--status-info-text)',
    'var(--report-cost-text)',
    'var(--report-money-text)',
    'var(--report-danger-text)',
    'var(--report-travel-text)',
    'var(--report-fuel-text)'
];

export function Saldos({ clientes, desde, hasta }) {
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
                {Number(row.vencido) > 0 && <small>Vencido {dinero(row.vencido)}</small>}
            </a>
        </li>)}</ul>;
}

export function Composicion({ conceptos }) {
    const datos = conceptos.filter(row => Number(row.importe) > 0);
    const total = datos.reduce((suma, row) => suma + Number(row.importe), 0);
    if (!total) return <p>Sin costos registrados en el período.</p>;
    let fin = 0;
    const segmentos = datos.map((row, index) => {
        const inicio = fin;
        const porcentaje = Number(row.importe) / total * 100;
        fin += porcentaje;
        const color = coloresComposicion[index % coloresComposicion.length];
        return { ...row, porcentaje, color, sector: `${color} ${inicio}% ${Math.min(fin, 100)}%` };
    });
    return <div className="dashboard-composicion">
        <div className="dashboard-dona" style={{ background: `conic-gradient(${segmentos.map(row => row.sector).join(', ')})` }}><strong>{dinero(total)}</strong></div>
        <ul className="dashboard-leyenda">{segmentos.map(row => <li key={row.concepto}>
            <i style={{ backgroundColor: row.color }} />
            <span>{row.concepto}</span><strong>{dinero(row.importe)}</strong><small>{row.porcentaje.toFixed(1)} %</small>
        </li>)}</ul>
    </div>;
}
