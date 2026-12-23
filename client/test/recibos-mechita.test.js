import test from 'node:test';
import assert from 'node:assert/strict';
import { valoresIniciales, prepararCampos } from '../src/domain/catalogo.js';
import { fields } from '../src/modules/abastecimientos-combustible/abastecimientos-combustible.fields.js';
import { camposResolucionCosto } from '../src/modules/costos-viaje/costos.fields.js';
import { prepararResolucion } from '../src/modules/costos-viaje/domain/costos-operativos.js';

test('El recibo de combustible omite datos de pago aunque antes se eligiera cheque', () => {
    const values = {...valoresIniciales(fields), id_vehiculo:'1', id_proveedor:'1', fecha_hora:'2026-12-01',
        galones:'12', monto:'36', numero_comprobante:'37371', pagado:true, forma_pago:'CHEQUE',
        numero_cheque:'111', recibo_mechita:true};
    const payload = prepararCampos(fields,values);
    assert.equal(payload.recibo_mechita,true);
    for (const key of ['pagado','numero_cheque','forma_pago','fecha_pago','comprobante_pago'])
        assert.ok(!(key in payload));
});

test('Una sola resolución puede respaldar viático y peaje del mismo ticket', () => {
    const rows = [{clave:'VIATICO:2',estimado:'12',fecha:'2026-07-28'},{clave:'PEAJE:3',estimado:'12',fecha:'2026-07-28'}];
    const form = camposResolucionCosto(rows,[],true,true);
    const values = {...valoresIniciales(form.fields),numero_recibo:'2091'};
    const data = prepararResolucion({id:'resolver'},values,form.visibles(values),rows,true);
    assert.equal(data.resolucion,'RECIBO_MECHITA');
    assert.equal(data.fecha_recibo,rows[0].fecha);
    assert.equal(data.pagado,false);
    assert.equal(data.costos.length,2);
    assert.ok(!('id_factura_proveedor' in data));
});
