import { instanteCivil, instanteEcuador } from '../../../domain/vigencias.js';

export function peajeVigente(peajes, id, fecha, ahora = new Date()) {
    if (!id || !fecha) return null;
    const local = instanteEcuador(ahora);
    const instante = fecha === local.slice(0, 10) ? local : `${fecha} 23:59:59.999999`;
    return peajes.find(p => String(p.id_trayecto) === String(id)
        && (p.vigente_desde
            ? instanteCivil(p.vigente_desde) <= instante && (!p.vigente_hasta || instanteCivil(p.vigente_hasta) > instante)
            : p.fecha_inicio <= fecha && (!p.fecha_fin || p.fecha_fin >= fecha))) ?? null;
}
export function extremosTrayecto(tramo) {
    return Object.fromEntries(['origen', 'destino'].flatMap(extremo => {
        const [tipo, id] = tramo[extremo].split(':');
        return [[`tipo_${extremo}`, tipo.toUpperCase()], [`id_${tipo}_${extremo}`, id]];
    }));
}
