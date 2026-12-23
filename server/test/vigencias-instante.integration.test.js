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
const gasolineras = require('../src/models/gasolinera.model');
const { guardarViatico } = require('../src/services/trayecto_peaje.service');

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
        await client.query("UPDATE politica_viatico_ruta SET vigente_desde = '9999-01-01'");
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
        const registrar = (chofer) => viajes.createViaje({ id_vehiculo: 1, id_chofer: chofer, fecha_inicio: hoy.fecha,
            tramos: [{ id_trayecto: 1, orden: 1 }], detalles: [{ id_gasolinera: 1, id_terminal: 1,
                id_producto_transportado: 1, galones: '100' }] });
        await assert.rejects(registrar(1), error => {
            assert.match(error.message, /Gasolinera desde Terminal/);
            assert.equal(error.configuracionTarifa.tipo, 'TARIFA_TERMINAL');
            assert.equal(error.configuracionTarifa.admite_vigencia_nueva, true);
            return true;
        });
        const t1 = await tarifas.createTarifa({ id_gasolinera: 1, id_terminal: 1, valor_por_galon: '0.10' });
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
        const actor = await require('./helpers/authenticated-fetch').createAuthenticatedFetch(client);
        const { updateViaje } = require('../src/services/viajes_edicion.service');
        const payload = v => ({ fecha_inicio:v.fecha_inicio,id_vehiculo:v.id_vehiculo,id_chofer:v.id_chofer,version:v.version,
            detalles:v.detalles.map(({id_detalle_viaje,id_gasolinera,id_terminal,id_producto_transportado,galones}) =>
                ({id_detalle_viaje,id_gasolinera,id_terminal,id_producto_transportado,galones})),
            tramos:v.tramos.map(({id_tramo_viaje,orden,id_trayecto})=>({id_tramo_viaje,orden,id_trayecto})) });
        const editado = await updateViaje(primero.id_viaje,payload(primero),actor.idUsuario);
        assert.equal(editado.instante_configuracion,primero.instante_configuracion);
        assert.equal(editado.detalles[0].id_tarifa,t1.id_tarifa);
        assert.equal(getCosto(editado,'COMBUSTIBLE').valor,'20.00');
        assert.equal(getCosto(editado,'PEAJE').valor,'5.00');
        // Una resolución existente permanece intacta al recalcular el mismo viaje.
        const operativos = require('../src/services/costos_operativos.service');
        const clave = `PEAJE:${primero.id_viaje}`;
        await operativos.resolver({resolucion:'SIN_COSTO',motivo:'Ensayo sin desembolso',costos:[{clave}]},actor.idUsuario);
        const resolucion = await operativos.consultar(clave);
        await updateViaje(editado.id_viaje,payload(editado),actor.idUsuario);
        const despues = await operativos.consultar(clave);
        assert.equal(despues.id_resolucion,resolucion.id_resolucion);
        assert.equal(despues.situacion,'SIN_COSTO');
        // Simula una referencia heredada de 055 sin inventar una hora histórica.
        // Fixture exclusiva del esquema de ensayo: representa una fila previa a 055.
        // La API y el trigger ordinario no permiten convertir un viaje nuevo en legado.
        await client.query('BEGIN');
        await client.query('ALTER TABLE viaje DISABLE TRIGGER a00_viaje_instante_configuracion');
        await client.query('UPDATE viaje SET instante_configuracion=NULL WHERE id_viaje=$1',[segundo.id_viaje]);
        await client.query('SET CONSTRAINTS ALL IMMEDIATE');
        await client.query('ALTER TABLE viaje ENABLE TRIGGER a00_viaje_instante_configuracion');
        await client.query('COMMIT');
        const legado = await viajes.getViajeById(segundo.id_viaje);
        const legadoEditado = await updateViaje(legado.id_viaje,payload(legado),actor.idUsuario);
        assert.equal(legadoEditado.instante_configuracion,null);
        assert.equal(legadoEditado.detalles[0].id_tarifa,legado.detalles[0].id_tarifa);
        assert.equal(getCosto(legadoEditado,'COMBUSTIBLE').valor,getCosto(legado,'COMBUSTIBLE').valor);
        assert.deepEqual((await client.query('SELECT total FROM viatico_chofer ORDER BY id_chofer')).rows.map(r=>r.total),['12.00','15.00']);
        assert.deepEqual((await client.query('SELECT total FROM remuneracion_chofer ORDER BY id_chofer')).rows.map(r=>r.total),['35.00','40.00']);
        await assert.rejects(viaticos.update(v1.id_configuracion_viatico,{importe_diario:20}),{status:409});
        // La excepción histórica sigue disponible exclusivamente en SQL.
        const { rows: [hist] } = await client.query(`INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin)
            VALUES (10,'1900-01-01','1900-01-31') RETURNING vigente_desde::text,vigente_hasta::text`);
        assert.equal(hist.vigente_desde,'1900-01-01 00:00:00');
        assert.equal(hist.vigente_hasta,'1900-02-01 00:00:00');
        const vigente = (await modalidades.findAll({ id_gasolinera: 1 }))
            .find(row => row.vigente_hasta === null);
        assert.equal((await gasolineras.findById(1)).id_modalidad_tarifa, vigente.id_modalidad_tarifa);
        const cerrada = await modalidades.close(vigente.id_modalidad_tarifa);
        assert.equal(cerrada.id_modalidad_tarifa, vigente.id_modalidad_tarifa);
        assert.ok(cerrada.vigente_hasta > vigente.vigente_desde);
        assert.ok((await modalidades.findAll({ id_gasolinera: 1 })).every(row => row.vigente_hasta !== null));
        assert.equal((await gasolineras.findById(1)).id_modalidad_tarifa, null);
        await assert.rejects(registrar(1), error => {
            assert.match(error.message, /vigente para Gasolinera/);
            assert.equal(error.configuracionTarifa.tipo, 'MODALIDAD');
            assert.equal(error.configuracionTarifa.admite_vigencia_nueva, true);
            return true;
        });
        await assert.rejects(modalidades.close(vigente.id_modalidad_tarifa), { status: 409 });
        const reabierta = await modalidades.create({ id_gasolinera: 1, modalidad: vigente.modalidad });
        assert.ok(reabierta.vigente_desde > cerrada.vigente_hasta);

        await client.query(`UPDATE politica_viatico_ruta SET vigente_desde = timezone('America/Guayaquil',clock_timestamp());
            INSERT INTO terminal(nombre) VALUES ('LA TRONCAL'),('PASCUALES');
            INSERT INTO gasolinera(nombre) VALUES ('MECHITA'),('BBHY SILVAN 1'),('1PETRILLO');
            INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('Local','LOCAL','DIA_TRABAJADO'),('Mixto','MIXTO','DIA_TRABAJADO');
            INSERT INTO trayecto(id_terminal_origen,id_gasolinera_destino,kilometros)
                VALUES (2,2,10),(2,3,100),(3,3,100),(3,4,80);
            INSERT INTO trayecto(id_gasolinera_origen,id_gasolinera_destino,kilometros) VALUES (4,3,30);
            INSERT INTO trayecto(id_gasolinera_origen,id_terminal_destino,kilometros) VALUES (3,2,100);`);
        for (const [id_terminal, id_gasolinera] of [[2,2],[2,3],[3,3],[3,4]]) {
            await tarifas.createTarifa({ id_gasolinera, id_terminal, valor_por_galon: '0.10' });
        }
        for (const id_trayecto of [2,3,4,5,6,7]) await peajes.create({ id_trayecto, importe: 0 });
        const nuevo = (chofer, terminal, destinos, tramos) => viajes.createViaje({
            id_vehiculo: 1, id_chofer: chofer, fecha_inicio: hoy.fecha,
            tramos: tramos.map((id_trayecto, i) => ({ id_trayecto, orden: i + 1 })),
            detalles: destinos.map(id_gasolinera => ({ id_gasolinera, id_terminal: terminal,
                id_producto_transportado: 1, galones: '100' }))
        });
        const estimar = async (id_chofer, id_gasolineras, ids) => (await require('../src/services/costos_viaje.service').estimar({
            id_vehiculo: 1, id_chofer, id_gasolineras, fecha_inicio: hoy.fecha,
            tramos: ids.map((id_trayecto, i) => ({ id_trayecto, orden: i + 1 }))
        }, null, false)).recorrido;
        assert.equal(Number((await estimar(3, [2], [2])).viaticos), 0);
        const corto = await nuevo(3,2,[2],[2]);
        assert.equal(getCosto(corto,'VIATICO'), undefined);
        assert.equal(getCosto(corto,'PEAJE'), undefined);
        assert.equal(Number((await estimar(3, [2], [2])).viaticos), 5);
        const corto2 = await nuevo(3,2,[2],[2]);
        assert.equal(getCosto(corto2,'VIATICO').valor, '5.00');
        const ida = await nuevo(3,2,[3],[3]);
        assert.equal(getCosto(ida,'VIATICO').valor, '12.00');
        assert.equal(getCosto(await viajes.getViajeById(corto2.id_viaje),'VIATICO'), undefined);
        assert.equal(Number((await estimar(3, [3], [3, 7])).viaticos), 12);
        const idaVuelta = await nuevo(3,2,[3],[3,7]);
        assert.equal(getCosto(idaVuelta,'VIATICO').valor, '12.00');
        assert.equal(Number((await estimar(4, [4, 3], [5, 6])).viaticos), 15);
        const mixto = await nuevo(4,3,[4,3],[5,6]);
        assert.equal(getCosto(mixto,'VIATICO').valor, '15.00');
        assert.deepEqual((await client.query(
            'SELECT total FROM viatico_chofer WHERE id_chofer IN (3,4) ORDER BY id_chofer'
        )).rows.map(r=>r.total), ['24.00','15.00']);
        await guardarViatico(client, 3, '18.00', ['configuraciones.editar']);
        const nuevoImporte = await nuevo(3,2,[3],[3]);
        assert.equal(getCosto(nuevoImporte,'VIATICO').valor, '18.00');
        assert.equal(getCosto(await viajes.getViajeById(ida.id_viaje),'VIATICO').valor, '12.00');
        await guardarViatico(client, 3, '0.00', ['configuraciones.editar']);
        assert.equal(getCosto(await nuevo(3,2,[3],[3]),'VIATICO'), undefined);
        await viajes.anularViaje(corto.id_viaje, { motivo: 'Viaje cancelado', conservar_costos: false });
        assert.equal(getCosto(await viajes.getViajeById(corto.id_viaje),'VIATICO'), undefined);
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
