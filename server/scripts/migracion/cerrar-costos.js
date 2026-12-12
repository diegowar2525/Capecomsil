const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const { cerrarCostos } = require('./comun/cierre-costos');

async function main(args = process.argv.slice(2)) {
    if (args.includes('--help')) {
        console.log('Uso: node scripts/migracion/cerrar-costos.js BASE_ENSAYO MES_DESDE MES_HASTA [--simular]');
        return;
    }
    const [database, desde, hasta, opcion] = args;
    if (!/^capecomsil_ensayo_[a-z0-9_]+$/.test(database || ''))
        throw new Error('Indique explícitamente una base capecomsil_ensayo_*');
    if (args.length < 3 || args.length > 4 || (opcion && opcion !== '--simular'))
        throw new Error('Indique la base, el mes inicial y el mes final. Use YYYY-MM para cada mes.');
    const c = new Client({
        host: process.env.DB_HOST, port: process.env.DB_PORT || 5432, user: process.env.DB_USER,
        password: process.env.DB_PASSWORD, database
    });
    await c.connect();
    try {
        const resultado = await cerrarCostos(c, { desde, hasta, simular: opcion === '--simular' });
        console.log(JSON.stringify({ base: database, ...resultado }, null, 2));
    } finally { await c.end(); }
}

if (require.main === module) main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
