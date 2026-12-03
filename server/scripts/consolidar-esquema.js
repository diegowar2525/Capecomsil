const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { Client } = require('pg');

require('dotenv').config({
    path: path.join(__dirname, '../.env'),
    quiet: true
});

const root = path.resolve(__dirname, '../..');
const original = path.join(root, 'database/schema.sql');
const salida = path.join(root, 'database/schema.consolidado.sql');
const informe = path.join(root, 'database/schema.consolidado.informe.json');

const config = {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
};

const pgDump = process.env.PG_DUMP_PATH || 'pg_dump';
const sufijo = crypto.randomBytes(6).toString('hex');
const referencia = `capecomsil_schema_ref_${sufijo}`;
const candidato = `capecomsil_schema_check_${sufijo}`;
const creadas = [];

const quote = str => '"' + str.replaceAll('"', '""') + '"';

function portable(sql) {
    const limpio = sql
        .replace(/^\\(?:un)?restrict\s+.*\r?$/gm, '')
        .replace(/^SELECT pg_catalog\.set_config\('search_path', '', false\);\r?$/gm, '')
        .replace(/^SET (?:statement_timeout|lock_timeout|idle_in_transaction_session_timeout|transaction_timeout|client_encoding|standard_conforming_strings|client_min_messages|row_security|default_tablespace|default_table_access_method) = .*;\r?$/gm, '')
        .replace(/^SET check_function_bodies = false;\r?$/gm, 'SET LOCAL check_function_bodies = false;')
        .replace(/^CREATE EXTENSION IF NOT EXISTS (\w+) WITH SCHEMA public;/gm, 'CREATE EXTENSION IF NOT EXISTS $1;')
        .replace(/^(SELECT pg_catalog\.setval\(')public\./gm, '$1');

    return limpio.replace(
        /--[^\n]*|\/\*[\s\S]*?\*\/|\$([A-Za-z_][A-Za-z_0-9]*|)\$[\s\S]*?\$\1\$|'(?:''|[^'])*'|"(?:""|[^"])*"|\bpublic\./g,
        token => token === 'public.' ? '' : token
    );
}

function dump(database) {
    return execFileSync(pgDump, [
        '--host', config.host,
        '--port', String(config.port),
        '--username', config.user,
        '--dbname', database,
        '--no-password',
        '--no-owner',
        '--no-privileges',
        '--inserts'
    ], {
        env: {
            ...process.env,
            PGPASSWORD: config.password || ''
        },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024
    });
}

function normalizar(sql) {
    return sql
        .replace(/\r+\n/g, '\n')
        .replace(/^\\(?:un)?restrict\s+.*$/gm, '')
        .replace(/^-- Dumped (?:from database|by pg_dump) version.*$/gm, '')
        .replace(
            /\(\(ARRAY\[('(?:[^']|'')*'::character varying(?:, '(?:[^']|'')*'::character varying)*)\]\)::text\[\]\)/g,
            (_, elementos) => {
                const valores = elementos.split(', ')
                    .map(valor => `(${valor})::text`);

                return `(ARRAY[${valores.join(', ')}])`;
            }
        )
        .trim();
}

async function ejecutar(database, sql, schema) {
    const client = new Client({ ...config, database });

    await client.connect();

    try {
        await client.query('BEGIN');

        if (schema) {
            await client.query('CREATE SCHEMA ' + quote(schema));
            await client.query(
                'SET LOCAL search_path TO ' + quote(schema) + ', public'
            );
        }

        await client.query(sql);
        await client.query('SET CONSTRAINTS ALL IMMEDIATE');
        await client.query('COMMIT');

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        await client.end();
    }
}

async function main() {
    assert(
        ['localhost', '127.0.0.1', '::1'].includes(config.host),
        'Solo se permite PostgreSQL local'
    );

    assert(
        config.user && process.env.DB_NAME,
        'Configure el archivo .env'
    );

    assert(
        !fs.existsSync(salida) && !fs.existsSync(informe),
        'Ya existe un candidato o informe. Renómbrelos antes de repetir.'
    );

    execFileSync(pgDump, ['--version'], {
        stdio: 'inherit'
    });

    const admin = new Client({
        ...config,
        database: 'postgres'
    });

    await admin.connect();

    try {
        for (const database of [referencia, candidato]) {
            assert.notEqual(database, process.env.DB_NAME);

            await admin.query(
                'CREATE DATABASE ' + quote(database) + ' TEMPLATE template0'
            );

            creadas.push(database);
        }

        console.log('Creando base de referencia...');

        const esquemaOriginal = fs.readFileSync(original, 'utf8');

        await ejecutar(referencia, esquemaOriginal);

        const ref = dump(referencia).replace(/\r+\n/g, '\n');

        const sql =
            '-- CAPECOMSIL - Esquema consolidado candidato.\n' +
            portable(ref);

        console.log('Restaurando esquema candidato...');

        await ejecutar(candidato, sql);

        const actual = dump(candidato);

        const sqlReferencia = normalizar(ref);
        const sqlCandidato = normalizar(actual);

        if (sqlReferencia !== sqlCandidato) {
            const carpeta = path.join(root, 'database');

            fs.writeFileSync(
                path.join(carpeta, 'diagnostico.referencia.sql'),
                sqlReferencia
            );

            fs.writeFileSync(
                path.join(carpeta, 'diagnostico.candidato.sql'),
                sqlCandidato
            );

            const esperado = sqlReferencia.split('\n');
            const obtenido = sqlCandidato.split('\n');

            for (let i = 0; i < Math.max(esperado.length, obtenido.length); i++) {
                if (esperado[i] !== obtenido[i]) {
                    console.error(`Primera diferencia en la línea ${i + 1}:`);
                    console.error('Referencia:', esperado[i]);
                    console.error('Candidato:', obtenido[i]);
                    break;
                }
            }

            throw new Error(
                'Los esquemas presentan diferencias. ' +
                'Se generaron archivos de diagnóstico.'
            );
        }

        console.log('Verificando esquema aislado...');

        await ejecutar(candidato, sql, 'consolidacion_prueba');

        fs.writeFileSync(salida, sql, { flag: 'wx' });

        fs.writeFileSync(informe, JSON.stringify({
            equivalencia_dump: true,
            restauracion_public: true,
            restauracion_aislada: true,
            original_sha256: crypto.createHash('sha256')
                .update(esquemaOriginal)
                .digest('hex'),
            candidato_sha256: crypto.createHash('sha256')
                .update(sql)
                .digest('hex'),
            original_lineas: esquemaOriginal.split(/\r?\n/).length,
            candidato_lineas: sql.split(/\r?\n/).length
        }, null, 2), { flag: 'wx' });

        console.log('Consolidación completada.');
        console.log('El schema.sql original permanece intacto.');

    } finally {
        for (const database of creadas.reverse()) {
            try {
                await admin.query('DROP DATABASE ' + quote(database));
            } catch (error) {
                console.error(
                    'No se pudo eliminar la base temporal:',
                    database,
                    error.message
                );
            }
        }

        await admin.end();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});