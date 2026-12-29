const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const os = require('node:os');
(async () => {
 const {createServer} = await import('vite');
 const server = await createServer({server:{host:'127.0.0.1',port:0,hmr:false}});
 await server.listen();
 let browser;
 try {
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let saved, nivel=100, capacidad=100, ajusteGuardado;
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url());
   const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   if(url.pathname==='/api/auth/me')return json({usuario:{id_usuario:1,nombre:'Prueba',rol:'JEFE',activo:true},permisos:['gastos.consultar','gastos.crear','compras.crear','compras.consultar','pagos_proveedor.crear','catalogos.consultar','catalogos.editar','abastecimientos.consultar','abastecimientos.crear','configuraciones.editar'],fecha_expiracion:'2099-01-01'});
   if(url.pathname==='/api/control-combustible')return json([{id_vehiculo:1,placa:'ABC1234',capacidad_galones:capacidad,saldo:nivel,porcentaje:nivel,autonomia:1000,ultima_carga:'2026-11-24'}]);
   if(url.pathname==='/api/control-combustible/1'&&route.request().method()==='POST'){const data=route.request().postDataJSON();if(data.accion==='CONFIGURAR')capacidad=Number(data.capacidad_galones);else {nivel=Number(data.nivel_real);ajusteGuardado=data;}return json({ok:true});}
   if(url.pathname.endsWith('/movimientos'))return json([{fecha:'2026-11-24',tipo:'AJUSTE',descripcion:'Lectura real',galones:-20,saldo_anterior:100,nivel_real:80,usuario:'Prueba'}]);
   if(url.pathname==='/api/vehiculos')return json([{id_vehiculo:1,placa:'ABC1234',estado:'ACTIVO'}]);
   if(url.pathname==='/api/marcas')return json([{id_marca:1,nombre:'Hino',estado:true}]);
   if(url.pathname==='/api/modelos')return json([{id_modelo:1,id_marca:1,nombre:'700',estado:true}]);
   if(url.pathname==='/api/vehiculos/1'){
    if(route.request().method()==='PUT'){const data=route.request().postDataJSON();capacidad=Number(data.capacidad_combustible);assert.equal(data.capacidad_transporte,'8000');assert.equal(data.capacidad_galones,undefined);}
    return json({id_vehiculo:1,placa:'ABC1234',id_marca:1,id_modelo:1,anio:2026,capacidad_transporte:8000,capacidad_combustible:capacidad,estado:true});
   }
   if(url.pathname==='/api/choferes')return json([{id_chofer:1,nombre:'Chofer de prueba'}]);
   if(url.pathname==='/api/proveedores')return json([{id_proveedor:1,nombre:'Proveedor de prueba',estado:'ACTIVO'}]);
   if(url.pathname==='/api/costos-operativos/resolver'){saved=route.request().postDataJSON();return json({ok:true});}
   if(url.pathname.endsWith('/reabrir')&&route.request().method()==='POST'){saved=null;return json({ok:true});}
   if(url.pathname.startsWith('/api/costos-operativos/')&&route.request().method()==='GET')return json({clave:'VIATICO:1',fecha:'2026-11-24',concepto:'VIATICO',chofer:'Chofer de prueba',estimado:'12',importe_real:saved?'0':null,situacion:saved?'SIN_COSTO':'PENDIENTE_RESOLVER',viajes:[1,2],id_resolucion:saved?1:null});
   if(url.pathname==='/api/costos-operativos')return json({rows:[{clave:'VIATICO:1',fecha:'2026-11-24',concepto:'VIATICO',chofer:'Chofer de prueba',estimado:'12',importe_real:saved?'0':null,situacion:saved?'SIN_COSTO':'PENDIENTE_RESOLVER',viajes:[1,2],id_resolucion:saved?1:null}],pendientes_anteriores:0,combustible:[{placa:'ABC1234',estimado:'30',adquirido:'40',diferencia:'10'}]});
   return json([]);
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/vehiculos`);
  await page.getByText('100 %',{exact:true}).waitFor();
  assert.equal(await page.locator('.fuel-level--high').count(),1);
  await page.getByRole('button',{name:'Ver combustible de ABC1234',exact:true}).click();
  await page.getByRole('button',{name:'Registrar abastecimiento',exact:true}).click();
  assert.equal(await page.getByRole('dialog').count(),1);
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.getByRole('dialog').locator('[name="id_vehiculo"]').inputValue(),'1');
  await page.getByRole('button',{name:'Volver al combustible',exact:true}).click();
  await page.getByRole('heading',{name:'Movimientos de combustible',exact:true}).waitFor();
  await page.getByRole('button',{name:'Registrar nivel real',exact:true}).click();
  await page.getByLabel('Galones reales comprobados').fill('20');
  assert.match(await page.getByLabel('Fecha y hora efectiva del ajuste (Ecuador)').inputValue(),/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  await page.getByLabel('Motivo del ajuste').fill('Lectura real');
  await page.getByRole('button',{name:'Guardar nivel real',exact:true}).click();
  assert.match(ajusteGuardado.fecha_hora,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  await page.getByRole('dialog').getByText('20 %',{exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog').locator('.fuel-level--low').count(),1);
  for(const [level,tone] of [[50,'medium'],[50.01,'high']]) {
   await page.getByRole('button',{name:'Registrar nivel real',exact:true}).click();
   await page.getByLabel('Galones reales comprobados').fill(String(level));
   await page.getByLabel('Motivo del ajuste').fill('Medición');
   await page.getByRole('button',{name:'Guardar nivel real',exact:true}).click();
   await page.getByRole('dialog').locator('.fuel-level--'+tone).waitFor();
  }
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.locator('.data-table tbody tr').first().locator('td').first().click();
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.getByRole('heading',{name:'Movimientos de combustible',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Registrar nivel real',exact:true}).count(),0);
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Editar',exact:true}).click();
  await page.getByLabel('Capacidad de combustible del motor (gal)',{exact:true}).fill('110');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(capacidad,110);
  await page.screenshot({path:path.join(os.tmpdir(),'capecomsil-vehiculos-combustible.png'),fullPage:true});
  console.log('Screenshot: '+path.join(os.tmpdir(),'capecomsil-vehiculos-combustible.png'));
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(os.tmpdir(),'capecomsil-vehiculos-combustible-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('Vehículos: detalle, ajustes, formulario precargado y umbrales 20/50/50.01 correctos.');
 } finally {await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

