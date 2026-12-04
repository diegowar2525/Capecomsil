const numero = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const suma = (rows, key, precision = 6) => rows.reduce((acc, row) => acc + Math.round((numero(row[key]) ?? 0) * 10 ** precision), 0) / 10 ** precision;
const tasa = (galones, km) => km > 0 ? galones / km : null;

function medir(rows) {
    const validos = rows.filter(r => r.id_abastecimiento_inicio != null && numero(r.kilometros_odometro) > 0 && numero(r.galones_consumidos) != null && numero(r.galones_consumidos) >= 0);
    const comparables = validos.filter(r => r.estado_comparacion === 'COMPARABLE' && numero(r.galones_referencia_odometro) != null);
    const km = suma(validos, 'kilometros_odometro');
    const galones = suma(validos, 'galones_consumidos');
    const kmComparable = suma(comparables, 'kilometros_odometro');
    return { intervalos: validos.length, sinMedicion: rows.length - validos.length,
        comparables: comparables.length, km: validos.length ? km : null, galones: validos.length ? galones : null, consumo: tasa(galones, km),
        consumoComparable: tasa(suma(comparables, 'galones_consumidos'), kmComparable),
        referencia: tasa(suma(comparables, 'galones_referencia_odometro'), kmComparable) };
}

export function consolidarCombustible(intervalos, economicos) {
    const grupos = new Map();
    for (const r of intervalos) {
        const id = String(r.id_vehiculo);
        if (!grupos.has(id)) grupos.set(id, { placa: r.placa, rows: [] });
        grupos.get(id).rows.push(r);
    }
    const ordenar = rows => rows.sort((a, b) => String(a.placa).localeCompare(String(b.placa), 'es', { numeric: true }));
    const costos = ordenar(economicos.map(r => ({ ...r, estimado: numero(r.estimado), adquirido: numero(r.adquirido),
        pendientes_estimacion: Number(r.pendientes_estimacion ?? 0), diferencia: numero(r.diferencia) })));
    const pendientes = suma(costos, 'pendientes_estimacion', 0);
    const estimado = costos.length && costos.every(r => r.estimado == null) ? null : suma(costos, 'estimado', 2);
    const adquirido = suma(costos, 'adquirido', 2);
    return {
        medicion: { rows: ordenar([...grupos.values()].map(g => ({ placa: g.placa, ...medir(g.rows) }))), totals: medir(intervalos) },
        costos: { rows: costos, totals: { estimado, adquirido, pendientes_estimacion: pendientes,
            diferencia: pendientes || estimado == null ? null : Math.round((adquirido - estimado) * 100) / 100 } }
    };
}
