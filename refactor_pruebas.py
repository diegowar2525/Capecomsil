exec(open('refactor_costos.py',encoding='utf-8').read().split("schema=read")[0])
p='server/test/costos-operativos.test.js';s=read(p)
s=s.replace(" AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=v.id_viaje AND r.estado='VIGENTE')",'')
s=s.replace("UPDATE gasto SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion='Preparar caso de prueba' WHERE id_viaje=$1 AND origen='PEAJE' AND estado='REGISTRADO'","UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=now(),motivo_anulacion='Preparar caso de prueba' WHERE id_viaje=$1 AND estado='VIGENTE'")
s=s.replace("assert.equal(cero.situacion,'SIN_COSTO')","assert.equal(cero.situacion,'PENDIENTE_RESOLVER')").replace('assert.equal(Number(cero.importe_real),0)','assert.equal(cero.importe_real,null)').replace("r=>r.clave===claveCero),false","r=>r.clave===claveCero),true").replace('anterioresConPeaje-1','anterioresConPeaje')
s=s.replace("  await assert.rejects(service.resolver({...datos,costos:[{clave:claveCero,importe:'5'}]},null),{status:409});\n",'')
start=s.index('  const gastoPeaje=');end=s.index('  await pool.query',start)
s=s[:start]+'''  const resolucionPeaje=(await pool.query("SELECT * FROM costo_resolucion WHERE id_viaje=$1 AND estado='VIGENTE'",[peaje.id_viaje])).rows[0];
  assert.equal(Number(resolucionPeaje.importe_real),3.25);
  assert.equal(resolucionPeaje.id_gasto,undefined);
  assert.equal((await pool.query("SELECT count(*)::int n FROM gasto")).rows[0].n,1,'Resolver no crea gastos adicionales');
'''+s[end:]
s=s.replace(" AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viatico_chofer=vc.id_viatico_chofer AND r.estado='VIGENTE')",'')
s=s.replace("UPDATE gasto SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion='Prueba de viático cero' WHERE id_viatico_chofer=$1 AND estado='REGISTRADO'","UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=now(),motivo_anulacion='Prueba de viático cero' WHERE id_viatico_chofer=$1 AND estado='VIGENTE'")
s=s.replace("assert.equal(viaticoCero.situacion,'SIN_COSTO')","assert.equal(viaticoCero.situacion,'PENDIENTE_RESOLVER')").replace('assert.equal(Number(viaticoCero.importe_real),0)','assert.equal(viaticoCero.importe_real,null)').replace('pendientesAntes-1','pendientesAntes').replace("r=>r.clave===claveViatico),false","r=>r.clave===claveViatico),true")
s=s.replace("  await assert.rejects(service.resolver({...datos,costos:[{clave:claveViatico,importe:'5'}]},null),{status:409});\n",'')
write(p,s)
p='server/test/gastos-abastecimientos.test.js';s=read(p).replace('descripcion:"Comida"','descripcion:"Agua para oficina"').replace('assert.equal(viatico.status,201','assert.equal(viatico.status,400')
start=s.index('        assert.equal(peaje.status,201');end=s.index('        const carga =',start)
s=s[:start]+'''        assert.equal(peaje.status,400,JSON.stringify(peaje));
        assert.equal((await req(`/gastos?id_viaje=${idViaje}`)).status,400);
        assert.equal((await req(`/viajes/${idViaje}/anular`,"POST",{motivo:"Corrección"})).status,200);
'''+s[end:]
start=s.index('        const gastoCarga =');end=s.index('        for (const patch',start)
s=s[:start]+'''        assert.equal(a.body.id_gasto,undefined);
        assert.equal(a.body.numero_comprobante,'F-001');
        assert.equal((await req('/gastos')).body.length,1,'La carga no crea gastos');
'''+s[end:]
s=s.replace('después del INSERT de gasto: ninguno de los dos','después de crear la factura: factura y carga no').replace('(await req("/gastos?origen=VIATICO&id_viatico_chofer=1")).body.length,1','(await req("/gastos?origen=VIATICO&id_viatico_chofer=1")).status,400')
s=s.replace('req(`/gastos/${a.body.id_gasto}/anular`,"POST",{motivo:"Corrección"})','req(`${ruta}/${a.body.id_abastecimiento_combustible}/anular`,"POST",{motivo:"Corrección"})')
s=s.replace('        assert.equal((await req(`/gastos/${a.body.id_gasto}`)).body.estado,"ANULADO");','        assert.equal((await req(`/gastos/${g.body.id_gasto}`)).body.estado,"REGISTRADO");')
write(p,s)
p='server/test/mantenimientos.test.js';s=read(p).replace("'/gastos/'+trabajo.pagos[0].id_gasto+'/anular'","'/mantenimientos/'+trabajo.id_mantenimiento+'/pagos/'+trabajo.pagos[0].id_pago_mantenimiento+'/anular'")
s=s.replace("'/gastos/'+pago.id_gasto+'/anular'","'/mantenimientos/'+trabajo.id_mantenimiento+'/pagos/'+(pago.id_pago_mantenimiento||999999)+'/anular'")
# Los facturados no son pagos directos.
s=s.replace("assert.equal((await request('/mantenimientos/'+trabajo.id_mantenimiento+'/pagos/'+(pago.id_pago_mantenimiento||999999)+'/anular','POST',{motivo:'Corrección'})).status,409)","assert.equal(pago.id_pago_mantenimiento,null)")
write(p,s)
p='server/test/capacidades-vehiculo.test.js';s=read(p).replace("['052_gastos_sin_categorias.sql','053_gastos_adicionales_sin_viaje.sql']","['052_gastos_sin_categorias.sql','053_gastos_adicionales_sin_viaje.sql','056_costos_independientes.sql']");write(p,s)
p='server/test/resumen.test.js';s=read(p)
# Fixture temporal sigue representando entradas históricas, pero la consulta recibe proyecciones separadas.
needle="        const model = require('../src/models/resumen.model');"
s=s.replace(needle,"""        await client.query(`CREATE TEMP VIEW costo_real_operativo AS
         SELECT fecha,CASE WHEN tipo_gasto='PEAJE' THEN 'PEAJE' WHEN origen='OPERATIVO' THEN 'OPERATIVO' ELSE origen END tipo,monto
         FROM gasto_clasificado WHERE estado='REGISTRADO' AND origen<>'MANTENIMIENTO';
         CREATE TEMP VIEW desembolso_directo AS SELECT fecha,monto FROM gasto_clasificado WHERE estado='REGISTRADO' AND id_pago_proveedor IS NULL;`);
"""+needle);write(p,s)
p='server/test/viajes-edicion.test.js';s=read(p)
old='assert.equal((await request("/gastos", "POST", { id_viaje: id, fecha: "2026-10-10", origen: "PEAJE", descripcion: "Peaje registrado", monto: "5" }, jefe)).status, 201);'
if old in s:s=s.replace(old,"await isolated.query(\"INSERT INTO costo_resolucion(id_viaje,estimado,importe_real,motivo) VALUES($1,5,0,'Prueba de protección histórica')\",[id]);")
write(p,s)
