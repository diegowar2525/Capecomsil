const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Pool}=require('pg');
test('Combustible: apertura, consumo, ajustes auditados, límites y movimientos futuros',async()=>{
 const pool=require('../src/config/database'),connect=pool.connect,query=pool.query;
 const admin=await pool.connect(),schema='fuel_control_test_'+process.pid;
 const isolated=new Pool({...pool.options,password:pool.options.password,options:'-c search_path='+schema+',public'});
 try{
  await admin.query('CREATE SCHEMA '+schema);await admin.query('SET search_path TO '+schema+',public');
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/schema.sql'),'utf8'));
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/seed.sql'),'utf8'));
  pool.connect=isolated.connect.bind(isolated);pool.query=isolated.query.bind(isolated);
  const service=require('../src/services/control_combustible.service');
  const rows=await service.listar();assert.ok(rows.length);
  assert.ok(rows.every(r=>Number(r.capacidad_galones)===100));
  const row=rows[0],id=row.id_vehiculo;
  const movimientos=await service.movimientos(id);
  assert.equal(Number(row.saldo),movimientos.filter(m=>!m.futuro).reduce((a,r)=>a+Number(r.galones),0));
  const gastosAntes=(await pool.query('SELECT count(*) n FROM gasto')).rows[0].n;
  await service.guardar(id,{accion:'AJUSTAR',nivel_real:'77.5',motivo:'Lectura física'},null);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo),77.5);
  const ajuste=(await service.movimientos(id)).find(m=>m.tipo==='AJUSTE');
  assert.equal(Number(ajuste.saldo_anterior),Number(row.saldo));assert.equal(Number(ajuste.nivel_real),77.5);
  assert.equal((await pool.query('SELECT count(*) n FROM gasto')).rows[0].n,gastosAntes);
  await assert.rejects(service.guardar(id,{accion:'AJUSTAR',nivel_real:'101',motivo:'Error'},null),{status:400});
  await assert.rejects(service.guardar(id,{accion:'AJUSTAR',nivel_real:'50',motivo:''},null),{status:400});
  await assert.rejects(service.guardar(id,{accion:'CONFIGURAR',capacidad_galones:'20'},null),{status:400});
  await service.guardar(id,{accion:'CONFIGURAR',capacidad_galones:'120'},null);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo),77.5);
  await service.guardar(id,{accion:'AJUSTAR',nivel_real:'0',motivo:'Vacío comprobado'},null);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo),0);
  const otro=(await pool.query("INSERT INTO vehiculo(placa,capacidad_transporte) VALUES('FUEL-TEST',1000) RETURNING id_vehiculo")).rows[0].id_vehiculo;
  assert.equal((await service.listar()).find(r=>r.id_vehiculo===otro).saldo,null);
  await assert.rejects(service.guardar(otro,{accion:'AJUSTAR',nivel_real:'0',motivo:'Sin apertura'},null),{status:409});
  await service.guardar(otro,{accion:'CONFIGURAR',capacidad_galones:'100',saldo_inicial:'100',fecha_inicio:'2026-01-01'},null);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===otro).saldo),100);
  const registrados=new Set((await pool.query("SELECT id_viaje FROM viaje WHERE estado='REGISTRADO'")).rows.map(v=>v.id_viaje));
  const consumo=movimientos.find(m=>m.tipo==='CONSUMO ESTIMADO'&&!m.futuro&&registrados.has(m.referencia));
  assert.ok(consumo,'El seed debe incluir consumo de viajes');
  const antesAnular=Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo);
  await require('../src/services/viajes.service').anularViaje(consumo.referencia,{motivo:'Prueba de devolución de consumo estimado'});
  const despuesAnular=Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo);
  assert.ok(Math.abs(despuesAnular-antesAnular+Number(consumo.galones))<0.000001);
  await pool.query("INSERT INTO combustible_ajuste(id_vehiculo,fecha,saldo_anterior,nivel_real,motivo) VALUES($1,'2099-01-01',100,50,'Prueba futuro')",[otro]);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===otro).saldo),100);
 }finally{
  pool.connect=connect;pool.query=query;await isolated.end();await admin.query('ROLLBACK');await admin.query('SET search_path TO public');
  await admin.query('DROP SCHEMA '+schema+' CASCADE');admin.release();await pool.end();
 }
});
