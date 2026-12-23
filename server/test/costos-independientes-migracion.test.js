const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('056: migra importes, pagos, anulaciones y evidencia; rechaza históricos sin asociación',async()=>{
 const pool=require('../src/config/database'),c=await pool.connect();
 try{
  await c.query('BEGIN');await c.query('CREATE SCHEMA migracion_056_test');await c.query('SET LOCAL search_path TO migracion_056_test,public');
  const schema=fs.readFileSync(path.join(__dirname,'../../database/schema.historico.sql'),'utf8');
  await c.query(schema.split('-- Migración 056: costos independientes de gasto.')[0]);
  await c.query(`INSERT INTO vehiculo(placa,capacidad_transporte) VALUES('MIG56',100);
   INSERT INTO chofer(nombre,tipo_remuneracion) VALUES('Migración','DIARIO_FIJO');
   INSERT INTO proveedor(nombre) VALUES('Proveedor histórico');
   INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio) VALUES(30,0,'2026-01-01');
   INSERT INTO configuracion_viatico(importe_diario,fecha_inicio) VALUES(12,'2026-01-01');
   INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio) VALUES(1,1,'2026-01-02'),(1,1,'2026-01-03');
   INSERT INTO terminal(nombre) VALUES('Origen'),('Destino');
   INSERT INTO trayecto(nombre,id_terminal_origen,id_terminal_destino,kilometros) VALUES('Tramo',1,2,10);
   INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) VALUES(1,5,'2026-01-01');
   INSERT INTO tramo_viaje(id_viaje,id_trayecto,orden,kilometros,id_configuracion_peaje_trayecto,peaje_aplicado)
   VALUES(1,1,1,10,1,5),(2,1,1,10,1,5);
   INSERT INTO costo_viaje(id_viaje,tipo_costo,valor) VALUES(1,'PEAJE',5),(2,'PEAJE',5);
   INSERT INTO viatico_chofer(id_chofer,id_configuracion_viatico,fecha,importe_diario_aplicado,total) VALUES(1,1,'2026-01-02',12,12);
   INSERT INTO gasto(origen,fecha,monto,descripcion) VALUES('OPERATIVO','2026-01-02',10,'Oficina');
   INSERT INTO gasto(origen,fecha,monto,id_viaje,id_vehiculo) VALUES('PEAJE','2026-01-02',3,1,1),('PEAJE','2026-01-03',4,1,1);
   INSERT INTO gasto(origen,fecha,monto,id_viatico_chofer) VALUES('VIATICO','2026-01-02',6,1),('VIATICO','2026-01-03',8,1);
   INSERT INTO gasto(origen,fecha,monto,id_viaje,estado,fecha_anulacion,motivo_anulacion)
    VALUES('PEAJE','2026-01-02',99,1,'ANULADO','2026-01-03','Duplicado');
   INSERT INTO gasto(origen,fecha,monto,id_vehiculo,numero_comprobante) VALUES('COMBUSTIBLE','2026-01-02',60,1,'CARGA'),('COMBUSTIBLE','2026-01-03',40,1,'DIESEL');
   INSERT INTO abastecimiento_combustible(id_vehiculo,id_gasto,fecha_hora,kilometraje_odometro,galones,tanque_lleno)
    SELECT 1,id_gasto,fecha,1000,20,true FROM gasto WHERE numero_comprobante='CARGA';
   INSERT INTO mantenimiento(id_vehiculo,id_proveedor,fecha_inicio,tipo,clase,monto) VALUES(1,1,'2026-01-02','Reparación','CORRECTIVO',50);
   INSERT INTO gasto(origen,id_mantenimiento,id_vehiculo,id_proveedor,fecha,monto) VALUES('MANTENIMIENTO',1,1,1,'2026-01-02',50);
  `);
  // La migración parte del contrato anterior a las categorías de compra (085).
  const createFacturaEnTransaccion=async (db,{numero_factura,detalles:[linea]})=>{
    const {rows:[factura]}=await db.query("INSERT INTO factura_proveedor(id_proveedor,numero_factura,fecha_emision,subtotal,total) VALUES(1,$1,'2026-01-03',$2,$2) RETURNING id_factura_proveedor",[numero_factura,linea.precio_unitario]);
    await db.query("INSERT INTO detalle_factura_proveedor(id_factura_proveedor,tipo_concepto,descripcion,cantidad,precio_unitario,subtotal,porcentaje_impuesto,impuesto,total_linea) VALUES($1,'SERVICIO',$2,1,$3,$3,0,0,$3)",[factura.id_factura_proveedor,linea.descripcion,linea.precio_unitario]);
    return factura;
  };
  const f=await createFacturaEnTransaccion(c,{id_proveedor:1,numero_factura:'MIG-RES',fecha_emision:'2026-01-03',detalles:[{tipo_concepto:'SERVICIO',descripcion:'Peaje',cantidad:1,precio_unitario:8,porcentaje_impuesto:0}]});
  const g=(await c.query("INSERT INTO gasto(origen,id_viaje,id_vehiculo,id_proveedor,fecha,monto) VALUES('PEAJE',2,1,1,'2026-01-03',8) RETURNING id_gasto")).rows[0];
  await c.query('INSERT INTO costo_resolucion(id_viaje,id_factura_proveedor,id_gasto,estimado,importe_real) VALUES(2,$1,$2,5,8)',[f.id_factura_proveedor,g.id_gasto]);
  const taller=await createFacturaEnTransaccion(c,{id_proveedor:1,numero_factura:'MIG-TALLER',fecha_emision:'2026-01-03',detalles:[{tipo_concepto:'SERVICIO',descripcion:'Taller',cantidad:1,precio_unitario:100,porcentaje_impuesto:0}]});
  await c.query("INSERT INTO mantenimiento(id_vehiculo,id_proveedor,fecha_inicio,tipo,clase,monto,id_factura_proveedor) VALUES(1,1,'2026-01-03','Taller','CORRECTIVO',100,$1)",[taller.id_factura_proveedor]);
  await c.query("INSERT INTO pago_proveedor(id_factura_proveedor,fecha_pago,monto,forma_pago) VALUES($1,'2026-01-03',20,'EFECTIVO')",[taller.id_factura_proveedor]);
  const originales=(await c.query('SELECT id_gasto,to_jsonb(g) original FROM gasto g ORDER BY id_gasto')).rows;
  const migration=fs.readFileSync(path.join(__dirname,'../../database/migrations/056_costos_independientes.sql'),'utf8');
  await c.query('SAVEPOINT sin_asociacion');
  await c.query("INSERT INTO gasto(origen,fecha,monto) VALUES('PEAJE','2026-01-04',2)");
  await assert.rejects(c.query(migration),/sin origen/);
  await c.query('ROLLBACK TO SAVEPOINT sin_asociacion');
  await c.query(migration);
  assert.deepEqual((await c.query('SELECT id_gasto,original FROM migracion_056_gasto ORDER BY id_gasto')).rows,originales);
  assert.equal((await c.query('SELECT count(*)::int n FROM gasto')).rows[0].n,1);
  assert.equal((await c.query("SELECT importe_real FROM costo_resolucion WHERE id_viaje=1 AND estado='VIGENTE'")).rows[0].importe_real,'7.00');
  assert.equal((await c.query("SELECT importe_real FROM costo_resolucion WHERE id_viatico_chofer=1 AND estado='VIGENTE'")).rows[0].importe_real,'14.00');
  assert.equal((await c.query("SELECT count(*)::int n FROM costo_resolucion WHERE estado='ANULADA'")).rows[0].n,1);
  assert.equal((await c.query('SELECT sum(monto)::text total FROM pago_mantenimiento_directo')).rows[0].total,'50.00');
  assert.equal((await c.query('SELECT sum(monto)::text total FROM mantenimiento_pago')).rows[0].total,'70.00');
  assert.equal((await c.query('SELECT sum(monto)::text total FROM desembolso_directo')).rows[0].total,'181.00');
  assert.equal((await c.query('SELECT sum(monto)::text total FROM combustible_adquisicion')).rows[0].total,'100.00');
  assert.equal((await c.query("SELECT count(*)::int n FROM information_schema.columns WHERE table_schema=current_schema() AND table_name IN ('gasto','costo_resolucion','abastecimiento_combustible') AND column_name='id_gasto'")).rows[0].n,1);
  await c.query('SAVEPOINT sobrepago');
  await assert.rejects(c.query("INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto) VALUES(1,'2026-01-04',1)"),/supera el saldo/);
  await c.query('ROLLBACK TO SAVEPOINT sobrepago');
  await c.query('SET CONSTRAINTS ALL IMMEDIATE');
 }finally{await c.query('ROLLBACK');c.release();await pool.end();}
});
