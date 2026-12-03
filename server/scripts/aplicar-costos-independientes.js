const fs=require('node:fs'),path=require('node:path');
const pool=require('../src/config/database');
async function main(){
 const client=await pool.connect();
 try {
  const aplicado=(await client.query("SELECT to_regclass('migracion_056_gasto') tabla")).rows[0].tabla;
  if(aplicado){
   const obsoletas=await client.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND ((table_name='gasto' AND column_name IN ('origen','id_viaje','id_viatico_chofer','id_mantenimiento','id_pago_proveedor')) OR (table_name IN ('costo_resolucion','abastecimiento_combustible') AND column_name='id_gasto'))");
   if(obsoletas.rowCount)throw new Error('056 incompleta: revisar antes de continuar');
   console.log('056 aplicada; estructura sin referencias obsoletas.');return;
  }
  console.log((await client.query('SELECT origen,estado,count(*) cantidad,sum(monto)::text importe FROM gasto GROUP BY origen,estado ORDER BY origen,estado')).rows);
  if(!process.argv.includes('--aplicar')){console.log('Solo lectura. --aplicar requiere respaldo restaurable y escritores detenidos.');return;}
  await client.query('BEGIN');
  await client.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/056_costos_independientes.sql'),'utf8'));
  await client.query('SET CONSTRAINTS ALL IMMEDIATE');
  console.log((await client.query('SELECT destino,count(*) cantidad FROM migracion_056_gasto GROUP BY destino ORDER BY destino')).rows);
  await client.query('COMMIT');console.log('056 aplicada y datos originales conservados en archivo de migración.');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
