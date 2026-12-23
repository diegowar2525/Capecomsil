import { diferenciaCostos } from './diferencia-costos.js';

// Los importes se acumulan en centavos. Un importe ausente nunca se convierte en cero.
export const conceptosCosto = {
    COMBUSTIBLE: 'Combustible',
    PEAJE: 'Peajes',
    VIATICO: 'Viáticos',
    REMUNERACION: 'Remuneración',
    MANTENIMIENTO: 'Mantenimiento',
    REPARACION: 'Reparaciones',
    ADICIONAL: 'Gastos adicionales',
    ANTICIPO: 'Anticipos de sueldo',
    EXTRA: 'Sueldo extra'
};

const directos = ['COMBUSTIBLE', 'PEAJE', 'MANTENIMIENTO', 'REPARACION', 'ADICIONAL'];
const diarios = ['VIATICO', 'REMUNERACION', 'ANTICIPO', 'EXTRA'];
const acumulador = () => ({ centavos: 0, conocidos: 0, desconocidos: 0 });
const acumular = (a, value) => {
    if (value == null || value === '' || !Number.isFinite(Number(value))) {
        a.desconocidos++;
    } else {
        a.centavos += Math.round(Number(value) * 100);
        a.conocidos++;
    }
};
const importe = a => ({
    valor: a.desconocidos && !a.conocidos ? null : a.centavos / 100,
    parcial: a.desconocidos > 0 && a.conocidos > 0,
    desconocidos: a.desconocidos
});

function resumir(rows) {
    const estimado = acumulador(), real = acumulador();
    for (const row of rows) {
        acumular(estimado, row.estimado);
        acumular(real, row.importe_real);
    }
    return {
        registros: rows.length,
        pendientes: rows.filter(row => row.situacion === 'PENDIENTE_RESOLVER').length,
        estimado: importe(estimado),
        importe_real: importe(real),
        ...diferenciaCostos(rows, 'importe_real'),
        incompletos: rows.filter(r => r.estimado == null || r.importe_real == null).length
    };
}

function agrupar(rows, id, nombre, sinAsignar) {
    const grupos = new Map();
    for (const row of rows) {
        const key = row[id] == null ? null : String(row[id]);
        if (!grupos.has(key)) grupos.set(key, { etiqueta: row[nombre] || sinAsignar, rows: [] });
        grupos.get(key).rows.push(row);
    }
    return [...grupos.values()].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es', { numeric: true }));
}

function matriz(rows, conceptos, id, nombre, sinAsignar) {
    const calcular = registros => ({
        ...Object.fromEntries(conceptos.map(concepto => [
            concepto, resumir(registros.filter(r => r.concepto === concepto)).importe_real
        ])),
        total: resumir(registros).importe_real
    });
    return {
        rows: agrupar(rows, id, nombre, sinAsignar).map(g => ({ etiqueta: g.etiqueta, ...calcular(g.rows) })),
        totals: calcular(rows)
    };
}

export function consolidarCostos(rows) {
    const grupos = new Map();
    for (const row of rows) {
        if (!grupos.has(row.concepto)) grupos.set(row.concepto, []);
        grupos.get(row.concepto).push(row);
    }
    const conceptoRows = [...grupos.entries()].map(([concepto, registros]) => ({
        concepto: conceptosCosto[concepto] ?? concepto,
        ...resumir(registros)
    })).sort((a, b) => a.concepto.localeCompare(b.concepto, 'es'));
    const vehiculos = rows.filter(r => directos.includes(r.concepto));
    const choferes = rows.filter(r => diarios.includes(r.concepto));
    return {
        conceptos: { rows: conceptoRows, totals: resumir(rows) },
        vehiculos: matriz(vehiculos, directos, 'id_vehiculo', 'placa', 'Oficina / Sin vehículo asignado'),
        choferes: matriz(choferes, diarios, 'id_chofer', 'chofer', 'Sin chofer asignado'),
        otros: rows.length - vehiculos.length - choferes.length
    };
}

// El desglose específico conserva los mismos importes que el resumen general.
export function desglosarConcepto(rows, concepto) {
    const diariosPorChofer = diarios.includes(concepto);
    const registros = rows.filter(row => row.concepto === concepto);
    const grupos = agrupar(registros, diariosPorChofer ? 'id_chofer' : 'id_vehiculo',
        diariosPorChofer ? 'chofer' : 'placa', diariosPorChofer ? 'Sin chofer asignado' : 'Sin vehículo asignado');
    return {
        porChofer: diariosPorChofer,
        rows: grupos.map(g => ({ etiqueta: g.etiqueta, ...resumir(g.rows) })),
        totals: resumir(registros)
    };
}
