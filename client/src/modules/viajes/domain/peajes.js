export function peajeVigente(peajes, id, fecha, ahora = new Date()) {
    if (!id || !fecha) return null;
    const local = new Date(ahora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 23);
    const instante = fecha === local.slice(0, 10) ? local : `${fecha}T23:59:59.999`;
    return peajes.find(p => String(p.id_trayecto) === String(id)
        && (p.vigente_desde
            ? p.vigente_desde.replace(' ', 'T') <= instante && (!p.vigente_hasta || p.vigente_hasta.replace(' ', 'T') > instante)
            : p.fecha_inicio <= fecha && (!p.fecha_fin || p.fecha_fin >= fecha))) ?? null;
}
export function extremosTrayecto(tramo) {
    return Object.fromEntries(['origen', 'destino'].flatMap(extremo => {
        const [tipo, id] = tramo[extremo].split(':');
        return [[`tipo_${extremo}`, tipo.toUpperCase()], [`id_${tipo}_${extremo}`, id]];
    }));
}
