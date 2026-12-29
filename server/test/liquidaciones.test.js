const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");
const pool = require("../src/config/database");
const { createAuthenticatedFetch } = require("./helpers/authenticated-fetch");
const validators = require("../src/utils/validators/liquidacion.validators");
const detalleModel = require("../src/models/detalle_liquidacion.model");
const liquidacionModel = require("../src/models/liquidacion.model");

const periodo = { id_gasolinera: 1, periodo_inicio: "2026-10-08", periodo_fin: "2026-10-09" };

test("Liquidaciones: validadores de período, selección, versión y campos no editables", () => {
    assert.equal(validators.validateCreacion(periodo).id_detalles_viaje, null);
    assert.deepEqual(validators.validateTransicion({ version: "2" }), { version: 2 });
    assert.equal(validators.validateAnulacion({ version: 1, motivo: " Corrección " }).motivo, "Corrección");
    for (const data of [{}, { version: 0 }, { version: 1, estado: "PREPARADA" }, { version: 1, fecha_envio: "2026-10-21" }]) {
        assert.throws(() => validators.validateTransicion(data), { status: 400 });
    }
    for (const motivo of [null, " ", 123, "x".repeat(151)]) {
        assert.throws(() => validators.validateAnulacion({ version: 1, motivo }), { status: 400 });
    }
    assert.deepEqual(validators.validateEdicion({ ...periodo, version: 1, id_detalles_viaje: [] }).id_detalles_viaje, []);
    for (const data of [null, [], {}, { ...periodo, periodo_fin: "2026-02-30" }, { ...periodo, periodo_fin: "2026-10-07" },
        { ...periodo, id_detalles_viaje: [] }, { ...periodo, id_detalles_viaje: [1, "1"] }, { ...periodo, id_detalles_viaje: [true] },
        ...["estado", "retencion", "recargo", "total_liquidacion", "id_usuario"].map((key) => ({ ...periodo, [key]: 0 }))]) {
        assert.throws(() => validators.validateCreacion(data), { status: 400 });
    }
    assert.throws(() => validators.validateEdicion({ ...periodo, id_detalles_viaje: [1] }), { status: 400 });
    assert.throws(() => validators.validateEdicion({ ...periodo, version: 1 }), { status: 400 });
    for (const query of [{ estado: "OTRO" }, { limit: 201 }, { offset: -1 }, { offset: [] }, { id_gasolinera: true },
        { periodo_desde: "2026-11-01", periodo_hasta: "2026-10-01" }, { desconocido: "x" }]) {
        assert.throws(() => validators.validateFiltros(query), { status: 400 });
    }
});

test("Liquidaciones y facturación HTTP: jefe/operador, disponibilidad, borradores, reservas, rollback y concurrencia", async (t) => {
    const admin = await pool.connect();
    const originalQuery = pool.query;
    const originalConnect = pool.connect;
    const schemaName = "liquidaciones_test_" + process.pid;
    const isolated = new Pool({ ...pool.options, password: pool.options.password, options: "-c search_path=" + schemaName + ",public" });
    let server;
    try {
        await admin.query("BEGIN");
        await admin.query(`CREATE SCHEMA ${schemaName}`);
        await admin.query(`SET LOCAL search_path TO ${schemaName},public`);
        const schema = fs.readFileSync(path.join(__dirname, "../../database/schema.historico.sql"), "utf8");
        await admin.query(schema.split("-- Liquidaciones: consultas y borradores (permisos exclusivos del jefe).")[0]);
        await admin.query(`INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio) VALUES (35,35,'2026-01-01');
            INSERT INTO vehiculo(placa,capacidad_galones) VALUES ('LIQ',100);
            INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('Prueba','LIQ','DIA_TRABAJADO');
            INSERT INTO gasolinera(nombre) VALUES ('A'),('B'),('Sin entregas'); INSERT INTO terminal(nombre) VALUES ('T');
            INSERT INTO producto_transportado(nombre,unidad_medida) VALUES ('Diesel','galón');
            INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio) VALUES (1,1,0.035,'2026-01-01'),(2,1,0.04,'2026-01-01');
            INSERT INTO trayecto(nombre,id_terminal_origen,id_gasolinera_destino,kilometros) VALUES ('T-A',1,1,10);
            INSERT INTO trayecto(nombre,id_gasolinera_origen,id_gasolinera_destino,kilometros) VALUES ('A-B',1,2,20);
            INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) SELECT id_trayecto,0,'2026-01-01' FROM trayecto;
            INSERT INTO configuracion_combustible(consumo_galones_km,precio_por_galon,fecha_inicio) VALUES (0.1,3,'2026-01-01');
            INSERT INTO configuracion_viatico(importe_diario,fecha_inicio) VALUES (12,'2026-01-01');
            INSERT INTO liquidacion(id_gasolinera,periodo_inicio,periodo_fin,observacion) VALUES (3,'2026-01-01','2026-01-02','Anterior');`);
        const migration = fs.readFileSync(path.join(__dirname, "../../database/migrations/020_liquidaciones_borradores.sql"), "utf8");
        await admin.query(migration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        assert.equal((await admin.query("SELECT version FROM liquidacion")).rows[0].version, 1);
        const accionesMigration = fs.readFileSync(path.join(__dirname, "../../database/migrations/021_liquidaciones_acciones.sql"), "utf8");
        await admin.query(accionesMigration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const restriccionMigration = fs.readFileSync(path.join(__dirname, "../../database/migrations/022_liquidaciones_no_anular_borrador.sql"), "utf8");
        await admin.query(restriccionMigration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const capacidadMigration = fs.readFileSync(path.join(__dirname, "../../database/migrations/024_tarifas_capacidad.sql"), "utf8");
        await admin.query(capacidadMigration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const facturacionMigration = fs.readFileSync(path.join(__dirname, "../../database/migrations/028_facturas_cobros_cliente.sql"), "utf8");
        await admin.query(facturacionMigration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const preparadaMigration = fs.readFileSync(path.join(__dirname, "../../database/migrations/035_liquidaciones_preparadas.sql"), "utf8");
        await admin.query(preparadaMigration.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const geografia = fs.readFileSync(path.join(__dirname, "../../database/migrations/031_provincias_ciudades.sql"), "utf8");
        await admin.query(geografia.replace(/^BEGIN;\s*/, "").replace(/COMMIT;\s*$/, ""));
        const marcas = fs.readFileSync(path.join(__dirname,'../../database/migrations/032_marcas_modelos.sql'),'utf8');
        await admin.query(marcas.replace(/^BEGIN;\s*/,'').replace(/COMMIT;\s*$/,''));
        await admin.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/036_liquidaciones_reapertura.sql'),'utf8').replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, ''));
        await admin.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/037_liquidaciones_recargos.sql'),'utf8').replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, ''));
        for (const archivo of ['034_remuneraciones_automaticas.sql','025_tipos_gasto.sql','029_origen_gastos_mantenimientos.sql','030_edicion_mantenimiento.sql','038_fechas_operativas.sql','041_empresas_facturacion_agrupada.sql','042_documentos_historicos.sql','043_bancos.sql']) {
            await admin.query(fs.readFileSync(path.join(__dirname,'../../database/migrations',archivo),'utf8').replace(/BEGIN;/,'').replace(/COMMIT;\s*$/,''));
        }
        await admin.query(schema.slice(schema.indexOf('-- Nombres automáticos de trayectos (044).')));
        const viaticosRuta = fs.readFileSync(path.join(__dirname, '../../database/migrations/063_viaticos_por_ruta.sql'), 'utf8');
        await admin.query(viaticosRuta.replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, ''));
        await admin.query("COMMIT");
        pool.query = isolated.query.bind(isolated);
        pool.connect = isolated.connect.bind(isolated);
        for (const name of ['067_conciliacion_factura_historica.sql', '068_periodo_fuente_factura_historica.sql', '069_conciliacion_historica_agrupada.sql',
            '071_representante_legal_empresa.sql', '072_ajuste_cierre_factura_cliente.sql',
            '058_remuneracion_adicional_historica.sql', '059_movimiento_financiero_historico.sql',
            '062_periodos_laborales_chofer.sql', '064_tipos_trabajo_mantenimiento.sql',
            '085_prestamos_y_categorias.sql', '087_consumo_mensual_mechita.sql', '091_recibos_mechita_vigencias.sql',
            '095_revision_vigencias_trayecto.sql', '096_revision_vigencias_remuneracion.sql',
            '097_revision_periodos_trabajo_chofer.sql', '098_revision_vigencias_operativas.sql',
            '099_revision_vigencias_modalidad_tarifa.sql']) {
            await isolated.query(fs.readFileSync(path.join(__dirname, '../../database/migrations', name), 'utf8'));
        }
        // La sesión actual también consulta el indicador incorporado en la migración 080.
        await isolated.query('ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_recuperacion_habilitado boolean NOT NULL DEFAULT false');
        const jefe = await createAuthenticatedFetch(isolated);
        const operador = await createAuthenticatedFetch(isolated, "OPERADOR");
        server = require("../src/app").listen(0, "127.0.0.1");
        await new Promise((resolve) => server.once("listening", resolve));
        const base = `http://127.0.0.1:${server.address().port}/api`;
        const request = async (route, method = "GET", data, client = jefe) => {
            const res = await client(base + route, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
            return { status: res.status, body: await res.json() };
        };
        const preview = (params = periodo) => request("/liquidaciones/entregas-disponibles?" + new URLSearchParams(params));
        const create = (data = periodo) => request("/liquidaciones", "POST", data);
        for (const [route, method, data] of [["/liquidaciones", "GET"], ["/liquidaciones/1", "GET"],
            ["/liquidaciones/entregas-disponibles", "GET"], ["/liquidaciones", "POST", periodo], ["/liquidaciones/1", "PUT", {}],
            ["/liquidaciones/1/enviar", "POST", { version: 1 }], ["/liquidaciones/1/confirmar", "POST", { version: 1 }],
            ["/liquidaciones/1/anular", "POST", { version: 1, motivo: "Prueba" }], ["/liquidaciones/1", "DELETE", { version: 1 }]]) {
            // Ambos roles tienen ahora acceso; las validaciones de negocio se prueban abajo.
            assert.equal((await request(route, method, data, fetch)).status, 401);
        }
        assert.equal((await request("/liquidaciones", "GET", undefined, operador)).status, 200);
        const badCsrf = await fetch(base + "/liquidaciones", { method: "POST", headers: { Cookie: jefe.cookie, "Content-Type": "application/json" }, body: JSON.stringify(periodo) });
        assert.equal(badCsrf.status, 403);
        const viaje = async (fecha, hora, detalles) => {
            const res = await request("/viajes", "POST", { id_vehiculo: 1, id_chofer: 1,
                fecha_inicio: fecha,
                tramos: [{ orden: 1, id_trayecto: 1 }, { orden: 2, id_trayecto: 2 }],
                detalles: detalles ?? [{ id_gasolinera: 1, id_terminal: 1, id_producto_transportado: 1, galones: "10" }] });
            assert.equal(res.status, 201, JSON.stringify(res.body));
            return res.body;
        };
        const primero = await viaje("2026-10-08", "08", [
            { id_gasolinera: 1, id_terminal: 1, id_producto_transportado: 1, galones: "60.01" },
            { id_gasolinera: 2, id_terminal: 1, id_producto_transportado: 1, galones: "39.99" }
        ]);
        const segundo = await viaje("2026-10-09", "23");
        const anulado = await viaje("2026-10-09", "10");
        await request(`/viajes/${anulado.id_viaje}/anular`, "POST", { motivo: "Descartado" });
        const fuera = await viaje("2026-10-10", "08");
        const idA = primero.detalles[0].id_detalle_viaje;
        const idB = segundo.detalles[0].id_detalle_viaje;
        const idOtra = primero.detalles[1].id_detalle_viaje;
        const disponibles = await preview();
        assert.equal(disponibles.status, 200, JSON.stringify(disponibles.body));
        assert.equal(disponibles.body.cantidad, 2);
        assert.equal(disponibles.body.total_galones, "70.01");
        assert.equal(disponibles.body.valor_transporte, "2.45");
        assert.deepEqual(disponibles.body.entregas.map((d) => d.id_detalle_viaje), [idA, idB]);
        assert.equal((await preview({ ...periodo, id_gasolinera: 3 })).body.cantidad, 0);
        assert.equal((await preview({ ...periodo, id_gasolinera: 9999 })).status, 404);
        assert.equal((await create({ ...periodo, id_gasolinera: 3 })).status, 409);
        for (const idEntrega of [idOtra, fuera.detalles[0].id_detalle_viaje, anulado.detalles[0].id_detalle_viaje, 9999]) {
            assert.equal((await create({ ...periodo, id_detalles_viaje: [idEntrega] })).status, 409);
        }
        await isolated.query('UPDATE gasolinera SET agente_retencion=true WHERE id_gasolinera=1');
        const ajustes = await create({ ...periodo, recargos: [{ concepto: 'Sin cupo', importe: '20.00', id_viaje: anulado.id_viaje }] });
        assert.equal(ajustes.status, 201, JSON.stringify(ajustes.body));
        assert.equal(ajustes.body.retencion, '0.02');
        assert.equal(ajustes.body.recargo, '20.00');
        assert.equal(ajustes.body.total_liquidacion, '22.43');
        const ajusteRuta = '/liquidaciones/' + ajustes.body.id_liquidacion;
        const invalido = await request(ajusteRuta, 'PUT', { ...periodo, version: ajustes.body.version, id_detalles_viaje: [idA], recargos: [{ concepto:'No anulado',importe:'1',id_viaje:primero.id_viaje }] });
        assert.equal(invalido.status,400);
        const preparadaAjuste = await request(ajusteRuta+'/enviar','POST',{version:ajustes.body.version});
        assert.equal(preparadaAjuste.status,200,JSON.stringify(preparadaAjuste.body));
        const confirmadaAjuste = await request(ajusteRuta+'/confirmar','POST',{version:preparadaAjuste.body.version});
        const facturaAjuste = await request('/facturas-cliente','POST',{ id_empresa:1, id_liquidaciones:[ajustes.body.id_liquidacion], numero_factura:'AJUSTES-1',fecha_emision:'2026-10-10' });
        assert.equal(facturaAjuste.status,201,JSON.stringify(facturaAjuste.body));
        assert.equal(facturaAjuste.body.subtotal,'22.45');
        assert.equal(facturaAjuste.body.valor_neto,'22.43');
        await request('/facturas-cliente/'+facturaAjuste.body.id_factura+'/anular','POST',{motivo:'Prueba terminada'});
        await request(ajusteRuta+'/anular','POST',{version:confirmadaAjuste.body.version,motivo:'Prueba terminada'});
        await isolated.query('UPDATE gasolinera SET agente_retencion=false WHERE id_gasolinera=1');
        const creada = await create();
        assert.equal(creada.status, 201, JSON.stringify(creada.body));
        let actual = creada.body;
        const id = actual.id_liquidacion;
        const route = "/liquidaciones/" + id;
        const get = async () => (await request(route)).body;
        const update = (ids, extras = {}) => request(route, "PUT", { ...periodo, id_detalles_viaje: ids, version: actual.version, ...extras });
        assert.equal(actual.estado, "BORRADOR");
        assert.equal(actual.total_liquidacion, "2.45");
        assert.equal(actual.retencion, "0.00");
        assert.equal(actual.recargo, "0.00");
        assert.equal(actual.detalles[0].tarifa_aplicada, "0.0350");
        assert.deepEqual(await get(), actual);
        assert.equal((await preview()).body.cantidad, 0);
        assert.ok((await preview({ ...periodo, id_liquidacion: id })).body.entregas.every((d) => d.seleccionada));
        assert.equal((await create()).status, 409);
        assert.equal((await request(`/viajes/${primero.id_viaje}/anular`, "POST", { motivo: "Reservado" })).status, 409);
        // Mantener una entrega conserva su detalle de liquidación y libera la otra.
        const editada = await update([idA], { observacion: "Selección corregida" });
        assert.equal(editada.status, 200, JSON.stringify(editada.body));
        actual = editada.body;
        assert.equal(actual.total_liquidacion, "2.10");
        assert.equal(actual.detalles[0].id_detalle_liquidacion, creada.body.detalles[0].id_detalle_liquidacion);
        assert.equal((await preview()).body.entregas[0].id_detalle_viaje, idB);
        assert.equal((await update([idA], { version: 1 })).status, 409);
        const seleccionExplicita = await create({ ...periodo, id_detalles_viaje: [idB] });
        assert.equal(seleccionExplicita.status, 201);
        assert.equal((await update([idA, idB])).status, 409);
        assert.deepEqual(await get(), actual);
        // Libera la selección sin borrar la cabecera del borrador.
        actual = (await update([])).body;
        assert.equal(actual.total_galones, "0.00");
        assert.equal(actual.detalles.length, 0);
        assert.equal((await request(route + "/enviar", "POST", { version: actual.version })).status, 409);
        const count = async () => (await isolated.query("SELECT count(*)::int n FROM liquidacion")).rows[0].n;
        const antes = await count();
        const falloDetalle = t.mock.method(detalleModel, "create", async () => { throw new Error("Fallo simulado en detalle"); });
        assert.equal((await create({ ...periodo, id_detalles_viaje: [idA] })).status, 500);
        falloDetalle.mock.restore();
        assert.equal(await count(), antes);
        assert.equal((await preview()).body.cantidad, 1);
        actual = (await update([idA])).body;
        // Cambio de gasolinera: elimina las entregas anteriores antes de cambiar la cabecera.
        const falloTotales = t.mock.method(liquidacionModel, "recalcularTotales", async () => { throw new Error("Fallo simulado en totales"); });
        assert.equal((await update([idOtra], { id_gasolinera: 2 })).status, 500);
        falloTotales.mock.restore();
        assert.deepEqual(await get(), actual);
        const cambiado = await update([idOtra], { id_gasolinera: 2 });
        assert.equal(cambiado.status, 200, JSON.stringify(cambiado.body));
        actual = cambiado.body;
        assert.equal(actual.total_liquidacion, "1.60");
        assert.equal((await preview()).body.cantidad, 1);
        // Dos creaciones por la misma entrega: solo una puede reservarla.
        const concurrentes = await Promise.all([create({ ...periodo, id_detalles_viaje: [idA] }), create({ ...periodo, id_detalles_viaje: [idA] })]);
        assert.deepEqual(concurrentes.map((r) => r.status).sort(), [201, 409]);
        const editadas = await Promise.all([update([idOtra], { id_gasolinera: 2 }), update([idOtra], { id_gasolinera: 2 })]);
        assert.deepEqual(editadas.map((r) => r.status).sort(), [200, 409]);
        actual = await get();
        assert.equal((await request("/liquidaciones?estado=BORRADOR&id_gasolinera=2&periodo_desde=2026-10-09&periodo_hasta=2026-10-09&limit=1&offset=0")).body[0].id_liquidacion, id);
        assert.equal((await request("/liquidaciones?periodo_desde=2027-01-01")).body.length, 0);
        const action = (nombre, data = { version: actual.version }) => request(route + "/" + nombre, "POST", data);
        assert.equal((await action("confirmar")).status, 409);
        assert.equal((await action("enviar", { version: actual.version - 1 })).status, 409);
        const antesEnvio = actual;
        // Totales corruptos no se corrigen silenciosamente al enviar.
        await isolated.query("UPDATE liquidacion SET total_liquidacion=999 WHERE id_liquidacion=$1", [id]);
        assert.equal((await action("enviar")).status, 409);
        await isolated.query("UPDATE liquidacion SET total_liquidacion=valor_transporte WHERE id_liquidacion=$1", [id]);
        const envios = await Promise.all([action("enviar"), action("enviar")]);
        assert.deepEqual(envios.map((r) => r.status).sort(), [200, 409]);
        actual = await get();
        assert.equal(actual.estado, "PREPARADA");
        assert.equal(actual.version, antesEnvio.version + 1);
        assert.ok(actual.fecha_envio);
        assert.deepEqual(actual.detalles, antesEnvio.detalles);
        assert.equal(actual.total_liquidacion, antesEnvio.total_liquidacion);
        assert.equal((await request(route, "DELETE", { version: actual.version })).status, 409);
        assert.equal((await action("enviar")).status, 409);
        assert.equal((await update([idOtra], { id_gasolinera: 2 })).status, 409);
        assert.equal((await preview({ ...periodo, id_gasolinera: 2, id_liquidacion: id })).status, 409);
        const preparada = actual;
        const reaperturas = await Promise.all([action('reabrir'), action('reabrir')]);
        assert.deepEqual(reaperturas.map(r => r.status).sort(), [200, 409]);
        actual = await get();
        assert.equal(actual.estado, 'BORRADOR');
        assert.equal(actual.fecha_envio, null);
        assert.deepEqual(actual.detalles, preparada.detalles);
        assert.equal(actual.historial[0].estado_anterior, 'PREPARADA');
        assert.equal(actual.historial[0].estado_nuevo, 'BORRADOR');
        assert.ok(actual.historial[0].id_usuario);
        assert.equal((await action('reabrir')).status, 409);
        assert.equal((await action('enviar', { version: preparada.version })).status, 409);
        const reparada = await action('enviar');
        assert.equal(reparada.status, 200, JSON.stringify(reparada.body));
        actual = reparada.body;
        assert.equal(actual.historial.length, 3);
        // Si falla la lectura de respuesta, la transición completa se revierte.
        const falloConsulta = t.mock.method(liquidacionModel, "findById", async () => { throw new Error("Fallo tras transición"); });
        assert.equal((await action("confirmar")).status, 500);
        falloConsulta.mock.restore();
        assert.deepEqual(await get(), actual);
        const confirmada = await action("confirmar");
        assert.equal(confirmada.status, 200, JSON.stringify(confirmada.body));
        actual = confirmada.body;
        assert.equal(actual.estado, "CONFIRMADA");
        assert.equal((await action("reabrir")).status, 409);
        assert.ok(new Date(actual.fecha_confirmacion) >= new Date(actual.fecha_envio));
        assert.equal((await action("confirmar")).status, 409);
        assert.equal((await update([idOtra], { id_gasolinera: 2 })).status, 409);
        const copia = (await request(route)).body.detalles;
        const datosFactura = { id_empresa:actual.id_empresa, id_liquidaciones:[id], numero_factura: 'LIQ-TEST', fecha_emision: '2026-10-10', fecha_vencimiento: '2026-11-10' };
        const facturar = (data = datosFactura) => request('/facturas-cliente', 'POST', data, operador);
        const facturasSimultaneas = await Promise.all([facturar(), facturar({ ...datosFactura, numero_factura: 'LIQ-DUP' })]);
        assert.deepEqual(facturasSimultaneas.map(r => r.status).sort(), [201,409]);
        const factura = facturasSimultaneas.find(r => r.status === 201).body;
        assert.equal(factura.valor_neto, actual.total_liquidacion);
        assert.equal(factura.saldo, '1.60');
        assert.equal(factura.estado_cobro, 'PENDIENTE');
        assert.equal((await facturar({ ...datosFactura, subtotal: 0 })).status, 400);
        assert.equal((await action('anular', { version: actual.version, motivo: 'Prueba' })).status, 409);
        const invoiceRoute = '/facturas-cliente/' + factura.id_factura;
        const cobrar = monto => request('/cobros-cliente', 'POST', { id_factura: factura.id_factura, fecha_pago:'2026-10-10', monto, forma_pago:'EFECTIVO' }, operador);
        const parcial = await cobrar('0.60');
        assert.equal(parcial.status, 201, JSON.stringify(parcial.body));
        assert.equal(parcial.body.factura.saldo, '1.00');
        assert.equal(parcial.body.factura.estado_cobro, 'PARCIAL');
        assert.equal((await request(invoiceRoute+'/anular','POST',{motivo:'Prueba'})).status,409);
        const concurrenciaCobros = await Promise.all([cobrar('1.00'),cobrar('1.00')]);
        assert.deepEqual(concurrenciaCobros.map(r=>r.status).sort(),[201,409]);
        const completo = concurrenciaCobros.find(r=>r.status===201).body;
        assert.equal(completo.factura.saldo,'0.00');
        assert.equal(completo.factura.estado_cobro,'COBRADA');
        assert.equal((await cobrar('0.01')).status,409);
        const detalleFactura = (await request(invoiceRoute)).body;
        assert.equal(detalleFactura.cobros.length,2);
        assert.equal(detalleFactura.entregas.length,1);
        assert.equal((await request('/facturas-cliente?estado_cobro=COBRADA')).body.length,1);
        assert.equal((await request('/cobros-cliente?id_factura='+factura.id_factura)).body.length,2);
        const anularCobro = idPago => request('/cobros-cliente/'+idPago+'/anular','POST',{motivo:'Error de registro'},operador);
        assert.equal((await anularCobro(completo.id_pago)).body.factura.saldo,'1.00');
        assert.equal((await anularCobro(completo.id_pago)).status,409);
        assert.equal((await anularCobro(parcial.body.id_pago)).body.factura.saldo,'1.60');
        assert.equal((await request(invoiceRoute+'/anular','POST',{motivo:'Corrección'},operador)).status,200);
        assert.equal((await cobrar('0.01')).status,409);
        assert.equal((await request(invoiceRoute)).body.saldo,'0.00');
        assert.equal((await facturar({ ...datosFactura,numero_factura:factura.numero_factura })).status,409);
        const reemplazo = await facturar({ ...datosFactura,numero_factura:'LIQ-REEMPLAZO' });
        assert.equal(reemplazo.status,201,JSON.stringify(reemplazo.body));
        assert.notEqual(reemplazo.body.id_factura,factura.id_factura);
        assert.equal((await action('anular',{version:actual.version,motivo:'Prueba'})).status,409);
        assert.equal((await request('/facturas-cliente/'+reemplazo.body.id_factura+'/anular','POST',{motivo:'Corrección'})).status,200);
        await assert.rejects(isolated.query('DELETE FROM factura WHERE id_factura=$1',[factura.id_factura]),{constraint:'factura_cliente_historial'});
        await assert.rejects(isolated.query('UPDATE pago SET monto=99 WHERE id_pago=$1',[parcial.body.id_pago]),{constraint:'cobro_cliente_historial'});
        assert.equal((await action("anular", { version: actual.version, motivo: " " })).status, 400);
        const antesAnular = await count();
        const anulada = await action("anular", { version: actual.version, motivo: " Corrección " });
        assert.equal(anulada.status, 200, JSON.stringify(anulada.body));
        actual = anulada.body;
        assert.equal(actual.estado, "ANULADA");
        assert.equal((await facturar({ ...datosFactura, numero_factura: "NO-ANULADA" })).status,409);
        assert.equal(actual.motivo_anulacion, "Corrección");
        assert.ok(actual.fecha_anulacion);
        assert.equal(await count(), antesAnular);
        assert.equal((await action("anular", { version: actual.version, motivo: "Otra vez" })).status, 409);
        assert.equal((await request(route, "DELETE", { version: actual.version })).status, 409);
        assert.equal((await update([idOtra], { id_gasolinera: 2 })).status, 409);
        assert.equal((await preview({ ...periodo, id_gasolinera: 2 })).body.cantidad, 1);
        const reemplazoManual = await create({ ...periodo, id_gasolinera: 2 });
        assert.equal(reemplazoManual.status, 201);
        assert.deepEqual((await request(route)).body.detalles, copia);
        // Liquidar y anular el mismo viaje comparten el candado: nunca pueden ganar ambos.
        const carreraViaje = await Promise.all([
            create({ ...periodo, periodo_inicio: "2026-10-10", periodo_fin: "2026-10-10",
                id_detalles_viaje: [fuera.detalles[0].id_detalle_viaje] }),
            request(`/viajes/${fuera.id_viaje}/anular`, "POST", { motivo: "Prueba concurrente" })
        ]);
        assert.ok((carreraViaje[0].status === 201 && carreraViaje[1].status === 409)
            || (carreraViaje[0].status === 409 && carreraViaje[1].status === 200));
        // Eliminar un borrador libera entregas y revierte la eliminación de detalles si falla.
        const borrador = reemplazoManual.body;
        const borrarRuta = "/liquidaciones/" + borrador.id_liquidacion;
        const falloBorrar = t.mock.method(liquidacionModel, "remove", async () => { throw new Error("Fallo al eliminar cabecera"); });
        assert.equal((await request(borrarRuta, "DELETE", { version: borrador.version })).status, 500);
        falloBorrar.mock.restore();
        assert.deepEqual((await request(borrarRuta)).body, borrador);
        assert.equal((await request(borrarRuta, "DELETE", { version: borrador.version + 1 })).status, 409);
        assert.equal((await request(borrarRuta, "DELETE", { version: borrador.version })).status, 200);
        assert.equal((await request(borrarRuta)).status, 404);
        assert.equal((await preview({ ...periodo, id_gasolinera: 2 })).body.cantidad, 1);
        assert.equal((await isolated.query("SELECT count(*)::int n FROM detalle_liquidacion WHERE id_liquidacion=$1", [borrador.id_liquidacion])).rows[0].n, 0);
        // El borrador rechaza anulación por HTTP y también mediante SQL directo.
        let nueva = (await create({ ...periodo, id_gasolinera: 2 })).body;
        const nuevaRuta = "/liquidaciones/" + nueva.id_liquidacion;
        const intento = await request(nuevaRuta + "/anular", "POST", { version: nueva.version, motivo: "Descartada" });
        assert.equal(intento.status, 409);
        assert.deepEqual((await request(nuevaRuta)).body, nueva);
        await assert.rejects(isolated.query(`UPDATE liquidacion SET estado='ANULADA', version=version+1,
            fecha_anulacion=clock_timestamp(), motivo_anulacion='Intento directo' WHERE id_liquidacion=$1`,
            [nueva.id_liquidacion]), { code: "23514", constraint: "liquidacion_transicion" });
        assert.deepEqual((await request(nuevaRuta)).body, nueva);
        // Enviada sí permite anular; confirmada se verifica antes en esta misma prueba.
        nueva = (await request(nuevaRuta + "/enviar", "POST", { version: nueva.version })).body;
        const respuesta = await request(nuevaRuta + "/anular", "POST", { version: nueva.version, motivo: "Descartada" });
        assert.equal(respuesta.status, 200, JSON.stringify(respuesta.body));
        assert.equal(respuesta.body.estado, "ANULADA");
        assert.equal((await request("/liquidaciones/999999/enviar", "POST", { version: 1 })).status, 404);
        assert.equal((await request("/liquidaciones/999999")).status, 404);
        assert.equal((await request("/liquidaciones/abc")).status, 400);
        assert.equal((await request("/liquidaciones/999999", "PUT", { ...periodo, version: 1, id_detalles_viaje: [] })).status, 404);
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        pool.query = originalQuery;
        pool.connect = originalConnect;
        await isolated.end();
        await admin.query("ROLLBACK");
        await admin.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
        admin.release();
        await pool.end();
    }
});
