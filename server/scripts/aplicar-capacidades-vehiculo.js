const fs=require('node:fs'),path=require('node:path');
const pool=require('../src/config/database');
async function main(){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(72631,1)');
  const applied=await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='vehiculo' AND column_name='capacidad_combustible'");
  if(!applied.rowCount)await client.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/050_capacidades_vehiculo.sql'),'utf8'));
  await client.query('COMMIT');console.log('Migración 050 lista. Datos existentes conservados.');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
