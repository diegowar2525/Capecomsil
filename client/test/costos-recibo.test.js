import test from 'node:test';
import assert from 'node:assert/strict';
import { accionesCosto, correctReceiptAction } from '../src/modules/costos-viaje/costos.actions.js';
import { prepararResolucion } from '../src/modules/costos-viaje/domain/costos-operativos.js';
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
