import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mostrarFecha, mostrarFechaHora, mostrarPeriodoMensual, mostrarValorTemporal } from '../src/domain/fechas.js';
import { instanteCivil, mostrarInstante, estadoVigencia } from '../src/domain/vigencias.js';

test('Fechas contables sin cambio del día ni hora artificial', () => {
    assert.equal(mostrarFecha('2026-01-02T05:00:00.000Z'), '02/01/2026');
    assert.equal(mostrarFecha('2026-01-02T00:00:00.000Z'), '02/01/2026');
    assert.equal(mostrarValorTemporal({ key: 'fecha_pago' }, '2026-01-02'), '02/01/2026');
    assert.equal(mostrarValorTemporal({ key: 'periodo_inicio' }, '2026-01-01'), '01/01/2026');
    assert.equal(mostrarFecha(null), '—');
    assert.equal(mostrarPeriodoMensual('2026-01-01', '2026-01-31'), 'Enero 2026');
    assert.equal(mostrarPeriodoMensual('2025-12-01', '2026-01-31'), 'Diciembre 2025 — Enero 2026');
});
test('Instantes civiles y UTC, hora Ecuador e independencia de la zona del navegador', () => {
    assert.equal(mostrarFechaHora('2026-01-01 00:00:00.123456'), '01/01/2026 · 00:00');
    assert.equal(mostrarFechaHora('2026-01-02T02:30:00Z'), '01/01/2026 · 21:30');
    assert.equal(mostrarFechaHora('2026-01-02T05:00:00.000Z'), '02/01/2026 · 00:00');
    assert.equal(mostrarValorTemporal({ key: 'fecha_creacion' }, '2026-01-02T05:00:00Z'), '02/01/2026 · 00:00');
    assert.equal(mostrarInstante('2026-01-01 00:00:00.123456'), '01/01/2026 · 00:00');
    assert.equal(instanteCivil('2026-01-01 00:00:00.123456'), '2026-01-01 00:00:00.123456');
    assert.equal(estadoVigencia({ vigente_desde: '2026-01-01 00:00:00', vigente_hasta: '2026-02-01 00:00:00' }, new Date('2026-02-01T05:00:00Z')), 'Finalizada');
});
