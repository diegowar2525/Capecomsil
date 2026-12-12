import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidarCostosChofer } from '../src/modules/informes/domain/costos-chofer-consolidados.js';

test('Viáticos: conserva cero, pendientes y totales parciales por chofer', () => {
    const r = consolidarCostosChofer('viaticos', [
        { id_chofer: 1, nombre: 'A', fecha: '2026-01-01', estimado: '12', gasto_real_registrado: '0' },
        { id_chofer: 1, nombre: 'A', fecha: '2026-01-02', estimado: '12', gasto_real_registrado: null },
        { id_chofer: 2, nombre: 'A', fecha: '2026-01-01', estimado: '12', gasto_real_registrado: '15' }
    ]);
    assert.equal(r.rows.length, 2);
    assert.equal(r.rows[0].real.valor, 0);
    assert.equal(r.rows[0].real.parcial, true);
    assert.equal(r.totals.dias, 3);
    assert.equal(r.totals.real.valor, 15);
    assert.equal(r.totals.diferencia, -9);
    assert.equal(r.totals.diferenciaParcial, true);
    assert.equal(r.totals.pendientes, 1);
    assert.equal(r.rows[1].diferencia, 3);
    assert.equal(r.rows[1].diferenciaParcial, false);
});
test('Remuneraciones: suma importes sin confundir remuneración distribuida con pagos', () => {
    const r = consolidarCostosChofer('remuneraciones', [
        { id_chofer: 1, nombre_chofer: 'A', fecha: '2026-01-01', total: '34.51', costo_asignado: '20.01', costo_sin_asignar: '14.50' },
        { id_chofer: 1, nombre_chofer: 'A', fecha: '2026-01-02', total: '34.51', costo_asignado: '0', costo_sin_asignar: '34.51' }
    ]);
    assert.equal(r.totals.total.valor, 69.02);
    assert.equal(r.totals.costo_asignado.valor, 20.01);
    assert.equal(r.totals.costo_sin_asignar.valor, 49.01);
    assert.equal(r.rows[0].dias, 2);
});
test('Sin resultados y sin importes conocidos son situaciones distintas', () => {
    assert.equal(consolidarCostosChofer('viaticos', []).totals.real.valor, 0);
    assert.equal(consolidarCostosChofer('viaticos', [{ id_chofer: 1, estimado: 12, gasto_real_registrado: null }]).totals.real.valor, null);
});
