const {Client}=require('pg');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const config=require('../src/config/env');
async function main(){
 const datos=process.argv[2];if(!datos)throw new Error('Indique el paquete JSON de ensayo');
 const base=`capecomsil_ensayo_enero_costos_${process.pid}_${Date.now()}`;
 const carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'capecomsil-costos-'));
 const copia=path.join(carpeta,'importacion.json');fs.copyFileSync(path.resolve(datos),copia);
 const admin=new Client({host:config.database.host,port:config.database.port,user:config.database.user,password:config.database.password,database:config.database.name});
 await admin.connect();
 try{
  for(let intento=0;intento<2;intento++){
   const resultado=spawnSync(process.execPath,[path.join(__dirname,'importar-enero.js'),'--base',base,'--datos',copia,'--crear'],{encoding:'utf8',maxBuffer:10*1024*1024});
   if(resultado.status!==0)throw new Error(resultado.stderr||resultado.stdout||'Importador falló');
  }
  const informe=JSON.parse(fs.readFileSync(path.join(carpeta,'RESULTADO_IMPORTACION.json')));
  console.log(JSON.stringify({repeticion_sin_inserciones:informe.repeticion_sin_inserciones,total:informe.gastos,incidencias:informe.incidencias_costos.length,
   importe_pendiente:informe.incidencias_costos.reduce((s,x)=>s+Math.round(Number(x.monto)*100),0)/100,promovible:informe.promovible,informe:path.join(carpeta,'RESULTADO_IMPORTACION.json')},null,2));
 }finally{
  if(!/^capecomsil_ensayo_enero_costos_\d+_\d+$/.test(base))throw new Error('Nombre temporal inválido');
  await admin.query(`DROP DATABASE IF EXISTS "${base}" WITH (FORCE)`);await admin.end();
  console.log('Base de ensayo de importación eliminada; informe conservado en carpeta temporal.');
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
