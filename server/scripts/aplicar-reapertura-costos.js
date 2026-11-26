const fs=require('node:fs'),path=require('node:path');
const pool=require('../src/config/database');
async function main(){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(72631,1)');
  const applied=await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='costo_resolucion' AND column_name='motivo_reapertura'");
  if(!applied.rowCount)await client.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/049_reapertura_costos.sql'),'utf8'));
  await client.query('COMMIT');console.log('Migración 049 lista. Datos existentes conservados.');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
