const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');
const { guardar } = require('../src/services/trayectos_combinados.service');
const peajes = require('../src/models/configuracion_peaje_trayecto.model');
const trayectos = require('../src/models/trayecto.model');
const permisos = ['configuraciones.crear', 'configuraciones.editar', 'configuraciones.eliminar'];

test('Peajes integrados: historial, cero, retiro, permisos y rollback de ambos sentidos', async () => {
    const client = await pool.connect();
    const conectar = pool.connect;
    const schema = `test_peajes_integrados_${process.pid}`;
    try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema},public`);
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8'));
        await client.query("INSERT INTO terminal(nombre) VALUES ('Terminal prueba'); INSERT INTO gasolinera(nombre) VALUES ('Gasolinera prueba')");
        pool.connect = async () => ({ query: client.query.bind(client), release() {} });
        const ida = { id_terminal_origen: 1, id_gasolinera_destino: 1, kilometros: '10', estado: true, peaje: '0' };
        const vuelta = { id_terminal_destino: 1, id_gasolinera_origen: 1, kilometros: '12', estado: true, peaje: '2.50' };
        const rows = await guardar(null, { ida, vuelta }, false, permisos);
        const id = rows[0].id_trayecto;
        const body = { ida, vuelta, id_vuelta: rows[1].id_trayecto };
        const instante = async () => (await client.query("SELECT timezone('America/Guayaquil', clock_timestamp())::text AS instante")).rows[0].instante;
        assert.equal((await peajes.findVigenteForShare(client, id, await instante())).importe, '0.00');
        await guardar(id, body, false, permisos);
        assert.equal((await peajes.findAll(client)).length, 2, 'Guardar sin cambios no agrega versiones');
        await guardar(id, { ...body, ida: { ...ida, peaje: '3.25' } }, false, permisos);
        let historial = await peajes.findAll(client);
        assert.equal(historial.length, 3);
        assert.ok(historial.find(p => p.importe === '0.00').vigente_hasta);
        assert.equal((await peajes.findVigenteForShare(client, id, await instante())).importe, '3.25');
        await assert.rejects(guardar(id, { ...body, ida: { ...ida, kilometros: '99', peaje: '4' } }, false, []), { status: 403 });
        assert.equal((await trayectos.findById(id, client)).kilometros, '10.00');
        assert.equal((await peajes.findAll(client)).length, 3);
        await assert.rejects(guardar(id, { ...body, ida: { ...ida, peaje: '4' }, vuelta: { ...vuelta, peaje: null } }, false, ['configuraciones.editar']), { status: 403 });
        assert.equal((await peajes.findVigenteForShare(client, id, await instante())).importe, '3.25', 'Un fallo en vuelta revierte el cambio de ida');
        assert.equal((await peajes.findAll(client)).length, 3);
        await guardar(id, { ...body, ida: { ...ida, peaje: null } }, false, permisos);
        assert.equal(await peajes.findVigenteForShare(client, id, await instante()), null);
        assert.equal((await peajes.findAll(client)).length, 3, 'Quitar conserva el historial');
        await assert.rejects(guardar(null, { ida: { ...ida, id_gasolinera_destino: 999999 } }, false, permisos));
        assert.equal((await trayectos.findAll(client)).length, 2);
    } finally {
        pool.connect = conectar;
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        client.release();
        await pool.end();
    }
});
