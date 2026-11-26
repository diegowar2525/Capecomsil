const fs=require('node:fs'),path=require('node:path');
const pool=require('../src/config/database');
async function main(){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(72631,1)');
  if(!(await client.query("SELECT to_regclass('combustible_control') tabla")).rows[0].tabla)
   await client.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/048_control_combustible.sql'),'utf8'));
  if(!(await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='vehiculo' AND column_name='capacidad_combustible'")).rowCount)
   await client.query(fs.readFileSync(path.join(__dirname,'../../database/migrations/050_capacidades_vehiculo.sql'),'utf8'));
  // Solo por solicitud explícita: inicializar vehículos de prueba, sin alterar los ya configurados.
  if(process.argv.includes('--datos-prueba')){
   await client.query('UPDATE vehiculo SET capacidad_combustible=100 WHERE capacidad_combustible IS NULL');
   const nuevos=await client.query(`INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial)
    SELECT id_vehiculo,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,100 FROM vehiculo
    ON CONFLICT(id_vehiculo) DO NOTHING RETURNING id_vehiculo`);
   for(const row of nuevos.rows){
    await client.query(`INSERT INTO combustible_ajuste(id_vehiculo,saldo_anterior,nivel_real,motivo)
     SELECT $1,sum(galones),100,'Inicialización de prueba: tanque lleno' FROM combustible_movimiento
     WHERE id_vehiculo=$1 AND fecha<=(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date`,[row.id_vehiculo]);
   }
   console.log(`${nuevos.rowCount} vehículos inicializados con 100 galones de prueba.`);
  }
  await client.query('COMMIT');console.log('Control de combustible listo. No se generaron gastos ni facturas.');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();await pool.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
