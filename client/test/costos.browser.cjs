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
  let saved, nivel=100;
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url());
   const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   if(url.pathname==='/api/auth/me')return json({usuario:{id_usuario:1,nombre:'Prueba',rol:'JEFE',activo:true},permisos:['gastos.consultar','gastos.crear','compras.crear','compras.consultar','pagos_proveedor.crear','catalogos.consultar','abastecimientos.consultar','abastecimientos.crear','configuraciones.editar'],fecha_expiracion:'2099-01-01'});
   if(url.pathname==='/api/control-combustible')return json([{id_vehiculo:1,placa:'ABC1234',capacidad_galones:100,saldo:nivel,porcentaje:nivel,autonomia:1000,ultima_carga:'2026-11-24'}]);
   if(url.pathname==='/api/control-combustible/1'&&route.request().method()==='POST'){nivel=Number(route.request().postDataJSON().nivel_real);return json({ok:true});}
   if(url.pathname.endsWith('/movimientos'))return json([{fecha:'2026-11-24',tipo:'AJUSTE',descripcion:'Lectura real',galones:-20,saldo_anterior:100,nivel_real:80,usuario:'Prueba'}]);
   if(url.pathname==='/api/vehiculos')return json([{id_vehiculo:1,placa:'ABC1234',estado:'ACTIVO'}]);
   if(url.pathname==='/api/vehiculos/1')return json({id_vehiculo:1,placa:'ABC1234',estado:true});
   if(url.pathname==='/api/choferes')return json([{id_chofer:1,nombre:'Chofer de prueba'}]);
   if(url.pathname==='/api/proveedores')return json([{id_proveedor:1,nombre:'Proveedor de prueba',estado:'ACTIVO'}]);
   if(url.pathname==='/api/costos-operativos/resolver'){saved=route.request().postDataJSON();return json({ok:true});}
   if(url.pathname.endsWith('/reabrir')&&route.request().method()==='POST'){saved=null;return json({ok:true});}
   if(url.pathname.startsWith('/api/costos-operativos/')&&route.request().method()==='GET')return json({clave:'VIATICO:1',fecha:'2026-11-24',concepto:'VIATICO',chofer:'Chofer de prueba',estimado:'12',importe_real:saved?'0':null,situacion:saved?'SIN_COSTO':'PENDIENTE_RESOLVER',viajes:[1,2],id_resolucion:saved?1:null});
   if(url.pathname==='/api/costos-operativos')return json({rows:[{clave:'VIATICO:1',fecha:'2026-11-24',concepto:'VIATICO',chofer:'Chofer de prueba',estimado:'12',importe_real:saved?'0':null,situacion:saved?'SIN_COSTO':'PENDIENTE_RESOLVER',viajes:[1,2],id_resolucion:saved?1:null}],pendientes_anteriores:0,combustible:[{placa:'ABC1234',estimado:'30',adquirido:'40',diferencia:'10'}]});
   return json([]);
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/costos-viaje`);
  const fila=page.locator('.costos-operativos .data-table tbody tr').first();
  await fila.waitFor();
  const informe = page.locator('.informe-impresion');
  assert.equal(await informe.locator('h1').textContent(), 'Costos operativos');
  assert.match(await informe.textContent(), /Pendiente de resolver/);
  assert.match(await informe.textContent(), /combustible se calcula con el estimado/);
  assert.match(await informe.textContent(), /Emitido: \d{4}/);
  assert.equal(await page.getByRole('link', {name:'Comparación de costos', exact:true}).count(), 0);
  await page.evaluate(() => { window.print = () => { window.__printedCosts = document.querySelector('.informe-impresion').textContent; }; });
  await page.getByRole('button', {name:'Imprimir / PDF', exact:true}).click();
  await page.waitForFunction(() => window.__printedCosts?.includes('Costos operativos'));
  await page.emulateMedia({media:'print'});
  await page.screenshot({path:path.join(os.tmpdir(),'capecomsil-costos-impresion.png'),fullPage:true});
  await page.emulateMedia({media:'screen'});


  await fila.focus();await page.keyboard.press('Enter');
  await page.getByRole('dialog',{name:'Detalle del costo'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Detalle',exact:true}).count(),0);
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('checkbox',{name:'Seleccionar VIATICO:1'}).check();
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.getByRole('button',{name:'Resolver',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('N.º factura').waitFor();
  await page.screenshot({path:path.join(os.tmpdir(),'capecomsil-costos-resolver.png'),fullPage:true});
  await dialog.locator('select[name="resolucion"]').selectOption('SIN_COSTO');
  await dialog.getByLabel('Motivo',{exact:true}).fill('No se entregó viático');
  await dialog.getByRole('button',{name:'Resolver costos',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(saved.resolucion,'SIN_COSTO');
  assert.equal(saved.costos[0].clave,'VIATICO:1');
  await page.getByRole('button',{name:'Resuelto',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Resuelto',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Corregir resolución',exact:true}).click();
  await page.getByLabel('Motivo de la corrección').fill('Comprobante encontrado');
  await page.getByRole('dialog').getByRole('button',{name:'Reabrir costo',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(saved,null);

  assert.equal(await page.getByRole('button',{name:'Registrar abastecimiento',exact:true}).count(),0);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/vehiculos`);
  await page.locator('.data-table tbody tr').first().click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByText('ABC1234',{exact:true}).first().waitFor();
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Ver detalle',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('Costos: formulario, resolución sin costo y detalle de catálogo verificados.');
 } finally {await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
