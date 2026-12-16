const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const {Client} = require('pg');
const {ejecutar} = require('./comun/motor');
const {validar, huella} = require('./comun/paquete');
const {tablas} = require('./comun/referencias');
const origen = 'capecomsil_ensayo_enero_abril_mi_revision';
const ensayo = process.argv[2];
assert.match(ensayo ?? '', /^capecomsil_ensayo_enero_[a-z0-9_]{1,30}$/);
assert(![origen, process.env.DB_NAME].includes(ensayo), 'La base de destino debe ser un ensayo independiente');
const raiz = path.resolve(__dirname, '../../../.local-migracion');
const informes = path.join(raiz, 'revisiones', ensayo);
const identidades = JSON.parse(fs.readFileSync(path.join(raiz, '2026/identidades-referencias.json'), 'utf8'));
const connection = {host:process.env.DB_HOST, port:process.env.DB_PORT, user:process.env.DB_USER, password:process.env.DB_PASSWORD};
const destino = new Client({...connection, database:ensayo});
const mapa = new Map();
async function traducir(tabla, id, identidad) {
    const clave = tabla+':'+id;
    if (!identidad && mapa.has(clave)) return mapa.get(clave);
    const campos = tablas[tabla];
    assert(campos, tabla);
    const original = identidad ?? identidades[clave];
    assert(original, clave);
    const buscada = {};
    for (const campo of campos) {
        const valor = original[campo];
        buscada[campo] = valor != null && campo.startsWith('id_')
            ? (await traducir(campo.slice(3).replace(/_(origen|destino)$/,''), valor)).id
            : valor;
    }
    const filtro = campos.map((campo,i)=>campo+' IS NOT DISTINCT FROM $'+(i+1)).join(' AND ');
    let {rows} = await destino.query('SELECT id_'+tabla+' AS id FROM '+tabla+' WHERE '+filtro,Object.values(buscada));
    if (!rows.length && tabla === 'empresa' && buscada.ruc) {
        ({rows} = await destino.query('SELECT id_empresa id,nombre FROM empresa WHERE ruc=$1',[buscada.ruc]));
        if (rows.length === 1) {
            console.log('Equivalencia por RUC: '+buscada.nombre+' / '+rows[0].nombre);
            buscada.nombre=rows[0].nombre;
        }
    }
    if (!rows.length && tabla === 'empresa' && buscada.nombre === 'GRANCENTRAL S.A.S' && !buscada.ruc) {
        buscada.nombre = 'CENTRAL';
        ({rows} = await destino.query('SELECT id_empresa id FROM empresa WHERE nombre=$1 AND ruc IS NULL',[buscada.nombre]));
    }
    assert.equal(rows.length,1,clave+' '+JSON.stringify(buscada));
    const resultado = {id:rows[0].id, identidad:buscada};
    mapa.set(clave, resultado);
    return resultado;
}
async function cerrarVigenciasPrevias(paquete) {
    const configuraciones = {
        modalidad_tarifa_gasolinera: ['id_gasolinera'],
        tarifa: ['id_gasolinera','id_terminal'],
        tarifa_capacidad: ['id_gasolinera','capacidad_transporte']
    };
    for (const {tipo, datos} of paquete.movimientos) {
        const ambito = configuraciones[tipo];
        if (!ambito) continue;
        const valores = ambito.map(campo => datos[campo]?.ref
            ? paquete.referencias.find(r=>r.clave===datos[campo].ref).id : datos[campo]);
        const filtro = ambito.map((campo,i)=>campo+' IS NOT DISTINCT FROM $'+(i+2)).join(' AND ');
        await destino.query('UPDATE '+tipo+' SET vigente_hasta=$1, fecha_fin=$1::timestamp::date - 1 WHERE vigente_desde < $1 AND (vigente_hasta IS NULL OR vigente_hasta > $1) AND '+filtro,
            [datos.vigente_desde,...valores]);
    }
}
async function main(){
    await destino.connect();
    try{
        assert.equal((await destino.query('SELECT current_database() db')).rows[0].db,ensayo);
        for(const [i,mes] of ['mayo','junio','julio','agosto','septiembre','octubre','noviembre'].entries()){
            if (process.argv.length > 3 && !process.argv.slice(3).includes(mes)) continue;
            const dir = path.join(raiz,'2026',i===6?'11-actualizado':String(i+5).padStart(2,'0'));
            console.log(mes+' catálogos');
            const sql = fs.readFileSync(path.join(dir,'catalogos-'+mes+'.sql'),'utf8');
            assert(sql.includes(origen));
            await destino.query(sql.replaceAll(origen,ensayo));
            if (mes === 'mayo') await destino.query("INSERT INTO proveedor(nombre) SELECT 'MOTANSA' WHERE NOT EXISTS (SELECT 1 FROM proveedor WHERE upper(nombre)='MOTANSA')");
            if (mes === 'agosto') await destino.query("INSERT INTO proveedor(nombre) SELECT v FROM unnest($1::text[]) v WHERE NOT EXISTS (SELECT 1 FROM proveedor WHERE nombre=v)", [['CONTRAMSVELCRESPI S.A','GOMEZ TOLEDO LUIS MAURICIO']]);
            if (mes === 'septiembre') await destino.query("INSERT INTO proveedor(nombre) SELECT v FROM unnest($1::text[]) v WHERE NOT EXISTS (SELECT 1 FROM proveedor WHERE nombre=v)", [['TOERNA SAS','M&M TRUCKS']]);
            const paquete = JSON.parse(fs.readFileSync(path.join(dir,'manifiesto-'+mes+'.json'),'utf8'));
            for (const f of paquete.fuentes) assert.equal(huella(fs.readFileSync(path.join(dir,f.archivo))),f.sha256);
            for(const ref of paquete.referencias) Object.assign(ref,await traducir(ref.tabla,ref.id,ref.identidad));
            validar({...paquete,estado:'REVISADO'});
            paquete.estado='REVISADO';
            const hash = huella(JSON.stringify(paquete));
            await cerrarVigenciasPrevias(paquete);
            const sim = await ejecutar(destino,paquete,hash,{simular:true});
            assert(sim.anteriores_conservados);
            const informe = await ejecutar(destino,paquete,hash);
            const repeticion = await ejecutar(destino,paquete,hash);
            assert(repeticion.repeticion_sin_inserciones);
            fs.writeFileSync(path.join(informes,mes+'-reconstruido.json'),JSON.stringify({informe,repeticion},null,2));
            console.log(mes+' aplicado');
        }
    } finally {await destino.end();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
