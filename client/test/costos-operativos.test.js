import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirCostos, presentarCosto } from '../src/modules/costos-viaje/domain/costos-operativos.js';
import { columns } from '../src/modules/costos-viaje/costos-operativos.columns.js';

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
