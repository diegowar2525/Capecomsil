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
  // El escenario de resolución manual necesita importes positivos explícitos.
  await pool.query("UPDATE costo_viaje SET valor=5 WHERE tipo_costo='PEAJE' AND valor=0");
  await pool.query("UPDATE viatico_chofer SET total=12 WHERE total=0");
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
  assert.equal((await pool.query("SELECT count(*) FROM information_schema.tables WHERE table_schema=current_schema() AND table_name='tipo_gasto'")).rows[0].count,'0');
  const viajePeaje=(await pool.query("SELECT v.id_viaje FROM viaje v WHERE v.estado='REGISTRADO' AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=v.id_viaje AND r.estado='VIGENTE') LIMIT 1")).rows[0];
  assert.ok(viajePeaje);
  await pool.query("UPDATE gasto SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion='Preparar caso de prueba' WHERE id_viaje=$1 AND origen='PEAJE' AND estado='REGISTRADO'",[viajePeaje.id_viaje]);
  await pool.query("INSERT INTO costo_viaje(id_viaje,tipo_costo,valor) VALUES($1,'PEAJE',5) ON CONFLICT(id_viaje,tipo_costo) DO UPDATE SET valor=5",[viajePeaje.id_viaje]);
  const claveCero='PEAJE:'+viajePeaje.id_viaje;
  const model=require('../src/models/costos_operativos.model');
  const anterioresConPeaje=await model.anteriores('2027-01-01');
  await pool.query("UPDATE costo_viaje SET valor=0 WHERE id_viaje=$1 AND tipo_costo='PEAJE'",[viajePeaje.id_viaje]);
  const cero=await service.consultar(claveCero);
  assert.equal(cero.situacion,'SIN_COSTO');
  assert.equal(Number(cero.importe_real),0);
  assert.equal(cero.id_resolucion,null);
  assert.equal((await service.listar({...f,situacion:'PENDIENTE_RESOLVER'})).rows.some(r=>r.clave===claveCero),false);
  assert.equal(await model.anteriores('2027-01-01'),anterioresConPeaje-1);
  await assert.rejects(service.resolver({...datos,costos:[{clave:claveCero,importe:'5'}]},null),{status:409});
  // Si una edición genera un peaje positivo, vuelve a requerir resolución.
  await pool.query("UPDATE costo_viaje SET valor=5 WHERE id_viaje=$1 AND tipo_costo='PEAJE'",[viajePeaje.id_viaje]);
  const peaje=(await service.listar(f)).rows.find(r=>r.concepto==='PEAJE'&&r.situacion==='PENDIENTE_RESOLVER');
  assert.ok(peaje,'Debe existir un peaje pendiente para probar resolución sin catálogo');
  await service.resolver({...datos,numero_factura:'TEST-PEAJE-DIRECTO',costos:[{clave:peaje.clave,importe:'3.25'}]},null);
  const resuelto=await service.consultar(peaje.clave);
  assert.equal(Number(resuelto.importe_real),3.25);
  assert.equal(resuelto.situacion,'PENDIENTE_PAGO');
  const gastoPeaje=(await pool.query("SELECT g.* FROM gasto g JOIN costo_resolucion r USING(id_gasto) WHERE r.id_viaje=$1 AND r.estado='VIGENTE'",[peaje.id_viaje])).rows[0];
  assert.equal(gastoPeaje.origen,'PEAJE');
  assert.equal(gastoPeaje.id_tipo_gasto,undefined);
  await pool.query("UPDATE costo_viaje SET valor=0 WHERE id_viaje=$1 AND tipo_costo='PEAJE'",[peaje.id_viaje]);
  const conservado=await service.consultar(peaje.clave);
  assert.equal(Number(conservado.importe_real),3.25);
  assert.equal(conservado.situacion,'PENDIENTE_PAGO');

  const viaticoPrueba=(await pool.query("SELECT vc.id_viatico_chofer FROM viatico_chofer vc WHERE EXISTS(SELECT 1 FROM viaje v WHERE v.id_chofer=vc.id_chofer AND v.fecha_inicio=vc.fecha AND v.estado='REGISTRADO') AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viatico_chofer=vc.id_viatico_chofer AND r.estado='VIGENTE') LIMIT 1")).rows[0];
  assert.ok(viaticoPrueba);
  const idViatico=viaticoPrueba.id_viatico_chofer;
  await pool.query("UPDATE gasto SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion='Prueba de viático cero' WHERE id_viatico_chofer=$1 AND estado='REGISTRADO'",[idViatico]);
  await pool.query("UPDATE viatico_chofer SET total=12 WHERE id_viatico_chofer=$1",[idViatico]);
  const pendientesAntes=await model.anteriores('2027-01-01');
  await pool.query("UPDATE viatico_chofer SET total=0 WHERE id_viatico_chofer=$1",[idViatico]);
  const claveViatico='VIATICO:'+idViatico;
  const viaticoCero=await service.consultar(claveViatico);
  assert.equal(viaticoCero.situacion,'SIN_COSTO');
  assert.equal(Number(viaticoCero.importe_real),0);
  assert.equal(viaticoCero.id_resolucion,null);
  assert.equal(await model.anteriores('2027-01-01'),pendientesAntes-1);
  assert.equal((await service.listar({...f,situacion:'PENDIENTE_RESOLVER'})).rows.some(r=>r.clave===claveViatico),false);
  await assert.rejects(service.resolver({...datos,costos:[{clave:claveViatico,importe:'5'}]},null),{status:409});
  await pool.query("UPDATE viatico_chofer SET total=12 WHERE id_viatico_chofer=$1",[idViatico]);
  assert.equal((await service.consultar(claveViatico)).situacion,'PENDIENTE_RESOLVER');
  await service.resolver({...datos,numero_factura:'TEST-VIATICO-CERO',costos:[{clave:claveViatico,importe:'6'}]},null);
  await pool.query("UPDATE viatico_chofer SET total=0 WHERE id_viatico_chofer=$1",[idViatico]);
  const viaticoConPago=await service.consultar(claveViatico);
  assert.equal(Number(viaticoConPago.importe_real),6);
  assert.equal(viaticoConPago.situacion,'PENDIENTE_PAGO');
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
