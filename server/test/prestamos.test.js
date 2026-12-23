const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');
const prestamos = require('../src/services/prestamos.service');
const cheques = require('../src/models/registro_cheques.model');
const resumen = require('../src/models/resumen.model');
const {createFacturaEnTransaccion} = require('../src/services/facturas_proveedor.service');

test('Préstamos, devoluciones, caja y compras en un esquema aislado', async () => {
    const client = await pool.connect();
    const db = {connect:async()=>({
        release(){},
        query:(sql,params)=>client.query(({BEGIN:'SAVEPOINT operacion',COMMIT:'RELEASE SAVEPOINT operacion',
            ROLLBACK:'ROLLBACK TO SAVEPOINT operacion'})[sql] || sql,params)
    })};
    try {
        await client.query('BEGIN');
        await client.query('CREATE SCHEMA prestamos_test_'+process.pid);
        await client.query('SET LOCAL search_path TO prestamos_test_'+process.pid+',public');
        await client.query(fs.readFileSync(path.join(__dirname,'../../database/schema.sql'),'utf8'));
        const pago = {fecha:'2026-02-01',medio:'CHEQUE',numero_cheque:'859'};
        const datos = {tipo:'RECIBIDO',fecha:'2026-01-31',persona:'Ejemplo',medio:'EFECTIVO',monto:'4000'};
        const crear = data => prestamos.guardar(data,null,db);
        const devuelto = await crear({...datos,devolucion:pago});
        assert.equal(devuelto.estado,'DEVUELTO');
        assert.equal(devuelto.saldo,'0.00');
        await assert.rejects(crear({...datos,devolucion:{...pago,fecha:'2026-01-01'}}),{status:400});
        await assert.rejects(crear({...datos,medio:'CHEQUE'}),{status:400});
        assert.equal((await prestamos.consultar(null,client)).length,1);
        const febrero = {fecha_desde:'2026-02-01',fecha_hasta:'2026-02-28'};
        assert.equal((await cheques.listar(febrero,client))[0].numero_cheque,'859');
        assert.deepEqual(await cheques.listarMeses(client),['2026-02']);
        const mes = await resumen.mensual(febrero,client);
        assert.equal(Number(mes.flujo_registrado),-4000);
        assert.equal(Number(mes.resultado),0);
        const otorgado = await crear({...datos,tipo:'OTORGADO',monto:'12.10'});
        const abonar = monto => prestamos.guardar({...pago,numero_cheque:'860',monto},otorgado.id_prestamo,db);
        assert.equal((await abonar('10')).saldo,'2.10');
        await assert.rejects(abonar('2.11'),{status:409});
        assert.equal((await abonar('2.10')).estado,'DEVUELTO');
        assert.equal((await cheques.listar(febrero,client)).length,1);
        const {rows:[usuario]} = await client.query(`INSERT INTO usuario(nombre_usuario,nombre,password_hash,id_rol)
            VALUES ('prueba.anular','Prueba','hash',1) RETURNING id_usuario`);
        const anular = motivo => prestamos.anular(devuelto.id_prestamo,{motivo},usuario.id_usuario,client);
        await assert.rejects(anular('  '),{status:400});
        const anulado = await anular('Duplicado');
        assert.equal(anulado.estado,'ANULADO');
        assert.equal(anulado.motivo_anulacion,'Duplicado');
        assert.equal(anulado.devoluciones.length,1);
        await assert.rejects(anular('Otro motivo'),{status:409});
        await assert.rejects(prestamos.guardar({...pago,monto:1},devuelto.id_prestamo,db),{status:409});
        assert.equal((await cheques.listar(febrero,client)).length,0);
        assert.deepEqual(await cheques.listarMeses(client),[]);
        assert.equal(Number((await resumen.mensual(febrero,client)).flujo_registrado),12.10);
        const {rows:[prov]} = await client.query("INSERT INTO proveedor(nombre) VALUES('Mechita') RETURNING id_proveedor");
        const {rows:[cat]} = await client.query("SELECT id_categoria_compra FROM categoria_compra WHERE codigo='SUELDOS'");
        const factura = await createFacturaEnTransaccion(client,{...prov,...cat,periodo_sueldos:'2026-01',
            descripcion_compra:'Quincena',numero_factura:'F-1',fecha_emision:'2026-02-02',
            detalles:[{tipo_concepto:'SERVICIO',descripcion:'Quincena',cantidad:1,precio_unitario:120,porcentaje_impuesto:0}]});
        assert.equal(factura.categoria,'Sueldos');
        assert.equal((await client.query('SELECT mes_sueldos::text FROM prestamo_mechita')).rows[0].mes_sueldos,'2026-01-01');
        const marzo = {fecha_desde:'2026-03-01',fecha_hasta:'2026-03-31'};
        await client.query("INSERT INTO movimiento_financiero_historico(fecha,concepto,beneficiario,monto,numero_comprobante) VALUES('2026-03-05','ANTICIPO_SUELDO','Test',100,'A1')");
        const inicial = await resumen.mensual(marzo,client);
        assert.equal(inicial.consumo_mechita.pendiente_facturar,100);
        assert.equal(Number(inicial.desembolsos),0);
        const {rows:[consumo]} = await client.query("SELECT id_categoria_compra FROM categoria_compra WHERE codigo='CONSUMO_MENSUAL'");
        const emitir = numero_factura => createFacturaEnTransaccion(client,{...prov,...consumo,periodo_consumo:'2026-03',
            descripcion_compra:'Consumo marzo',numero_factura,fecha_emision:'2026-04-02',
            detalles:[{tipo_concepto:'SERVICIO',descripcion:'Consumo marzo',cantidad:1,precio_unitario:99.75,porcentaje_impuesto:0}]});
        const anterior = await emitir('F-0');
        await client.query("UPDATE factura_proveedor SET estado='ANULADA',fecha_anulacion=now(),motivo_anulacion='Corrección' WHERE id_factura_proveedor=$1",[anterior.id_factura_proveedor]);
        assert.equal((await resumen.mensual(marzo,client)).consumo_mechita.pendiente_facturar,100);
        const mensual = await emitir('F-2');
        assert.equal(mensual.periodo_consumo,'2026-03');
        await client.query('SAVEPOINT duplicado');
        await assert.rejects(emitir('F-3'),{status:409});
        await client.query('ROLLBACK TO duplicado');
        await client.query("INSERT INTO pago_proveedor(id_factura_proveedor,fecha_pago,monto,forma_pago,numero_cheque) VALUES ($1,'2026-04-08',40,'CHEQUE','910'),($1,'2026-05-01',59.75,'CHEQUE','911')",[mensual.id_factura_proveedor]);
        const cierre = await resumen.mensual(marzo,client);
        assert.equal(Number(cierre.total_costos),100);
        assert.equal(cierre.consumo_mechita.diferencia,-0.25);
        assert.equal(cierre.consumo_mechita.saldo,0);
        const abril = {fecha_desde:'2026-04-01',fecha_hasta:'2026-04-30'};
        assert.equal(Number((await resumen.mensual(abril,client)).desembolsos),40);
        assert.equal((await resumen.pagosProveedoresDelMes(abril,client))[0].periodo_correspondiente,'2026-03');
        assert.equal(Number((await resumen.mensual({fecha_desde:'2026-05-01',fecha_hasta:'2026-05-31'},client)).desembolsos),59.75);
    } finally {
        await client.query('ROLLBACK');
        client.release();
        await pool.end();
    }
});
