const { createAuthenticatedFetch } = require("./helpers/authenticated-fetch");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

test("Gastos y cargas: decimal, referencias, rollback, odómetro y anulaciones concurrentes", async () => {
    const pool = require("../src/config/database");
    const connect = pool.connect, query = pool.query;
    const admin = await pool.connect();
    const schema = "gastos_test_" + process.pid;
    const isolated = new Pool({ ...pool.options, password: pool.options.password, options: "-c search_path=" + schema + ",public" });
    let server;
    try {
        await admin.query("BEGIN");
        await admin.query("CREATE SCHEMA " + schema);
        await admin.query("SET LOCAL search_path TO " + schema + ",public");
        await admin.query(fs.readFileSync(path.join(__dirname,"../../database/schema.sql"),"utf8"));
        await admin.query(`INSERT INTO vehiculo(placa,capacidad_transporte,capacidad_combustible) VALUES ('G1',100,150),('G2',100,150);
            INSERT INTO proveedor(nombre) VALUES ('Combustible pruebas'),('Mechita');
            INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('C','C','DIARIO_FIJO');
            INSERT INTO configuracion_viatico(importe_diario,fecha_inicio) VALUES (12,'2026-01-01');
            INSERT INTO viatico_chofer(id_chofer,id_configuracion_viatico,fecha,importe_diario_aplicado,total)
            VALUES (1,1,'2026-10-01',12,12);
            INSERT INTO terminal(nombre) VALUES ('T'); INSERT INTO gasolinera(nombre) VALUES ('G'); UPDATE modalidad_tarifa_gasolinera SET fecha_inicio='1900-01-01';
            INSERT INTO producto_transportado(nombre,unidad_medida) VALUES ('Diesel','galón');
            INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio) VALUES (1,1,0.04,'2026-01-01');
            INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio) VALUES (35,35,'2026-01-01');
            INSERT INTO configuracion_combustible(consumo_galones_km,precio_por_galon,fecha_inicio) VALUES (0.1,3,'2026-01-01');
            INSERT INTO trayecto(nombre,id_terminal_origen,id_gasolinera_destino,kilometros) VALUES ('T → G',1,1,50);
            INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) VALUES (1,0,'2026-01-01');`);
        await admin.query("COMMIT");
        pool.connect = isolated.connect.bind(isolated); pool.query = isolated.query.bind(isolated);
        const authenticatedFetch = await createAuthenticatedFetch(pool);
        server = require("../src/app").listen(0,"127.0.0.1");
        await new Promise(resolve => server.once("listening",resolve));
        const req = async (route,method="GET",body) => {
            const r = await authenticatedFetch(`http://127.0.0.1:${server.address().port}/api${route}`,{
                method,headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)
            });
            return {status:r.status,body:await r.json()};
        };
        assert.equal((await req('/gastos','POST',{monto:10,fecha:'2026-10-01'})).status,400);
        assert.equal((await req('/gastos','POST',{id_tipo_gasto:3,descripcion:'Mouse',monto:10,fecha:'2026-10-01'})).status,400);
        const gasto = {fecha:"2026-10-01",monto:"12.00",descripcion:"Agua para oficina"};
        const g = await req("/gastos","POST",gasto);
        assert.equal(g.status,201,JSON.stringify(g));
        assert.equal(g.body.id_vehiculo,null);
        assert.equal(g.body.id_tipo_gasto,undefined);
        assert.equal(g.body.fecha,"2026-10-01");
        assert.equal((await req('/gastos')).body[0].nombre_tipo_gasto,'Gastos adicionales');
        assert.equal((await req('/tarifas')).body[0].nombre_gasolinera,'G');
        assert.equal((await req('/tarifas')).body[0].nombre_terminal,'T');
        assert.equal((await req('/configuraciones-peaje-trayecto')).body[0].nombre_trayecto,'T → G');
        for (const patch of [{monto:0},{fecha:"2026-02-30"},{id_vehiculo:999},{id_proveedor:999},
            {id_viaje:999},{tipo_gasto:"COMBUSTIBLE"},{id_viatico_chofer:1},{origen:"VIATICO",id_viatico_chofer:999}]) {
            assert.equal((await req("/gastos","POST",{...gasto,...patch})).status,400,JSON.stringify(patch));
        }
        const viatico = await req("/gastos","POST",{...gasto,origen:"VIATICO",id_viatico_chofer:1});
        assert.equal(viatico.status,400,JSON.stringify(viatico));
        const viaje = await req("/viajes","POST",{id_vehiculo:1,id_chofer:1,
            fecha_inicio:"2026-10-03",
            tramos:[{orden:1,id_trayecto:1}],detalles:[{id_terminal:1,id_gasolinera:1,id_producto_transportado:1,galones:"50"}]});
        assert.equal(viaje.status,201,JSON.stringify(viaje));
        const idViaje = viaje.body.id_viaje;
        assert.equal((await req("/gastos","POST",{...gasto,id_viaje:idViaje,id_vehiculo:2})).status,400);
        assert.equal((await req("/gastos","POST",{...gasto,id_viaje:idViaje})).status,400);
        assert.equal((await req(`/gastos?adicionales=true&id_viaje=${idViaje}`)).status,400);
        const peaje = await req("/gastos","POST",{...gasto,origen:"PEAJE",id_viaje:idViaje});
        assert.equal(peaje.status,400,JSON.stringify(peaje));
        assert.equal((await req(`/gastos?id_viaje=${idViaje}`)).status,400);
        assert.equal((await req(`/viajes/${idViaje}/anular`,"POST",{motivo:"Corrección"})).status,200);
        const carga = {id_proveedor:1,pagado:false,id_vehiculo:1,fecha_hora:"2026-10-02",kilometraje_odometro:"1000",
            galones:"10.1234",monto:"31.62",tanque_lleno:true,numero_comprobante:"F-001"};
        const ruta = "/abastecimientos-combustible";
        const a = await req(ruta,"POST",carga);
        assert.equal(a.status,201,JSON.stringify(a));
        assert.equal(a.body.monto,"31.62");
        assert.equal(a.body.fecha_hora,"2026-10-02T00:00:00");
        assert.equal(a.body.id_gasto,undefined);
        assert.equal(a.body.numero_comprobante,'F-001');
        const facturaOriginal = (await isolated.query(`SELECT f.id_factura_proveedor FROM abastecimiento_factura af
            JOIN factura_proveedor f USING(id_factura_proveedor) WHERE af.id_abastecimiento_combustible=$1`,
            [a.body.id_abastecimiento_combustible])).rows[0].id_factura_proveedor;
        const editada = await req(`${ruta}/${a.body.id_abastecimiento_combustible}`, 'PUT', {
            ...carga, fecha_hora:'2026-10-02T09:30', kilometraje_odometro:'1000', galones:'9.5000',
            monto:'28.50', tanque_lleno:false, numero_comprobante:'F-001-CORREGIDA'
        });
        assert.equal(editada.status,200,JSON.stringify(editada));
        assert.equal(editada.body.fecha_hora,'2026-10-02T09:30:00');
        assert.equal(editada.body.numero_comprobante,'F-001-CORREGIDA');
        assert.equal(editada.body.galones,'9.5000');
        const facturaEditada = (await isolated.query(`SELECT f.id_factura_proveedor,f.numero_factura,f.total,d.total_linea
            FROM abastecimiento_factura af JOIN factura_proveedor f USING(id_factura_proveedor)
            JOIN detalle_factura_proveedor d USING(id_factura_proveedor)
            WHERE af.id_abastecimiento_combustible=$1`, [a.body.id_abastecimiento_combustible])).rows[0];
        assert.equal(facturaEditada.id_factura_proveedor,facturaOriginal,'la edición conserva la factura vinculada');
        assert.equal(facturaEditada.numero_factura,'F-001-CORREGIDA');
        assert.equal(facturaEditada.total,'28.50');
        assert.equal(facturaEditada.total_linea,'28.50');
        const restaurada = await req(`${ruta}/${a.body.id_abastecimiento_combustible}`, 'PUT', carga);
        assert.equal(restaurada.status,200,JSON.stringify(restaurada));
        assert.equal(restaurada.body.numero_comprobante,'F-001');
        const estadoIgnorado = await req(`${ruta}/${a.body.id_abastecimiento_combustible}`, 'PUT', {
            ...carga, estado:'ANULADO'
        });
        assert.equal(estadoIgnorado.status,200,'los campos de estado enviados no deben anular ni impedir la edición');
        assert.equal(estadoIgnorado.body.estado,'REGISTRADO');
        assert.equal((await req('/gastos')).body.length,1,'La carga no crea gastos');
        for (const patch of [{tanque_lleno:"true"},{galones:0},{kilometraje_odometro:-1},{id_vehiculo:999},
            {monto:0},{id_gasto:1},{fecha_hora:"2026-10-03T25:00"},{galones:"999999999",id_vehiculo:2},
            {monto:"0.001",id_vehiculo:2}]) {
            assert.equal((await req(ruta,"POST",{...carga,...patch})).status,400,JSON.stringify(patch));
        }
        // El orden del odómetro se controla en ambos sentidos para altas retroactivas.
        for (const patch of [{fecha_hora:"2026-10-01",kilometraje_odometro:1001},
            {fecha_hora:"2026-10-03",kilometraje_odometro:999},{}]) {
            assert.equal((await req(ruta,"POST",{...carga,...patch})).status,409);
        }
        assert.equal((await req(ruta,"POST",{...carga,fecha_hora:"2026-10-01",kilometraje_odometro:900,tanque_lleno:false,numero_comprobante:"F-002"})).status,201);
        const counts = async () => (await isolated.query("SELECT (SELECT count(*)::int FROM gasto) gastos,(SELECT count(*)::int FROM abastecimiento_combustible) cargas")).rows[0];
        const antes = await counts();
        // Simula un error después de crear la factura: factura y carga no debe quedar guardado.
        const modelo = require("../src/models/abastecimiento_combustible.model");
        const create = modelo.create;
        try {
            modelo.create = async () => { throw new Error("Fallo simulado al guardar carga"); };
            assert.equal((await req(ruta,"POST",{...carga,id_vehiculo:2,numero_comprobante:"F-003"})).status,500);
        } finally { modelo.create = create; }
        assert.deepEqual(await counts(),antes);
        const simultaneas = await Promise.all([1,2].map(() => req(ruta,"POST",{...carga,id_vehiculo:2,numero_comprobante:"F-003"})));
        assert.deepEqual(simultaneas.map(r=>r.status).sort(),[201,409]);
        const { kilometraje_odometro, ...sinLectura } = carga;
        const { movimientos, saldoParaViaje } = require("../src/services/control_combustible.service");
        const verCarga = async () => (await movimientos(1)).filter(m =>
            m.tipo === 'ABASTECIMIENTO' && m.referencia === a.body.id_abastecimiento_combustible);
        const pendientes = await verCarga();
        assert.equal(pendientes.length,1);
        assert.equal(pendientes[0].incluido_en_saldo,false);
        assert.equal(pendientes[0].galones,carga.galones);
        assert.equal(await saldoParaViaje(isolated,1,"2026-10-03",null),null);
        await isolated.query("UPDATE vehiculo SET capacidad_combustible=150 WHERE id_vehiculo=1; INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial) VALUES (1,'2026-10-01',0)");
        const contabilizadas = await verCarga();
        assert.equal(contabilizadas.length,1);
        assert.equal(contabilizadas[0].incluido_en_saldo,true);
        const tanqueAntes = await saldoParaViaje(isolated,1,"2026-10-03",null);
        const sinOdometro = await req(ruta,"POST",{...sinLectura,fecha_hora:"2026-10-03T09:15",tanque_lleno:false,numero_comprobante:"F-SIN-ODOMETRO"});
        assert.equal(sinOdometro.status,201);
        assert.equal(sinOdometro.body.kilometraje_odometro,null);
        assert.equal(sinOdometro.body.fecha_hora,"2026-10-03T09:15:00");
        const documento = await isolated.query(`SELECT f.total FROM abastecimiento_factura af
            JOIN factura_proveedor f USING (id_factura_proveedor) WHERE af.id_abastecimiento_combustible=$1`,
            [sinOdometro.body.id_abastecimiento_combustible]);
        assert.equal(documento.rows[0].total,carga.monto);
        const tanqueDespues = await saldoParaViaje(isolated,1,"2026-10-03",null);
        assert.equal(Number(tanqueAntes.saldo),150);
        assert.equal((Number(tanqueDespues.saldo)-Number(tanqueAntes.saldo)).toFixed(4),carga.galones);
        const llenaTarde = await req(ruta,"POST",{...sinLectura,fecha_hora:"2026-10-03T10:30",tanque_lleno:true,numero_comprobante:"F-LLENO"});
        assert.equal(llenaTarde.status,201,JSON.stringify(llenaTarde));
        const posterior = await req(ruta,"POST",{...sinLectura,fecha_hora:"2026-10-03T12:00",galones:"5",monto:"15",tanque_lleno:false,numero_comprobante:"F-POSTERIOR"});
        assert.equal(posterior.status,201,JSON.stringify(posterior));
        assert.equal(Number((await saldoParaViaje(isolated,1,"2026-10-03",null)).saldo),155);
        assert.equal((await req(ruta+"?id_vehiculo=1&fecha_desde=2026-10-02&fecha_hasta=2026-10-02")).body.length,1);
        assert.equal((await req("/gastos?origen=VIATICO&id_viatico_chofer=1")).status,400);
        for (const q of ["?limit=201","?offset=-1","?estado=ACTIVO","?fecha_desde=2026-10-03&fecha_hasta=2026-10-01"]) {
            assert.equal((await req(ruta+q)).status,400);
        }
        assert.equal((await req(ruta+"/999")).status,404);
        assert.equal((await req("/gastos/999/anular","POST",{motivo:"Error"})).status,404);
        assert.equal((await req(ruta+`/${a.body.id_abastecimiento_combustible}/anular`,"POST",{})).status,400);
        const anuladas = await Promise.all([
            req(`${ruta}/${a.body.id_abastecimiento_combustible}/anular`,"POST",{motivo:"Corrección"}),
            req(`${ruta}/${a.body.id_abastecimiento_combustible}/anular`,"POST",{motivo:"Corrección"})
        ]);
        assert.deepEqual(anuladas.map(r=>r.status).sort(),[200,409]);
        assert.equal((await req(`${ruta}/${a.body.id_abastecimiento_combustible}`)).body.estado,"ANULADO");
        assert.equal((await req(`${ruta}/${a.body.id_abastecimiento_combustible}`, 'PUT', carga)).status,409,
            'un abastecimiento anulado no se puede editar');
        assert.equal((await req(`/gastos/${g.body.id_gasto}`)).body.estado,"REGISTRADO");
        assert.equal((await req(ruta+"?id_vehiculo=1&estado=ANULADO")).body.length,1);
        assert.equal((await req(ruta,"POST",{...carga,numero_comprobante:"F-004"})).status,201); // Reemplazar una carga anulada.
        assert.equal((await req(`/gastos/${g.body.id_gasto}/anular`,"POST",{motivo:"Duplicado"})).status,200);
        assert.equal((await req(`/gastos/${g.body.id_gasto}/anular`,"POST",{motivo:"Duplicado"})).status,409);
        const recibo = await req(ruta,'POST',{
            id_vehiculo:1,id_proveedor:2,fecha_hora:'2026-10-05T08:15',galones:'8',monto:'24',
            tanque_lleno:false,numero_comprobante:'M-001',recibo_mechita:true
        });
        assert.equal(recibo.status,201,JSON.stringify(recibo));
        const reciboEditado = await req(`${ruta}/${recibo.body.id_abastecimiento_combustible}`,'PUT',{
            id_vehiculo:1,id_proveedor:2,fecha_hora:'2026-10-05T09:45',galones:'8.5000',monto:'25.50',
            tanque_lleno:false,numero_comprobante:'M-001-CORREGIDO'
        });
        assert.equal(reciboEditado.status,200,JSON.stringify(reciboEditado));
        assert.equal(reciboEditado.body.id_recibo_mechita,recibo.body.id_recibo_mechita,
            'la edición actualiza el recibo existente, no crea otro');
        assert.deepEqual((await isolated.query(`SELECT numero,to_char(fecha,'YYYY-MM-DD') AS fecha FROM recibo_mechita WHERE id_recibo_mechita=$1`,
            [recibo.body.id_recibo_mechita])).rows[0], {numero:'M-001-CORREGIDO',fecha:'2026-10-05'});
        assert.equal((await req(`${ruta}/${recibo.body.id_abastecimiento_combustible}`,'PUT',{
            id_vehiculo:1,id_proveedor:1,fecha_hora:'2026-10-05T09:45',galones:'8.5',monto:'25.50',
            tanque_lleno:false,numero_comprobante:'F-CAMBIO-TIPO'
        })).status,409,'no se permite convertir un recibo Mechita en factura normal');
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        pool.connect = connect; pool.query = query;
        await isolated.end();
        await admin.query("ROLLBACK");
        await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        admin.release();
        await pool.end();
    }
});
