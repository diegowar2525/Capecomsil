import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirCostos, presentarCosto, seleccionCostos } from '../src/modules/costos-viaje/domain/costos-operativos.js';
import { columns, combustibleColumns } from '../src/modules/costos-viaje/costos-operativos.columns.js';

test('Costos: el total real conserva cero y no convierte pendientes en diferencias conocidas', () => {
    const data = { rows: [
        { estimado: '12.10', importe_real: '0', situacion: 'SIN_COSTO' },
        { estimado: '2.20', importe_real: null, situacion: 'PENDIENTE_RESOLVER' }
    ], combustible: [{ estimado: '10.10', adquirido: '12.20', diferencia: '2.10' }] };
    const { rows, totals, fuelTotals } = resumirCostos(data);
    assert.deepEqual(totals, { estimado: 14.3, importe_real: 0, diferencia: null });
    assert.equal(rows[0].diferencia, -12.1);
    assert.equal(rows[1].diferencia, null);
    assert.equal(data.rows[0].diferencia, undefined);
    assert.equal(fuelTotals.diferencia, 2.1);
    const real = columns.find(c => c.key === 'importe_real');
    assert.equal(real.format(null, rows[1]), 'Pendiente');
    assert.notEqual(real.format(0, rows[0]), 'Pendiente');
});

test('Costos: pantalla e impresión comparten estados automáticos y los totales completos', () => {
    const situacion = columns.find(c => c.key === 'situacion');
    for (const estado of ['CALCULADO', 'AUTOMATICO', 'PENDIENTE_PAGO', 'PAGADO', 'SIN_COSTO']) {
        const row = { situacion: estado };
        assert.equal(situacion.render(row), situacion.format(estado));
        assert.equal(presentarCosto(row).situacion, situacion.format(estado));
    }
    const { totals } = resumirCostos({ rows: [{ estimado: '10.10', importe_real: '12.20' }, { estimado: '5.20', importe_real: '4.10' }] });
    assert.deepEqual(totals, { estimado: 15.3, importe_real: 16.3, diferencia: 1 });
});

test('Selección conjunta incluye pendientes y costos ya vinculados a un recibo de Mechita', () => {
    const rows = [
        { clave: 'a', situacion: 'PENDIENTE_RESOLVER', estimado: '12.10' },
        { clave: 'b', situacion: 'PENDIENTE_RESOLVER', estimado: '2.20' },
        { clave: 'c', situacion: 'RECIBO_MECHITA', id_recibo_mechita: 77, estimado: '12' },
        { clave: 'd', situacion: 'RECIBO_MECHITA', id_recibo_mechita: 88, estimado: '5' },
        { clave: 'e', situacion: 'PAGADO', estimado: '80' },
        { clave: 'f', situacion: 'AUTOMATICO', estimado: '30' }
    ];
    const selection = seleccionCostos(rows, ['a', 'b', 'b', 'c', 'e', 'f', 'oculto']);
    assert.deepEqual(selection.seleccionados.map(r => r.clave), ['a', 'b', 'c']);
    assert.deepEqual(selection.pendientes.map(r => r.clave), ['a', 'b']);
    assert.deepEqual(selection.vinculados.map(r => r.clave), ['c']);
    assert.equal(selection.puedeAgruparConRecibo, true);
    assert.equal(selection.totalEstimado, 26.3);
    const conflicto = seleccionCostos(rows, ['a', 'c', 'd']);
    assert.equal(conflicto.puedeAgruparConRecibo, false);
    assert.equal(conflicto.recibosCompatibles, false);
    assert.equal(seleccionCostos(rows, []).totalEstimado, 0);
    assert.deepEqual(seleccionCostos([], ['a']).seleccionados, []);
});

test('Diferencias de costos y combustible comparten signos y tonos en filas y totales', () => {
    for (const collection of [columns, combustibleColumns]) {
        const column = collection.find(c => c.key === 'diferencia');
        for (const [value, tone, sign] of [[12, 'exceso', '+'], [-12, 'menor', '−'], [0, 'neutra', ''], [-0.00001, 'neutra', '']]) {
            const result = column.format(value);
            assert.ok(result.props.className.endsWith('--' + tone));
            if (sign) assert.ok(result.props.children.startsWith(sign));
            else assert.doesNotMatch(result.props.children, /^[+−-]/);
            if (column.render) assert.deepEqual(column.render({ diferencia: value }), result);
        }
        assert.equal(column.format(null), '—');
    }
});

test('Gestión: las columnas analíticas se ocultan y la situación queda visible', async () => {
    const { gestionColumns } = await import('../src/modules/costos-viaje/costos-operativos.columns.js');
    assert.deepEqual(gestionColumns.map(c => c.key), ['fecha', 'concepto', 'placa', 'chofer', 'estimado', 'importe_real', 'situacion']);
    assert.equal(gestionColumns.find(c => c.key === 'situacion').table, true);
});

test('Selección por páginas: máximo 10 costos distintos y deselección independiente', async () => {
    const { seleccionarClavesCostos } = await import('../src/modules/costos-viaje/domain/costos-operativos.js');
    const claves = Array.from({ length: 25 }, (_, i) => 'PEAJE:' + (i + 1));
    const primera = seleccionarClavesCostos([], claves.slice(0, 5), true);
    const segunda = seleccionarClavesCostos(primera, claves.slice(10), true);
    assert.equal(segunda.length, 10);
    assert.deepEqual(segunda.slice(0, 5), primera);
    assert.deepEqual(seleccionarClavesCostos(segunda, claves.slice(10), false), primera);
    assert.deepEqual(seleccionarClavesCostos(segunda, primera, true), segunda);
});
