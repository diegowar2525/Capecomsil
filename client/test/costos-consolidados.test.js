import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidarCostos } from '../src/modules/informes/domain/costos-consolidados.js';

const rows = [
    { concepto: 'COMBUSTIBLE', id_vehiculo: 1, placa: 'A', id_chofer: 5, estimado: '10.10', importe_real: '10.10' },
    { concepto: 'PEAJE', id_vehiculo: 1, placa: 'A', estimado: '12', importe_real: null },
    { concepto: 'PEAJE', id_vehiculo: 1, placa: 'A', estimado: '8', importe_real: '0' },
    { concepto: 'VIATICO', id_chofer: 5, chofer: 'PEREZ', estimado: '12', importe_real: '12', viajes: [1, 2] },
    { concepto: 'REMUNERACION', id_chofer: 6, chofer: 'PEREZ', estimado: '20', importe_real: '20' },
    { concepto: 'MANTENIMIENTO', id_vehiculo: 2, placa: 'B', estimado: null, importe_real: '30' }
];

test('Agrupa por origen sin duplicar costos diarios, aunque tengan varios viajes', () => {
    const r = consolidarCostos(rows);
    assert.equal(r.conceptos.totals.registros, 6);
    assert.equal(r.conceptos.totals.importe_real.valor, 72.1);
    assert.equal(r.vehiculos.totals.total.valor, 40.1);
    assert.equal(r.choferes.totals.total.valor, 32);
    assert.equal(r.choferes.rows.length, 2);
    assert.equal(r.otros, 0);
});
test('Distingue cero conocido, ausencia de registros, subtotal parcial e importe desconocido', () => {
    const r = consolidarCostos(rows);
    const peaje = r.conceptos.rows.find(x => x.concepto === 'Peajes');
    assert.deepEqual(peaje.importe_real, { valor: 0, parcial: true, desconocidos: 1 });
    assert.equal(peaje.diferencia, -8);
    assert.equal(peaje.diferenciaParcial, true);
    assert.equal(r.vehiculos.rows[0].PEAJE.parcial, true);
    assert.equal(r.vehiculos.rows[0].REPARACION.valor, 0);
    assert.equal(r.conceptos.totals.diferencia, -8);
    assert.equal(r.conceptos.totals.diferenciaParcial, true);
    const desconocido = consolidarCostos([rows[1]]);
    assert.equal(desconocido.vehiculos.rows[0].PEAJE.valor, null);
    assert.equal(desconocido.conceptos.totals.importe_real.valor, null);
    assert.equal(desconocido.conceptos.totals.diferencia, null);
});
test('Conserva costos sin asociación y conceptos nuevos en total general', () => {
    const r = consolidarCostos([
        { concepto: 'PEAJE', estimado: 1, importe_real: 1 },
        { concepto: 'OTRO', estimado: 2, importe_real: 2 }
    ]);
    assert.equal(r.vehiculos.rows[0].etiqueta, 'Oficina / Sin vehículo asignado');
    assert.equal(r.conceptos.totals.importe_real.valor, 3);
    assert.equal(r.otros, 1);
    assert.equal(consolidarCostos([]).conceptos.totals.registros, 0);
});

test('Desglose específico: viáticos por chofer y peajes por vehículo sin duplicar viajes', async () => {
    const { desglosarConcepto } = await import('../src/modules/informes/domain/costos-consolidados.js');
    const v = desglosarConcepto([...rows, { concepto:'VIATICO', id_chofer:5, chofer:'PEREZ', estimado:12, importe_real:null, situacion:'PENDIENTE_RESOLVER' }], 'VIATICO');
    assert.equal(v.porChofer, true);
    assert.equal(v.rows.length, 1);
    assert.equal(v.totals.registros, 2);
    assert.equal(v.totals.importe_real.valor, 12);
    assert.equal(v.totals.importe_real.parcial, true);
    assert.equal(v.totals.diferencia, 0);
    assert.equal(v.totals.diferenciaParcial, true);
    assert.equal(v.totals.pendientes, 1);
    const p = desglosarConcepto(rows, 'PEAJE');
    assert.equal(p.porChofer, false);
    assert.equal(p.rows[0].etiqueta, 'A');
    assert.equal(p.totals.registros, 2);
    assert.equal(p.totals.importe_real.valor, 0);
    assert.equal(desglosarConcepto(rows, 'REPARACION').rows.length, 0);
});
