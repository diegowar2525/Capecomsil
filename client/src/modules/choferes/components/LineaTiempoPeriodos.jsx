import { mostrarFecha } from '../../../domain/fechas.js';

const diaMs = 86_400_000;
const numeroDia = fecha => Date.parse(fecha) / diaMs;
const aFecha = dia => mostrarFecha(new Date(dia * diaMs).toISOString().slice(0, 10));
const etiquetaPeriodo = ({ fecha_inicio, fecha_fin }) =>
    `${mostrarFecha(fecha_inicio)} → ${mostrarFecha(fecha_fin, 'Sin fecha de fin')}`;

export function LineaTiempoPeriodos({ antes, despues }) {
    const periodos = [...antes, ...(despues ?? [])];
    if (!periodos.length) return null;
    const limites = periodos.flatMap(periodo => [periodo.fecha_inicio, periodo.fecha_fin].filter(Boolean).map(numeroDia));
    const inicio = Math.min(...limites);
    const ultimo = Math.max(...limites);
    const fin = ultimo + (periodos.some(p => !p.fecha_fin) ? 7 : 1);
    const escala = dia => (dia - inicio) / (fin - inicio) * 100;
    const bandas = despues ? [['Guardado', antes], ['Propuesto', despues]] : [['Guardado', antes]];
    return <div className="vigencias-historicas-linea" aria-label="Comparación de períodos por fecha">
        <div className="vigencias-historicas-eje">
            <span>Fecha</span><div><time>{aFecha(inicio)}</time>{fin - inicio > 1 && <time>{aFecha(fin - 1)}</time>}</div>
        </div>
        {bandas.map(([label, lista]) => <div className="vigencias-historicas-banda" key={label}>
            <strong>{label}</strong>
            <div className="vigencias-historicas-tramos periodos-trabajo-tramos">
                {lista.map(periodo => {
                    const left = escala(numeroDia(periodo.fecha_inicio));
                    const right = escala(periodo.fecha_fin ? numeroDia(periodo.fecha_fin) + 1 : fin);
                    return <span key={periodo.fecha_inicio} title={etiquetaPeriodo(periodo)}
                        aria-label={etiquetaPeriodo(periodo)} style={{ left: `${left}%`, width: `${right - left}%` }}
                        className={label === 'Propuesto' ? 'vigencias-historicas-nueva' : undefined}>
                        {periodo.fecha_fin ? '' : '→'}
                    </span>;
                })}
            </div>
        </div>)}
    </div>;
}
