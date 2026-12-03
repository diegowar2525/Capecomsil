const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const script = path.join(__dirname, '../scripts/promover-enero.js');
function ejecutar(args) {
    return spawnSync(process.execPath, [script, ...args], {
        encoding: 'utf8', env: { ...process.env, DB_HOST: 'servidor-inexistente', DB_NAME: 'no_permitida' }
    });
}

test('La ayuda de promoción no necesita conectarse y explica el reemplazo manual', () => {
    const r = ejecutar(['--help']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Solo comprobar/);
    assert.match(r.stdout, /No crea respaldo ni conserva sus usuarios/);
});

test('Un argumento incorrecto se rechaza antes de leer el paquete o conectar', () => {
    const r = ejecutar(['--aplicar']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Opción desconocida/);
    assert.doesNotMatch(r.stderr, /getaddrinfo|ECONNREFUSED/);
});
