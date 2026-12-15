const centavos = valor => Math.round(Number(valor ?? 0) * 100);

export function filasSeguimiento(cheques) {
    const filas = new Map();
    for (const cheque of cheques) {
        const mes = cheque.fecha_pago.slice(0, 7);
        for (const factura of cheque.facturas) {
            if (!filas.has(factura.id_factura)) filas.set(factura.id_factura, {
                factura, proveedor: cheque.proveedor, pagos: new Map()
            });
            const fila = filas.get(factura.id_factura);
            if (!fila.pagos.has(mes)) fila.pagos.set(mes, []);
            const historial = factura.historial ?? [];
            let acumulado = centavos(factura.pagado_previo);
            historial.forEach((pago, indice) => {
                acumulado += centavos(pago.importe);
                if (pago.fecha !== cheque.fecha_pago || pago.cheque !== cheque.numero_cheque ||
                    (pago.forma_pago && pago.forma_pago !== 'CHEQUE')) return;
                const saldo = Math.max(0, centavos(factura.total) - acumulado) / 100;
                const dias = factura.fecha_vencimiento
                    ? (Date.parse(pago.fecha) - Date.parse(factura.fecha_vencimiento)) / 86400000
                    : 0;
                fila.pagos.get(mes).push({
                    ...pago,
                    detalle: {
                        ...cheque, id_pago: pago.id_pago,
                        facturas: [{ ...factura, historial: historial.slice(0, indice + 1), saldo,
                            abonosPosteriores: historial.slice(indice + 1), saldoFinal: factura.saldo,
                            dias_atraso: saldo > 0 ? Math.max(0, dias) : 0 }]
                    }
                });
            });
        }
    }
    const comparar = (a, b) => a.fecha.localeCompare(b.fecha) || a.id_pago - b.id_pago;
    for (const fila of filas.values()) for (const pagos of fila.pagos.values()) pagos.sort(comparar);
    const primeraFecha = fila => fila.factura.historial?.[0]?.fecha ?? fila.factura.fecha_emision ?? '';
    return [...filas.values()].sort((a, b) => a.proveedor.localeCompare(b.proveedor, 'es')
        || primeraFecha(a).localeCompare(primeraFecha(b)) || a.factura.id_factura - b.factura.id_factura);
}
