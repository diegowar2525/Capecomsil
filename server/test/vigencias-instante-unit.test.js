const { test } = require('node:test');
const assert = require('node:assert/strict');
// Replace only the pool module; no credentials or actual database needed.
const poolPath = require.resolve('../src/config/database');
require.cache[poolPath] = { id: poolPath, filename: poolPath, loaded: true, exports: {} };
const viatico = require('../src/models/configuracion_viatico.model');
const combustible = require('../src/models/configuracion_combustible.model');
const peaje = require('../src/models/configuracion_peaje_trayecto.model');
const tarifa = require('../src/models/tarifa.model');
const capacidad = require('../src/models/tarifa_capacidad.model');
const modalidad = require('../src/models/modalidad_tarifa.model');
const { instanteParaFecha } = require('../src/utils/vigencias');
const configRem = require('../src/models/configuracion_remuneracion.model');
const validator = require('../src/utils/validators/configuracion_viatico.validators');
const viaticoService = require('../src/services/viaticos_chofer.service');
const viaticoModel = require('../src/models/viatico_chofer.model');
const viajeModel = require('../src/models/viaje.model');
const costoModel = require('../src/models/costo_viaje.model');
const instante = '2026-12-01 14:30:00.123456';
const fake = (results = [{}]) => {
    const calls = [];
    return { calls, query: async (sql, params) => { calls.push({ sql, params }); return { rows: [results.shift()] }; } };
};
test('el validador no transmite fechas históricas recibidas por API', () => {
    const result = validator.validateConfiguracion({ importe_diario: 12, fecha_inicio: '2020-01-01', fecha_fin: '2020-01-02', vigente_desde: '2020-01-01 00:00' });
    for (const key of ['fecha_inicio','fecha_fin','vigente_desde','vigente_hasta']) assert.equal(key in result, false);
});
for (const [name, run] of [
    ['viático', c => viatico.create(c,{importe_diario:12})],
    ['combustible', c => combustible.create(c,{consumo_galones_km:0.1,precio_por_galon:2})],
    ['remuneración', c => configRem.create(c,{importe_diario:20,adicional_dia_especial:5})],
    ['peaje', c => peaje.create(c,{id_trayecto:1,importe:2})],
    ['tarifa', c => tarifa.create({id_gasolinera:1,id_terminal:2,valor_por_galon:0.1,estado:true},c)],
    ['capacidad', c => capacidad.create({id_gasolinera:1,capacidad_galones:8000,valor_por_galon:0.1,estado:true},c)],
    ['modalidad', c => modalidad.create(c,{id_gasolinera:1,modalidad:'POR_TERMINAL'})]
]) test(`alta de ${name} delega vigencia al trigger`, async () => {
    const c = fake(); await run(c);
    assert.match(c.calls[0].sql,/INSERT INTO/);
    assert.doesNotMatch(c.calls[0].sql.split('RETURNING')[0],/fecha_inicio|fecha_fin|vigente_desde|vigente_hasta/);
});
for (const [name,run] of [
    ['viático',c=>viatico.findVigenteForShare(c,instante)], ['combustible',c=>combustible.findVigenteForShare(c,instante)],
    ['peaje',c=>peaje.findVigenteForShare(c,1,instante)], ['tarifa',c=>tarifa.findVigenteForUpdate(c,1,2,instante)],
    ['capacidad',c=>capacidad.findVigente(c,1,8000,instante)], ['modalidad',c=>modalidad.findVigente(c,1,instante)]
]) test(`consulta de ${name} usa intervalo semiabierto e instante exacto`,async()=>{
    const c=fake(); await run(c); assert.match(c.calls[0].sql,/tsrange\(vigente_desde, vigente_hasta, '\[\)'\) @> \$\d::timestamp/);
    assert.equal(c.calls[0].params.at(-1),instante);
});
test('editar viático vigente crea nueva fila',async()=>{
    const c=fake([{vigente:true},{id_configuracion_viatico:2}]);
    assert.equal((await viatico.update(c,1,{importe_diario:15})).id_configuracion_viatico,2);
    assert.match(c.calls[1].sql,/INSERT INTO configuracion_viatico/);
});
test('editar vigencia cerrada es rechazado',async()=>{
    const c=fake([{vigente:false}]); await assert.rejects(viatico.update(c,1,{importe_diario:15}),/vigente/);
    assert.equal(c.calls.length,1);
});
test('eliminar vigencia cierra intervalo sin borrar fila',async()=>{
    const c=fake([{vigente:true},{}]); await viatico.remove(c,1); assert.match(c.calls[1].sql,/SET vigente_hasta/); assert.doesNotMatch(c.calls[1].sql,/DELETE/);
});
test('instante conserva microsegundos',async()=>{
    const c=fake([{instante}]); assert.equal(await instanteParaFecha(c,'2026-12-01'),instante);
});
test('viático diario existente no consulta ni reemplaza configuración',async(t)=>{
    const diario={id_viatico_chofer:7,id_configuracion_viatico:2,importe_diario_aplicado:'12.00'};
    t.mock.method(viaticoModel,'findByChoferFechaForUpdate',async()=>diario);
    t.mock.method(viajeModel,'countRegistradosByChoferFecha',async()=>2);
    t.mock.method(viaticoModel,'updateTotalPorViajes',async()=>{});
    t.mock.method(costoModel,'removeViaticosDeViajesAnulados',async()=>{});
    t.mock.method(costoModel,'asignarViaticoDiario',async(...args)=>assert.equal(args[3],diario));
    const c={query:async()=>{throw new Error('consulta de vigencia inesperada');}};
    await viaticoService.recalcular(c,1,'2026-12-01');
});
