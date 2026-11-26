const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const {createServer}=await import('vite');const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false}});await server.listen();let browser;
 try{
  browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const vehiculos=[{id_vehiculo:1,placa:'AAA111',id_chofer_habitual:1,estado:true},{id_vehiculo:2,placa:'BBB222',id_chofer_habitual:null,estado:true},{id_vehiculo:3,placa:'CCC333',id_chofer_habitual:3,chofer_habitual_activo:false,estado:true}];
  const choferes=[{id_chofer:1,nombre:'Habitual',estado:true},{id_chofer:2,nombre:'Reemplazo',estado:true},{id_chofer:3,nombre:'Inactivo',estado:false}];
  await page.route('**/api/**',route=>{
   const url=new URL(route.request().url());const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   if(url.pathname==='/api/auth/me')return json({usuario:{id_usuario:1,nombre:'Prueba',rol:'JEFE',activo:true},permisos:['catalogos.consultar','viajes.consultar','viajes.crear','viajes.editar','gastos.consultar','informes.consultar'],fecha_expiracion:'2099-01-01'});
   if(url.pathname==='/api/vehiculos')return json(vehiculos);
   if(url.pathname==='/api/choferes')return json(choferes);
   if(url.pathname==='/api/viajes/1')return json({id_viaje:1,fecha_inicio:'2026-11-25',id_vehiculo:1,id_chofer:2,estado:'REGISTRADO',tramos:[],detalles:[]});
   if(url.pathname==='/api/viajes')return json([{id_viaje:1,fecha_inicio:'2026-11-25',id_vehiculo:1,placa:'AAA111',id_chofer:2,nombre_chofer:'Reemplazo',estado:'REGISTRADO'}]);
   if(url.pathname==='/api/costos-operativos')return json({rows:[],combustible:[],pendientes_anteriores:0});
   return json([]);
  });
  const goto=path=>page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/${path}`);
  await goto('viajes');await page.getByRole('button',{name:/Registrar viaje/}).click();
  const dialog=page.getByRole('dialog');await dialog.getByLabel('Vehículo',{exact:true}).selectOption('1');
  assert.equal(await dialog.getByLabel('Chofer',{exact:true}).inputValue(),'1');
  await dialog.getByLabel('Chofer',{exact:true}).selectOption('2');
  await dialog.getByLabel('Fecha del viaje',{exact:true}).fill('2026-11-24');
  assert.equal(await dialog.getByLabel('Chofer',{exact:true}).inputValue(),'2');
  for(const id of ['2','3']){await dialog.getByLabel('Vehículo',{exact:true}).selectOption(id);assert.equal(await dialog.getByLabel('Chofer',{exact:true}).inputValue(),'');}
  await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Editar viaje',exact:true}).click();
  assert.equal(await dialog.getByLabel('Chofer',{exact:true}).inputValue(),'2','Abrir un viaje no reemplaza el chofer histórico');
  await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByText('Más filtros',{exact:true}).click();
  await page.locator('select[id$="-id_vehiculo"]').selectOption('1');
  assert.equal(await page.locator('select[id$="-id_chofer"]').inputValue(),'1');
  await page.locator('select[id$="-id_chofer"]').selectOption('2');
  assert.equal(await page.locator('select[id$="-id_chofer"]').inputValue(),'2');
  for(const ruta of ['costos-viaje']){
   await goto(ruta);await page.locator('select[name="id_vehiculo"]').selectOption('1');
   assert.equal(await page.locator('select[name="id_chofer"]').inputValue(),'1');
   await page.locator('select[name="id_chofer"]').selectOption('2');
   assert.equal(await page.locator('select[name="id_chofer"]').inputValue(),'2');
   await page.locator('select[name="id_vehiculo"]').selectOption('2');
   assert.equal(await page.locator('select[name="id_chofer"]').inputValue(),'');
  }
  assert.deepEqual(errors,[]);console.log('Autocompletado, reemplazos e historial verificados en viajes, filtros y costos.');
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

