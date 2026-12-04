// Importación especializada. Las incidencias conservan el importe y bloquean promoción.
const assert=require('node:assert/strict');
const cent=v=>{if(v===null||v===undefined||String(v).trim()==='')throw new Error('Importe histórico ausente');const n=Number(v);if(!Number.isFinite(n)||n<0)throw new Error('Importe histórico inválido');return Math.round(n*100);};
const dinero=n=>(n/100).toFixed(2);
function distribuir(total, items) {
    const cents = cent(total);
    const orden = items.filter(x => cent(x.estimado) > 0).sort((a, b) => Number(a.id) - Number(b.id));
    const base = orden.reduce((sum, x) => sum + cent(x.estimado), 0);
    if (!base) return null;
    assert.equal(new Set(orden.map(x => x.id)).size, orden.length, 'Viaje duplicado en reparto');
    // Aritmética entera y reparto del resto mayor; desempate por ID estable.
    const rows = orden.map(x => {
        const numerador = BigInt(cents) * BigInt(cent(x.estimado));
        return { ...x, centavos: Number(numerador / BigInt(base)), residuo: numerador % BigInt(base) };
    });
    const restantes = cents - rows.reduce((sum, x) => sum + x.centavos, 0);
    const prioridad = [...rows].sort((a, b) => a.residuo === b.residuo ? Number(a.id) - Number(b.id) : a.residuo > b.residuo ? -1 : 1);
    for (let i = 0; i < restantes; i++) prioridad[i].centavos++;
    return rows.map(({ residuo, ...x }) => ({ ...x, importe: dinero(x.centavos) }));
}

// Un costo solo admite una resolución vigente. Agrupar por componentes conexos
// comprobante-costo conserva todos los pagos sin repetir un documento por viaje.
function agruparDocumentos(grupos) {
    const porFila = new Map();
    for (const [clave, grupo] of grupos) {
        for (const parte of grupo.partes) {
            const fila = String(parte.e.fila);
            if (!porFila.has(fila)) porFila.set(fila, new Set());
            porFila.get(fila).add(clave);
        }
    }
    const visitados = new Set();
    const documentos = [];
    for (const clave of grupos.keys()) {
        if (visitados.has(clave)) continue;
        const pendientes = [clave];
        const costos = [];
        const comprobantes = new Map();
        while (pendientes.length) {
            const actual = pendientes.pop();
            if (visitados.has(actual)) continue;
            visitados.add(actual);
            const grupo = grupos.get(actual);
            costos.push([actual, grupo]);
            for (const parte of grupo.partes) {
                const fila = String(parte.e.fila);
                const pago = comprobantes.get(fila) || { e: parte.e, centavos: 0 };
                pago.centavos += cent(parte.monto);
                comprobantes.set(fila, pago);
                for (const vecino of porFila.get(fila)) if (!visitados.has(vecino)) pendientes.push(vecino);
            }
        }
        const pagos = [...comprobantes.values()].sort((a, b) => Number(a.e.fila) - Number(b.e.fila));
        documentos.push({ costos, pagos });
    }
    return documentos;
}

async function importarCostos({c,d,mapas,id,guardar,documento,cfgV}){
 await c.query(`CREATE TABLE importacion_costo_incidencia(origen text PRIMARY KEY,monto numeric(14,2) NOT NULL, motivo text NOT NULL,datos jsonb NOT NULL);
 CREATE TABLE importacion_costo_fuente(origen text PRIMARY KEY,monto numeric(14,2) NOT NULL,tabla text NOT NULL,id_destino integer NOT NULL);`);
 const fuente=async(origen,monto,tabla,destino)=>c.query('INSERT INTO importacion_costo_fuente VALUES($1,$2,$3,$4)',[origen,monto,tabla,destino]);
 const incidencia=async(origen,monto,motivo,e)=>{
  await c.query('INSERT INTO importacion_costo_incidencia VALUES($1,$2,$3,$4)',[origen,monto,motivo,JSON.stringify(e)]);
 };
 const grupos=new Map();
 const aportar=(clave,datos,e,monto,origen)=>{
  const grupo=grupos.get(clave)||{...datos,partes:[]};grupo.partes.push({e,monto,origen});grupos.set(clave,grupo);
 };
 for(const e of d.gastos){
  const origen='GASTO MECHITA!'+e.fila,vehiculo=mapas.vehiculo.get(e.placa)||null;
  if(e.tipo==='FLETE'){
   await incidencia(origen,e.monto,'Desembolso de transporte conservado; pendiente tratamiento del pago al reemplazo, sin duplicar remuneración',{...e,decision:'Conservar GUERRERO por alternativa autorizada'});continue;
  }
  if(e.tipo==='DIESEL'){
   const nuevo=await guardar('combustible_desembolso_historico',origen,{origen,fecha:e.fecha,monto:e.monto,id_vehiculo:vehiculo,numero_comprobante:e.comprobante,descripcion:e.observacion||'Diésel histórico sin datos físicos'},'id_combustible_historico');
   await fuente(origen,e.monto,'combustible_desembolso_historico',nuevo);continue;
  }
  if(['ARREGLO','VULCANIZADORA'].includes(e.tipo)){
   if(!vehiculo){await incidencia(origen,e.monto,'Falta vehículo del mantenimiento',e);continue;}
   const m=await guardar('mantenimiento',origen,{id_vehiculo:vehiculo,fecha_inicio:e.fecha,tipo:e.tipo,descripcion:e.observacion||e.tipo,clase:'CORRECTIVO',monto:e.monto,observacion:origen+'; materiales no documentados'});
   const p=await guardar('pago_mantenimiento_directo',origen,{id_mantenimiento:m,fecha:e.fecha,monto:e.monto,numero_comprobante:e.comprobante,observacion:origen},'id_pago_mantenimiento');
   await fuente(origen,e.monto,'pago_mantenimiento_directo',p);continue;
  }
  if(['VIATICO','COMIDA','PEAJE'].includes(e.tipo)){
   const coberturas=d.cobertura_viaticos.filter(x=>x.origen===origen);
   if(!coberturas.length){await incidencia(origen,e.monto,'Falta cobertura comprobada de chofer/día o viajes',e);continue;}
   let suma=0;
   for(const [n,p] of coberturas.entries()){
    for(const [tipo,importe] of [['VIATICO',p.viatico],['PEAJE',p.peaje_desembolso]]){
     if(!cent(importe))continue;suma+=cent(importe);
     const ref=origen+':'+n+':'+tipo;
     if(tipo==='VIATICO'){
      const clave=e.responsable+'|'+p.dia_cubierto;
      if(!mapas.chofer.has(e.responsable)){await incidencia(ref,importe,'Chofer desconocido',{e,p});continue;}
      // Un día cubierto sin viaje documentado conserva el real, pero no inventa un estimado generado por viaje.
      const estimado=d.viajes.some(v=>(v.estado==='REGISTRADO'||v.conservar_costos===true)&&v.chofer===e.responsable&&v.fecha_inicio===p.dia_cubierto)?12:0;
      if(!mapas.viatico_chofer?.has(clave))await guardar('viatico_chofer',clave,{id_chofer:id('chofer',e.responsable),id_configuracion_viatico:cfgV,fecha:p.dia_cubierto,importe_diario_aplicado:12,total:estimado});
      aportar('VIATICO:'+id('viatico_chofer',clave),{id_viatico_chofer:id('viatico_chofer',clave),estimado:String(estimado)},e,importe,ref);
     }else{
      // El peaje único del comprobante puede cubrir todos los días documentados.
      const filas=[...new Set(coberturas.flatMap(x=>String(x.filas_trans||'').split(';').filter(Boolean)))];
      const confirmada=coberturas.every(x=>x.estado==='ASOCIACION_CONFIRMADA_USUARIO');
      const candidatos=d.viajes.filter(v=>filas.includes(String(v.fila))&&(v.estado==='REGISTRADO'||v.conservar_costos===true)&&(confirmada || v.placa===e.placa));
      const items=[];
      const estimaciones=[];
      const vistos=new Set();
      for(const v of candidatos){
       const vid=id('viaje',v.fila);
       if(vistos.has(vid)) continue;
       vistos.add(vid);
       const r=(await c.query("SELECT sum(valor) estimado FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='PEAJE'",[vid])).rows[0];
       estimaciones.push({fila_trans:v.fila,estimado:r.estimado});
       if(r.estimado!==null && cent(r.estimado)>0)items.push({id:vid,estimado:r.estimado});
      }
      const reparto=distribuir(importe,items);
      if(!reparto){await incidencia(ref,importe,'Peaje sin viajes identificables o estimación positiva',{e,coberturas,estimaciones});continue;}
      for(const item of reparto)if(item.centavos)aportar('PEAJE:'+item.id,{id_viaje:item.id,estimado:item.estimado},e,item.importe,ref+':'+item.id);
     }
    }
   }
   assert.equal(suma,cent(e.monto),'Cobertura no conserva el comprobante '+origen);continue;
  }
  // Solo conceptos adicionales conciliados; los otros no se clasifican por defecto.
  if(!['COMPRA','MULTA','MULTAS'].includes(e.tipo)|| (e.tipo==='COMPRA'&&!e.observacion)){
   await incidencia(origen,e.monto,'Requiere clasificación individual de gasto adicional',e);continue;
  }
  const g=await guardar('gasto',origen,{id_vehiculo:vehiculo,fecha:e.fecha,monto:e.monto,numero_comprobante:e.comprobante,descripcion:e.observacion||e.tipo,observacion:origen});
  await fuente(origen,e.monto,'gasto',g);
 }
 if(grupos.size){
  const proveedor=await guardar('proveedor','MECHITA-HISTORICO',{nombre:'Mechita'});
  for (const { costos, pagos } of agruparDocumentos(grupos)) {
   const total = dinero(pagos.reduce((sum, p) => sum + p.centavos, 0));
   const primeraFila = Number(pagos[0].e.fila);
   const fecha = pagos.map(p => p.e.fecha).sort()[0];
   const claveDocumento = 'COSTO:MECHITA:' + primeraFila;
   // Documento reconstruido, no factura fiscal: la evidencia conserva cada fila original.
   const factura = await documento('PROVEEDOR', claveDocumento, {
    id_proveedor: proveedor, numero_factura: 'HIST-ENE-MECHITA-' + primeraFila,
    fecha_emision: fecha, total, hoja_origen: 'GASTO MECHITA', fila_origen: primeraFila
   });
   for (const [clave, g] of costos) {
    const importe = dinero(g.partes.reduce((sum, p) => sum + cent(p.monto), 0));
    const rid = await guardar('costo_resolucion', clave, {
     id_viaje: g.id_viaje || null, id_viatico_chofer: g.id_viatico_chofer || null,
     estimado: g.estimado, importe_real: importe, id_factura_proveedor: factura, historico: true,
     motivo: 'Documento histórico reconstruido; comprobantes originales en evidencia; no factura fiscal verificada'
    }, 'id_resolucion');
    for (const p of g.partes) {
     await guardar('costo_resolucion_legado', p.origen, {
      id_resolucion: rid, origen: p.origen, fecha: p.e.fecha, monto: p.monto,
      id_vehiculo: mapas.vehiculo.get(p.e.placa) || null, id_proveedor: proveedor,
      numero_comprobante: p.e.comprobante, descripcion: p.e.observacion,
      observacion: 'Comprobante original ' + p.origen, estado: 'REGISTRADO'
     }, 'id_legado');
     await fuente(p.origen, p.monto, 'costo_resolucion', rid);
    }
   }
   // Registrar una sola salida por comprobante, solo por la porción conciliada.
   for (const p of pagos) {
    const origen = 'GASTO MECHITA!' + p.e.fila;
    await guardar('pago_proveedor', origen, {
     id_factura_proveedor: factura, fecha_pago: p.e.fecha, monto: dinero(p.centavos),
     forma_pago: 'NO_DOCUMENTADA', numero_comprobante: p.e.comprobante,
     observacion: 'Desembolso histórico conciliado ' + origen + '; importe fuente ' + p.e.monto
    });
   }
  }
 }
}
module.exports = { distribuir, agruparDocumentos, importarCostos };
