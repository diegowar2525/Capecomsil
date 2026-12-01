import test from 'node:test';
import assert from 'node:assert/strict';
import { totalPeajes, dineroPeaje } from '../src/modules/trayectos/domain/peajes.js';
import { peajeVigente } from '../src/modules/viajes/domain/peajes.js';
test('Total diferencia cero, falta de configuración e ida sola', () => {
    assert.equal(totalPeajes([null, '']), 'Sin configurar');
    assert.equal(totalPeajes([0, null]), 'Configuración incompleta');
    assert.equal(totalPeajes([0, '0.00']), dineroPeaje(0));
    assert.equal(totalPeajes(['1.10', '2.20']), dineroPeaje(3.30));
    assert.equal(totalPeajes(['5']), dineroPeaje(5));
});
test('Selecciona la versión vigente después de cambiar o retirar el peaje el mismo día', () => {
    const anterior = { id_trayecto: 1, vigente_desde: '2026-12-01 08:00:00', vigente_hasta: '2026-12-01 10:00:00' };
    const nuevo = { id_trayecto: 1, vigente_desde: '2026-12-01 10:00:00', vigente_hasta: null };
    const ahora = new Date('2026-12-01T15:00:00Z');
    assert.equal(peajeVigente([anterior, nuevo], 1, '2026-12-01', ahora), nuevo);
    assert.equal(peajeVigente([anterior], 1, '2026-12-01', ahora), null);
    assert.equal(peajeVigente([anterior, nuevo], 1, '2026-11-30', ahora), null);
});
