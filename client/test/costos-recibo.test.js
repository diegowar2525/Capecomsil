import test from 'node:test';
import assert from 'node:assert/strict';
import { accionesCosto, correctReceiptAction } from '../src/modules/costos-viaje/costos.actions.js';
import { prepararAgrupacionRecibo, prepararResolucion } from '../src/modules/costos-viaje/domain/costos-operativos.js';
import { valoresIniciales } from '../src/domain/catalogo.js';

test('Costos: permite corregir un recibo de Mechita vigente y exige sus identificadores', () => {
    const permisos = ['gastos.crear'];
    const recibo = {
        situacion: 'RECIBO_MECHITA',
        id_resolucion: 31,
        id_recibo_mechita: 8,
        importe_real: '24.00'
    };
    const editar = accionesCosto(recibo, permisos).find(action => action.id === 'edit');
    assert.equal(editar.disabled, false);
    assert.equal(editar.label, 'Corregir importe del recibo');

    assert.equal(accionesCosto({ ...recibo, id_recibo_mechita: null }, permisos).find(a => a.id === 'edit').disabled, true);
    assert.equal(accionesCosto(recibo, []).find(a => a.id === 'edit').disabled, true);
    assert.equal(accionesCosto({ ...recibo, situacion: 'PENDIENTE_RESOLVER' }, permisos).find(a => a.id === 'edit').disabled, true);
    assert.equal(accionesCosto({ ...recibo, situacion: 'AUTOMATICO' }, permisos).find(a => a.id === 'edit').disabled, true);
});

test('Costos: la corrección precarga el importe vigente y envía únicamente importe y motivo', () => {
    const registro = { costoOriginal: { importe_real: '24.00' } };
    const values = valoresIniciales(correctReceiptAction.fields, correctReceiptAction.initial(registro));
    assert.deepEqual(values, { importe_real: '24.00', motivo: '' });

    const payload = prepararResolucion(
        { id: 'corregir' },
        { importe_real: '12.00', motivo: 'El recibo correcto era de $12' },
        correctReceiptAction.fields,
        [],
        false
    );
    assert.deepEqual(payload, { importe_real: '12.00', motivo: 'El recibo correcto era de $12' });
    assert.equal('id_recibo_mechita' in payload, false, 'el backend conserva el recibo asociado a la resolución vigente');
});


test('Costos: agrupa un costo pendiente en el recibo existente sin reenviar ni alterar el costo ya resuelto', () => {
    const rows = [
        { clave: 'PEAJE:501', situacion: 'RECIBO_MECHITA', id_recibo_mechita: 77, importe_real: '12.00' },
        { clave: 'VIATICO:90', situacion: 'PENDIENTE_RESOLVER', estimado: '12.00' }
    ];
    const payload = prepararAgrupacionRecibo(rows, { importe_0: '12.00', motivo: 'Se incorpora al recibo existente' }, 77, 'PEAJE:501');
    assert.deepEqual(payload, {
        id_recibo_mechita: 77,
        referencia_clave: 'PEAJE:501',
        motivo: 'Se incorpora al recibo existente',
        costos: [{ clave: 'VIATICO:90', importe: '12.00' }]
    });
    assert.equal(payload.costos.some(c => c.clave === 'PEAJE:501'), false);
});
