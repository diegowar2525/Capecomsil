export function limitesMes(mes) {
    if (!/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(mes ?? '')) return null;
    const [year, month] = mes.split('-').map(Number);
    const ultimo = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { fecha_desde: `${mes}-01`, fecha_hasta: `${mes}-${ultimo}` };
}

export function periodoDesdeHash(hash = window.location.hash) {
    const query = new URLSearchParams(hash.split('?')[1] ?? '');
    const mes = query.get('mes');
    const limites = limitesMes(mes);
    return limites && { mes, ...limites, cuentas: query.get('vista') === 'cuentas', pendientes: query.get('situacion') === 'PENDIENTE_RESOLVER' };
}

export function filtrosMes(hash) {
    const periodo = periodoDesdeHash(hash);
    return periodo ? { fecha_desde: periodo.fecha_desde, fecha_hasta: periodo.fecha_hasta, estado: 'REGISTRADO' } : {};
}

export const enlaceMes = (path, mes, extra = {}) => `#${path}?${new URLSearchParams({ mes, ...extra })}`;
