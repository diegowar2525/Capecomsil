import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumeric, numericError, formatNumeric, numericOptions } from '../src/components/NumericInput/numeric.js';
import { filters as filtrosAbastecimientos } from '../src/modules/abastecimientos-combustible/abastecimientos-combustible.filters.js';
import { filters as filtrosCombustible } from '../src/modules/configuraciones-combustible/configuraciones-combustible.filters.js';
import { filters as filtrosInventario } from '../src/modules/inventario/inventario.filters.js';
import { filters as filtrosTarifas } from '../src/modules/tarifas/tarifas.filters.js';

test('Los campos con miles por punto aceptan cantidades agrupadas y conservan los decimales', () => {
    const opciones = { dotThousands: true };
    for (const [input, esperado] of [
        ['5.000', '5000'], ['5.000,25', '5000.25'], ['125.000.000', '125000000'],
        ['12.50', '12.50'], ['12,50', '12.50'], ['$ 1.250,50', '1250.50']
    ]) {
        const valor = parseNumeric(input, opciones);
        assert.equal(valor, esperado);
        assert.equal(numericError(valor, { decimals: 2, step: '0.01' }), '');
    }
    assert.match(numericError(parseNumeric('5,000', opciones), { decimals: 2 }), /máximo 2 decimales/);
    assert.equal(formatNumeric(parseNumeric('5.000', opciones), 2, false), '5.000');
    assert.equal(formatNumeric(parseNumeric('$ 1.250,50', opciones), 2, true), '1.250,50');
    assert.equal(parseNumeric('0.125', opciones), '0.125');
});

test('accepts decimal separators and validates pasted grouping', () => {
    for (const [input, expected] of [['', ''], ['0', '0'], ['12,50', '12.50'], ['12.50', '12.50'], ['$ 1.250,50', '1250.50'], ['1,250.50', '1250.50'], ['1.234', '1.234']]) assert.equal(parseNumeric(input), expected);
    for (const input of ['1.25,50', '1,2,3', 'abc', '1e3', '12 gal']) assert.equal(parseNumeric(input), null);
});
test('preserves precision and distinguishes blank from zero', () => {
    assert.equal(formatNumeric('', 2, true), '');
    assert.equal(formatNumeric('0', 2, true), '0,00');
    assert.equal(formatNumeric('1250.50', 2, true), '1.250,50');
    assert.equal(formatNumeric('10.1234', 4, false), '10,1234');
    assert.equal(numericError('10.1234', { decimals: 4 }), '');
    assert.ok(numericError('10.1234', { decimals: 2 }));
    assert.ok(numericError('', { required: true }));
    assert.equal(numericError('0', { required: true, min: 0 }), '');
    assert.ok(numericError('101', { max: 100 }));
    assert.ok(numericError('-1', { min: 0 }));
    assert.ok(numericError('1.25', { step: 0.5 }));
});

test('shared settings preserve module precision, units and integer identifiers', () => {
    for (const name of ['monto', 'importe', 'importe_0', 'precio_unitario', 'valor_por_galon', 'descuento', 'adicional_dia_especial']) assert.equal(numericOptions({ name }).money, true);
    for (const [name, step, decimals, unit] of [
        ['consumo_galones_km', 1e-6, 6, 'gal/km'],
        ['valor_por_galon', .0001, 4, undefined],
        ['porcentaje_impuesto', .0001, 4, '%'],
        ['intervalo_km', .01, 2, 'km'],
        ['capacidad_transporte', .01, 2, 'gal'],
        ['cantidad', .01, 2, undefined],
        ['anio', 1, 0, undefined]
    ]) {
        const options = numericOptions({ name, step });
        assert.equal(options.decimals, decimals);
        assert.equal(options.unit, unit);
    }
    assert.equal(numericOptions({ name: 'anio_min', step: 'any' }).decimals, 0);
    assert.equal(formatNumeric('2026', 0, false, false), '2026');
    assert.equal(formatNumeric('12.123456', 20, true), '12,123456');
    assert.equal(numericOptions({name: 'cantidad', numeric: {unit: 'kg', decimals: 3}}).unit, 'kg');
    assert.equal(numericError('-3', {step: .01, decimals: 2}), '');
});

test('Los filtros de catálogos usan la unidad y precisión del dato', () => {
    const filtros = [...filtrosAbastecimientos, ...filtrosCombustible, ...filtrosInventario, ...filtrosTarifas];
    for (const [name, money, unit, decimals] of [
        ['galones_min', false, 'gal', 4],
        ['monto_min', true, undefined, 2],
        ['consumo_galones_km_min', false, 'gal/km', 6],
        ['precio_por_galon_min', true, undefined, 4],
        ['stock_actual_min', false, undefined, 2],
        ['valor_por_galon_min', true, undefined, 4]
    ]) {
        const options = numericOptions(filtros.find(filtro => filtro.name === name));
        assert.deepEqual([options.money, options.unit, options.decimals], [money, unit, decimals]);
        assert.equal(options.dotThousands, decimals <= 2);
    }
    const opciones = numericOptions({ name: 'valor_por_galon', step: .0001 });
    assert.equal(parseNumeric('1.234', opciones), '1.234');
    assert.equal(parseNumeric(formatNumeric('5000', opciones.decimals, false), opciones), '5000.0');
    assert.equal(numericOptions({name:'numero_detalle', step:1}).dotThousands, false);
});
