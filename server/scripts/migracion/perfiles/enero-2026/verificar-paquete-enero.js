// Simulación del módulo de costos con el paquete Excel; no ejecuta SQL ni se conecta a PostgreSQL.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { importarCostos } = require('./costos-operativos-enero');
if (!process.argv[2]) throw new Error('Indique importacion.json');
const d=JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
assert.equal(d.version_importacion, 2);
assert.equal(d.fuente.sha256, '9a9169396cd4f390a69cc5b7e69113cd03235cdfec65020e224d4735ed8bab3f');
const mapas={}; const filas={}; const fuente=[],incidencias=[]; let n=0;
const id=(t,k)=>{const x=mapas[t]?.get(k);assert.ok(x,`${t}: ${k}`);return x;};
const guardar=async(t,k,v)=>{const m=mapas[t]??=new Map();assert.ok(!m.has(k),`${t}: ${k}`);const i=++n;m.set(k,i);(filas[t]??=[]).push({id:i,clave:k,...v});return i;};
(async()=>{
for(const v of d.vehiculos)await guardar('vehiculo',v.placa,v);
for(const v of d.choferes)await guardar('chofer',v.nombre,v);
for(const v of d.viajes)await guardar('viaje',v.fila,v);
const cfgV=await guardar('configuracion_viatico','enero',{});
for(const v of d.viajes.filter(x=>x.estado==='REGISTRADO' || x.conservar_costos===true)){const k=v.chofer+'|'+v.fecha_inicio;if(!mapas.viatico_chofer?.has(k))await guardar('viatico_chofer',k,{total:12});}
const c={query:async(sql,params)=>{if(sql.startsWith('CREATE TABLE'))return {};if(sql.includes('sum(valor)')){const v=filas.viaje.find(x=>x.id===params[0]);const p=d.peajes_propuestos.find(x=>x.terminal===v.terminal&&x.gasolinera===v.gasolinera);return {rows:[{estimado:Number(p.peaje_ida)+Number(p.peaje_vuelta)}]};}if(sql.includes('INSERT INTO importacion_costo_fuente')){fuente.push(params);return {}; }if(sql.includes('INSERT INTO importacion_costo_incidencia')){incidencias.push(params);return {};}throw new Error(sql);}};
await importarCostos({c,d,mapas,id,guardar,documento:async(t,k,v)=>guardar('factura_proveedor',k,v),cfgV});
const cent=n=>Math.round(Number(n)*100);const total=(rows)=>rows.reduce((s,x)=>s+cent(x[1]),0);
for(const e of d.gastos){const k='GASTO MECHITA!'+e.fila;assert.equal(total([...fuente,...incidencias].filter(x=>x[0]===k||x[0].startsWith(k+':'))),cent(e.monto),k);}
const porTabla={};for(const f of fuente){porTabla[f[2]]??={cantidad_partes:0,centavos:0};porTabla[f[2]].cantidad_partes++;porTabla[f[2]].centavos+=cent(f[1]);}
const fleteExcluido=d.exclusiones_confirmadas.some(e=>e.origen==='GASTO MECHITA!56' && cent(e.importe)===12000);
const diciembreExcluido=d.exclusiones_confirmadas.filter(e=>['GASTO MECHITA!4','GASTO MECHITA!12'].includes(e.origen)).reduce((s,e)=>s+cent(e.importe),0);
assert.equal(total([...fuente,...incidencias]),728371-(fleteExcluido ? 12000 : 0)-diciembreExcluido);
assert.equal(new Set(filas.pago_proveedor.map(p=>p.clave)).size,filas.pago_proveedor.length);
for(const f of filas.factura_proveedor){
 const pagos=filas.pago_proveedor.filter(p=>p.id_factura_proveedor===f.id).reduce((s,p)=>s+cent(p.monto),0);
 const reales=filas.costo_resolucion.filter(p=>p.id_factura_proveedor===f.id).reduce((s,p)=>s+cent(p.importe_real),0);
 assert.equal(pagos,cent(f.total)); assert.equal(reales,pagos);
}
for(const r of filas.costo_resolucion){
 assert.equal(filas.costo_resolucion_legado.filter(p=>p.id_resolucion===r.id).reduce((s,p)=>s+cent(p.monto),0),cent(r.importe_real));
}
assert.equal(filas.gasto.length,d.decisiones_aplicadas ? 8 : 6);
assert.equal(filas.mantenimiento.length,9);
assert.equal(filas.combustible_desembolso_historico.length,29);
assert.equal(filas.abastecimiento_combustible,undefined);
if (d.decisiones_aplicadas) {
 assert.equal(d.viajes.filter(v=>v.estado==='ANULADO' && v.conservar_costos && v.kilometraje_efectivo===null).length,9);
 const comprobante = numero => d.gastos.find(e => e.comprobante === numero);
 assert.equal(cent(comprobante('1627').viatico_real), 5400);
 assert.equal(cent(comprobante('1627').peaje_real), 0);
 assert.equal(d.viajes.filter(v => v.estado === 'REGISTRADO').length, 318);
 for (const fila of ['188', '189']) assert.equal(d.viajes.find(v => v.fila === fila).chofer, 'VICUÑA');
 for (const fila of ['165', '166', '206', '207']) assert.equal(d.viajes.find(v => v.fila === fila).chofer, 'GUERRERO');
 for (const [numero, fecha] of [['1637','2026-01-04'],['1645','2026-01-11'],['1651','2026-01-13'],['1666','2026-01-21'],['1673','2026-01-26'],['1681','2026-01-28']]) {
  assert.equal(d.cobertura_viaticos.find(c => c.comprobante === numero).dia_cubierto, fecha);
 }
 assert.equal(diciembreExcluido,7800);
 assert.equal(total(incidencias),0);
 assert.equal(incidencias.length,0);
 if(fleteExcluido) assert.ok(!d.gastos.some(e=>e.comprobante==='1661'));
 for (const numero of ['1626','1630']) {
  assert.ok(!d.gastos.some(e=>e.comprobante===numero));
  assert.ok(!d.cobertura_viaticos.some(c=>c.comprobante===numero));
 }
 for (const [numero, fecha, origenes] of [['1640','2026-01-08',['72','73']],['1644','2026-01-11',['114','115']],['1650','2026-01-13',['136','137']]]) {
  const cobertura=d.cobertura_viaticos.find(c=>c.comprobante===numero);
  assert.equal(cobertura.dia_cubierto,fecha);
  assert.deepEqual(cobertura.filas_trans.split(';'),origenes);
  assert.equal(cent(cobertura.peaje_desembolso),1200);
  for(const fila of origenes) assert.equal(d.viajes.find(v=>v.fila===fila).placa,'PCO0466');
 }
}
const r={fuente:d.fuente,modo:'SIMULACION_JS_SIN_POSTGRESQL',filas_excel:d.gastos.length,total_centavos:total([...fuente,...incidencias]),conciliado_centavos:total(fuente),pendiente_centavos:total(incidencias),porTabla,incidencias:incidencias.map(([origen,monto,motivo,datos])=>({origen,monto,motivo,datos:JSON.parse(datos)})),documentos:filas.factura_proveedor.length,resoluciones:filas.costo_resolucion.length};
console.log(JSON.stringify(r,null,2));})().catch(e => { console.error(e); process.exitCode = 1; });
