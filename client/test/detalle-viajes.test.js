import test from 'node:test';
import assert from 'node:assert/strict';
import { actions } from '../src/modules/viajes/viajes.actions.js';

const entregas = actions.find(a => a.id === 'detail').tables.find(t => t.name === 'detalles');
const estado = entregas.columns.find(c => c.key === 'estado_liquidacion').render;

test('Solo una liquidación confirmada cuenta como liquidada', () => {
    const rows = [null, 'BORRADOR', 'PREPARADA', 'CONFIRMADA'].map(estado_liquidacion => ({ estado_liquidacion }));
    assert.deepEqual(entregas.transform(rows, {estado:'REGISTRADO'}).map(estado),
        ['Pendiente', 'Borrador', 'Preparada', 'Liquidada']);
    assert.equal(estado(entregas.transform(rows, {estado:'ANULADO'})[0]), 'No aplica');
});

test('El pie reutiliza los totales del viaje sin sumar tarifas', () => {
    assert.deepEqual(entregas.totals({ detalles:[{},{}], total_galones:'10000.00', valor_transporte:'180.00' }),
        { galones:'10000.00', valor_transporte:'180.00' });
    assert.equal(entregas.totals({ detalles:[] }), null);
});
