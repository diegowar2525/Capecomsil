// Agrupar únicamente las entregas reservadas en la liquidación; nunca tarifas actuales.
export function resumenLiquidacion(detalles = []) {
    const productos = new Map(), dias = new Map(), terminales = new Map();
    for (const d of detalles) {
        const producto = String(d.id_producto_transportado);
        productos.set(producto, d.nombre_producto_transportado);
        const fecha = d.fecha_inicio.slice(0, 10);
        const dia = dias.get(fecha) ?? { fecha, total: 0 };
        const galones = Math.round(Number(d.galones) * 100);
        dia[producto] = (dia[producto] ?? 0) + galones;
        dia.total += galones;
        dias.set(fecha, dia);
        const terminal = terminales.get(d.id_terminal) ?? { nombre: d.nombre_terminal, filas: new Map() };
        const key = `${producto}:${Number(d.tarifa_aplicada)}`;
        const fila = terminal.filas.get(key) ?? { producto: d.nombre_producto_transportado, tarifa: d.tarifa_aplicada, galones: 0, importe: 0 };
        fila.galones += galones;
        fila.importe += Math.round(Number(d.valor_transporte) * 100);
        terminal.filas.set(key, fila);
        terminales.set(d.id_terminal, terminal);
    }
    const filas = [...dias.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
    const totales = { total: 0 };
    for (const fila of filas) for (const key of [...productos.keys(), 'total']) totales[key] = (totales[key] ?? 0) + (fila[key] ?? 0);
    return { productos: [...productos], dias: filas, totales, terminales: [...terminales.values()].map(t => ({ ...t, filas: [...t.filas.values()] })) };
}
