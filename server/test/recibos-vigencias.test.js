const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const pool = require('../src/config/database');

test('Recibos sin facturas ni pagos y altas históricas sin solapamiento', async t => {
    const schema = 'recibos_test_' + process.pid;
    const admin = await pool.connect();
    const db = new Pool({ ...pool.options, password: pool.options.password, options: '-c search_path=' + schema + ',public' });
    try {
        await admin.query('CREATE SCHEMA ' + schema);
        await admin.query('SET search_path TO ' + schema + ',public');
        for (const file of ['schema.sql', 'seed.sql'])
            await admin.query(fs.readFileSync(path.join(__dirname, '../../database', file), 'utf8'));
        t.mock.method(pool, 'connect', db.connect.bind(db));
        t.mock.method(pool, 'query', db.query.bind(db));
        const first = async sql => (await db.query(sql)).rows[0];
        const { id_usuario: user } = await first("INSERT INTO usuario(nombre_usuario,nombre,password_hash,id_rol) VALUES ('prueba.recibo','Prueba','hash',1) RETURNING id_usuario");
        const { id_proveedor } = await first("INSERT INTO proveedor(nombre) VALUES ('Mechita') RETURNING id_proveedor");
        const { id_vehiculo } = await first('SELECT id_vehiculo FROM vehiculo LIMIT 1');
        const { revisar } = require('../src/services/vigencias_trayecto.service');
        const guardarVigencia = async (id, datos) => {
            const vista = await revisar(id, datos);
            return revisar(id, { ...datos, version: vista.version }, user);
        };
        const { id_trayecto: id } = await first(`INSERT INTO trayecto(id_terminal_origen,id_terminal_destino,kilometros,estado)
            SELECT a.id_terminal,b.id_terminal,10,true FROM terminal a CROSS JOIN terminal b
            WHERE a.id_terminal<>b.id_terminal AND NOT EXISTS (SELECT FROM trayecto t
                WHERE t.id_terminal_origen=a.id_terminal AND t.id_terminal_destino=b.id_terminal)
            LIMIT 1 RETURNING id_trayecto`);
        const datos = { concepto:'peaje', operacion:'completar', desde:'2020-12-01T00:00', importe:'0', motivo:'Viaje anterior' };
        await db.query("INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,vigente_desde) VALUES ($1,5,'2026-12-05 09:30')",[id]);
        const { motivo, ...sinMotivo } = datos;
        const previaPeaje = await revisar(id, sinMotivo);
        assert.equal(previaPeaje.propuesta.hasta, '2026-12-05 09:30:00.000000');
        const vigente = require('../src/models/configuracion_peaje_trayecto.model').findVigenteForShare;
        assert.equal(await vigente(db,id,'2026-12-02 23:59:59'), null);
        await assert.rejects(revisar(id, {...sinMotivo,version:previaPeaje.version}, user), /motivo para guardar/);
        await assert.rejects(revisar(id,{...datos,version:'incorrecta'},user),{status:409});
        const alta = await revisar(id, { ...sinMotivo, motivo, version: previaPeaje.version }, user);
        assert.equal(Number((await vigente(db,id,'2026-12-02 23:59:59')).importe),0);
        assert.equal(Number((await vigente(db,id,alta.hasta)).importe),5);
        const ida = await first("SELECT id_trayecto FROM trayecto WHERE estado AND id_terminal_origen IS NOT NULL AND id_gasolinera_destino IS NOT NULL LIMIT 1");
        const inicialViatico = await guardarVigencia(ida.id_trayecto,{...datos,concepto:'viatico',desde:'2010-01-01T00:00',hasta:'2020-01-01T00:00',importe:'12'});
        const posterior = await guardarVigencia(ida.id_trayecto,{...datos,concepto:'viatico',desde:'2020-01-01T00:00',importe:'15'});
        const correccion = {...datos,concepto:'viatico',desde:'2019-12-02T00:00',operacion:'dividir',id_vigencia:inicialViatico.id};
        const corregido = await guardarVigencia(ida.id_trayecto,correccion);
        assert.equal(corregido.hasta,'2020-01-01 00:00:00.000000');
        const buscarViatico = async instante => (await db.query(`
            SELECT id_configuracion_viatico_trayecto id, importe FROM configuracion_viatico_trayecto
            WHERE id_trayecto=$1 AND reemplazada_en IS NULL AND tsrange(vigente_desde,vigente_hasta,'[)') @> $2::timestamp
        `, [ida.id_trayecto, instante])).rows[0];
        assert.equal((await buscarViatico('2019-12-01 23:59:59')).importe,'12.00');
        assert.deepEqual((await db.query(`SELECT importe, vigente_hasta::text, reemplazada_en IS NOT NULL AS reemplazada
            FROM configuracion_viatico_trayecto WHERE id_configuracion_viatico_trayecto=$1`,[inicialViatico.id])).rows[0],
            {importe:'12.00',vigente_hasta:'2020-01-01 00:00:00',reemplazada:true});
        assert.deepEqual(await buscarViatico('2019-12-02 23:59:59'),{id:corregido.id,importe:'0.00'});
        assert.deepEqual(await buscarViatico('2020-01-01 00:00:00'),{id:posterior.id,importe:'15.00'});
        await assert.rejects(revisar(ida.id_trayecto,correccion), /vigencia cambió/);
        await assert.rejects(revisar(id, {...datos,desde:'2020-12-02T00:00'}), /superpone/);
        await assert.rejects(revisar(id, {...datos,concepto:'viatico',desde:'2020-12-02T00:00'}), /gasolinera/);
        const totals = 'SELECT (SELECT count(*) FROM factura_proveedor) facturas,(SELECT count(*) FROM pago_proveedor) pagos';
        const before = await first(totals);
        const service = require('../src/services/costos_operativos.service');
        await db.query("UPDATE costo_viaje SET valor=5 WHERE tipo_costo='PEAJE' AND valor=0");
        await db.query("UPDATE viatico_chofer SET total=12 WHERE total=0");
        const rows = (await service.listar({desde:'2026-01-01',hasta:'2026-12-31'})).rows;
        const pendiente = rows.find(r=>r.situacion==='PENDIENTE_RESOLVER');
        const fecha = pendiente.fecha;
        const mes = {fecha_desde:fecha, fecha_hasta:fecha};
        const { consumoMensual } = require('../src/models/resumen.model');
        const inicial = await consumoMensual(mes);
        const data = {resolucion:'RECIBO_MECHITA',numero_recibo:'A1',fecha_recibo:fecha,costos:[{clave:pendiente.clave,importe:'10'}]};
        await service.resolver(data,user);
        assert.equal((await service.consultar(pendiente.clave)).situacion,'RECIBO_MECHITA');
        await assert.rejects(service.resolver(data,user),/resuelto/);
        const carga = {recibo_mechita:true,id_proveedor,id_vehiculo,fecha_hora:fecha,numero_comprobante:'A2',galones:'4',monto:'12',tanque_lleno:false};
        await require('../src/services/abastecimientos_combustible.service').createAbastecimiento(carga,user);
        const gasto = {recibo_mechita:true,fecha,numero_comprobante:'A3',descripcion:'Agua',monto:'3'};
        const gastos = require('../src/services/gastos.service');
        const antesDeGastoDirecto = await consumoMensual(mes);
        const directo = {pagado_por:'CAPECOMSIL',fecha,numero_comprobante:'DIRECTO',descripcion:'Agua',monto:'7'};
        const guardado = await gastos.createGasto(directo,user);
        assert.equal(guardado.pagado_por,'CAPECOMSIL');
        assert.equal(guardado.numero_recibo,null);
        assert.deepEqual(await consumoMensual(mes),antesDeGastoDirecto);
        assert.equal((await first(`SELECT monto FROM costo_real_operativo WHERE tipo='OPERATIVO' AND monto=7`)).monto,'7.00');
        await assert.rejects(gastos.createGasto({...directo,recibo_mechita:true},user),/no admite un recibo/);
        await gastos.createGasto(gasto,user);
        await assert.rejects(gastos.createGasto(gasto,user),/ya se registró/);
        assert.equal(Number((await first('SELECT sum(monto) total FROM detalle_recibo_mechita')).total),25);
        const cierre = await consumoMensual(mes);
        assert.equal(cierre.recibos.filter(r=>r.numero).length,3);
        assert.equal(cierre.recibos.length,(inicial.recibos?.length ?? 0)+3);
        assert.equal(Math.round((cierre.documentado-inicial.documentado)*100),2500);
        const { documentar } = require('../src/services/financiacion_mechita.service');
        const anticipo = {tipo:'ANTICIPO',fecha,numero:'A4',monto:'15',beneficiario:'Prueba'};
        await documentar(anticipo,user);
        await assert.rejects(documentar(anticipo,user),/ya se registró/);
        await require('../src/services/prestamos.service').guardar({tipo:'OTORGADO',persona:'Test',fecha,monto:'5',
            medio:'EFECTIVO',recibo_mechita:true,numero_recibo:'A5'},null,db,user);
        const trabajo = await require('../src/services/mantenimientos.service').createMantenimiento({
            id_vehiculo,clase:'CORRECTIVO',tipo:'Llantas',fecha_inicio:fecha,monto:'9',
            recibo_mechita:true,numero_comprobante:'A6',modalidad_pago:'DIRECTO'
        },user);
        assert.ok(trabajo.id_recibo_mechita);
        assert.equal(trabajo.pagos.length,0);
        const gastoSinNumero = await gastos.createGasto({fecha,monto:'2',descripcion:'Oficina'});
        const respaldo = {tipo:'RESPALDO',clave:'GASTO:'+gastoSinNumero.id_gasto,fecha,numero:'A7',monto:'2'};
        await documentar(respaldo,user);
        await assert.rejects(documentar({...respaldo,numero:'A8'},user),/ya tiene recibo/);
        assert.deepEqual(await first(totals),before);
        const proveedor = await first("INSERT INTO proveedor(nombre) VALUES('Flete de ensayo') RETURNING id_proveedor");
        const factura = await require('../src/services/documento_operativo.service').facturaYPago(db,{
            ...proveedor,fecha,numero_factura:'F-01',pagado:false
        },[{descripcion:'Flete',importe:'6'}]);
        await require('../src/services/pagos_proveedor.service').createPago({
            id_factura_proveedor:factura.id_factura_proveedor,fecha_pago:fecha,monto:'6',
            forma_pago:'EFECTIVO',recibo_mechita:true,numero_recibo:'A8'
        },user);
        const final = await consumoMensual(mes);
        assert.equal(Math.round((final.documentado-inicial.documentado)*100),6200);
        assert.equal(Number((await first('SELECT sum(monto) total FROM detalle_recibo_mechita')).total),62);
    } finally {
        t.mock.restoreAll();
        await db.end();
        await admin.query('ROLLBACK');
        await admin.query('SET search_path TO public');
        await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
        admin.release();
        await pool.end();
    }
});
