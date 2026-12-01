export function periodoDesdeHash(hash = window.location.hash) {
    const query = new URLSearchParams(hash.split('?')[1] ?? '');
    const mes = query.get('mes');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes ?? '') || Number(mes.slice(0, 4)) < 1900 || Number(mes.slice(0, 4)) > 2199) return null;
    const [year, month] = mes.split('-').map(Number);
    const ultimo = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { mes, fecha_desde: `${mes}-01`, fecha_hasta: `${mes}-${ultimo}`, cuentas: query.get('vista') === 'cuentas', pendientes: query.get('situacion') === 'PENDIENTE_RESOLVER' };
}

export function filtrosMes(hash) {
    const periodo = periodoDesdeHash(hash);
    return periodo ? { fecha_desde: periodo.fecha_desde, fecha_hasta: periodo.fecha_hasta, estado: 'REGISTRADO' } : {};
}

export const enlaceMes = (path, mes, extra = {}) => `#${path}?${new URLSearchParams({ mes, ...extra })}`;
