const test = require('node:test');
const assert = require('node:assert/strict');
const { agruparEntregas } = require('../scripts/migracion/comun/agrupar-entregas');
const f = (fila, galones, cambios = {}) => ({ fila, galones, fecha_inicio: '2026-01-01', placa: 'A', chofer: 'X', terminal: 'T', estado: 'REGISTRADO', ...cambios });

test('agrupa hasta capacidad y conserva las filas', () => {
    const filas = [f(1, 2500), f(2, 3500), f(3, 6000)];
    assert.deepEqual(agruparEntregas(filas, { A: 6000 }).map(g => g.filas.map(r => r.fila)), [[1, 2], [3]]);
});
test('separa dos entregas que exceden capacidad', () => {
    assert.equal(agruparEntregas([f(8, 6000), f(9, 7000)], { A: 10000 }).length, 2);
});
test('separa terminales, estados y preserva anulados', () => {
    assert.equal(agruparEntregas([f(1, 2000), f(2, 2000, {terminal:'U'}), f(3, 2000,{estado:'ANULADO'}), f(4, 2000,{estado:'ANULADO'})], { A: 6000 }).length, 4);
});
test('rechaza exceso individual y duplicidad de fila', () => {
    assert.throws(() => agruparEntregas([f(1, 7000)], { A: 6000 }));
    assert.throws(() => agruparEntregas([f(1, 2000), f(1, 2000)], { A: 6000 }));
});
