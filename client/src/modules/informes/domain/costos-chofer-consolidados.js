// Una fila por chofer; las fechas se cuentan como días por chofer, no días del calendario global.
function importe(rows, key) {
    let centavos = 0, desconocidos = 0;
    for (const row of rows) {
        const value = row[key];
        if (value == null || value === '' || !Number.isFinite(Number(value))) desconocidos++;
        else centavos += Math.round(Number(value) * 100);
    }
    return { valor: desconocidos && desconocidos === rows.length ? null : centavos / 100,
        parcial: desconocidos > 0 && desconocidos < rows.length, desconocidos };
}

export function consolidarCostosChofer(tipo, rows) {
    const viaticos = tipo === 'viaticos';
    const calcular = registros => {
        const dias = new Set(registros.map(r => JSON.stringify([r.id_chofer, r.fecha]))).size;
        if (!viaticos) return { dias, total: importe(registros, 'total'),
            costo_asignado: importe(registros, 'costo_asignado'),
            costo_sin_asignar: importe(registros, 'costo_sin_asignar') };
        const estimado = importe(registros, 'estimado');
        const real = importe(registros, 'gasto_real_registrado');
        return { dias, estimado, real,
            diferencia: estimado.desconocidos || real.desconocidos ? null : Math.round((real.valor - estimado.valor) * 100) / 100,
            pendientes: real.desconocidos };
    };
    const grupos = new Map();
    for (const row of rows) {
        const nombre = row.nombre_chofer ?? row.nombre ?? 'Sin chofer identificado';
        const key = row.id_chofer == null ? 'sin-id:' + nombre : String(row.id_chofer);
        if (!grupos.has(key)) grupos.set(key, { nombre, registros: [] });
        grupos.get(key).registros.push(row);
    }
    return {
        rows: [...grupos.values()].map(g => ({ nombre: g.nombre, ...calcular(g.registros) }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })),
        totals: calcular(rows)
    };
}
