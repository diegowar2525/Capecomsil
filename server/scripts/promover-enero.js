// Reemplazo explícito autorizado de la base ficticia. No genera respaldo.
// Primero clona y comprueba el ensayo; solo entonces elimina el destino.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {Client} = require('pg');
require('dotenv').config({path:path.join(__dirname,'../.env'),quiet:true});
const argumentos=process.argv.slice(2);
if(argumentos.includes('--help')) {
    console.log('Uso manual, después de importar dos veces el paquete final:\n  node scripts/promover-enero.js                      # Solo comprobar\n  node scripts/promover-enero.js --aplicar-reemplazo-autorizado\nEl reemplazo elimina capecomsildb. No crea respaldo ni conserva sus usuarios. Hacer respaldo y detener la aplicación antes de aplicarlo.');
    process.exit(0);
}
assert(argumentos.every(a=>a==='--aplicar-reemplazo-autorizado'),'Opción desconocida; consulte --help');
const origen='capecomsil_ensayo_enero_20261202_anulados_costos';
const destino='capecomsildb';
const temporal='capecomsil_carga_enero_20261202_anulados_costos';
const carpeta=path.resolve(__dirname,'../../.local-migracion/enero-2026-anulados-costos');
const config={host:process.env.DB_HOST,port:process.env.DB_PORT||5432,user:process.env.DB_USER,password:process.env.DB_PASSWORD};
const quote = nombre => '"'+nombre.replaceAll('"','""')+'"';
assert.equal(process.env.DB_NAME,destino,'DB_NAME debe ser capecomsildb');
assert(['localhost','127.0.0.1','::1'].includes(config.host),'Solo se permite el servidor local revisado');
const paquete=fs.readFileSync(path.join(carpeta,'importacion.json'));
const datos=JSON.parse(paquete);
assert.equal(datos.version_importacion,2);
assert.equal(datos.arquitectura_anulacion_costos,57,'El ensayo anterior no conserva costos de anulados');
assert.ok(datos.decisiones_aplicadas?.length,'Faltan las decisiones históricas aprobadas');
for(const fila of ['72','73','114','115','136','137']) {
    assert.equal(datos.viajes.find(v=>v.fila===fila)?.placa,'PCO0466','Falta sustitución de vehículo en TRANS '+fila);
}
for(const [fila,importe] of [['4',54],['12',24],['56',120]]) {
    const exclusiones=datos.exclusiones_confirmadas.filter(e=>e.origen==='GASTO MECHITA!'+fila);
    assert.equal(exclusiones.length,1);
    assert.equal(Number(exclusiones[0].importe),importe);
    assert.ok(!datos.gastos.some(e=>e.fila===fila),'Comprobante excluido aún presente');
}
const hash=crypto.createHash('sha256').update(paquete).digest('hex');
const esperado=JSON.parse(fs.readFileSync(path.join(carpeta,'RESULTADO_IMPORTACION.json')));
assert.equal(esperado.arquitectura_anulacion_costos,57);
assert.equal(esperado.combustible_pendiente_estimacion.length,9,'Santa Martha debe conservar combustible pendiente, sin kilómetros inventados');
assert.equal(esperado.arquitectura_costos,56,'Requiere ensayo con costos especializados');
assert.equal(esperado.promovible,true,'Resolver incidencias de costos antes de promover');
assert.equal(esperado.incidencias_costos.length,0);
assert.equal(esperado.base,origen,'El informe debe corresponder al ensayo persistente final. Ejecutar importar-enero.js dos veces con --base '+origen+'; el informe de un ensayo temporal eliminado no permite promover.');
assert.equal(esperado.entrega_cadme_bloqueada,true);
assert.equal(esperado.descuento_arevalo_aplicado,false);
assert.equal(esperado.repeticion_sin_inserciones,true);
async function revisar(base) {
    const c=new Client({...config,database:base}); await c.connect();
    try {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const lote=(await c.query('SELECT * FROM importacion_lote')).rows;
        assert.equal(lote.length,1); assert.equal(lote[0].hash,hash); assert.equal(lote[0].completado,true);
        for(const t of esperado.conteos_reales) {
            assert.equal(Number((await c.query(`SELECT count(*) n FROM ${quote(t.tabla)}`)).rows[0].n),t.cantidad,t.tabla);
        }
        assert.equal(Number((await c.query('SELECT count(*) n FROM usuario')).rows[0].n),0);
        assert.equal(Number((await c.query('SELECT count(*) n FROM importacion_descuento_chofer')).rows[0].n),0);
        const resumen=(await c.query(`SELECT
            (SELECT count(*) FROM viaje WHERE estado='REGISTRADO')::int viajes,
            (SELECT count(*) FROM viaje WHERE estado='ANULADO')::int anulados,
            (SELECT sum(d.galones) FROM detalle_viaje d JOIN viaje v USING(id_viaje) WHERE v.estado='REGISTRADO') galones,
            (SELECT sum(d.valor_transporte) FROM detalle_viaje d JOIN viaje v USING(id_viaje) WHERE v.estado='REGISTRADO') transporte,
            (SELECT sum(monto) FROM importacion_costo_fuente) gastos,
            (SELECT sum(total) FROM remuneracion_chofer) remuneraciones,
            (SELECT sum(monto) FROM pago) cobros,
            (SELECT sum(monto) FROM pago_proveedor) pagos_proveedores`)).rows[0];
        assert.equal(Number((await c.query('SELECT count(*) n FROM importacion_costo_incidencia')).rows[0].n),0);
        assert.equal(Number(resumen.pagos_proveedores),Number(esperado.pagos_proveedores[0].total));
        assert.equal(resumen.viajes,318); assert.equal(resumen.anulados,9);
        assert.equal(Number((await c.query(`SELECT count(*) n FROM viaje v WHERE v.estado='ANULADO'
            AND v.conservar_costos AND v.kilometraje_efectivo IS NULL
            AND NOT EXISTS(SELECT 1 FROM costo_viaje c WHERE c.id_viaje=v.id_viaje AND c.tipo_costo='COMBUSTIBLE')`)).rows[0].n),9);
        for(const [k,v] of Object.entries({galones:1085000,transporte:25592,gastos:7085.71,remuneraciones:6039.25,cobros:15335.5})) assert.equal(Number(resumen[k]),v,k);
        const correcciones=(await c.query(`SELECT split_part(o.clave,':',2) fila,ve.placa FROM importacion_origen o
            JOIN viaje v ON v.id_viaje=o.id_destino JOIN vehiculo ve USING(id_vehiculo)
            WHERE o.tabla='viaje' AND o.clave=ANY($1::text[]) ORDER BY o.clave`,
            [['72','73','114','115','136','137'].map(f=>'viaje:'+f)])).rows;
        assert.equal(correcciones.length,6);
        assert.ok(correcciones.every(v=>v.placa==='PCO0466'),'Sustitución de vehículo ausente en la base');
        const exclusiones=(await c.query("SELECT datos FROM importacion_exclusion WHERE datos->>'origen' IN ('GASTO MECHITA!4','GASTO MECHITA!12','GASTO MECHITA!56')")).rows;
        assert.equal(exclusiones.length,3);
        assert.equal(exclusiones.reduce((s,e)=>s+Number(e.datos.importe),0),198);
        const tablas=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;
        const huellas=[];
        for(const {tablename} of tablas) {
            const r=(await c.query(`SELECT count(*)::int cantidad,md5(COALESCE(string_agg(fila,E'\\n' ORDER BY fila),'')) huella FROM (SELECT row_to_json(t)::text fila FROM public.${quote(tablename)} t) x`)).rows[0];
            huellas.push({tabla:tablename,...r});
        }
        const secuencias=(await c.query("SELECT sequencename,last_value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename")).rows;
        await c.query('COMMIT');
        return {resumen,huellas,secuencias};
    } finally {await c.end();}
}
async function main() {
    const a=new Client({...config,database:'postgres'}); await a.connect();
    let destinoBloqueado=false,eliminado=false;
    try {
        const info=(await a.query(`SELECT datname,pg_get_userbyid(datdba) propietario,datallowconn FROM pg_database WHERE datname=ANY($1::text[])`,[[origen,destino,temporal]])).rows;
        const anterior=info.find(x=>x.datname===destino);
        assert(anterior,'La base destino debe existir antes del reemplazo');
        assert(info.find(x=>x.datname===origen));
        assert(!info.find(x=>x.datname===temporal),'Ya existe la base temporal; revisar antes de continuar');
        const fuente=await revisar(origen);
        const preflight={origen,destino,temporal,sin_respaldo:true,usuarios_resultantes:0,advertencia:'El reemplazo elimina la base destino y sus usuarios; requiere respaldo previo y aplicación detenida.',fuente:fuente.resumen};
        if(!process.argv.includes('--aplicar-reemplazo-autorizado')) {console.log(JSON.stringify(preflight,null,2)); return;}
        // Evita sesiones nuevas durante la copia física. Restaurar siempre el acceso al ensayo.
        await a.query(`ALTER DATABASE ${quote(origen)} ALLOW_CONNECTIONS false`);
        try {
            await a.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',[origen]);
            await a.query(`CREATE DATABASE ${quote(temporal)} WITH TEMPLATE ${quote(origen)} OWNER ${quote(anterior.propietario)}`);
        } finally {await a.query(`ALTER DATABASE ${quote(origen)} ALLOW_CONNECTIONS true`);}
        await a.query(`ALTER DATABASE ${quote(temporal)} ALLOW_CONNECTIONS true`);
        assert.deepEqual(await revisar(temporal),fuente,'La copia no coincide con el ensayo');
        // No se borra el destino hasta que una copia independiente ha pasado la conciliación.
        await a.query(`ALTER DATABASE ${quote(destino)} ALLOW_CONNECTIONS false`); destinoBloqueado=true;
        await a.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',[destino]);
        await a.query(`DROP DATABASE ${quote(destino)}`); eliminado=true;
        await a.query(`ALTER DATABASE ${quote(temporal)} RENAME TO ${quote(destino)}`);
        destinoBloqueado=false;
        const final=await revisar(destino);
        assert.deepEqual(final,fuente,'La base definitiva no coincide con el ensayo');
        const resultado={...preflight,completado:true,fecha:new Date().toISOString(),tablas_verificadas:final.huellas.length,usuarios:0,...final};
        fs.writeFileSync(path.join(carpeta,'RESULTADO_REEMPLAZO.json'),JSON.stringify(resultado,null,2));
        console.log(JSON.stringify({destino,completado:true,sin_respaldo:true,usuarios:0,tablas_verificadas:final.huellas.length,resumen:final.resumen},null,2));
    } catch(e) {
        if(destinoBloqueado && !eliminado) await a.query(`ALTER DATABASE ${quote(destino)} ALLOW_CONNECTIONS true`);
        throw e;
    } finally {await a.end();}
}
main().catch(e=>{console.error(e.message||e.code||'Error al reemplazar base'); process.exitCode=1;});
