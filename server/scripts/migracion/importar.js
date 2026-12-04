const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const { leer } = require('./comun/paquete');
const { ejecutar } = require('./comun/motor');

async function main(args = process.argv.slice(2)) {
    if (args.includes('--help')) {
        console.log('Uso: node scripts/migracion/importar.js --base capecomsil_ensayo_* --paquete manifiesto.json [--simular]\nAñade un mes a un ensayo existente con esquema actualizado. No crea ni reemplaza bases. --simular revierte filas, pero las secuencias pueden avanzar.');
        return;
    }
    const opciones = new Map();
    for (let i = 0; i < args.length; i++) {
        if (!['--base', '--paquete', '--simular'].includes(args[i]) || opciones.has(args[i])) throw new Error('Argumento desconocido o duplicado');
        const key = args[i];
        if (key === '--simular') opciones.set(key, true);
        else {
            if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Falta valor de ${key}`);
            opciones.set(key, args[++i]);
        }
    }
    const database = opciones.get('--base');
    if (!/^capecomsil_ensayo_[a-z0-9_]+$/.test(database || '') || database === process.env.DB_NAME) throw new Error('Indique una base de ensayo separada; la base de la aplicación está bloqueada');
    if (!opciones.get('--paquete')) throw new Error('Falta --paquete');
    const { paquete, hash, ruta } = leer(opciones.get('--paquete'));
    const c = new Client({ host: process.env.DB_HOST, port: process.env.DB_PORT || 5432, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database });
    await c.connect();
    try {
        const informe = await ejecutar(c, paquete, hash, { simular: opciones.has('--simular') });
        informe.base = database;
        const carpeta = path.join(path.dirname(ruta), 'informes');
        fs.mkdirSync(carpeta, { recursive: true });
        const archivo = path.join(carpeta, `${database}-${hash.slice(0, 12)}-${Date.now()}.json`);
        fs.writeFileSync(archivo, JSON.stringify(informe, null, 2));
        console.log(JSON.stringify({ periodo: paquete.periodo, base: database, simulacion: informe.simulacion, repeticion_sin_inserciones: informe.repeticion_sin_inserciones, informe: archivo }, null, 2));
    } finally { await c.end(); }
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { main };
