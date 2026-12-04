const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { agruparEntregas } = require('../../comun/agrupar-entregas');
const { enlaces, tanques } = require('./recorridos-confirmados');
const sha = raw => crypto.createHash('sha256').update(raw).digest('hex');
function prepararGrupos(raw, decisiones) {
    const d = JSON.parse(raw);
    const capacidades = Object.fromEntries(d.vehiculos.map(v => [v.placa, Number(v.capacidad_galones)]));
    const anteriores = agruparEntregas(d.viajes, capacidades);
    if (!decisiones) return anteriores;
    assert.equal(decisiones.periodo, '2026-01');
    assert.equal(decisiones.paquete_sha256, sha(raw), 'Decisiones de otro paquete');
    assert.equal(decisiones.fuente.sha256, d.fuente.sha256);
    const pendientes = new Map();
    for (const decision of decisiones.decisiones) {
        const key = decision.filas.map(Number).join(',');
        assert(!pendientes.has(key), 'Decisión repetida');
        assert(decision.confirmado_por && decision.evidencia, 'Falta confirmación');
        pendientes.set(key, decision);
    }
    const grupos = anteriores.flatMap(g => {
        const key = g.filas.map(f => Number(f.fila)).join(',');
        const decision = pendientes.get(key);
        if (!decision) { assert.equal(g.filas.length, 1, 'Agrupación sin confirmar: ' + key); return [g]; }
        pendientes.delete(key);
        const partes = decision.viajes_confirmados;
        assert(partes.length && partes.every(p => p.length), 'Partición vacía');
        assert.deepEqual(partes.flat().map(Number).sort((a,b) => a-b), g.filas.map(f => Number(f.fila)), 'Filas omitidas o duplicadas');
        return partes.map(parte => {
            const filas = parte.map(n => g.filas.find(f => Number(f.fila) === Number(n)));
            assert.deepEqual(parte.map(Number), [...parte].map(Number).sort((a,b) => a-b), 'Orden alterado');
            const galones = filas.reduce((s,f) => s + Number(f.galones), 0);
            assert(galones <= capacidades[filas[0].placa]);
            return { filas, galones };
        });
    });
    assert.equal(pendientes.size, 0, 'Decisiones sin correspondencia');
    return grupos;
}
function huellaLote(raw, grupos) {
    return crypto.createHash('sha256').update(raw).update(JSON.stringify({ version: 1, enlaces, tanques, grupos: grupos.map(g => g.filas.map(v => v.fila)) })).digest('hex');
}
module.exports = { prepararGrupos, huellaLote, sha };
