const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/database');
const model = require('../src/models/trayecto.model');
const { guardar } = require('../src/services/trayectos_combinados.service');
const ida = { id_terminal_origen: 1, id_gasolinera_destino: 2, kilometros: '11', estado: true };
const vuelta = { id_gasolinera_origen: 2, id_terminal_destino: 1, kilometros: '13', estado: false };
const normal = (r,id) => ({ id_terminal_origen:null,id_gasolinera_origen:null,id_terminal_destino:null,id_gasolinera_destino:null,...r,id_trayecto:id });
test('Edición y eliminación combinadas: transacción y rollback ante fallos', async t => {
 const queries=[];
 const client={ query: async sql => { queries.push(sql); return { rows: [normal(ida,1),normal(vuelta,2)] }; },release(){} };
 t.mock.method(pool,'connect',async()=>client);
 const updates=[];
 t.mock.method(model,'update',async(id,data,c)=> { assert.equal(c,client); updates.push(id); return {...data,id_trayecto:id}; });
 await guardar(1,{ida,vuelta,id_vuelta:2});
 assert.deepEqual(updates,[1,2]); assert.ok(queries.includes('COMMIT'));
 queries.length=0;
 t.mock.method(model,'remove',async id=> { if(id===2) throw new Error('dependencia'); return {id_trayecto:id}; });
 await assert.rejects(guardar(1,{id_vuelta:2},true),/dependencia/);
 assert.ok(queries.includes('ROLLBACK')); assert.ok(!queries.includes('COMMIT'));
});
test('Rechaza una vuelta que no invierte los extremos o un ID repetido',async()=>{
 await assert.rejects(guardar(1,{ida,vuelta:ida,id_vuelta:2}),/invertir/);
 await assert.rejects(guardar(1,{ida,vuelta,id_vuelta:1}),/distintos/);
});
