const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Pool}=require('pg');
test('Migración de capacidades conserva saldos; CRUD y SQL validan capacidades independientes',async()=>{
 const pool=require('../src/config/database'),connect=pool.connect,query=pool.query;
 const admin=await pool.connect(),schema='capacidades_test_'+process.pid;
 const isolated=new Pool({...pool.options,password:pool.options.password,options:'-c search_path='+schema+',public'});
 try{
  await admin.query('CREATE SCHEMA '+schema);await admin.query('SET search_path TO '+schema+',public');
  const sql=fs.readFileSync(path.join(__dirname,'../../database/schema.historico.sql'),'utf8').split('-- Migración 050:')[0];
  const seed=fs.readFileSync(path.join(__dirname,'../../database/seed.sql'),'utf8').replace(/\r\n/g,'\n')
   .replace(/-- Asignaciones de ejemplo[\s\S]*?COMMIT;/,'COMMIT;')
   .replace('INSERT INTO vehiculo (placa, capacidad_transporte)','INSERT INTO vehiculo (placa, capacidad_galones)')
   .replace('UPDATE vehiculo SET capacidad_combustible=100;','')
   .replace('INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial)\n SELECT id_vehiculo,', 'INSERT INTO combustible_control(id_vehiculo,capacidad_galones,fecha_inicio,saldo_inicial)\n SELECT id_vehiculo,100,');
  await admin.query(sql);
  for (const file of ['052_gastos_sin_categorias.sql','053_gastos_adicionales_sin_viaje.sql','056_costos_independientes.sql']) await admin.query(fs.readFileSync(path.join(__dirname,'../../database/migrations',file),'utf8'));
  await admin.query(seed);
  const before=(await admin.query('SELECT id_vehiculo,sum(galones)::text saldo FROM combustible_movimiento GROUP BY id_vehiculo ORDER BY id_vehiculo')).rows;
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/050_capacidades_vehiculo.sql'),'utf8'));
  assert.deepEqual((await admin.query('SELECT id_vehiculo,sum(galones)::text saldo FROM combustible_movimiento GROUP BY id_vehiculo ORDER BY id_vehiculo')).rows,before);
  pool.connect=isolated.connect.bind(isolated);pool.query=isolated.query.bind(isolated);
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/051_chofer_habitual_vehiculo.sql'),'utf8'));
  const service=require('../src/services/vehiculos.service');
  const validate=require('../src/utils/validators/vehiculo.validators').validateData;
  const translate=require('../src/utils/errors').translateDatabaseError;
  const marca=(await pool.query("INSERT INTO marca(ambito,nombre) VALUES('VEHICULO','Prueba capacidades') RETURNING id_marca")).rows[0];
  const modelo=(await pool.query("INSERT INTO modelo(id_marca,nombre) VALUES($1,'Modelo') RETURNING id_modelo",[marca.id_marca])).rows[0];
  const data={placa:'CAP-TEST',...marca,...modelo,anio:2026,capacidad_transporte:'8000.50',capacidad_combustible:'100.2500'};
  for(const field of ['capacidad_transporte','capacidad_combustible'])for(const bad of [0,-1,true,'',null,'NaN','1000000000000','1.12345']) assert.throws(()=>validate({...data,[field]:bad}),{status:400});
  const created=await service.createVehiculo(data);
  assert.equal(Number(created.capacidad_transporte),8000.5);assert.equal(Number(created.capacidad_combustible),100.25);
  const updated=await service.updateVehiculo(created.id_vehiculo,{...data,capacidad_transporte:6000,capacidad_combustible:120});
  assert.equal(Number(updated.capacidad_transporte),6000);assert.equal(Number((await service.getVehiculoById(created.id_vehiculo)).capacidad_combustible),120);
  assert.ok((await service.getVehiculos()).some(r=>r.id_vehiculo===created.id_vehiculo));
  await assert.rejects(pool.query('UPDATE vehiculo SET capacidad_combustible=0 WHERE id_vehiculo=$1',[created.id_vehiculo]),e=>translate(e).status===400);
  assert.equal(created.id_chofer_habitual,null);
  const chofer=(await pool.query('SELECT id_chofer FROM chofer WHERE estado ORDER BY id_chofer LIMIT 1')).rows[0];
  const history=(await pool.query('SELECT id_viaje,id_chofer FROM viaje ORDER BY id_viaje')).rows;
  await service.updateVehiculo(created.id_vehiculo,{...data,id_chofer_habitual:chofer.id_chofer});
  assert.equal((await service.getVehiculoById(created.id_vehiculo)).id_chofer_habitual,chofer.id_chofer);
  const inactive=(await pool.query("INSERT INTO chofer(nombre,estado,tipo_remuneracion) VALUES('Inactivo asignación',false,'DIARIO_FIJO') RETURNING id_chofer")).rows[0];
  await assert.rejects(service.updateVehiculo(created.id_vehiculo,{...data,id_chofer_habitual:inactive.id_chofer}),e=>translate(e).status===400);
  await assert.rejects(service.updateVehiculo(created.id_vehiculo,{...data,id_chofer_habitual:2147483647}),e=>e.constraint==='vehiculo_chofer_habitual_fk'&&translate(e).status===409);
  await pool.query('UPDATE chofer SET estado=false WHERE id_chofer=$1',[chofer.id_chofer]);
  assert.equal((await service.getVehiculoById(created.id_vehiculo)).chofer_habitual_activo,false);
  await service.updateVehiculo(created.id_vehiculo,{...data,id_chofer_habitual:chofer.id_chofer});
  await service.updateVehiculo(created.id_vehiculo,{...data,id_chofer_habitual:null});
  assert.equal((await service.getVehiculoById(created.id_vehiculo)).id_chofer_habitual,null);
  assert.deepEqual((await pool.query('SELECT id_viaje,id_chofer FROM viaje ORDER BY id_viaje')).rows,history);
  await service.deleteVehiculo(created.id_vehiculo);
  await assert.rejects(service.getVehiculoById(created.id_vehiculo),{status:404});
  const id=before.find(r=>Number(r.saldo)>1).id_vehiculo;
  await assert.rejects(pool.query('UPDATE vehiculo SET capacidad_combustible=1 WHERE id_vehiculo=$1',[id]),e=>e.constraint==='vehiculo_combustible_saldo'&&translate(e).status===409);
  await assert.rejects(pool.query("INSERT INTO combustible_ajuste(id_vehiculo,saldo_anterior,nivel_real,motivo) VALUES($1,0,101,'Prueba')",[id]),e=>e.constraint==='combustible_nivel_capacidad'&&translate(e).status===400);
  const original=(await pool.query('SELECT capacidad_combustible FROM vehiculo WHERE id_vehiculo=$1',[id])).rows[0];
  assert.equal(Number(original.capacidad_combustible),100);
 }finally{
  pool.connect=connect;pool.query=query;await isolated.end();await admin.query('ROLLBACK');await admin.query('SET search_path TO public');
  await admin.query('DROP SCHEMA '+schema+' CASCADE');admin.release();await pool.end();
 }
});
