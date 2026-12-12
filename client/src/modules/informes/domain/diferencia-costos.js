export function diferenciaCostos(rows, campoReal) {
    let centavos = 0;
    let comparables = 0;
    const conocido = value => value != null && value !== '' && Number.isFinite(Number(value));
    for (const row of rows) {
        const real = row[campoReal];
        if (!conocido(real) || !conocido(row.estimado)) continue;
        centavos += Math.round(Number(real) * 100) - Math.round(Number(row.estimado) * 100);
        comparables++;
    }
    return {
        diferencia: comparables > 0 || rows.length === 0 ? centavos / 100 : null,
        diferenciaParcial: comparables > 0 && comparables < rows.length
    };
}
