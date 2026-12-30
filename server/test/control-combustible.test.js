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
  const saldoReconstruido=(await pool.query("SELECT saldo_combustible_hasta($1,timezone('America/Guayaquil',statement_timestamp())) saldo",[id])).rows[0].saldo;
  assert.equal(Number(row.saldo),Number(saldoReconstruido));
  const movimientos=await service.movimientos(id);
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
  await assert.rejects(service.guardar(otro,{accion:'EDITAR_APERTURA',fecha_inicio:'2026-01-01',saldo_inicial:'20'},null),{status:409});
  await service.guardar(otro,{accion:'CONFIGURAR',capacidad_galones:'100',saldo_inicial:'100',fecha_inicio:'2026-01-01'},null);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===otro).saldo),100);
  const registrados=new Set((await pool.query("SELECT id_viaje FROM viaje WHERE estado='REGISTRADO'")).rows.map(v=>v.id_viaje));
  const consumo=movimientos.find(m=>m.tipo==='CONSUMO ESTIMADO'&&!m.futuro&&registrados.has(m.referencia));
  assert.ok(consumo,'El seed debe incluir consumo de viajes');
  await require('../src/services/viajes.service').anularViaje(consumo.referencia,{motivo:'Prueba de devolución de consumo estimado'});
  const despuesAnular=Number((await service.listar()).find(r=>r.id_vehiculo===id).saldo);
  const saldoDespuesReconstruido=Number((await pool.query("SELECT saldo_combustible_hasta($1,timezone('America/Guayaquil',statement_timestamp())) saldo",[id])).rows[0].saldo);
  assert.equal(despuesAnular,saldoDespuesReconstruido);
  assert.equal((await service.movimientos(id)).some(m=>m.tipo==='CONSUMO ESTIMADO'&&m.referencia===consumo.referencia),false);

  const tanqueLleno=(await pool.query("INSERT INTO vehiculo(placa,capacidad_transporte,capacidad_combustible) VALUES('FUEL-FULL',1000,150) RETURNING id_vehiculo")).rows[0].id_vehiculo;
  await service.guardar(tanqueLleno,{accion:'CONFIGURAR',capacidad_galones:'150',saldo_inicial:'20',fecha_inicio:'2026-10-01'},null);
  await pool.query(`INSERT INTO abastecimiento_combustible
   (id_vehiculo,fecha_hora,fecha_hora_exacta,galones,monto,tanque_lleno)
   VALUES ($1,'2026-10-02','2026-10-02 08:00',15,45,false),
          ($1,'2026-10-02','2026-10-02 12:00',68,204,true),
          ($1,'2026-10-02','2026-10-02 16:30',8,24,false)`,[tanqueLleno]);
  await service.guardar(tanqueLleno,{accion:'AJUSTAR',fecha_hora:'2026-10-02T10:00',nivel_real:'50',motivo:'Medición antes de tanque lleno'},null);
  assert.equal(Number((await pool.query('SELECT saldo_combustible_hasta($1,$2::timestamp) saldo',[tanqueLleno,'2026-10-02 09:00'])).rows[0].saldo),35);
  assert.equal(Number((await pool.query('SELECT saldo_combustible_hasta($1,$2::timestamp) saldo',[tanqueLleno,'2026-10-02 11:00'])).rows[0].saldo),50);
  assert.equal(Number((await pool.query('SELECT saldo_combustible_hasta($1,$2::timestamp) saldo',[tanqueLleno,'2026-10-02 13:00'])).rows[0].saldo),150);
  assert.equal(Number((await service.saldoParaViaje(pool,tanqueLleno,'2026-10-02',null)).saldo),158);
  const historialTanqueLleno=await service.movimientos(tanqueLleno);
  const cargaCompleta=historialTanqueLleno.find(m=>m.tipo==='ABASTECIMIENTO'&&m.tanque_lleno);
  const lecturaAntesDeCarga=historialTanqueLleno.find(m=>m.tipo==='AJUSTE');
  assert.equal(lecturaAntesDeCarga.fecha,'2026-10-02T10:00:00.000000');
  assert.equal(cargaCompleta.fecha,'2026-10-02T12:00:00.000000');
  assert.equal(Number(cargaCompleta.galones),68);
  assert.equal(Number(cargaCompleta.nivel_real),150);
  await service.modificarAjuste(tanqueLleno,lecturaAntesDeCarga.referencia,'EDITAR',{
   fecha_hora:'2026-10-02T09:00',nivel_real:'45',motivo:'Hora corregida de medición'
  },null);
  assert.equal(Number((await pool.query('SELECT saldo_combustible_hasta($1,$2::timestamp) saldo',[tanqueLleno,'2026-10-02 09:30'])).rows[0].saldo),45);
  const auditoriaHora=(await pool.query('SELECT fecha_hora_anterior::text,fecha_hora_nueva::text FROM combustible_ajuste_auditoria WHERE id_ajuste=$1',[lecturaAntesDeCarga.referencia])).rows[0];
  assert.equal(auditoriaHora.fecha_hora_anterior,'2026-10-02 10:00:00');
  assert.equal(auditoriaHora.fecha_hora_nueva,'2026-10-02 09:00:00');

  await pool.query("INSERT INTO combustible_ajuste(id_vehiculo,fecha,saldo_anterior,nivel_real,motivo) VALUES($1,'2099-01-01',100,50,'Prueba futuro')",[otro]);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===otro).saldo),100);
  const corregido=(await pool.query(
   "INSERT INTO vehiculo(placa,capacidad_transporte) VALUES('FUEL-APERTURA',1000) RETURNING id_vehiculo"
  )).rows[0].id_vehiculo;
  await service.guardar(corregido,{accion:'CONFIGURAR',capacidad_galones:'100',saldo_inicial:'40',fecha_inicio:'2026-01-05'},null);
  await pool.query(`INSERT INTO abastecimiento_combustible(id_vehiculo,fecha_hora,fecha_hora_exacta,galones,monto,tanque_lleno)
   VALUES ($1,'2026-01-03','2026-01-03 00:00',20,60,false),($1,'2026-01-08','2026-01-08 00:00',15,45,false),
    ($1,'2026-01-10','2026-01-10 10:00',10,30,false),($1,'2026-01-14','2026-01-14 00:00',3,9,false)`,[corregido]);
  await pool.query(`INSERT INTO combustible_ajuste(id_vehiculo,fecha,fecha_hora_exacta,saldo_anterior,nivel_real,motivo)
   VALUES ($1,'2026-01-10','2026-01-10 07:00',55,50,'Lectura antes de la carga del día'),
          ($1,'2026-01-12','2026-01-12 12:00',60,62,'Segunda lectura')`,[corregido]);
  const editar=(fecha_inicio,saldo_inicial)=>service.guardar(corregido,{accion:'EDITAR_APERTURA',fecha_inicio,saldo_inicial},null);
  await assert.rejects(editar('2099-01-01','35'),{status:400});
  await assert.rejects(editar('2026-01-01','101'),{status:400});
  await editar('2026-01-01','35');
  assert.equal(Number((await service.saldoParaViaje(pool,corregido,'2026-01-04',null)).saldo),55);
  assert.equal(Number((await service.saldoParaViaje(pool,corregido,'2026-01-10',null)).saldo),60);
  let panel=await service.movimientos(corregido);
  assert.equal(panel.find(m=>m.fecha.startsWith('2026-01-03')).incluido_en_saldo,true);
  assert.deepEqual(panel.filter(m=>m.tipo==='AJUSTE').map(m=>[Number(m.saldo_anterior),Number(m.galones)]),[[60,2],[55,-20]]);
  await editar('2026-01-11','31');
  assert.equal(Number((await service.saldoParaViaje(pool,corregido,'2026-01-11',null)).saldo),31);
  assert.equal(Number((await service.saldoParaViaje(pool,corregido,'2026-01-14',null)).saldo),65);
  panel=await service.movimientos(corregido);
  assert.equal(panel.find(m=>m.fecha.startsWith('2026-01-10')&&m.tipo==='AJUSTE').incluido_en_saldo,false);
  await editar('2026-01-01','35');
  await editar('2026-01-01','35');
  assert.equal(Number((await service.saldoParaViaje(pool,corregido,'2026-01-10',null)).saldo),60);
  assert.equal(Number((await service.listar()).find(r=>r.id_vehiculo===corregido).saldo),65);

  const { rows: [{ id_vehiculo: retroactivo }] } = await pool.query(`
   INSERT INTO vehiculo(placa, capacidad_transporte) VALUES ('FUEL-RETRO', 1000) RETURNING id_vehiculo`);
  const apertura = { fecha_inicio: '2026-12-01', saldo_inicial: '40' };
  await service.guardar(retroactivo, { ...apertura, accion: 'CONFIGURAR', capacidad_galones: '100' }, null);
  await pool.query(`INSERT INTO abastecimiento_combustible(id_vehiculo, fecha_hora, galones, monto, tanque_lleno)
   VALUES ($1, '2026-12-02', 10, 30, false), ($1, '2026-12-07', 3, 9, false)`, [retroactivo]);
  await service.guardar(retroactivo, {
   accion: 'AJUSTAR', fecha: '2026-12-02', nivel_real: '70', motivo: 'Lectura al cierre'
  }, null);
  const saldoAlCierre = async fecha => Number((await service.saldoParaViaje(pool, retroactivo, fecha, null)).saldo);
  assert.equal(Number((await pool.query('SELECT saldo_combustible_hasta($1,$2::timestamp) saldo',[retroactivo,'2026-12-02 12:00'])).rows[0].saldo),50);
  assert.equal(await saldoAlCierre('2026-12-02'), 70);
  assert.equal(await saldoAlCierre('2026-12-07'), 73);
  const { referencia: idMedicion } = (await service.movimientos(retroactivo)).find(m => m.tipo === 'AJUSTE');
  // La versión anterior guardaba cero aquí para las mediciones al cierre.
  await pool.query('UPDATE combustible_ajuste_recalculo SET movimientos_previos_del_dia = 0 WHERE id_ajuste = $1', [idMedicion]);

  const editarAperturaRetroactiva = (fecha_inicio, saldo_inicial) => service.guardar(retroactivo, {
   accion: 'EDITAR_APERTURA', fecha_inicio, saldo_inicial
  }, null);
  await editarAperturaRetroactiva('2026-12-01', '41');
  assert.equal(await saldoAlCierre('2026-12-01'), 41);
  assert.equal(await saldoAlCierre('2026-12-02'), 70);
  assert.equal(await saldoAlCierre('2026-12-07'), 73);
  const medicionRetroactiva = (await service.movimientos(retroactivo)).find(m => m.tipo === 'AJUSTE');
  assert.equal(Number(medicionRetroactiva.nivel_real), 70);
  assert.equal(Number(medicionRetroactiva.galones), 19);

  await editarAperturaRetroactiva('2026-12-03', '70');
  await editarAperturaRetroactiva('2026-12-01', '41');
  assert.equal(await saldoAlCierre('2026-12-02'), 70);
  assert.equal(await saldoAlCierre('2026-12-07'), 73);

  // El nivel real de la lectura sigue definiendo el saldo aunque el dato auxiliar esté desactualizado.
  await pool.query('UPDATE combustible_ajuste_recalculo SET saldo_anterior = 41 WHERE id_ajuste = $1', [idMedicion]);
  assert.equal(await saldoAlCierre('2026-12-02'), 70);
  await service.modificarAjuste(retroactivo, idMedicion, 'EDITAR', {
   fecha: '2026-12-02', nivel_real: '70', motivo: 'Lectura al cierre'
  }, null);
  assert.equal(await saldoAlCierre('2026-12-02'), 70);
  assert.equal(await saldoAlCierre('2026-12-07'), 73);
 }finally{
  pool.connect=connect;pool.query=query;await isolated.end();await admin.query('ROLLBACK');await admin.query('SET search_path TO public');
  await admin.query('DROP SCHEMA '+schema+' CASCADE');admin.release();await pool.end();
 }
});
