import test from 'node:test';
import assert from 'node:assert/strict';
import { valoresIniciales, prepararCampos } from '../src/domain/catalogo.js';
import { fields } from '../src/modules/abastecimientos-combustible/abastecimientos-combustible.fields.js';
import { camposResolucionCosto } from '../src/modules/costos-viaje/costos.fields.js';
import { prepararResolucion } from '../src/modules/costos-viaje/domain/costos-operativos.js';
import { cambiarAbastecimiento } from '../src/modules/abastecimientos-combustible/domain/abastecimientos-combustible.js';

test('El proveedor activa o desactiva el recibo sin sobrescribir cambios manuales en otros campos', () => {
    const proveedores = [{value:'1', label:' Mechita '}, {value:'2', label:'Otro'}];
    const values = valoresIniciales(fields);
    const change = ({target}) => {
        values[target.name] = target.type === 'checkbox' ? target.checked : target.value;
    };
    const seleccionar = value => cambiarAbastecimiento({target:{name:'id_proveedor',value}}, change, proveedores);
    seleccionar('1');
    assert.equal(values.recibo_mechita, true);
    seleccionar('2');
    assert.equal(values.recibo_mechita, false);
    seleccionar('1');
    cambiarAbastecimiento({target:{name:'recibo_mechita',type:'checkbox',checked:false}}, change, proveedores);
    cambiarAbastecimiento({target:{name:'monto',value:'20'}}, change, proveedores);
    assert.equal(values.recibo_mechita, false);
    seleccionar('1');
    seleccionar('');
    assert.equal(values.recibo_mechita, false);
});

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


test('Un lote de costos de viaje comparte un solo recibo de Mechita', () => {
    const rows = [
        { clave: 'VIATICO:21', estimado: '12.00', fecha: '2026-12-01' },
        { clave: 'VIATICO:22', estimado: '12.00', fecha: '2026-12-01' }
    ];
    const form = camposResolucionCosto(rows, [], false, true);
    const values = {
        ...valoresIniciales(form.fields),
        resolucion: 'RECIBO_MECHITA',
        numero_recibo: '2455',
        fecha_recibo: '2026-12-01',
        importe_0: '12.00',
        importe_1: '12.00'
    };
    const payload = prepararResolucion(
        { id: 'resolver' }, values, form.visibles(values), rows, false
    );

    assert.equal(payload.numero_recibo, '2455');
    assert.equal(payload.fecha_recibo, '2026-12-01');
    assert.deepEqual(payload.costos, [
        { clave: 'VIATICO:21', importe: '12.00' },
        { clave: 'VIATICO:22', importe: '12.00' }
    ]);
    assert.equal(payload.costos.reduce((total, costo) => total + Number(costo.importe), 0), 24);
    assert.equal(payload.resolucion, 'RECIBO_MECHITA');
});
