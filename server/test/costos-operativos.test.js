const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Pool}=require('pg');
test('Costos: resolución, factura, pagos, cero, duplicados y combustible sin reparto ficticio',async()=>{
 const pool=require('../src/config/database'),connect=pool.connect,query=pool.query;
 const admin=await pool.connect(),schema='costos_test_'+process.pid;
 const isolated=new Pool({...pool.options,password:pool.options.password,options:'-c search_path='+schema+',public'});
 try{
  await admin.query('CREATE SCHEMA '+schema);
  await admin.query('SET search_path TO '+schema+',public');
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/schema.sql'),'utf8'));
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/seed.sql'),'utf8'));
  pool.connect=isolated.connect.bind(isolated);pool.query=isolated.query.bind(isolated);
  const service=require('../src/services/costos_operativos.service');
  const f={desde:'2026-01-01',hasta:'2026-12-31'};
  const lista=await service.listar(f);
  const remuneraciones=lista.rows.filter(r=>r.concepto==='REMUNERACION');
  assert.ok(remuneraciones.length>0);
  for(const remuneracion of remuneraciones){
   assert.notEqual(remuneracion.estimado,null);
   assert.equal(Number(remuneracion.estimado),Number(remuneracion.importe_real));
   assert.equal(remuneracion.situacion,'AUTOMATICO');
  }
  assert.ok(lista.rows.some(r=>r.concepto==='MANTENIMIENTO'||r.concepto==='REPARACION'));
  const pendientes=lista.rows.filter(r=>r.situacion==='PENDIENTE_RESOLVER');
  assert.ok(pendientes.length>=2,'Seed debe incluir pendientes');
  const proveedor=(await pool.query("INSERT INTO proveedor(nombre) VALUES('Proveedor de prueba costos') RETURNING id_proveedor")).rows[0].id_proveedor;
  const datos={resolucion:'FACTURA',id_proveedor:proveedor,numero_factura:'TEST-COSTO',fecha:'2026-10-10',pagado:false,
   costos:[{clave:pendientes[0].clave,importe:'8.00'}]};
  const before=await require('../src/models/resumen.model').mensual({fecha_desde:'2026-10-01',fecha_hasta:'2026-10-31'});
  const factura=await service.resolver(datos,null);
  let actual=(await service.listar(f)).rows.find(r=>r.clave===pendientes[0].clave);
  assert.equal(actual.situacion,'PENDIENTE_PAGO');assert.equal(Number(actual.importe_real),8);
  const after=await require('../src/models/resumen.model').mensual({fecha_desde:'2026-10-01',fecha_hasta:'2026-10-31'});
  assert.equal(Number(after.total_costos)-Number(before.total_costos),8);
  assert.equal(Number(after.desembolsos),Number(before.desembolsos),'Factura pendiente no es desembolso');
  await assert.rejects(service.resolver(datos,null),{status:409});
  const pagos=require('../src/services/pagos_proveedor.service');
  await pagos.createPago({id_factura_proveedor:factura.id_factura_proveedor,fecha_pago:'2026-10-11',monto:'3',forma_pago:'EFECTIVO'});
  actual=(await service.listar(f)).rows.find(r=>r.clave===pendientes[0].clave);assert.equal(actual.situacion,'PENDIENTE_PAGO');
  await pagos.createPago({id_factura_proveedor:factura.id_factura_proveedor,fecha_pago:'2026-10-12',monto:'5',forma_pago:'EFECTIVO'});
  actual=(await service.listar(f)).rows.find(r=>r.clave===pendientes[0].clave);assert.equal(actual.situacion,'PAGADO');
  const paid=await require('../src/models/resumen.model').mensual({fecha_desde:'2026-10-01',fecha_hasta:'2026-10-31'});
  assert.equal(Number(paid.total_costos),Number(after.total_costos));
  assert.equal(Number(paid.desembolsos)-Number(before.desembolsos),8);
  await service.resolver({resolucion:'SIN_COSTO',motivo:'No se entregó',costos:[{clave:pendientes[1].clave}]},null);
  actual=(await service.listar(f)).rows.find(r=>r.clave===pendientes[1].clave);
  assert.equal(actual.situacion,'SIN_COSTO');assert.equal(Number(actual.importe_real),0);
  await assert.rejects(service.reabrir(pendientes[0].clave,{motivo:'Factura existente'},null),{status:409});
  await assert.rejects(service.reabrir(pendientes[1].clave,{motivo:''},null),{status:400});
  await service.reabrir(pendientes[1].clave,{motivo:'Se recibió el comprobante después'},null);
  const reabierto=await service.consultar(pendientes[1].clave);
  assert.equal(reabierto.situacion,'PENDIENTE_RESOLVER');
  assert.equal(reabierto.historial[0].motivo,'No se entregó');
  assert.equal(reabierto.historial[0].motivo_reapertura,'Se recibió el comprobante después');
  await assert.rejects(service.reabrir(pendientes[1].clave,{motivo:'Repetido'},null),{status:409});
  await service.resolver({resolucion:'SIN_COSTO',motivo:'Revisado de nuevo',costos:[{clave:pendientes[1].clave}]},null);
  const restantes=(await service.listar(f)).rows.filter(r=>r.situacion==='PENDIENTE_RESOLVER');
  if(restantes.length){
   await assert.rejects(service.resolver({...datos,numero_factura:'',costos:[{clave:restantes[0].clave,importe:'5'}]},null));
   assert.equal((await service.listar(f)).rows.find(r=>r.clave===restantes[0].clave).situacion,'PENDIENTE_RESOLVER');
  }

  const fuel=require('../src/services/abastecimientos_combustible.service');
  const vehiculo=(await pool.query('SELECT id_vehiculo FROM vehiculo ORDER BY id_vehiculo LIMIT 1')).rows[0].id_vehiculo;
  const carga=await fuel.createAbastecimiento({id_vehiculo:vehiculo,id_proveedor:proveedor,
   fecha_hora:'2026-10-20',kilometraje_odometro:'9000',galones:'10',monto:'30',
   tanque_lleno:true,numero_comprobante:'TEST-FUEL',pagado:false});
  const af=(await pool.query('SELECT * FROM abastecimiento_factura WHERE id_abastecimiento_combustible=$1',[carga.id_abastecimiento_combustible])).rows[0];
  assert.ok(af.id_factura_proveedor);
  const despuesFuel=await require('../src/models/resumen.model').mensual({fecha_desde:'2026-10-01',fecha_hasta:'2026-10-31'});
  assert.equal(Math.round(Number(despuesFuel.total_costos)*100)-Math.round(Number(paid.total_costos)*100),3000);
  assert.equal(Number(despuesFuel.desembolsos),Number(paid.desembolsos));
  await fuel.anularAbastecimiento(carga.id_abastecimiento_combustible,{motivo:'Corrección de prueba'});
  await assert.rejects(fuel.anularAbastecimiento(carga.id_abastecimiento_combustible,{motivo:'Otra vez'}),{status:409});
  assert.equal((await pool.query('SELECT estado FROM factura_proveedor WHERE id_factura_proveedor=$1',[af.id_factura_proveedor])).rows[0].estado,'ANULADA');
  if(restantes.length) {
   const nuevo=await service.resolver({...datos,numero_factura:'TEST-ANULAR',costos:[{clave:restantes[0].clave,importe:'7'}]},null);
   await require('../src/services/facturas_proveedor.service').anularFacturaProveedor(nuevo.id_factura_proveedor,{motivo:'Corrección'});
   assert.equal((await service.listar(f)).rows.find(r=>r.clave===restantes[0].clave).situacion,'PENDIENTE_RESOLVER');
  }
  assert.ok(lista.combustible.length);
  const consumos=lista.rows.filter(r=>r.concepto==='COMBUSTIBLE');
  assert.ok(consumos.length>0);
  assert.ok(consumos.every(r=>r.situacion==='CALCULADO'&&r.importe_real!=null&&Number(r.importe_real)===Number(r.estimado)),
   'El combustible aplica el estimado en ambas columnas y no exige resolver');
 } finally {
  pool.connect=connect;pool.query=query;await isolated.end();
  await admin.query('SET search_path TO public');await admin.query('DROP SCHEMA '+schema+' CASCADE');
  admin.release();await pool.end();
 }
});
