import { dinero } from '../../domain/dinero.js';
import { mostrarInstante } from '../../domain/vigencias.js';

const diaMs = 24 * 60 * 60 * 1000;
const civilMs = instante => Date.parse(`${instante.replace(' ', 'T')}Z`);
const horas = ['00:00', '06:00', '12:00', '18:00', '24:00'];
const importeMonetario = v => dinero(Number(v.importe));

function BandaVigencias({ titulo, vigencias, inicio, fin, formatoValor }) {
    return <div className="vigencias-historicas-banda">
        <strong>{titulo}</strong>
        <div className="vigencias-historicas-tramos" aria-label={titulo}>
            <span className="vigencias-historicas-hueco">Sin vigencia</span>
            {vigencias.map(v => {
                const desde = Math.max(inicio, civilMs(v.desde));
                const hasta = Math.min(fin, v.hasta === null ? fin : civilMs(v.hasta));
                return hasta > desde && <span key={v.id} className={v.id === -1 ? 'vigencias-historicas-nueva' : undefined}
                    title={`${v.desde} → ${v.hasta ?? 'Sin fin'} · ${formatoValor(v)}`}
                    style={{ left: `${(desde - inicio) / diaMs * 100}%`, width: `${(hasta - desde) / diaMs * 100}%` }}>
                    {formatoValor(v)}
                </span>;
            })}
        </div>
    </div>;
}

export function LineaTiempoVigencias({ antes, despues, fecha, propuesta, formatoValor = importeMonetario }) {
    const inicio = civilMs(`${fecha} 00:00`);
    const rango = { inicio, fin: inicio + diaMs };
    const hito = propuesta?.desde.startsWith(fecha) ? propuesta.desde : null;
    return <section className="vigencias-historicas-linea" aria-label="Línea de tiempo en hora de Ecuador">
        <div className="vigencias-historicas-eje"><span>Hora</span><div>{horas.map(hora => <span key={hora}>{hora}</span>)}</div></div>
        <BandaVigencias titulo="Guardado" vigencias={antes} formatoValor={formatoValor} {...rango} />
        {despues && <BandaVigencias titulo="Propuesto" vigencias={despues} formatoValor={formatoValor} {...rango} />}
        {hito && <>
            <div className="vigencias-historicas-marcadores" aria-hidden="true">
                <span style={{ left: `${(civilMs(hito) - inicio) / diaMs * 100}%` }} />
            </div>
            <p className="vigencias-historicas-hito"><strong>Inicio propuesto</strong> · {mostrarInstante(hito)}</p>
        </>}
    </section>;
}
