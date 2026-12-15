const centavos = importe => Math.round(Number(importe) * 100);

export function progresoFactura(factura) {
    const total = centavos(factura.total);
    const saldo = centavos(factura.saldo);
    const cubierto = total - saldo;
    const pagado = cubierto - (factura.saldoFinal == null ? centavos(factura.importe_ajuste_cierre ?? 0) : 0);
    const historial = factura.historial ?? [];
    const cantidad = historial.length;
    const importes = historial.map(pago => centavos(pago.importe));
    const abonado = importes.reduce((suma, importe) => suma + importe, 0);
    const previo = centavos(factura.pagado_previo ?? 0);
    const previoSimilar = previo > 0 && cantidad > 0 && importes.every(importe =>
        importe > 0 && Math.abs(previo - importe) <= Math.max(1, importe * .05));
    const restantes = abonado > 0 ? saldo * cantidad / abonado : 0;
    const estimados = saldo > 0 && abonado > 0
        ? cantidad + Math.max(1, Math.ceil(restantes - 0.05))
        : cantidad;
    return {
        pagado: pagado / 100,
        porcentaje: total > 0 ? 100 * cubierto / total : 100,
        cantidad,
        estimados: estimados + Number(previoSimilar),
        previoSimilar
    };
}
