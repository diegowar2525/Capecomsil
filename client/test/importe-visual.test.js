import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { importeVisual, salidaVisual, pendienteVisual } from '../src/domain/importeVisual.js';
import { formatearColumnaInforme } from '../src/modules/informes/domain/consulta-formatos.js';

test('Signos económicos, pendientes y cero sin modificar el dato', () => {
    assert.match(renderToStaticMarkup(importeVisual(10)), /--verde[^>]*>\+/);
    assert.match(renderToStaticMarkup(salidaVisual(10)), /--rojo[^>]*>−/);
    assert.match(renderToStaticMarkup(importeVisual(-10)), /--rojo[^>]*>−/);
    assert.match(renderToStaticMarkup(pendienteVisual(10)), /--rojo[^>]*>\+/);
    assert.match(renderToStaticMarkup(importeVisual(-0.0001)), /--neutro/);
    assert.equal(importeVisual(null), '—');
});
test('Consulta e impresión comparten presentación de importes y diferencias', () => {
    for (const key of ['ingreso_transporte', 'costo_estimado_total', 'margen_estimado', 'diferencia', 'estimado', 'gastos_registrados_periodo']) {
        const column = formatearColumnaInforme({key});
        for (const value of [10, -10, 0, null]) assert.equal(renderToStaticMarkup(column.render({[key]:value})), renderToStaticMarkup(column.format(value)));
    }
    assert.match(renderToStaticMarkup(formatearColumnaInforme({key:'diferencia'}).format(10)), /--rojo[^>]*>\+/);
});

test('Producción conserva el formato de filas y totales impresos, incluidos márgenes negativos', async () => {
    const { columns } = await import('../src/modules/produccion/produccion.columns.js');
    for (const [key, sign, tone] of [['ingresos', '+', 'verde'], ['costo_estimado', '−', 'rojo'], ['margen_estimado', '+', 'verde']]) {
        const column = columns.find(c => c.key === key);
        const screen = renderToStaticMarkup(column.render({ [key]: 12 }));
        assert.equal(screen, renderToStaticMarkup(column.format(12)));
        assert.ok(screen.includes('--' + tone));
        assert.ok(screen.includes('>' + sign));
        assert.equal(column.format(null), '—');
    }
    assert.match(renderToStaticMarkup(columns.find(c => c.key === 'margen_estimado').format(-10)), /--rojo[^>]*>−/);
});
