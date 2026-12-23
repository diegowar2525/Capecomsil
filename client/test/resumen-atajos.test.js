import test from 'node:test';
import assert from 'node:assert/strict';
import { periodoListado, fechasConsulta, periodoDesdeHash, filtrosMes, enlaceMes } from '../src/domain/atajosResumen.js';
import { filtrarOrdenarCatalogo } from '../src/domain/catalogoFiltros.js';
import { filters as viajes } from '../src/modules/viajes/viajes.filters.js';
import { filters as cobros } from '../src/modules/pagos/pagos.filters.js';

test('Los atajos conservan el mes y sus límites inclusive en años bisiestos', () => {
    for (const [mes, fin] of [['2024-02', '29'], ['2026-02', '28'], ['2026-11', '30'], ['2026-12', '31']]) {
        const periodo = periodoDesdeHash(enlaceMes('/costos-viaje', mes, { situacion: 'PENDIENTE_RESOLVER' }));
        assert.equal(periodo.fecha_desde, `${mes}-01`);
        assert.equal(periodo.fecha_hasta, `${mes}-${fin}`);
        assert.equal(periodo.pendientes, true);
    }
    assert.equal(periodoDesdeHash(enlaceMes('/resumen', '2026-11', { vista: 'cuentas' })).cuentas, true);
    for (const hash of ['#/resumen', '#/viajes?mes=2026-13', '#/viajes?mes=undefined', '#/viajes?mes=0000-01']) assert.equal(periodoDesdeHash(hash), null);
});

test('Viajes y cobros muestran registros vigentes del mes según su propia fecha', () => {
    for (const [filters, field] of [[viajes, 'fecha_inicio'], [cobros, 'fecha_pago']]) {
        const data = [
            { id: 1, [field]: '2026-11-01', estado: 'REGISTRADO' },
            { id: 2, [field]: '2026-11-30', estado: 'REGISTRADO' },
            { id: 3, [field]: '2026-10-31', estado: 'REGISTRADO' },
            { id: 4, [field]: '2026-12-01', estado: 'REGISTRADO' },
            { id: 5, [field]: '2026-11-15', estado: 'ANULADO' }
        ];
        const rows = filtrarOrdenarCatalogo(data, { columns: [], rowKey: 'id', filters, search: '', values: filtrosMes('#/viajes?mes=2026-11'), order: 'asc' });
        assert.deepEqual(rows.map(row => row.id), [1, 2]);
    }
});

test('Los listados usan el mes completo en Ecuador y respetan accesos y filtros vacíos', () => {
    const hoy = new Date('2024-03-01T04:59:00Z');
    assert.deepEqual(periodoListado('fecha', '', hoy), { fecha_desde: '2024-02-01', fecha_hasta: '2024-02-29' });
    assert.deepEqual(periodoListado('fecha', '#/viajes?mes=2026-04', hoy), { fecha_desde: '2026-04-01', fecha_hasta: '2026-04-30' });
    assert.deepEqual(fechasConsulta(periodoListado('mes', '', new Date('2026-12-25T12:00Z'))),
        { periodo_desde: '2026-12-01', periodo_hasta: '2026-12-31' });
    assert.deepEqual(fechasConsulta(null), {});
    assert.deepEqual(fechasConsulta({fecha_desde:'',fecha_hasta:''}), {fecha_desde:'',fecha_hasta:''});
});
