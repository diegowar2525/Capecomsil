import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidarCombustible } from '../src/modules/informes/domain/combustible-consolidado.js';

test('Consumo ponderado y referencia solo sobre intervalos comparables', () => {
    const r = consolidarCombustible([
        {id_vehiculo:1, placa:'A', id_abastecimiento_inicio:1, kilometros_odometro:'100', galones_consumidos:'20', estado_comparacion:'COMPARABLE', galones_referencia_odometro:'15'},
        {id_vehiculo:1, placa:'A', id_abastecimiento_inicio:2, kilometros_odometro:'300', galones_consumidos:'30', estado_comparacion:'VIAJES_CRUZAN_LIMITES'},
        {id_vehiculo:2, placa:'B', id_abastecimiento_inicio:null, kilometros_odometro:null, galones_consumidos:null},
        {id_vehiculo:2, placa:'B', id_abastecimiento_inicio:3, kilometros_odometro:0, galones_consumidos:12}
    ], []);
    assert.equal(r.medicion.totals.consumo, 0.125);
    assert.equal(r.medicion.totals.consumoComparable, 0.2);
    assert.equal(r.medicion.totals.referencia, 0.15);
    assert.equal(r.medicion.totals.sinMedicion, 2);
    assert.equal(r.medicion.rows[1].consumo, null);
});
test('Compras sin intervalos y estimación parcialmente desconocida', () => {
    const r = consolidarCombustible([], [
        {id_vehiculo:1, placa:'A', estimado:'100.01', adquirido:'130.02', pendientes_estimacion:0, diferencia:'30.01'},
        {id_vehiculo:2, placa:'B', estimado:null, adquirido:'20.03', pendientes_estimacion:2, diferencia:null}
    ]);
    assert.equal(r.medicion.totals.consumo, null);
    assert.equal(r.costos.totals.estimado, 100.01);
    assert.equal(r.costos.totals.adquirido, 150.05);
    assert.equal(r.costos.totals.diferencia, null);
    assert.equal(r.costos.rows[1].estimado, null);
});
test('Diferencia monetaria se calcula si las estimaciones están completas', () => {
    const r = consolidarCombustible([], [{placa:'A', estimado:'10.01', adquirido:'5.02', pendientes_estimacion:0, diferencia:'-4.99'}]);
    assert.equal(r.costos.totals.diferencia, -4.99);
    assert.equal(consolidarCombustible([], []).costos.totals.adquirido, 0);
});
