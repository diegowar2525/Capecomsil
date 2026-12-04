const test = require('node:test');
const assert = require('node:assert/strict');
const { ejecutar, validarPeriodo } = require('../scripts/migracion/comun/recalculo-combustible');
const fixture = () => {
    const log = [];
    const viaje = { id_viaje:1, fecha_inicio:'2026-11-01', estado:'REGISTRADO', version:1, placa:'ABC', instante_configuracion:'2026-11-01 12:00:00', existente:false };
    const client = { query: async (sql) => {
        log.push(sql);
        if(sql.includes('current_database')) return { rows:[{nombre:'ensayo'}] };
        if(sql.includes('FROM viaje v')) return { rows:[viaje,{...viaje,id_viaje:2,existente:true},{...viaje,id_viaje:3,estado:'ANULADO'}] };
        if(sql.includes('FROM tramo_viaje t')) return { rows:[{orden:1,kilometros:'20',id_trayecto:1}] };
        if(sql.includes('FROM detalle_viaje')) return { rows:[{id_terminal:1,id_gasolinera:1}] };
        if(sql.includes('FROM configuracion_combustible')) return { rows:[{id_configuracion_combustible:1,consumo_galones_km:'0.143',precio_por_galon:'3.05'}] };
        if(sql.includes('sum(kilometros)')) return { rows:[{kilometros:'20',galones:'2.86',valor:'8.72'}] };
        if(sql.includes('SELECT valor::text')) return { rows:[{valor:'8.72',kilometros_aplicados:'20',galones_estimados:'2.86'}] };
        return {rows:[]};
    }};
    let insertados=0;
    const opciones={periodo:'2026-11',validarRecorrido:()=>{},crearCombustible:async()=>{insertados++;}};
    return {client,log,opciones,insertados:()=>insertados};
};
test('valida periodo',()=>{assert.equal(validarPeriodo('2026-11'),'2026-11-01');assert.throws(()=>validarPeriodo('2026-13'));});
test('simula, conserva existentes y anulados',async()=>{const f=fixture();const r=await ejecutar(f.client,f.opciones);assert.equal(r.candidatos.length,1);assert.deepEqual(r.existentes,[2]);assert.deepEqual(r.anulados,[3]);assert.equal(f.insertados(),0);assert.equal(f.log.at(-1),'ROLLBACK');});
test('aplica solo huella revisada',async()=>{const f=fixture();const r=await ejecutar(f.client,f.opciones);const a=await ejecutar(f.client,{...f.opciones,aprobar:r.huella});assert.equal(a.insertados,1);assert.equal(f.log.at(-1),'COMMIT');});
test('rechaza plan cambiado y revierte',async()=>{const f=fixture();await assert.rejects(ejecutar(f.client,{...f.opciones,aprobar:'incorrecta'}));assert.equal(f.insertados(),0);assert.equal(f.log.at(-1),'ROLLBACK');});
test('excluye recorrido inválido',async()=>{const f=fixture();const r=await ejecutar(f.client,{...f.opciones,validarRecorrido:()=>{throw Error('Discontinuo');}});assert.equal(r.candidatos.length,0);assert.equal(r.pendientes[0].motivo,'Discontinuo');});
