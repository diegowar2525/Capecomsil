const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');
const viajes = require('../src/services/viajes.service');
const viaticos = require('../src/services/configuracion_viatico.service');
const remuneraciones = require('../src/services/configuracion_remuneracion.service');
const combustible = require('../src/services/configuracion_combustible.service');
const peajes = require('../src/services/configuracion_peaje_trayecto.service');
const tarifas = require('../src/services/tarifas.service');
const capacidad = require('../src/services/tarifas_capacidad.service');
const modalidades = require('../src/services/modalidades_tarifa.service');

// Ejecutar exclusivamente sobre una conexión a PostgreSQL de ensayo.
// Se usa un esquema independiente, como en las pruebas existentes del proyecto.
test('Vigencias 055: altas intradía, costos diarios y selección de tarifas por instante', async () => {
    const client = await pool.connect();
    const originalConnect = pool.connect;
    const originalQuery = pool.query;
    const schema = `test_vigencias_055_${process.pid}`;
    try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema},public`);
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8'));
        pool.connect = async () => ({ query: client.query.bind(client), release() {} });
        pool.query = client.query.bind(client);
        const { rows: [hoy] } = await client.query("SELECT timezone('America/Guayaquil',clock_timestamp())::date::text AS fecha");
        await client.query(`INSERT INTO terminal(nombre) VALUES ('Terminal');
            INSERT INTO gasolinera(nombre) VALUES ('Gasolinera');
            INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('V055',8000);
            INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('A','A055','DIA_TRABAJADO'),('B','B055','DIA_TRABAJADO');
            INSERT INTO producto_transportado(nombre) VALUES ('Diésel');
            INSERT INTO trayecto(nombre,id_terminal_origen,id_gasolinera_destino,kilometros) VALUES ('T-G',1,1,100);`);
        const v1 = await viaticos.create({ importe_diario: 12, fecha_inicio: '2000-01-01' });
        assert.equal(v1.fecha_inicio, hoy.fecha, 'No se permite fecha histórica mediante la API');
        const r1 = await remuneraciones.create({ importe_diario: 35, adicional_dia_especial: 0 });
        const c1 = await combustible.create({ consumo_galones_km: '0.10', precio_por_galon: 2 });
        const p1 = await peajes.create({ id_trayecto: 1, importe: 5 });
        const t1 = await tarifas.createTarifa({ id_gasolinera: 1, id_terminal: 1, valor_por_galon: '0.10' });
        const registrar = (chofer) => viajes.createViaje({ id_vehiculo: 1, id_chofer: chofer, fecha_inicio: hoy.fecha,
            tramos: [{ id_trayecto: 1, orden: 1 }], detalles: [{ id_gasolinera: 1, id_terminal: 1,
                id_producto_transportado: 1, galones: '100' }] });
        const primero = await registrar(1);
        const v2 = await viaticos.update(v1.id_configuracion_viatico, { importe_diario: 15 });
        const r2 = await remuneraciones.update(r1.id_configuracion_remuneracion, { importe_diario: 40, adicional_dia_especial: 0 });
        const c2 = await combustible.update(c1.id_configuracion_combustible, { consumo_galones_km: '0.10', precio_por_galon: 3 });
        const p2 = await peajes.update(p1.id_configuracion_peaje_trayecto, { id_trayecto: 1, importe: 7 });
        const t2 = await tarifas.updateTarifa(t1.id_tarifa, { id_gasolinera: 1, id_terminal: 1, valor_por_galon: '0.20' });
        for (const [service, id, nuevo] of [[viaticos,v1.id_configuracion_viatico,v2], [remuneraciones,r1.id_configuracion_remuneracion,r2],
            [combustible,c1.id_configuracion_combustible,c2], [peajes,p1.id_configuracion_peaje_trayecto,p2]]) {
            const anterior = await service.findById(id);
            assert.equal(anterior.vigente_hasta, nuevo.vigente_desde);
            assert.equal(nuevo.vigente_hasta, null);
        }
        assert.equal((await tarifas.getTarifaById(t1.id_tarifa)).vigente_hasta, t2.vigente_desde);
        const segundo = await registrar(1);
        const tercero = await registrar(2);
        assert.equal(segundo.detalles[0].id_tarifa, t2.id_tarifa);
        assert.equal(tercero.detalles[0].tarifa_aplicada, '0.2000');
        assert.equal(primero.detalles[0].id_tarifa, t1.id_tarifa);
        const getCosto = (viaje,tipo) => viaje.costos.find(c => c.tipo_costo === tipo);
        assert.equal(getCosto(segundo,'PEAJE').valor,'7.00');
        assert.equal(getCosto(segundo,'COMBUSTIBLE').valor,'30.00');
        assert.equal(getCosto(await viajes.getViajeById(primero.id_viaje),'PEAJE').valor,'5.00');
        assert.equal(getCosto(await viajes.getViajeById(primero.id_viaje),'COMBUSTIBLE').valor,'20.00');
        const diarios = (await client.query('SELECT id_chofer,importe_diario_aplicado,total FROM viatico_chofer ORDER BY id_chofer')).rows;
        assert.deepEqual(diarios.map(r=>r.total),['12.00','15.00']);
        const salarios = (await client.query('SELECT total FROM remuneracion_chofer ORDER BY id_chofer')).rows;
        assert.deepEqual(salarios.map(r=>r.total),['35.00','40.00']);
        // La nueva modalidad también usa el instante de alta, sin alterar las entregas existentes.
        const tc1 = await capacidad.create({ id_gasolinera: 1, capacidad_galones: 8000, valor_por_galon: '0.30' });
        const tc2 = await capacidad.update(tc1.id_tarifa_capacidad, { id_gasolinera: 1, capacidad_galones: 8000, valor_por_galon: '0.40' });
        assert.equal((await capacidad.findById(tc1.id_tarifa_capacidad)).vigente_hasta,tc2.vigente_desde);
        const mod = await modalidades.create({ id_gasolinera: 1, modalidad: 'POR_CAPACIDAD' });
        const historial = await modalidades.findAll({ id_gasolinera: 1 });
        assert.equal(historial.length, 2);
        assert.equal(historial[1].vigente_hasta,mod.vigente_desde);
        const cuarto = await registrar(2);
        assert.equal(cuarto.detalles[0].id_tarifa_capacidad,tc2.id_tarifa_capacidad);
        await assert.rejects(viaticos.update(v1.id_configuracion_viatico,{importe_diario:20}),{status:409});
        // La excepción histórica sigue disponible exclusivamente en SQL.
        const { rows: [hist] } = await client.query(`INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin)
            VALUES (10,'1900-01-01','1900-01-31') RETURNING vigente_desde::text,vigente_hasta::text`);
        assert.equal(hist.vigente_desde,'1900-01-01 00:00:00');
        assert.equal(hist.vigente_hasta,'1900-02-01 00:00:00');
    } finally {
        pool.connect = originalConnect;
        pool.query = originalQuery;
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        client.release();
        await pool.end();
    }
});
