import test from 'node:test';
import assert from 'node:assert/strict';
import {choferHabitual,cambiarVehiculoChofer} from '../src/domain/choferHabitual.js';
const vehiculos=[{id_vehiculo:1,id_chofer_habitual:4},{id_vehiculo:2,id_chofer_habitual:null},{id_vehiculo:3,id_chofer_habitual:5}];
const choferes=[{id_chofer:4,estado:true},{id_chofer:5,estado:false},{id_chofer:6,estado:true}];
test('Asignación habitual: activa, opcional, reemplazable y sin modificar el catálogo',()=>{
 assert.equal(choferHabitual('1',vehiculos,choferes),'4');
 for(const id of ['',2,3,99])assert.equal(choferHabitual(id,vehiculos,choferes),'');
 const elegido=cambiarVehiculoChofer({id_chofer:'6'},'id_vehiculo','1',vehiculos,choferes);
 assert.equal(elegido.id_chofer,'4');
 const reemplazo=cambiarVehiculoChofer(elegido,'id_chofer','6',vehiculos,choferes);
 assert.equal(reemplazo.id_chofer,'6');
 assert.equal(cambiarVehiculoChofer(reemplazo,'fecha_inicio','2026-11-25',vehiculos,choferes).id_chofer,'6');
 assert.equal(cambiarVehiculoChofer(reemplazo,'id_vehiculo','2',vehiculos,choferes).id_chofer,'');
 assert.equal(vehiculos[0].id_chofer_habitual,4);
});
