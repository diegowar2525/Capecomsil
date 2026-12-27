import { dineroPeaje } from '../domain/peajes.js';
import { mostrarInstante } from '../../../domain/vigencias.js';

const diaMs = 24 * 60 * 60 * 1000;
const civilMs = instante => Date.parse(`${instante.replace(' ', 'T')}Z`);
const horas = ['00:00', '06:00', '12:00', '18:00', '24:00'];

function BandaVigencias({ titulo, vigencias, inicio, fin }) {
    return <div className="vigencias-trayecto-banda">
        <strong>{titulo}</strong>
        <div className="vigencias-trayecto-tramos" aria-label={titulo}>
            <span className="vigencias-trayecto-hueco">Sin vigencia</span>
            {vigencias.map(v => {
                const desde = Math.max(inicio, civilMs(v.desde));
                const hasta = Math.min(fin, v.hasta === null ? fin : civilMs(v.hasta));
                return hasta > desde && <span key={v.id} className={v.id === -1 ? 'vigencias-trayecto-nueva' : undefined}
                    title={`${v.desde} → ${v.hasta ?? 'Sin fin'} · ${dineroPeaje(v.importe)}`}
                    style={{ left: `${(desde - inicio) / diaMs * 100}%`, width: `${(hasta - desde) / diaMs * 100}%` }}>
                    {dineroPeaje(v.importe)}
                </span>;
            })}
        </div>
    </div>;
}

export function LineaTiempoVigencias({ antes, despues, fecha, propuesta }) {
    const inicio = civilMs(`${fecha} 00:00`);
    const rango = { inicio, fin: inicio + diaMs };
    const hito = propuesta?.desde.startsWith(fecha) ? propuesta.desde : null;
    return <section className="vigencias-trayecto-linea" aria-label="Línea de tiempo en hora de Ecuador">
        <div className="vigencias-trayecto-eje"><span>Hora</span><div>{horas.map(hora => <span key={hora}>{hora}</span>)}</div></div>
        <BandaVigencias titulo="Guardado" vigencias={antes} {...rango} />
        {despues && <BandaVigencias titulo="Propuesto" vigencias={despues} {...rango} />}
        {hito && <>
            <div className="vigencias-trayecto-marcadores" aria-hidden="true">
                <span style={{ left: `${(civilMs(hito) - inicio) / diaMs * 100}%` }} />
            </div>
            <p className="vigencias-trayecto-hito"><strong>Inicio propuesto</strong> · {mostrarInstante(hito)}</p>
        </>}
    </section>;
}
