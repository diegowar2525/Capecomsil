import test from 'node:test';
import assert from 'node:assert/strict';
import { organizarAcciones, accionesDeFila } from '../src/domain/acciones.js';
import { actions as viajes } from '../src/modules/viajes/viajes.actions.js';
import { actions as liquidaciones } from '../src/modules/liquidaciones/liquidaciones.actions.js';
import { actions as compras } from '../src/modules/facturas-proveedores/facturas-proveedores.actions.js';
import { actions as mantenimiento } from '../src/modules/mantenimiento/mantenimiento.actions.js';
import { actions as gasolineras } from '../src/modules/gasolineras/gasolineras.actions.js';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const permisos = ['consultar','editar','eliminar','anular'].map(action => `viajes.${action}`);
test('Viajes presenta tres íconos; historial queda en detalle y anular tiene ícono propio', () => {
 const actions = organizarAcciones(viajes, 'viajes');
 const row = accionesDeFila(actions, { estado: 'REGISTRADO' }, permisos);
 assert.deepEqual(row.map(action => [action.id,action.icon]), [['detail','eye'],['edit','pencil'],['annul','ban']]);
 assert.equal(actions.find(action => action.id === 'history').parent,'detail');
 assert.deepEqual(accionesDeFila(actions,{estado:'ANULADO'},permisos).map(action=>[action.id,action.disabled]),[['detail',false],['edit',true],['annul',true]]);
 assert.deepEqual(accionesDeFila(actions,{estado:'REGISTRADO'},['viajes.consultar']).map(action=>[action.id,action.disabled]),[['detail',false],['edit',true],['annul',true]]);
 assert.equal(viajes.find(action=>action.id==='history').parent,undefined,'No mutar las declaraciones originales');
});

test('Liquidaciones conserva eliminar borrador y anular preparada como operaciones distintas', () => {
 const actions=organizarAcciones(liquidaciones,'liquidaciones');
 const permisos=['consultar','editar','eliminar','anular'].map(action=>`liquidaciones.${action}`);
 assert.deepEqual(accionesDeFila(actions,{estado:'BORRADOR'},permisos).map(action=>[action.id,action.icon]),[['detail','eye'],['edit','pencil'],['print','printer'],['delete','trash']]);
 assert.deepEqual(accionesDeFila(actions,{estado:'PREPARADA'},permisos).map(action=>[action.id,action.icon]),[['detail','eye'],['edit','pencil'],['print','printer'],['annul','ban']]);
 assert.equal(accionesDeFila(actions,{estado:'PREPARADA'},permisos).find(a=>a.id==='edit').disabled,true);
 assert.equal(accionesDeFila(actions,{estado:'BORRADOR'},permisos).find(a=>a.id==='delete').disabled,false);
 for(const id of ['send','confirm']) assert.equal(actions.find(action=>action.id===id).parent,'state');
 assert.equal(actions.find(action=>action.id==='available').global,true);
});

test('Consultas y operaciones secundarias siguen accesibles dentro del detalle', () => {
 for (const source of [compras,mantenimiento]) {
  const actions=organizarAcciones(source);
  for(const action of actions.filter(action=>!['detail','edit','delete','annul'].includes(action.id))) {
   if (source===compras && action.id==='pay') assert.equal(action.placement,'row');
   else if (source===compras && action.id==='ajuste-cierre') assert.equal(action.placement,'detail');
   else assert.equal(action.parent,'detail');
  }
 }
 const factura={estado:'REGISTRADA',total:'100',saldo_pendiente:'0.01'};
 const visibles=(permisos,dentroDelDetalle)=>accionesDeFila(organizarAcciones(compras,'compras'),factura,permisos,{dentroDelDetalle})
  .filter(a=>!a.disabled).map(a=>a.id);
 assert.deepEqual(visibles(['pagos_proveedor.crear'],false),['pay']);
 assert.deepEqual(visibles(['pagos_proveedor.crear'],true),['ajuste-cierre','pay']);
 assert.deepEqual(visibles([],true),[]);
 const actions=organizarAcciones(gasolineras);
 assert.equal(actions.find(action=>action.id==='change-modality').parent,'edit');
 assert.equal(actions.find(action=>action.id==='change-modality').permission,'tarifas.editar');
});

test('El modal de detalle ofrece historial y respeta el permiso de la acción secundaria', async () => {
 const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
 try {
  const {AccionCatalogo}=await server.ssrLoadModule('/src/components/CatalogoConectado/AccionCatalogo.jsx');
  const {AuthContext}=await server.ssrLoadModule('/src/modules/auth/context/auth.context.js');
  const actions=organizarAcciones(viajes,'viajes');
  const render=permisos=>renderToStaticMarkup(createElement(AuthContext.Provider,{value:{permisos}},createElement(AccionCatalogo,{definition:{columns:[],fields:[],actions},id:1,action:actions[0],registro:{id_viaje:1,estado:'REGISTRADO'},catalogos:{},onClose:()=>{}})));
  assert.match(render(['viajes.consultar']),/>Historial<\/span>/);
  assert.doesNotMatch(render([]),/>Historial<\/span>/);
 } finally {await server.close();}
});

test('Estado de liquidación: íconos accesibles y reapertura únicamente desde preparada', async () => {
 const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
 try {
  const { LiquidacionEstado }=await server.ssrLoadModule('/src/modules/liquidaciones/components/LiquidacionEstado.jsx');
  for(const estado of ['BORRADOR','PREPARADA','CONFIRMADA','ANULADA']) {
   const html=renderToStaticMarkup(createElement(LiquidacionEstado,{estado,onClick:()=>{}}));
   assert.match(html, /<button/);
   assert.match(html, /aria-label="Ver estado:/);
   assert.match(html, /<svg/);
   assert.doesNotMatch(html, />BORRADOR<|>PREPARADA<|>CONFIRMADA<|>ANULADA</);
  }
  const actions=organizarAcciones(liquidaciones,'liquidaciones');
  const reopen=actions.find(action=>action.id==='reopen');
  assert.equal(reopen.parent,'state');
  assert.deepEqual(reopen.states,['PREPARADA']);
  assert.equal(reopen.permission,'liquidaciones.editar');
 } finally { await server.close(); }
});
