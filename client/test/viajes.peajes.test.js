import test from 'node:test';
import assert from 'node:assert/strict';
import { peajeVigente, extremosTrayecto } from '../src/modules/viajes/domain/peajes.js';
import { construirRecorrido } from '../src/modules/viajes/domain/recorrido.js';

test('Peaje cero es vigente e incluye ambos límites de fecha', () => {
    const peaje = { id_trayecto: 1, importe: '0.00', fecha_inicio: '2026-11-01', fecha_fin: '2026-11-26' };
    for (const fecha of ['2026-11-01', '2026-11-26']) assert.equal(peajeVigente([peaje], '1', fecha), peaje);
    for (const fecha of ['2026-10-31', '2026-11-27']) assert.equal(peajeVigente([peaje], 1, fecha), null);
    assert.equal(peajeVigente([peaje], 2, '2026-11-26'), null);
    assert.equal(peajeVigente([peaje], 1, ''), null);
    const abierto = { ...peaje, fecha_fin: null };
    assert.equal(peajeVigente([abierto], 1, '2027-01-01'), abierto);
});

test('Prellena ambos tipos de conexión y distingue destino final pendiente', () => {
    assert.deepEqual(extremosTrayecto({ origen: 'gasolinera:2', destino: 'terminal:3' }), {
        tipo_origen: 'GASOLINERA', id_gasolinera_origen: '2', tipo_destino: 'TERMINAL', id_terminal_destino: '3'
    });
    const recorrido = construirRecorrido({ origen: 'terminal:1', paradas: [], destinoFinal: 'pendiente:' });
    assert.equal(recorrido[0].error, 'Seleccione origen y destino.');
});
