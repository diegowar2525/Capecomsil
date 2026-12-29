const { createAuthenticatedFetch } = require("./helpers/authenticated-fetch");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");
const { validateData, validateFiltros } = require("../src/utils/validators/viaje.validators");
const body = { fecha_inicio: "2026-10-08", id_vehiculo: 1, id_chofer: 1, tramos: [
    { orden: 1, id_trayecto: 1 },
    { orden: 2, id_trayecto: 2 },
    { orden: 3, id_trayecto: 3 }
], detalles: [
    { id_gasolinera: 1, id_terminal: 1, id_producto_transportado: 1, galones: "60.00" },
    { id_gasolinera: 2, id_terminal: 1, id_producto_transportado: 1, galones: "40.00" }
] };

test("Viajes: validación de entregas", () => {
    for (const patch of [
        { fecha_fin: "2026-10-07" }, { fecha_fin: "2026-10-09T01:00:00" }, { fecha_fin: "2026-10-08T08:00:00" }, { fecha: "2026-10-08T24:00:00" },
        { tramos: [] }, { tramos: [null] },
        { tramos: body.tramos.map(t => ({ ...t, orden: 1 })) },
        { tramos: body.tramos.map(t => ({ ...t, id_trayecto: true })) }
    ]) assert.throws(() => validateData({ ...body, ...patch }), { status: 400 });
    assert.equal(validateData(body).fecha_inicio, "2026-10-08");
    for (const patch of [{ detalles: [] }, { detalles: [null] }, { fecha: "2026-02-30" },
        { detalles: [body.detalles[0], body.detalles[0]] }, { id_chofer: true },
        ...["0", "-1", "0.001"].map(galones => ({ detalles: [{ ...body.detalles[0], galones }] }))]) {
        assert.throws(() => validateData({ ...body, ...patch }), { status: 400 });
    }
    assert.equal(validateData(body).detalles.length, 2);
    for (const q of [{ estado: "OTRO" }, { limit: "201" }, { offset: [] }, { id_vehiculo: true },
        { fecha_desde: "2026-10-09", fecha_hasta: "2026-10-08" }]) {
        assert.throws(() => validateFiltros(q), { status: 400 });
    }
});

test("Viajes: registro HTTP, tarifas históricas, capacidad y rollback", async () => {
    const pool = require("../src/config/database");
    const connect = pool.connect;
    const query = pool.query;
    const admin = await pool.connect();
    const schema = "viajes_test_" + process.pid;
    const isolated = new Pool({ ...pool.options, password: pool.options.password, options: "-c search_path=" + schema + ",public" });
    const model = require("../src/models/detalle_viaje.model");
    const original = model.create;
    let server;
    try {
        await admin.query("BEGIN");
        await admin.query("CREATE SCHEMA " + schema);
        await admin.query("SET LOCAL search_path TO " + schema + ",public");
        await admin.query(fs.readFileSync(path.join(__dirname, "../../database/schema.sql"), "utf8"));
        await admin.query(`INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio) VALUES (35,35,'2026-01-01');
            INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('TEST',100);
            INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('Test','TEST','DIARIO_FIJO');
            INSERT INTO gasolinera(nombre) VALUES ('A'),('B'); UPDATE modalidad_tarifa_gasolinera SET fecha_inicio='1900-01-01'; INSERT INTO terminal(nombre) VALUES ('T');
            INSERT INTO producto_transportado(nombre,unidad_medida) VALUES ('Diesel','galón'),('Extra','galón');
            INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin,estado)
            VALUES (1,1,0.035,'2026-01-01','2026-10-08',true),(2,1,0.04,'2026-01-01',NULL,true);`);
        await admin.query(`INSERT INTO trayecto(nombre,id_gasolinera_origen,id_terminal_destino,kilometros) VALUES ('Salida',1,1,10.25);
            INSERT INTO trayecto(nombre,id_terminal_origen,id_gasolinera_destino,kilometros) VALUES ('Entrega A',1,1,10.25);
            INSERT INTO trayecto(nombre,id_gasolinera_origen,id_gasolinera_destino,kilometros) VALUES ('Entrega B',1,2,5.10);`);
        await admin.query("INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) SELECT id_trayecto,0,'2025-01-01' FROM trayecto");
        await admin.query("INSERT INTO configuracion_combustible(consumo_galones_km,precio_por_galon,fecha_inicio) VALUES (0.1,3,'2025-01-01'); INSERT INTO configuracion_viatico(importe_diario,fecha_inicio) VALUES (12,'2025-01-01')");
        await admin.query("COMMIT");
        pool.connect = isolated.connect.bind(isolated);
        pool.query = isolated.query.bind(isolated);
        const authenticatedFetch = await createAuthenticatedFetch(pool);
        server = require("../src/app").listen(0, "127.0.0.1");
        await new Promise(resolve => server.once("listening", resolve));
        const post = async data => {
            const r = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api/viajes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
            return { status: r.status, body: await r.json() };
        };
        await isolated.query("UPDATE configuracion_peaje_trayecto SET fecha_inicio='2027-01-01'");
        const sinPeaje = await post(body);
        assert.equal(sinPeaje.status, 409);
        assert.equal((await isolated.query("SELECT count(*)::int n FROM viaje")).rows[0].n, 0);
        await isolated.query("UPDATE configuracion_peaje_trayecto SET fecha_inicio='2025-01-01'");
        const estimar = async (ruta = '', data = body) => {
            const r = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api/viajes${ruta}/estimar-costos`,
                { method: 'POST', body: JSON.stringify({ id_gasolineras: [1, 2], ...data }) });
            assert.equal(r.status, 200);
            return r.json();
        };
        const sinApertura = await estimar();
        assert.equal(sinApertura.tanque, null);
        const desdeCarga = await estimar('', { ...body,
            tramos: body.tramos.slice(1).map((t, i) => ({ ...t, orden: i + 1 })) });
        assert.equal(Number(desdeCarga.recorrido.kilometros), 15.35);
        assert.equal(Number(sinApertura.recorrido.kilometros), 25.6);
        assert.equal(sinApertura.recorrido.viaticos, desdeCarga.recorrido.viaticos);
        assert.ok(Number(sinApertura.recorrido.combustible) > Number(desdeCarga.recorrido.combustible));
        await isolated.query("UPDATE vehiculo SET capacidad_combustible=100 WHERE id_vehiculo=1; INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial) VALUES (1,'2026-10-01',20)");
        const antesDeApertura = await estimar('', { ...body, fecha_inicio: '2026-09-30' });
        assert.equal(antesDeApertura.tanque.saldo, null);
        assert.equal(antesDeApertura.tanque.fecha_inicio, '2026-10-01');
        assert.equal(Number(antesDeApertura.tanque.saldo_actual), 20);
        assert.equal(Number(antesDeApertura.recorrido.galones_estimados), 2.56);
        const previo = await estimar();
        assert.equal(Number(previo.tanque.saldo), 20);
        assert.equal(Number(previo.recorrido.galones_estimados), 2.56);
        assert.equal(Number(previo.recorrido.peajes), 0);
        assert.equal(Number(previo.recorrido.viaticos), 12);
        assert.equal(Number(previo.recorrido.total), 19.68);
        assert.equal((await isolated.query("SELECT count(*)::int n FROM viaje")).rows[0].n, 0);
        const first = await post({ ...body, estado: "ANULADO", detalles: body.detalles.map(d => ({ ...d, tarifa_aplicada: "99", valor_transporte: "999", id_liquidacion: 123 })) });
        assert.equal(first.status, 201);
        assert.equal(first.body.estado, "REGISTRADO");
        assert.equal(first.body.fecha_inicio, body.fecha_inicio);
        assert.equal(first.body.tramos[0].peaje_aplicado, "0.00");
        assert.equal(first.body.kilometros_recorridos, "25.60");
        const combustible = first.body.costos.find(costo => costo.tipo_costo === "COMBUSTIBLE");
        assert.equal(previo.recorrido.galones_estimados, combustible.galones_estimados);
        assert.equal(previo.recorrido.combustible, combustible.valor);
        const otroViaje = await estimar();
        assert.equal(Number(otroViaje.tanque.saldo), 17.44);
        assert.equal(Number(otroViaje.recorrido.viaticos), 6);
        const edicion = await estimar('/' + first.body.id_viaje);
        assert.equal(Number(edicion.tanque.saldo), 20);
        assert.equal(edicion.recorrido.total, previo.recorrido.total);
        assert.equal(first.body.tramos.length, 3);
        assert.equal(first.body.total_galones, "100.00");
        assert.equal(first.body.valor_transporte, "3.70");
        assert.equal(first.body.detalles[0].tarifa_aplicada, "0.0350");
        assert.ok(first.body.detalles.every(d => d.id_liquidacion === null));
        const consulta = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api/viajes/${first.body.id_viaje}`);
        assert.equal(consulta.status, 200);
        assert.deepEqual((await consulta.json()).detalles, first.body.detalles);
        assert.equal((await post({ ...body, detalles: [{ ...body.detalles[0], galones: "100.01" }] })).status, 400);
        await isolated.query("INSERT INTO mantenimiento(id_vehiculo,fecha_inicio,tipo,monto,clase) VALUES (1,'2026-10-08','Revisión',0,'CORRECTIVO')");
        const partial = await post({ ...body, fecha_inicio: "2026-10-08", detalles: [{ ...body.detalles[0], galones: "10" }, { ...body.detalles[0], id_producto_transportado: 2, galones: "10" }] });
        assert.equal(partial.status, 201);
        assert.equal(partial.body.fecha_inicio, first.body.fecha_inicio);
        assert.equal(Object.hasOwn(partial.body, "fecha_fin"), false);
        assert.equal(partial.body.total_galones, "20.00");
        assert.equal(partial.body.advertencias, undefined);
        for (const patch of [{ id_vehiculo: 999 }, { id_chofer: 999 }, { detalles: [{ ...body.detalles[0], id_producto_transportado: 999 }] }]) {
            assert.equal((await post({ ...body, ...patch })).status, 400);
        }
        assert.equal((await post({ ...body, fecha_inicio: "2026-10-09" })).status, 409);
        const missingPlace = body.tramos.map(t => t.orden === 1 ? { ...t, id_trayecto: 999 } : t);
        assert.equal((await post({ ...body, tramos: missingPlace })).status, 400);
        assert.equal((await post({ ...body, tramos: body.tramos.slice(0,2) })).status, 400);
        assert.equal((await post({ ...body, tramos: [body.tramos[0], { orden: 2, id_trayecto: 3 }] })).status, 400);
        await isolated.query("UPDATE trayecto SET estado=false WHERE id_trayecto=3");
        assert.equal((await post(body)).status, 409);
        await isolated.query("UPDATE trayecto SET estado=true WHERE id_trayecto=3");
        const count = async () => (await isolated.query("SELECT COUNT(*)::int n FROM viaje")).rows[0].n;
        const before = await count();
        let calls = 0;
        model.create = async (...args) => { const value = await original(...args); if (++calls === 2) throw new Error("Fallo después de segundo detalle"); return value; };
        assert.equal((await post({ ...body, fecha_inicio: "2026-10-08" })).status, 500);
        model.create = original;
        assert.equal(await count(), before);
        assert.equal((await isolated.query("SELECT count(*)::int n FROM tramo_viaje")).rows[0].n, 6);
        assert.equal((await isolated.query("SELECT COUNT(*)::int n FROM detalle_viaje")).rows[0].n, 4);
        await assert.rejects(isolated.query("UPDATE tarifa SET valor_por_galon=1 WHERE id_tarifa=1"), { code: "23514" });
        assert.equal((await isolated.query("SELECT COUNT(*)::int n FROM movimiento_inventario")).rows[0].n, 0);
        const request = async (route, payload) => {
            const r = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api/viajes${route}`, payload
                ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {});
            return { status: r.status, body: await r.json() };
        };
        const id = first.body.id_viaje;
        const ubicacion = fecha => request('/ultima-ubicacion?id_vehiculo=1&fecha=' + fecha);
        assert.equal((await ubicacion('2025-01-01')).body.ubicacion, null);
        const ultima = (await ubicacion('2026-10-08')).body.ubicacion;
        assert.equal(ultima.id_gasolinera_destino, 2);
        assert.equal(ultima.nombre, 'B');
        const sinFecha = await request('/ultima-ubicacion?id_vehiculo=1');
        assert.equal(sinFecha.body.ubicacion.nombre, 'B');
        assert.equal((await ubicacion('invalida')).status, 400);
        assert.equal(ultima.fecha, '2026-10-08');
        const fetched = await request("/" + id);
        assert.equal(fetched.status, 200);
        assert.equal(fetched.body.tramos[2].nombre_destino, "B");
        assert.equal(fetched.body.kilometros_recorridos, "25.60");
        assert.equal(fetched.body.placa, "TEST");
        assert.equal(fetched.body.detalles[1].nombre_gasolinera, "B");
        assert.equal(fetched.body.detalles[0].nombre_producto_transportado, "Diesel");
        assert.equal(fetched.body.valor_transporte, "3.70");
        const filtered = await request("?id_gasolinera=2&id_terminal=1&id_vehiculo=1&id_chofer=1");
        assert.equal(filtered.body.length, 1);
        assert.equal(filtered.body[0].total_galones, "100.00");
        assert.equal((await request("?id_terminal=999")).body.length, 0);
        assert.equal((await request("?limit=1&offset=1")).body[0].id_viaje, id);
        await isolated.query("UPDATE viaje SET fecha_inicio='2026-10-08' WHERE id_viaje=$1", [id]);
        assert.equal((await request("?fecha_desde=2026-10-08&fecha_hasta=2026-10-08")).body.length, 2);
        assert.equal((await request("?fecha_desde=2026-10-09")).body.length, 0);
        assert.equal((await request("/99999")).status, 404);
        assert.equal((await request("/abc")).status, 400);
        assert.equal((await request("?estado=OTRO")).status, 400);
        const motivo = { motivo: "Registro incorrecto" };
        assert.equal((await request(`/${id}/anular`, { motivo: " " })).status, 400);
        assert.equal((await request("/99999/anular", motivo)).status, 404);
        await isolated.query("INSERT INTO liquidacion(id_gasolinera,periodo_inicio,periodo_fin) VALUES (2,'2026-10-01','2026-10-31')");
        await isolated.query("INSERT INTO detalle_liquidacion(id_liquidacion,id_detalle_viaje) VALUES (1,$1)", [first.body.detalles[1].id_detalle_viaje]);
        assert.equal((await request(`/${id}/anular`, motivo)).status, 409);
        assert.equal((await request('/' + id)).body.estado, "REGISTRADO");
        await isolated.query("DELETE FROM detalle_liquidacion WHERE id_liquidacion=1");
        const viajeModel = require("../src/models/viaje.model");
        const anularOriginal = viajeModel.anular;
        try {
            viajeModel.anular = async (...args) => { await anularOriginal(...args); throw new Error("Fallo de anulación simulado"); };
            assert.equal((await request(`/${id}/anular`, motivo)).status, 500);
        } finally {
            viajeModel.anular = anularOriginal;
        }
        assert.equal((await request('/' + id)).body.fecha_anulacion, null);
        const canceladas = await Promise.all([request(`/${id}/anular`, motivo), request(`/${id}/anular`, motivo)]);
        assert.deepEqual(canceladas.map(r => r.status).sort(), [200,409]);
        const cancelled = canceladas.find(r => r.status === 200).body;
        assert.equal(cancelled.detalles.length, 2);
        assert.equal(cancelled.tramos.length, 3);
        await isolated.query("UPDATE trayecto SET kilometros=50 WHERE id_trayecto=3");
        assert.equal((await request('/' + id)).body.kilometros_recorridos, "25.60");
        const nuevo = await post({ ...body, tramos: body.tramos.map(t => ({ ...t, kilometros: "999", id_terminal_origen: 999 })) });
        assert.equal(nuevo.status, 201);
        assert.equal(nuevo.body.kilometros_recorridos, "70.50");
        await assert.rejects(isolated.query("UPDATE trayecto SET id_gasolinera_destino=1 WHERE id_trayecto=3"), { code: "23514" });
        await assert.rejects(isolated.query("DELETE FROM trayecto WHERE id_trayecto=3"), { code: "23503" });
        assert.equal(cancelled.valor_transporte, "3.70");
        assert.equal(cancelled.motivo_anulacion, motivo.motivo);
        assert.ok(cancelled.fecha_anulacion);
        assert.equal((await request("?estado=ANULADO")).body.length, 1);
        assert.equal((await request("?estado=REGISTRADO")).body.length, 2);
        await assert.rejects(isolated.query("DELETE FROM tarifa WHERE id_tarifa=1"), { code: "23503" });
        const directo = await post({ ...body, fecha_inicio: "2026-10-08", tramos: [{ orden: 1, id_trayecto: 2 }], detalles: [body.detalles[0]] });
        assert.equal(directo.status, 201);
        assert.equal(directo.body.kilometros_recorridos, "10.25");
        // Comenzar en una gasolinera sin pasar por el terminal de carga sigue siendo inválido.
        assert.equal((await post({ ...body, tramos: [{ orden: 1, id_trayecto: 3 }], detalles: [body.detalles[1]] })).status, 400);

        await isolated.query(`
            UPDATE politica_viatico_ruta SET vigente_desde='2026-10-01';
            UPDATE terminal SET nombre='PASCUALES' WHERE id_terminal=1;
            UPDATE gasolinera SET nombre='GUAYACANES' WHERE id_gasolinera=1;
            UPDATE gasolinera SET nombre='PERIMETRAL' WHERE id_gasolinera=2;
        `);
        const primerCorto = { ...body, fecha_inicio: '2026-10-07',
            tramos: [{ orden: 1, id_trayecto: 2 }], detalles: [body.detalles[0]] };
        const segundoCorto = { ...body, fecha_inicio: primerCorto.fecha_inicio, tramos: [
            { orden: 1, id_trayecto: 2 }, { orden: 2, id_trayecto: 3 }
        ] };
        assert.equal(Number((await estimar('', { ...primerCorto, id_gasolineras: [1] })).recorrido.viaticos), 0);
        const cortoGuardado = await post(primerCorto);
        assert.equal(cortoGuardado.status, 201, JSON.stringify(cortoGuardado.body));
        assert.equal(Number((await estimar('', segundoCorto)).recorrido.viaticos), 5);
        const segundoGuardado = await post(segundoCorto);
        assert.equal(segundoGuardado.status, 201, JSON.stringify(segundoGuardado.body));
        assert.equal(segundoGuardado.body.costos.find(c => c.tipo_costo === 'VIATICO').valor, '5.00');
        assert.equal(Number((await estimar('', segundoCorto)).recorrido.viaticos), 0);

        const vigencias = async (sufijo = '', data) => {
            const response = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api/trayectos/2/vigencias${sufijo}`,
                data ? { method: 'POST', body: JSON.stringify(data) } : undefined);
            return { status: response.status, body: await response.json() };
        };
        const viajeCorto = segundoGuardado.body.id_viaje;
        const datosPeaje = { concepto: 'peaje', operacion: 'dividir', desde: '2026-10-07T12:00', importe: '8', motivo: 'Corrección de peaje' };
        const peajes = await vigencias('?concepto=peaje');
        assert.equal(peajes.status, 200);
        datosPeaje.id_vigencia = peajes.body.vigencias[0].id;
        const previaPeaje = await vigencias('/vista-previa', datosPeaje);
        assert.equal(previaPeaje.status, 200, JSON.stringify(previaPeaje.body));
        assert.equal(Number(previaPeaje.body.impactos.find(v => v.id_viaje === viajeCorto).propuesto), 8);
        assert.equal((await vigencias('', { ...datosPeaje, version: previaPeaje.body.version })).status, 201);
        const aplicado = await isolated.query('SELECT peaje_aplicado, id_configuracion_peaje_trayecto FROM tramo_viaje WHERE id_viaje=$1 AND id_trayecto=2', [viajeCorto]);
        assert.deepEqual(aplicado.rows[0], { peaje_aplicado: '0.00', id_configuracion_peaje_trayecto: datosPeaje.id_vigencia });

        const datosViatico = { concepto: 'viatico', operacion: 'completar', desde: '2026-10-07T12:00', hasta: '2026-10-08T00:00', importe: '9', motivo: 'Corrección de viático' };
        const previaViatico = await vigencias('/vista-previa', datosViatico);
        assert.equal(previaViatico.status, 200, JSON.stringify(previaViatico.body));
        assert.equal(Number(previaViatico.body.impactos.find(v => v.id_viaje === viajeCorto).propuesto), 9);
        assert.equal((await vigencias('', { ...datosViatico, version: previaViatico.body.version })).status, 201);
        const nuevoCorto = await post(primerCorto);
        assert.equal(nuevoCorto.status, 201, JSON.stringify(nuevoCorto.body));
        assert.equal(nuevoCorto.body.costos.find(c => c.tipo_costo === 'VIATICO').valor, '9.00');
        assert.deepEqual((await isolated.query(`SELECT cv.id_viaje,cv.valor FROM costo_viaje cv JOIN viaje v USING(id_viaje)
            WHERE v.fecha_inicio='2026-10-07' AND cv.tipo_costo='VIATICO' ORDER BY cv.id_viaje`)).rows,
            [{ id_viaje: viajeCorto, valor: '5.00' }, { id_viaje: nuevoCorto.body.id_viaje, valor: '9.00' }]);

        await isolated.query(`
            UPDATE modalidad_tarifa_gasolinera SET vigente_hasta='2026-10-09' WHERE id_gasolinera=1;
            INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera, modalidad, vigente_desde)
                VALUES (1,'POR_CAPACIDAD','2026-10-09');
            INSERT INTO tarifa_capacidad(id_gasolinera,capacidad_galones,valor_por_galon,vigente_desde)
                VALUES (1,4000,0.06,'2026-10-09'),(1,6000,0.09,'2026-10-09');
            INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('VIG-OPERATIVA',4000);
        `);
        const datosViajeCapacidad = { ...primerCorto, fecha_inicio: '2026-10-10', id_vehiculo: 2 };
        const viajeCapacidad = await post(datosViajeCapacidad);
        assert.equal(viajeCapacidad.status, 201, JSON.stringify(viajeCapacidad.body));
        const httpVigencias = async (ruta, data) => {
            const respuesta = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api${ruta}`,
                data ? { method: 'POST', body: JSON.stringify(data) } : undefined);
            return { status: respuesta.status, body: await respuesta.json() };
        };
        const casos = [
            {
                ruta: '/configuraciones-combustible/vigencias', fecha: '2026-10-07T12:00',
                desdeAlta: '2024-01-01T00:00', finAlta: '2025-01-01 00:00:00.000000',
                valores: { precio_por_galon: '4', consumo_galones_km: '0.2' }, cambio: { precio_por_galon: '4.5' },
                viaje: nuevoCorto.body.id_viaje, guardado: 3.08, propuesto: 8.20
            },
            {
                ruta: '/tarifas/1/vigencias', fecha: '2026-10-07T12:00',
                desdeAlta: '2025-01-01T00:00', finAlta: '2026-01-01 00:00:00.000000',
                valores: { valor_por_galon: '0.05' }, cambio: { valor_por_galon: '0.055' },
                viaje: nuevoCorto.body.id_viaje, guardado: 2.10, propuesto: 3
            },
            {
                ruta: '/tarifas-capacidad/1/vigencias', fecha: '2026-10-10T12:00',
                desdeAlta: '2026-10-08T00:00', finAlta: '2026-10-09 00:00:00.000000',
                valores: { valor_por_galon: '0.08' }, cambio: { valor_por_galon: '0.085' },
                viaje: viajeCapacidad.body.id_viaje, guardado: 3.60, propuesto: 4.80
            }
        ];
        async function guardarRevision(ruta, datos) {
            const previa = await httpVigencias(ruta + '/vista-previa', datos);
            assert.equal(previa.status, 200, JSON.stringify(previa.body));
            const resultado = await httpVigencias(ruta, { ...datos, motivo: 'Revisión de prueba', version: previa.body.version });
            assert.equal(resultado.status, 201, JSON.stringify(resultado.body));
            return resultado.body;
        }
        for (const caso of casos) {
            const inicial = await httpVigencias(caso.ruta);
            assert.equal(inicial.status, 200);
            assert.equal(inicial.body.vigencias.length, 1);
            const original = inicial.body.vigencias[0];
            const datos = { operacion: 'dividir', id_vigencia: original.id, desde: caso.fecha, ...caso.valores };
            const previa = await httpVigencias(caso.ruta + '/vista-previa', datos);
            assert.equal(previa.status, 200, JSON.stringify(previa.body));
            const impacto = previa.body.impactos.find(fila => fila.id_viaje === caso.viaje);
            assert.deepEqual([Number(impacto.guardado), Number(impacto.propuesto)], [caso.guardado, caso.propuesto]);
            assert.equal((await httpVigencias(caso.ruta, { ...datos, version: previa.body.version })).status, 400);
            assert.equal((await httpVigencias(caso.ruta, { ...datos, motivo: 'Prueba', version: 'obsoleta' })).status, 409);
            const dividido = await guardarRevision(caso.ruta, datos);
            assert.equal(dividido.hasta, original.hasta);
            const corregido = await guardarRevision(caso.ruta, { ...datos, operacion: 'corregir', id_vigencia: dividido.id,
                hasta: dividido.hasta, ...caso.cambio });
            assert.notEqual(corregido.id, dividido.id);
            const alta = await guardarRevision(caso.ruta, { operacion: 'completar', desde: caso.desdeAlta, ...caso.valores });
            assert.equal(alta.hasta, caso.finAlta);
            assert.equal((await httpVigencias(caso.ruta)).body.vigencias.length, 3);
        }
        const rutaModalidad = '/modalidades-tarifa/1/vigencias';
        const historialModalidad = await httpVigencias(rutaModalidad);
        assert.equal(historialModalidad.status, 200, JSON.stringify(historialModalidad.body));
        const vigenciaOctubre = historialModalidad.body.vigencias.find(v =>
            v.desde <= '2026-10-08 00:00:00.000000' && v.hasta > '2026-10-08 00:00:00.000000');
        assert.ok(vigenciaOctubre, 'Debe existir una modalidad que cubra el viaje de octubre');
        const divisionModalidad = {
            operacion: 'dividir', id_vigencia: vigenciaOctubre.id,
            desde: '2026-10-08T12:00', modalidad: 'POR_CAPACIDAD'
        };
        const previaDivisionModalidad = await httpVigencias(rutaModalidad + '/vista-previa', divisionModalidad);
        assert.equal(previaDivisionModalidad.status, 200, JSON.stringify(previaDivisionModalidad.body));
        const impactoModalidad = previaDivisionModalidad.body.impactos.find(v => v.id_viaje === first.body.id_viaje);
        assert.deepEqual([impactoModalidad?.guardado, impactoModalidad?.propuesto], ['POR_TERMINAL', 'POR_CAPACIDAD']);
        const divididaModalidad = await httpVigencias(rutaModalidad, {
            ...divisionModalidad, version: previaDivisionModalidad.body.version, motivo: 'Prueba de división'
        });
        assert.equal(divididaModalidad.status, 201, JSON.stringify(divididaModalidad.body));
        const referenciaHistorica = await isolated.query(
            'SELECT id_modalidad_tarifa FROM detalle_viaje WHERE id_viaje=$1 AND id_gasolinera=1', [first.body.id_viaje]);
        assert.equal(referenciaHistorica.rows[0].id_modalidad_tarifa, vigenciaOctubre.id,
            'La división no debe cambiar la modalidad guardada en un viaje existente');

        const correccionModalidad = {
            operacion: 'corregir', id_vigencia: divididaModalidad.body.id,
            desde: divididaModalidad.body.desde, hasta: divididaModalidad.body.hasta,
            modalidad: 'POR_TERMINAL'
        };
        const previaCorreccionModalidad = await httpVigencias(rutaModalidad + '/vista-previa', correccionModalidad);
        assert.equal(previaCorreccionModalidad.status, 200, JSON.stringify(previaCorreccionModalidad.body));
        assert.equal(previaCorreccionModalidad.body.impactos.length, 0,
            'Corregir al modo que ya tienen guardado los viajes no debe marcarlos como afectados');
        const corregidaModalidad = await httpVigencias(rutaModalidad, {
            ...correccionModalidad, version: previaCorreccionModalidad.body.version, motivo: 'Prueba de corrección'
        });
        assert.equal(corregidaModalidad.status, 201, JSON.stringify(corregidaModalidad.body));

        const modalidadVigente = (await httpVigencias(rutaModalidad)).body.vigencias.at(-1);
        const moverInicioModalidad = {
            operacion: 'corregir', id_vigencia: modalidadVigente.id,
            desde: '2026-10-10T00:00', modalidad: modalidadVigente.modalidad
        };
        const huecoCreado = await guardarRevision(rutaModalidad, moverInicioModalidad);
        assert.equal(huecoCreado.desde, '2026-10-10 00:00:00.000000');
        const completarModalidad = {
            operacion: 'completar', desde: '2026-10-09T00:00', hasta: '2026-10-10T00:00',
            modalidad: 'POR_TERMINAL'
        };
        const previaCompletarModalidad = await httpVigencias(rutaModalidad + '/vista-previa', completarModalidad);
        assert.equal(previaCompletarModalidad.status, 200, JSON.stringify(previaCompletarModalidad.body));
        const completadaModalidad = await httpVigencias(rutaModalidad, {
            ...completarModalidad, version: previaCompletarModalidad.body.version, motivo: 'Prueba de período faltante'
        });
        assert.equal(completadaModalidad.status, 201, JSON.stringify(completadaModalidad.body));
        assert.equal((await httpVigencias(rutaModalidad)).body.vigencias.length, 4);

        const nuevoTerminal = await post(primerCorto);
        assert.equal(nuevoTerminal.status, 201, JSON.stringify(nuevoTerminal.body));
        assert.equal(nuevoTerminal.body.detalles[0].valor_transporte, '3.30');
        assert.equal(nuevoTerminal.body.costos.find(c => c.tipo_costo === 'COMBUSTIBLE').valor, '9.23');
        const nuevaCapacidad = await post(datosViajeCapacidad);
        assert.equal(nuevaCapacidad.status, 201, JSON.stringify(nuevaCapacidad.body));
        assert.equal(nuevaCapacidad.body.detalles[0].valor_transporte, '5.10');
        assert.equal((await request('/' + nuevoCorto.body.id_viaje)).body.detalles[0].valor_transporte, '2.10');
        assert.equal((await request('/' + viajeCapacidad.body.id_viaje)).body.detalles[0].valor_transporte, '3.60');
        const guardadoCombustible = await isolated.query(`SELECT id_configuracion_combustible, valor FROM costo_viaje
            WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'`, [nuevoCorto.body.id_viaje]);
        assert.deepEqual(guardadoCombustible.rows, [{ id_configuracion_combustible: 1, valor: '3.08' }]);
        assert.equal((await httpVigencias('/tarifas/2/vigencias')).body.vigencias[0].valor_por_galon, '0.0400');
        assert.equal((await httpVigencias('/tarifas-capacidad/2/vigencias')).body.vigencias[0].valor_por_galon, '0.0900');
        assert.equal((await isolated.query('SELECT count(*)::int AS n FROM revision_vigencia_operativa')).rows[0].n, 13);
    } finally {
        model.create = original;
        if (server) await new Promise(resolve => server.close(resolve));
        pool.connect = connect;
        pool.query = query;
        await isolated.end();
        await admin.query("ROLLBACK");
        await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        admin.release();
        await pool.end();
    }
});
