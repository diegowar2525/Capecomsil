export function totales(rows) {
    const totals = Object.fromEntries(['viajes','entregas','galones','ingresos','costo_estimado','margen_estimado','costo_anulados','anulados','pendientes_estimacion','pendientes_anulados'].map(key => [key,
        rows.length && rows.every(row => row[key] == null) ? null : rows.reduce((n,row) => n + Math.round(Number(row[key] ?? 0)*100),0)/100
    ]));
    if (totals.pendientes_estimacion > 0 || rows.some(row => row.margen_estimado == null)) totals.margen_estimado = null;
    return totals;
}
export function matriz(rows) {
    const terminales = [...new Map(rows.flatMap(row => (row.terminales ?? []).map(t => [t.id_terminal,t.terminal]))).entries()];
    return { terminales, rows: rows.map(row => ({ placa: row.placa, ingresos: row.ingresos,
        ...Object.fromEntries(terminales.map(([id]) => [`terminal_${id}`, (row.terminales ?? []).find(t => t.id_terminal === id)?.ingresos ?? 0])) })) };
}
