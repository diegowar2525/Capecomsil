import test from 'node:test';
import assert from 'node:assert/strict';
import { estadoVigencia, mostrarInstante, configurarVigencias, columnasVigencia } from '../src/domain/vigencias.js';
import { organizarAcciones, accionesDeFila } from '../src/domain/acciones.js';
import { peajeVigente } from '../src/modules/viajes/domain/peajes.js';

test('Vigencias: inicio incluido, fin excluido y futuro abierto, con microsegundos', () => {
    const ahora = new Date('2026-12-01T15:00:00.123Z');
    const inicio = '2026-12-01 10:00:00.123';
    assert.equal(estadoVigencia({ vigente_desde: inicio }, ahora), 'Vigente');
    assert.equal(estadoVigencia({ vigente_desde: '2026-12-01 09:00:00', vigente_hasta: inicio }, ahora), 'Finalizada');
    assert.equal(estadoVigencia({ vigente_desde: `${inicio}001` }, ahora), 'Futura');
    assert.equal(estadoVigencia({ vigente_desde: '2026-12-01 09:00:00', vigente_hasta: `${inicio}001` }, ahora), 'Vigente');
    assert.equal(estadoVigencia({ fecha_inicio: '2026-12-01' }, ahora), 'Sin información');
});

test('Presentación civil conserva hora y precisión independientemente de zona local', () => {
    assert.equal(mostrarInstante('2026-12-01 00:00:00.000001'), '01/12/2026 00:00:00.000001');
    assert.equal(mostrarInstante('2026-12-01T23:59:59'), '01/12/2026 23:59:59');
    const columns = columnasVigencia([{ key: 'estado' }, { key: 'fecha_inicio' }]);
    assert.equal(columns.find(c => c.key === 'vigente_hasta').renderDetail({ vigente_hasta: null }), 'Sin fecha de fin');
});

test('Los siete módulos excluyen fechas e instantes del payload ordinario', async () => {
    for (const slug of ['configuraciones-combustible', 'configuraciones-viatico', 'configuraciones-remuneracion', 'configuraciones-peaje-trayecto', 'tarifas', 'tarifas-capacidad', 'modalidades-tarifa']) {
        const { fields } = await import(`../src/modules/${slug}/${slug}.fields.js`);
        const { prepare } = await import(`../src/modules/${slug}/domain/${slug}.js`);
        const values = Object.fromEntries(fields.map(field => [field.name, '1']));
        const data = prepare({ ...values, fecha_inicio: '2020-01-01', fecha_fin: '2020-01-02', vigente_desde: '2020-01-01 00:00:00', vigente_hasta: '2020-01-02 00:00:00', estado: false });
        for (const name of ['fecha_inicio', 'fecha_fin', 'vigente_desde', 'vigente_hasta', 'estado']) {
            assert.ok(!fields.some(field => field.name === name), `${slug}: ${name}`);
            assert.ok(!Object.hasOwn(data, name), `${slug}: payload ${name}`);
        }
    }
});

test('Edición conserva ámbito y acciones respetan permisos e historial activo', () => {
    const definition = configurarVigencias({ fields: [{ name: 'id_gasolinera' }, { name: 'valor_por_galon' }], prepare: values => ({ ...values }) });
    const row = { id_gasolinera: 7, estado: true, vigente_desde: '2020-01-01 00:00:00' };
    const actions = organizarAcciones(definition.actions, 'tarifas');
    assert.equal(definition.formFields({}, {}, row)[0].disabled, true);
    assert.equal(definition.prepare({ id_gasolinera: 99, valor_por_galon: '0', estado: false }, {}, row).id_gasolinera, 7);
    const permisos = ['tarifas.consultar', 'tarifas.editar', 'tarifas.eliminar'];
    assert.equal(accionesDeFila(actions, row, permisos).find(a => a.id === 'edit').disabled, false);
    assert.equal(accionesDeFila(actions, row, []).find(a => a.id === 'edit').disabled, true);
    const historico = { ...row, vigente_hasta: '2020-01-02 00:00:00' };
    assert.ok(accionesDeFila(actions, historico, permisos).filter(a => a.id !== 'detail').every(a => a.disabled));
    assert.equal(actions.find(a => a.id === 'delete').icon, 'ban');
    assert.equal(organizarAcciones([{ id: 'delete' }])[0].icon, 'trash');
});

test('Preview de peajes usa el último microsegundo del día para viajes de otra fecha', () => {
    const vigente = { id_trayecto: 1, vigente_desde: '2026-01-01 23:59:59.999999' };
    const anterior = { id_trayecto: 1, vigente_desde: '2026-01-01 00:00:00', vigente_hasta: vigente.vigente_desde };
    assert.equal(peajeVigente([anterior, vigente], 1, '2026-01-01', new Date('2026-12-01T15:00:00Z')), vigente);
});

test('Los payloads del frontend son aceptados por los siete validadores actuales del backend', async () => {
    const casos = [
        ['configuraciones-combustible', 'configuracion_combustible', { consumo_galones_km: '0.123456', precio_por_galon: '2.1234' }],
        ['configuraciones-viatico', 'configuracion_viatico', { importe_diario: '12.00' }],
        ['configuraciones-remuneracion', 'remuneracion', { importe_diario: '20.00', adicional_dia_especial: '0' }],
        ['configuraciones-peaje-trayecto', 'configuracion_peaje_trayecto', { id_trayecto: '1', importe: '0' }],
        ['tarifas', 'tarifa', { id_gasolinera: '1', id_terminal: '2', valor_por_galon: '0.1234' }],
        ['tarifas-capacidad', 'tarifa_capacidad', { id_gasolinera: '1', capacidad_galones: '4000', valor_por_galon: '0.1234' }],
        ['modalidades-tarifa', 'modalidad_tarifa', { id_gasolinera: '1', modalidad: 'POR_CAPACIDAD' }]
    ];
    for (const [slug, archivo, values] of casos) {
        const { prepare } = await import(`../src/modules/${slug}/domain/${slug}.js`);
        const { default: validators } = await import(`../../server/src/utils/validators/${archivo}.validators.js`);
        assert.doesNotThrow(() => (validators.validateConfiguracion ?? validators.validateData)(prepare(values)), slug);
    }
});
