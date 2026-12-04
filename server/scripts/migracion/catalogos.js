const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const { tablas } = require('./comun/referencias');

async function main() {
    const [base, salida] = process.argv.slice(2);
    const database = base === '--configurada' ? process.env.DB_NAME : base;
    if (!database || database === '--help') {
        console.log('Uso: node scripts/migracion/catalogos.js BASE|--configurada ARCHIVO.json\nExporta candidatos para revisión en una transacción de solo lectura. No confirma identidades automáticamente ni sobrescribe archivos.');
        return;
    }
    if (!salida) throw new Error('Falta el archivo de salida');
    const c = new Client({ host: process.env.DB_HOST, port: process.env.DB_PORT || 5432, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database });
    await c.connect();
    try {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const referencias = [];
        for (const tabla of ['vehiculo', 'chofer', 'empresa', 'gasolinera', 'terminal', 'producto_transportado', 'proveedor', 'trayecto']) {
            const rows = (await c.query(`SELECT to_jsonb(t) datos FROM ${tabla} t ORDER BY id_${tabla}`)).rows;
            for (const { datos } of rows) referencias.push({ clave: `${tabla}:${datos['id_' + tabla]}`, tabla, id: datos['id_' + tabla], confirmado_por: null,
                identidad: Object.fromEntries(tablas[tabla].map(k => [k, datos[k]])) });
        }
        await c.query('COMMIT');
        fs.writeFileSync(path.resolve(salida), JSON.stringify({ base: database, estado: 'PENDIENTE_CONFIRMACION', referencias }, null, 2), { flag: 'wx' });
        console.log(`Catálogos exportados para revisión: ${referencias.length} referencias`);
    } finally { await c.end(); }
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
