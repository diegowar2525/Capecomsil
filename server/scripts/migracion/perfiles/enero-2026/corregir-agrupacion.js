// Corrección acotada del ensayo reconstruido; no modifica esquemas ni producción.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env'), quiet: true });
const costos = require('../../../../src/models/costo_viaje.model');
const { prepararGrupos, huellaLote, sha } = require('./agrupacion-confirmada');
const args = process.argv.slice(2);
const opt = k => args[args.indexOf(k) + 1];
const marca = 'enero-2026-separaciones-confirmadas-v1';
const cambios = [[4, 5, 6, 7], [25, 26, 27, 28]];
async function main() {
    assert(args.includes('--base') && args.includes('--datos') && args.includes('--informe'));
    const base = opt('--base');
    assert.equal(base, 'capecomsil_ensayo_enero_reconstruido');
    assert(base !== process.env.DB_NAME || args.includes('--ensayo-configurado'), 'El ensayo está configurado en la aplicación; requiere --ensayo-configurado');
    const fichero = path.resolve(opt('--datos'));
    const informePath = path.resolve(opt('--informe'));
    assert(!fs.existsSync(informePath), 'Conservar los informes anteriores');
    const raw = fs.readFileSync(fichero);
    const decisiones = JSON.parse(fs.readFileSync(path.join(path.dirname(fichero), 'DECISIONES_AGRUPACION.json')));
    const antesGrupos = prepararGrupos(raw);
    const grupos = prepararGrupos(raw, decisiones);
    assert.equal(grupos.length, 144);
    const distintos = antesGrupos.filter(g => !grupos.some(n => n.filas.map(f => f.fila).join(',') === g.filas.map(f => f.fila).join(',')));
    assert.deepEqual(distintos.map(g => g.filas.map(f => Number(f.fila))), cambios);
    for (const filas of cambios) assert.deepEqual(decisiones.decisiones.find(d => d.filas.join(',') === filas.join(',')).viajes_confirmados, [filas.slice(0,2), filas.slice(2)]);
    const hashAnterior = huellaLote(raw, antesGrupos), hashNuevo = huellaLote(raw, grupos);
    const c = new Client({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: base });
    await c.connect();
    const q = async (sql, params = []) => (await c.query(sql, params)).rows;
    const snapshot = async () => {
        const s = {};
        for (const { tablename } of await q("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")) {
            assert(/^[a-z0-9_]+$/.test(tablename));
            s[tablename] = (await q(`SELECT to_jsonb(t) dato FROM "${tablename}" t ORDER BY to_jsonb(t)::text`)).map(r => r.dato);
        }
        return s;
    };
    const fingerprint = s => Object.fromEntries(Object.entries(s).filter(([t]) => t !== 'importacion_decision').map(([t, rows]) => [t, sha(JSON.stringify(rows))]));
    const totales = async () => ({
        viajes: await q('SELECT estado,count(*)::int cantidad FROM viaje GROUP BY estado ORDER BY estado'),
        entregas: await q('SELECT count(*)::int cantidad,sum(galones)::text galones,sum(valor_transporte)::text transporte FROM detalle_viaje'),
        costos: await q('SELECT tipo_costo,sum(valor)::text total FROM costo_viaje GROUP BY tipo_costo ORDER BY tipo_costo'),
        desembolsos: await q('SELECT sum(monto)::text total FROM importacion_costo_fuente'),
        incidencias: await q('SELECT count(*)::int cantidad FROM importacion_costo_incidencia')
    });
    try {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
        await c.query('SELECT pg_advisory_xact_lock(72631,1)');
        await c.query('LOCK TABLE viaje,detalle_viaje,tramo_viaje,costo_viaje,importacion_origen,importacion_lote,importacion_decision IN SHARE ROW EXCLUSIVE MODE');
        const previos = await q("SELECT datos FROM importacion_decision WHERE datos->>'correccion'=$1", [marca]);
        if (previos.length) {
            assert.equal(previos.length,1);
            assert.equal(previos[0].datos.hash_nuevo, hashNuevo);
            assert.deepEqual(fingerprint(await snapshot()), previos[0].datos.huellas_posteriores, 'La base cambió después de la corrección');
            await c.query('ROLLBACK');
            fs.writeFileSync(informePath, JSON.stringify({ base, modo:'VERIFICADO_SIN_CAMBIOS', repeticion_sin_inserciones:true, ...previos[0].datos.resultado },null,2), {flag:'wx'});
            console.log('Corrección ya aplicada; reejecución sin inserciones y huellas verificadas.');
            return;
        }
        const lotes = await q('SELECT * FROM importacion_lote');
        assert.equal(lotes.length,1); assert.equal(lotes[0].hash,hashAnterior); assert.equal(lotes[0].completado,true);
        assert.equal((await q('SELECT count(*)::int n FROM viaje'))[0].n,142);
        const anterior = await snapshot();
        const totalesAntes = await totales();
        const plan = { base, hashAnterior, hashNuevo, huellas: fingerprint(anterior), cambios };
        const huella = sha(JSON.stringify(plan));
        if (args.includes('--aplicar')) assert.equal(opt('--aprobar'),huella,'El plan cambió; simular nuevamente');
        const resultado = { huella, antes:totalesAntes, separaciones:[] };
        const viajesAfectados = new Set(), costosDiarios = new Set(), tramosAfectados = new Set(), detallesMovidos = new Set();
        for (const filas of cambios) {
            const origen = await q("SELECT * FROM importacion_origen WHERE tabla='viaje' AND clave=ANY($1::text[]) ORDER BY clave", [filas.map(n => 'viaje:'+n)]);
            assert.equal(origen.length,4); assert.equal(new Set(origen.map(o => o.id_destino)).size,1);
            const vid = origen[0].id_destino; viajesAfectados.add(vid);
            const [v] = await q('SELECT *,fecha_inicio::text fecha,instante_configuracion::text instante FROM viaje WHERE id_viaje=$1',[vid]);
            assert.equal(v.estado,'REGISTRADO');
            assert.equal((await q('SELECT count(*)::int n FROM costo_resolucion WHERE id_viaje=$1',[vid]))[0].n,0,'Peaje resuelto requiere revisión');
            const tramos = await q('SELECT * FROM tramo_viaje WHERE id_viaje=$1 ORDER BY orden',[vid]);
            assert.equal(tramos.length,3);
            tramos.forEach(t => tramosAfectados.add(t.id_tramo_viaje));
            const detalles = await q("SELECT o.clave,d.* FROM importacion_origen o JOIN detalle_viaje d ON d.id_detalle_viaje=o.id_destino WHERE o.tabla='detalle_viaje' AND d.id_viaje=$1 ORDER BY d.id_detalle_viaje",[vid]);
            assert.deepEqual(detalles.map(d => Number(d.clave.split(':')[1])),filas);
            const cfgCosto = (await q("SELECT * FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'",[vid]))[0];
            assert(cfgCosto);
            const cfg = {id_configuracion_combustible:cfgCosto.id_configuracion_combustible,consumo_galones_km:cfgCosto.consumo_galones_km_aplicado,precio_por_galon:cfgCosto.precio_por_galon_aplicado};
            const ruta = async (gasolinera, vuelta) => {
                const rows = await q(`SELECT t.id_trayecto,p.id_configuracion_peaje_trayecto,p.importe FROM trayecto t JOIN configuracion_peaje_trayecto p USING(id_trayecto)
                    WHERE ${vuelta ? 't.id_gasolinera_origen=$1 AND t.id_terminal_destino=$2' : 't.id_gasolinera_destino=$1 AND t.id_terminal_origen=$2'}
                    AND tsrange(p.vigente_desde,p.vigente_hasta,'[)') @> $3::timestamp`,[gasolinera,detalles[0].id_terminal,v.instante]);
                assert.equal(rows.length,1); assert.equal(Number(rows[0].importe),0); return rows[0];
            };
            const retorno = await ruta(detalles[0].id_gasolinera,true);
            const salida = await ruta(detalles[2].id_gasolinera,false);
            const [nuevo] = await q(`INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio,estado,instante_configuracion,conservar_costos)
                VALUES($1,$2,$3,'REGISTRADO',$4,$5) RETURNING id_viaje`,[v.id_vehiculo,v.id_chofer,v.fecha,v.instante,v.conservar_costos]);
            await c.query('UPDATE viaje SET version=version+1 WHERE id_viaje=$1',[vid]);
            const idsMover = detalles.slice(2).map(d => d.id_detalle_viaje); idsMover.forEach(id => detallesMovidos.add(id));
            await c.query('UPDATE detalle_viaje SET id_viaje=$1 WHERE id_detalle_viaje=ANY($2::int[])',[nuevo.id_viaje,idsMover]);
            await c.query('UPDATE importacion_origen SET id_destino=$1 WHERE clave=ANY($2::text[])',[nuevo.id_viaje,filas.slice(2).map(n => 'viaje:'+n)]);
            await c.query('UPDATE tramo_viaje SET id_trayecto=$1,id_configuracion_peaje_trayecto=$2,peaje_aplicado=$3 WHERE id_tramo_viaje=$4',[retorno.id_trayecto,retorno.id_configuracion_peaje_trayecto,retorno.importe,tramos[1].id_tramo_viaje]);
            await c.query('UPDATE tramo_viaje SET id_viaje=$1,orden=2 WHERE id_tramo_viaje=$2',[nuevo.id_viaje,tramos[2].id_tramo_viaje]);
            await c.query('UPDATE importacion_origen SET clave=$1 WHERE tabla=$2 AND id_destino=$3',['tramo_viaje:'+filas[2]+'|2','tramo_viaje',tramos[2].id_tramo_viaje]);
            const [tramo] = await q('INSERT INTO tramo_viaje(id_viaje,id_trayecto,id_configuracion_peaje_trayecto,peaje_aplicado,orden) VALUES($1,$2,$3,$4,1) RETURNING id_tramo_viaje',[nuevo.id_viaje,salida.id_trayecto,salida.id_configuracion_peaje_trayecto,salida.importe]);
            await c.query('INSERT INTO importacion_origen VALUES($1,$2,$3)',['tramo_viaje:'+filas[2]+'|1','tramo_viaje',tramo.id_tramo_viaje]);
            await c.query(`UPDATE costo_viaje SET kilometros_aplicados=x.km,galones_estimados=round(x.km*consumo_galones_km_aplicado,6),valor=round(round(x.km*consumo_galones_km_aplicado,6)*precio_por_galon_aplicado,2)
                FROM (SELECT sum(kilometros) km FROM tramo_viaje WHERE id_viaje=$1) x WHERE id_costo=$2`,[vid,cfgCosto.id_costo]);
            await costos.createCombustible(c,nuevo.id_viaje,cfg);
            await costos.createPeaje(c,nuevo.id_viaje);
            const diariosAntes = await q("SELECT cv.id_costo FROM costo_viaje cv JOIN viaje v USING(id_viaje) WHERE v.id_chofer=$1 AND v.fecha_inicio=$2 AND cv.tipo_costo IN ('CHOFER','VIATICO')",[v.id_chofer,v.fecha]);
            diariosAntes.forEach(x => costosDiarios.add(x.id_costo));
            const [diario] = await q('SELECT * FROM viatico_chofer WHERE id_chofer=$1 AND fecha=$2',[v.id_chofer,v.fecha]);
            const [{n}] = await q("SELECT count(*)::int n FROM viaje WHERE id_chofer=$1 AND fecha_inicio=$2 AND (estado='REGISTRADO' OR conservar_costos)",[v.id_chofer,v.fecha]);
            await costos.asignarViaticoDiario(c,v.id_chofer,v.fecha,diario,n);
            await c.query('SELECT recalcular_remuneracion($1,$2)',[v.id_chofer,v.fecha]);
            for (const [tipo,prefijo] of [['COMBUSTIBLE','combustible'],['PEAJE','peaje'],['VIATICO','viatico']]) {
                const [cv] = await q('SELECT id_costo FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo=$2',[nuevo.id_viaje,tipo]);
                await c.query('INSERT INTO importacion_origen VALUES($1,$2,$3)',['costo_viaje:'+prefijo+':'+filas[2],'costo_viaje',cv.id_costo]);
            }
            resultado.separaciones.push({filas,viaje_anterior:vid,viaje_nuevo:nuevo.id_viaje,recorridos:await q('SELECT id_viaje,sum(kilometros)::text km FROM tramo_viaje WHERE id_viaje=ANY($1::int[]) GROUP BY id_viaje ORDER BY id_viaje',[[vid,nuevo.id_viaje]])});
        }
        await c.query('UPDATE importacion_lote SET hash=$1 WHERE hash=$2',[hashNuevo,hashAnterior]);
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
        const posterior = await snapshot();
        const permitidas = new Set(['viaje','tramo_viaje','detalle_viaje','costo_viaje','importacion_origen','importacion_lote']);
        for (const tabla of Object.keys(anterior)) if (!permitidas.has(tabla)) assert.deepEqual(posterior[tabla],anterior[tabla],'Cambió tabla protegida: '+tabla);
        const verificarFilas = (tabla, pk, campos) => {
            const porId = new Map(posterior[tabla].map(r => [r[pk],r]));
            for (const fila of anterior[tabla]) {
                const nueva = porId.get(fila[pk]); assert(nueva,'Fila eliminada: '+tabla);
                const omitir = campos(fila);
                const limpiar = r => Object.fromEntries(Object.entries(r).filter(([k]) => !omitir.includes(k)));
                assert.deepEqual(limpiar(nueva),limpiar(fila),'Cambio no previsto: '+tabla+':'+fila[pk]);
            }
        };
        verificarFilas('detalle_viaje','id_detalle_viaje',f => detallesMovidos.has(f.id_detalle_viaje) ? ['id_viaje'] : []);
        verificarFilas('viaje','id_viaje',f => viajesAfectados.has(f.id_viaje) ? ['version'] : []);
        verificarFilas('tramo_viaje','id_tramo_viaje',f => tramosAfectados.has(f.id_tramo_viaje) ? ['id_viaje','id_trayecto','id_configuracion_peaje_trayecto','peaje_aplicado','orden','kilometros'] : []);
        verificarFilas('costo_viaje','id_costo',f => costosDiarios.has(f.id_costo) ? ['valor'] : viajesAfectados.has(f.id_viaje) && f.tipo_costo==='COMBUSTIBLE' ? ['valor','kilometros_aplicados','galones_estimados'] : []);
        assert.equal(posterior.detalle_viaje.length,327);
        assert.equal(posterior.viaje.length,144);
        assert.equal(posterior.viaje.filter(v => v.estado==='ANULADO').length,9);
        for (const g of grupos) {
            const referencias = posterior.importacion_origen.filter(o => o.tabla==='viaje' && g.filas.some(f => o.clave==='viaje:'+f.fila));
            assert.equal(referencias.length,g.filas.length); assert.equal(new Set(referencias.map(o => o.id_destino)).size,1);
            const id = referencias[0].id_destino;
            assert.equal(posterior.detalle_viaje.filter(d => d.id_viaje===id).length,g.filas.length);
        }
        resultado.despues = await totales();
        assert.deepEqual(resultado.despues.entregas,totalesAntes.entregas);
        assert.deepEqual(resultado.despues.desembolsos,totalesAntes.desembolsos);
        assert.equal(resultado.despues.incidencias[0].cantidad,0);
        for (const tipo of ['VIATICO','CHOFER','PEAJE']) assert.deepEqual(resultado.despues.costos.find(c => c.tipo_costo===tipo),totalesAntes.costos.find(c => c.tipo_costo===tipo));
        const evidencia = { correccion:marca, hash_anterior:hashAnterior, hash_nuevo:hashNuevo, decisiones, resultado,
            anterior:Object.fromEntries([...permitidas].map(t => [t,anterior[t]])), huellas_posteriores:fingerprint(posterior) };
        await c.query('INSERT INTO importacion_decision(datos) VALUES($1)',[JSON.stringify(evidencia)]);
        await c.query(args.includes('--aplicar') ? 'COMMIT' : 'ROLLBACK');
        fs.writeFileSync(informePath,JSON.stringify({base,modo:args.includes('--aplicar')?'APLICADO':'SIMULACION_REVERTIDA',...resultado},null,2),{flag:'wx'});
        console.log(JSON.stringify(resultado,null,2));
    } catch(e) { await c.query('ROLLBACK'); throw e; } finally { await c.end(); }
}
main().catch(e => { console.error(e.message, e.constraint || '', e.detail || ''); process.exitCode=1; });
