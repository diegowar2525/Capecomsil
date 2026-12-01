const extremo = (r, lado) => r[`id_terminal_${lado}`] != null ? `terminal:${r[`id_terminal_${lado}`]}` : `gasolinera:${r[`id_gasolinera_${lado}`]}`;
export function agruparTrayectos(rows) {
    const pendientes = [...rows].sort((a, b) => a.id_trayecto - b.id_trayecto);
    const usados = new Set();
    return pendientes.flatMap(row => {
        if (usados.has(row.id_trayecto)) return [];
        usados.add(row.id_trayecto);
        const inverso = pendientes.find(other => !usados.has(other.id_trayecto) && extremo(row, 'origen') === extremo(other, 'destino') && extremo(row, 'destino') === extremo(other, 'origen'));
        if (inverso) usados.add(inverso.id_trayecto);
        const sentidos = inverso ? [row, inverso] : [row];
        return [{ ...row, sentidos, nombre: `${row.nombre_origen} ${inverso ? '↔' : '→'} ${row.nombre_destino}`,
            modalidad: inverso ? 'Ida y vuelta' : 'Solo ida',
            kilometros_totales: sentidos.reduce((total, r) => total + Math.round(Number(r.kilometros) * 100), 0) / 100,
            observaciones: sentidos.map(r => r.observacion ?? '').join(' · '),
            distancias: sentidos.map(r => `${r.kilometros} km`).join(' / '),
            estado_grupo: sentidos.every(r => r.estado) ? 'Activos' : sentidos.every(r => !r.estado) ? 'Inactivos' : 'Mixto' }];
    });
}
