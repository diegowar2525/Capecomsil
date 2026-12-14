const centavos = valor => Math.round(Number(valor) * 100);

export function promedioFlujoCerrado(meses, mesEnCurso) {
    const cerrados = meses.filter(mes => mes.mes < mesEnCurso).slice(-3);
    if (cerrados.length !== 3 || cerrados.some(mes => mes.flujo_registrado == null)) return null;
    return Math.round(cerrados.reduce((suma, mes) => suma + centavos(mes.flujo_registrado), 0) / 3);
}

export function saldoClientes(clientes) {
    return clientes.reduce((suma, cliente) => suma + centavos(cliente.saldo), 0) / 100;
}

export function consolidarCostos(meses) {
    const conceptos = new Map();
    for (const mes of meses) {
        for (const { concepto, importe } of mes.conceptos ?? []) {
            conceptos.set(concepto, (conceptos.get(concepto) ?? 0) + centavos(importe));
        }
    }
    return Array.from(conceptos, ([concepto, importe]) => ({ concepto, importe: importe / 100 }))
        .sort((a, b) => b.importe - a.importe);
}
