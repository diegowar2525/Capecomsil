// Auditoría offline: una agrupación compatible no demuestra un viaje físico.
const fs = require('node:fs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { agruparEntregas } = require('./comun/agrupar-entregas');

function auditar(datos) {
    const capacidades = Object.fromEntries(datos.vehiculos.map(v => [v.placa, Number(v.capacidad_galones)]));
    const grupos = agruparEntregas(datos.viajes, capacidades);
    const casos = grupos.map(g => {
        const primera = g.filas[0];
        const motivos = [];
        if (g.filas.length > 1) motivos.push('UNION_SIN_IDENTIFICADOR_DE_VIAJE');
        if (new Set(g.filas.map(f => f.gasolinera)).size > 1) motivos.push('VARIOS_DESTINOS');
        if (g.filas.some((f, i) => i && Number(f.fila) !== Number(g.filas[i - 1].fila) + 1)) motivos.push('FILAS_NO_CONTIGUAS');
        if (g.galones < capacidades[primera.placa]) motivos.push('CARGA_PARCIAL_NO_DEMUESTRA_SEPARACION');
        return { filas: g.filas.map(f => Number(f.fila)), fecha: primera.fecha_inicio,
            placa: primera.placa, chofer: primera.chofer, terminal: primera.terminal,
            estado: primera.estado, galones: g.galones, capacidad: capacidades[primera.placa],
            revision: g.filas.length > 1 ? 'PENDIENTE_CONFIRMACION' : 'SIN_UNION_QUE_REVISAR',
            motivos, particion_confirmada: null, detalles: g.filas };
    });
    assert.equal(casos.reduce((n, c) => n + c.filas.length, 0), datos.viajes.length);
    assert.equal(new Set(casos.flatMap(c => c.filas)).size, datos.viajes.length);
    return { estado: 'AUDITORIA_NO_IMPORTABLE', fuente: datos.fuente,
        criterio: 'Capacidad y coincidencia de datos solo delimitan candidatos. Confirmar uniones; no inferir separaciones por carga parcial ni por cambio de destino.',
        resumen: { entregas: datos.viajes.length, grupos_anteriores: casos.length,
            uniones_por_revisar: casos.filter(c => c.filas.length > 1).length,
            varios_destinos: casos.filter(c => c.motivos.includes('VARIOS_DESTINOS')).length,
            no_contiguos: casos.filter(c => c.motivos.includes('FILAS_NO_CONTIGUAS')).length }, casos };
}

if (require.main === module) {
    const [entrada, salida] = process.argv.slice(2);
    assert(entrada && salida, 'Uso: node auditar-agrupacion.js importacion.json salida.json');
    const raw = fs.readFileSync(entrada);
    const resultado = auditar(JSON.parse(raw));
    resultado.paquete_sha256 = crypto.createHash('sha256').update(raw).digest('hex');
    fs.writeFileSync(salida, JSON.stringify(resultado, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify(resultado.resumen));
}
module.exports = { auditar };
