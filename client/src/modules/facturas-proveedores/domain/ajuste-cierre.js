const centavos = valor => Math.round(Number(valor) * 100);

export function admiteAjuste(total, saldo) {
    const pendiente = centavos(saldo);
    return pendiente > 0 && pendiente * 20 < centavos(total);
}
