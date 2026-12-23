const { Pool } = require('pg');
const { spawn } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');
const config = require('../src/config/env');

// Base vacía y desechable en el servidor configurado; nunca ejecuta los tests
// contra DB_NAME de .env. El nombre generado es el único destino de DROP.
async function main() {
    const database = `capecomsil_ensayo_${process.pid}_${Date.now()}`;
    const options = { host: config.database.host, port: config.database.port,
        database: config.database.name, user: config.database.user, password: config.database.password };
    const admin = new Pool(options);
    let creada = false;
    try {
        await admin.query(`CREATE DATABASE "${database}" TEMPLATE template0`);
        creada = true;
        const ensayo = new Pool({ ...options, database });
        try { await ensayo.query('CREATE EXTENSION btree_gist WITH SCHEMA public'); }
        finally { await ensayo.end(); }
        console.log(`Ensayo aislado: ${database}`);
        const files = process.argv.slice(2);
        if (files.some(file => !/^test\/[\w.-]+\.test\.js$/.test(file))) throw new Error('Solo se admiten archivos test/*.test.js');
        const tests = files.length ? files : readdirSync(path.join(__dirname, '../test'))
            .filter(file => file.endsWith('.test.js')).map(file => `test/${file}`);
        process.exitCode = await new Promise((resolve, reject) => {
            const child = spawn(process.execPath, ['--test', '--test-concurrency=1', '--test-force-exit', '--test-timeout=60000', ...tests], {
                cwd: path.join(__dirname, '..'), stdio: 'inherit',
                // El pool da prioridad a DATABASE_URL sobre DB_NAME, incluso si la URL viene de .env.
                env: { ...process.env, DATABASE_URL: '', RENDER: 'false', DB_NAME: database, NODE_ENV: 'test' }
            });
            child.once('error', reject);
            child.once('exit', code => resolve(code ?? 1));
        });
    } finally {
        if (creada) {
            await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
            console.log('Base de ensayo eliminada.');
        }
        await admin.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
