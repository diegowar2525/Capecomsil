const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMes, validateCuentas } = require('../src/utils/validators/resumen.validators');

test('Resumen: meses completos, bisiestos y sin filtros silenciosos', () => {
    assert.deepEqual(validateMes({ mes: '2024-02' }), { fecha_desde: '2024-02-01', fecha_hasta: '2024-02-29' });
    assert.equal(validateMes({ mes: '2026-02' }).fecha_hasta, '2026-02-28');
    for (const query of [{}, { mes: '2026-13' }, { mes: ['2026-10'] }, { mes: '2026-10', id_vehiculo: '1' }]) assert.throws(() => validateMes(query), { status: 400 });
    assert.deepEqual(validateCuentas({ mes: '2026-10' }), validateMes({ mes: '2026-10' }));
    assert.throws(() => validateCuentas({ mes: '2026-13' }), { status: 400 });
    validateCuentas({});
    assert.deepEqual(validateCuentas({ desde: '2025-12', hasta: '2026-02' }),
        { fecha_desde: '2025-12-01', fecha_hasta: '2026-02-28' });
    for (const query of [{ desde: '2026-02' }, { desde: '2026-03', hasta: '2026-02' },
        { desde: '2026-01', hasta: '2026-13' }]) assert.throws(() => validateCuentas(query), { status: 400 });
});

test('Resumen SQL: abonos, anulaciones, períodos y pagos reflejados no duplican importes', async () => {
    const pool = require('../src/config/database');
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(pool.options.host), 'Solo se ejecuta en PostgreSQL local');
    const client = await pool.connect();
    try {
        // Tablas temporales en una transacción: jamás se modifican datos del usuario.
        await client.query('BEGIN');
        await client.query(`
            CREATE TEMP TABLE gasto(id_gasto int,fecha date,estado text,monto numeric,descripcion text,pagado_por text DEFAULT 'MECHITA');
            CREATE TEMP TABLE estado_recibo_mechita(fecha_operativa date,numero text,fecha date,concepto text,
                monto numeric,origen int,clave text,importe_modificado boolean);
            CREATE TEMP TABLE gasto_documento_origen(id_gasto int,pago_directo boolean);
            CREATE TEMP TABLE ajuste_conciliacion_mechita(fecha date,importe numeric);
            CREATE TEMP TABLE consumo_mechita(id_factura_proveedor int,periodo date,vigente boolean);
            CREATE TEMP TABLE flujo_prestamo(fecha date, entrada boolean, monto numeric,id_prestamo int,movimiento text);
            CREATE TEMP TABLE conciliacion_mechita_origen(id_gasto int,id_pago_proveedor int,id_prestamo int);
            CREATE TEMP TABLE costo_resolucion(id_gasto int,id_resolucion int,estado text,id_factura_proveedor int,importe_real numeric);
            CREATE TEMP TABLE costo_resolucion_legado(id_resolucion int,monto numeric,estado text,origen text,fecha date);
            CREATE TEMP TABLE abastecimiento_factura(id_abastecimiento_combustible int,id_factura_proveedor int);
            CREATE TEMP TABLE abastecimiento_combustible(id_abastecimiento_combustible int,id_gasto int);
            CREATE TEMP TABLE viaje(id_viaje int,fecha_inicio timestamp,estado text);
            CREATE TEMP TABLE detalle_viaje(id_viaje int,valor_transporte numeric(14,2));
            CREATE TEMP TABLE factura(id_factura int,id_empresa int,numero_factura text,fecha_emision date,fecha_vencimiento date,subtotal numeric(14,2),retencion numeric(14,2),valor_neto numeric(14,2),estado text);
            CREATE TEMP TABLE pago(id_factura int,fecha_pago date,monto numeric(14,2),estado text);
            CREATE TEMP TABLE empresa(id_empresa int,nombre text);
            INSERT INTO empresa VALUES(1,'Empresa de prueba'),(2,'Otra empresa');
            CREATE TEMP TABLE liquidacion(id_liquidacion int,id_gasolinera int);
            CREATE TEMP TABLE gasolinera(id_gasolinera int,nombre text);
            CREATE TEMP TABLE gasto_clasificado(fecha date,estado text,origen text,tipo_gasto text,monto numeric(14,2),id_pago_proveedor int);
            CREATE TEMP TABLE mantenimiento(fecha_inicio timestamp,estado text,monto numeric(14,2),id_factura_proveedor int);
            CREATE TEMP TABLE remuneracion_chofer(id_chofer int,fecha date,total numeric(14,2),importe_adicional numeric(14,2) DEFAULT 0,id_remuneracion_chofer int);
            CREATE TEMP TABLE chofer(id_chofer int,fecha_inicio_trabajo date,fecha_fin_trabajo date,nombre text);
            CREATE TEMP TABLE factura_proveedor(id_factura_proveedor int,estado text,numero_factura text,fecha_vencimiento date);
            CREATE TEMP TABLE detalle_factura_proveedor(id_factura_proveedor int,descripcion text);
            CREATE TEMP TABLE pago_proveedor(id_factura_proveedor int,fecha_pago date,monto numeric(14,2),estado text);
            CREATE TEMP TABLE movimiento_financiero_historico(fecha date,concepto text,monto numeric(14,2),numero_cheque text,id_movimiento_financiero_historico int,beneficiario text);
            INSERT INTO viaje VALUES(1,'2026-10-01','REGISTRADO'),(2,'2026-10-31 23:59:59','REGISTRADO'),(3,'2026-10-15','ANULADO'),(4,'2026-11-01','REGISTRADO');
            INSERT INTO detalle_viaje VALUES(1,1000),(1,500),(2,200),(3,999),(4,300);
            INSERT INTO gasolinera VALUES(1,'Gasolinera de prueba'),(2,'Sin deuda');
            INSERT INTO liquidacion VALUES(1,1),(2,1),(3,2),(4,2);
            INSERT INTO factura VALUES
                (1,1,'FAC-1','2026-10-01','2000-01-01',1000,100,900,'PENDIENTE'),
                (2,1,'FAC-2','2026-10-31',NULL,200,0,200,'PENDIENTE'),
                (3,2,'FAC-3','2026-10-15','2000-01-01',999,0,999,'ANULADA'),
                (4,2,'FAC-4','2026-11-01',NULL,300,0,300,'PENDIENTE');
            INSERT INTO pago VALUES(1,'2026-10-15',100,'REGISTRADO'),(1,'2026-11-01',200,'REGISTRADO'),
                (1,'2026-10-20',90,'ANULADO'),(4,'2026-11-01',300,'REGISTRADO');
            INSERT INTO gasto_clasificado VALUES
                ('2026-10-01','REGISTRADO','VIATICO','VIATICO',6,NULL),
                ('2026-11-01','REGISTRADO','VIATICO','VIATICO',20,NULL),
                ('2026-10-01','REGISTRADO','COMBUSTIBLE','COMBUSTIBLE',40,NULL),
                ('2026-10-01','REGISTRADO','OPERATIVO','PEAJE',4,NULL),
                ('2026-10-01','REGISTRADO','OPERATIVO','OPERATIVO:7',10,NULL),
                ('2026-10-01','ANULADO','OPERATIVO','PEAJE',99,NULL),
                ('2026-10-02','REGISTRADO','MANTENIMIENTO','MANTENIMIENTO',50,NULL),
                ('2026-10-02','REGISTRADO','MANTENIMIENTO','MANTENIMIENTO',30,1);
            INSERT INTO mantenimiento VALUES('2026-10-02','REGISTRADO',50),('2026-10-03','REGISTRADO',100),('2026-10-04','ANULADO',99);
            INSERT INTO remuneracion_chofer VALUES(1,'2026-10-01',30),(1,'2026-10-02',30),(1,'2026-11-01',30);
            INSERT INTO chofer VALUES(1,'2026-10-01','2026-10-03'),(2,NULL,NULL);
            INSERT INTO factura_proveedor VALUES
                (1,'REGISTRADA','F-001',NULL),(2,'REGISTRADA','F-002','2026-11-15');
            INSERT INTO detalle_factura_proveedor VALUES (2,'Repuestos');
            INSERT INTO pago_proveedor VALUES(1,'2026-10-02',30,'REGISTRADO'),(2,'2026-10-03',20,'REGISTRADO'),(1,'2026-10-03',99,'ANULADO');
        `);
        await client.query(`
            ALTER TABLE detalle_viaje ADD COLUMN id_gasolinera int DEFAULT 1, ADD COLUMN galones numeric DEFAULT 10;
            ALTER TABLE viaje ADD COLUMN conservar_costos boolean DEFAULT true;
            CREATE TEMP TABLE costo_viaje(id_viaje int,tipo_costo text);
            ALTER TABLE gasto_clasificado ADD COLUMN id_gasto serial;
            ALTER TABLE gasto_clasificado ADD COLUMN nombre_tipo_gasto text DEFAULT 'Adicional';
            ALTER TABLE factura_proveedor ADD COLUMN id_proveedor int DEFAULT 1;
            CREATE TEMP TABLE proveedor(id_proveedor int,nombre text);
            INSERT INTO proveedor VALUES(1,'Taller');
        `);
        await client.query(`
            ALTER TABLE factura ADD COLUMN historico boolean DEFAULT false, ADD COLUMN importe_pagado_previo numeric DEFAULT 0,
                ADD COLUMN archivo_origen text, ADD COLUMN hoja_origen text, ADD COLUMN fila_origen int,
                ADD COLUMN fecha_corte date, ADD COLUMN fecha_anulacion timestamp,
                ADD COLUMN importe_ajuste_cierre numeric DEFAULT 0, ADD COLUMN fecha_ajuste_cierre timestamptz;
            UPDATE factura SET estado='REGISTRADA' WHERE estado='PENDIENTE';
            ALTER TABLE pago ADD COLUMN id_pago serial, ADD COLUMN numero_comprobante text, ADD COLUMN fecha_anulacion timestamp;
            CREATE TEMP TABLE saldo_favor_cliente_historico(id_pago int,monto numeric);
            ALTER TABLE factura_proveedor ADD COLUMN fecha_emision date DEFAULT '2026-10-01', ADD COLUMN total numeric DEFAULT 100,
                ADD COLUMN importe_pagado_previo numeric DEFAULT 0, ADD COLUMN fecha_corte date, ADD COLUMN fecha_anulacion timestamp,
                ADD COLUMN importe_ajuste_cierre numeric DEFAULT 0, ADD COLUMN fecha_ajuste_cierre timestamptz;
            CREATE TEMP TABLE prestamo_mechita(id_factura_proveedor int PRIMARY KEY,tipo_prestamo_mechita text,mes_sueldos date);
            INSERT INTO prestamo_mechita VALUES (1,'SUELDOS','2026-10-01'),(2,'OTROS',NULL);
            ALTER TABLE pago_proveedor ADD COLUMN fecha_anulacion timestamp, ADD COLUMN numero_cheque text,
                ADD COLUMN id_pago_proveedor serial;
            UPDATE pago_proveedor SET numero_cheque='891' WHERE id_factura_proveedor=2;
            CREATE TEMP TABLE chofer_periodos_trabajo AS SELECT id_chofer,fecha_inicio_trabajo fecha_inicio,fecha_fin_trabajo fecha_fin
                FROM chofer WHERE fecha_inicio_trabajo IS NOT NULL;
            ALTER TABLE liquidacion ADD COLUMN periodo_inicio date, ADD COLUMN periodo_fin date,
                ADD COLUMN total_liquidacion numeric, ADD COLUMN retencion numeric;
            CREATE TEMP TABLE factura_periodo_fuente(id_factura int,mes_servicio date);
            INSERT INTO factura_periodo_fuente VALUES (1,'2026-09-01');
            CREATE TEMP TABLE factura_liquidacion(id_factura int,id_liquidacion int);
            CREATE TEMP VIEW factura_liquidacion_consulta AS SELECT id_factura,id_liquidacion,
                true vigente,false conciliacion_historica,NULL::text cliente_documento,
                NULL::text id_grupo,NULL::numeric diferencia_neta FROM factura_liquidacion;
        `);
        await client.query(`CREATE TEMP VIEW costo_real_operativo AS
         SELECT fecha,CASE WHEN tipo_gasto='PEAJE' THEN 'PEAJE' WHEN origen='OPERATIVO' THEN 'OPERATIVO' ELSE origen END tipo,monto
         FROM gasto_clasificado WHERE estado='REGISTRADO' AND origen<>'MANTENIMIENTO';
         CREATE TEMP VIEW desembolso_directo AS
         SELECT fecha, CASE WHEN tipo_gasto='PEAJE' THEN 'PEAJE' WHEN origen='OPERATIVO' THEN 'ADICIONAL' ELSE origen END concepto, monto
         FROM gasto_clasificado WHERE estado='REGISTRADO' AND id_pago_proveedor IS NULL;`);
        const model = require('../src/models/resumen.model');
        const data = await model.mensual(validateMes({ mes: '2026-10' }), client);
        assert.equal(data.ingresos_viajes, '1700.00');
        assert.equal(data.cantidad_viajes, 2);
        assert.equal(Number(data.galones),30);
        assert.equal(data.produccion[0].viajes,2);
        assert.equal(data.produccion[0].entregas,3);
        assert.deepEqual(data.proveedores.map(({ proveedor, importe }) => [proveedor, Number(importe)]),
            [['Mechita · Sueldos', 30], ['Mechita · Otros', 20]]);
        assert.equal(Number(data.sueldos_estimados), 60);
        assert.equal(Number(data.sueldos_pagados), 30);
        assert.equal(data.total_costos, '210.00');
        assert.equal(data.resultado, '1490.00');
        assert.equal(data.cobros, '100.00');
        assert.deepEqual(data.cobros_por_mes_servicio, [{ desde: '2026-09', hasta: '2026-09', importe: 100 }]);
        assert.deepEqual(data.facturas_cobros_mes.map(f => [
            f.numero_factura, f.emitida_en_mes, f.mes_servicio_desde, f.retencion, f.cobrado_mes, f.pendiente
        ]), [
            ['FAC-1', true, '2026-09-01', 100, 100, 800],
            ['FAC-2', true, '2026-10-01', 0, 0, 200]
        ]);
        const noviembreMovimientos = await model.mensual(validateMes({ mes: '2026-11' }), client);
        assert.deepEqual(noviembreMovimientos.facturas_cobros_mes.map(f => [
            f.numero_factura, f.emitida_en_mes, f.cobrado_mes, f.pendiente, f.cobros.map(p => p.fecha)
        ]), [
            ['FAC-1', false, 200, 600, ['2026-11-01']],
            ['FAC-4', true, 300, 0, ['2026-11-01']]
        ]);
        assert.equal(noviembreMovimientos.facturas_cobros_mes.reduce((a, f) => a + f.cobrado_mes, 0), Number(noviembreMovimientos.cobros));
        assert.equal(Number(data.gastos_pagados),0);
        assert.deepEqual(data.otros_pagos,[]);
        assert.equal(data.consumo_mechita.pendiente_facturar,210);
        assert.equal(Number(data.desembolsos),50);
        assert.equal(Number(data.flujo_registrado),50);
        assert.equal(data.choferes_sin_fecha, 1);
        assert.equal(data.dias_pendientes, 1);
        await client.query("INSERT INTO gasto VALUES(1,'2026-10-01','REGISTRADO',10); INSERT INTO gasto_documento_origen VALUES(1,true)");
        const conDirecto = await model.mensual(validateMes({mes:'2026-10'}),client);
        assert.equal(conDirecto.consumo_mechita.registrado,200);
        assert.equal(Number(conDirecto.total_costos),200);
        assert.equal(conDirecto.desembolsos,data.desembolsos);
        assert.equal(Number(conDirecto.resultado),1500);
        assert.equal(Number(conDirecto.costos_globales),210);
        assert.equal(conDirecto.conceptos.length,7);
        assert.equal(conDirecto.conceptos.reduce((s,c)=>s+Number(c.importe),0),200);
        await client.query("INSERT INTO gasto VALUES(2,'2026-10-01','REGISTRADO',5); INSERT INTO conciliacion_mechita_origen(id_gasto) VALUES(2)");
        const conciliado = await model.mensual(validateMes({mes:'2026-10'}),client);
        assert.equal(conciliado.consumo_mechita.documentado,195);
        assert.equal(conciliado.consumo_mechita.provisional,5);
        assert.equal(conciliado.consumo_mechita.pendiente_facturar,200);
        assert.equal(Number(conciliado.costos_globales),210);
        assert.equal(conciliado.desembolsos,data.desembolsos);
        await client.query("INSERT INTO ajuste_conciliacion_mechita VALUES ('2026-10-31',-25),('2026-11-30',7)");
        const reducido = await model.mensual(validateMes({mes:'2026-10'}),client);
        assert.equal(reducido.consumo_mechita.documentado,195);
        assert.equal(reducido.consumo_mechita.provisional,-20);
        assert.equal(reducido.consumo_mechita.pendiente_facturar,175);
        assert.equal(reducido.costos_globales,conciliado.costos_globales);
        assert.equal(reducido.desembolsos,data.desembolsos);
        await client.query("DELETE FROM ajuste_conciliacion_mechita");
        await client.query('DELETE FROM conciliacion_mechita_origen WHERE id_gasto=2');
        const cuentas = await model.cuentasPorCobrar(client);
        assert.equal(cuentas.total_pendiente, '800.00');
        assert.equal(cuentas.total_vencido, '600.00');
        assert.equal(cuentas.cantidad_clientes, 1);
        assert.equal(cuentas.cantidad_facturas, 2);
        assert.equal(cuentas.clientes[0].facturas[1].vencida, false);
        const octubre = await model.cuentasPorCobrar(client, validateCuentas({ mes: '2026-10' }));
        assert.equal(octubre.total_pendiente, '200.00');
        assert.equal(octubre.cantidad_facturas_periodo, 1);
        const septiembre = await model.cuentasPorCobrar(client, validateCuentas({ mes: '2026-09' }));
        assert.equal(septiembre.total_pendiente, '600.00'); // Factura emitida en octubre, con abonos hasta noviembre.
        const facturaSeptiembre = septiembre.clientes[0].facturas[0];
        assert.equal(facturaSeptiembre.mes_servicio_desde, '2026-09-01');
        assert.equal(facturaSeptiembre.fecha_emision, '2026-10-01');
        assert.equal(facturaSeptiembre.fecha_ultimo_cobro, '2026-11-01');
        assert.deepEqual([facturaSeptiembre.valor_factura, facturaSeptiembre.retencion].map(Number), [1000, 100]);
        await client.query(`UPDATE factura_proveedor SET fecha_emision='2026-09-30',
            importe_pagado_previo=40,fecha_corte='2026-12-15' WHERE id_factura_proveedor=1`);
        const cierre = await model.saldosAlCierre(validateMes({ mes: '2026-10' }), client);
        assert.equal(Number(cierre.vencido_al_corte), 800);
        assert.equal(Number(cierre.vencido_incierto), 0);
        const cierreNoviembre = await model.saldosAlCierre(validateMes({ mes: '2026-11' }), client);
        assert.equal(Number(cierreNoviembre.vencido_al_corte), 600);
        assert.equal(Number(cierre.cobros_pendientes), 1000); // Excluye el cobro de noviembre.
        assert.equal(Number(cierre.proveedores_total_cierre), 200);
        assert.equal(Number(cierre.proveedores_pagado_cierre), 50);
        assert.equal(Number(cierre.proveedores_pendiente_cierre), 110);
        assert.equal(Number(cierre.proveedores_inciertos), 40);
        assert.deepEqual(cierre.proveedores_al_cierre.map(({ proveedor, total, pagado, pendiente, incierto }) =>
            [proveedor, total, pagado, pendiente, incierto]), [
            ['Mechita · Otros', 100, 20, 80, 0],
            ['Mechita · Sueldos', 100, 30, 30, 40]
        ]);
        const facturaProveedor = cierre.proveedores_al_cierre.find(row => row.numero_factura === 'F-002');
        assert.deepEqual([facturaProveedor.fecha_emision, facturaProveedor.fecha_vencimiento, facturaProveedor.concepto,
            facturaProveedor.ultimo_pago], ['2026-10-01', '2026-11-15', 'Repuestos', '2026-10-03']);
        const pagosOctubre = await model.pagosProveedoresDelMes(validateMes({ mes: '2026-10' }), client);
        assert.deepEqual(pagosOctubre.map(pago => [pago.numero_factura, pago.fecha_emision, pago.fecha_pago, pago.numero_cheque]), [
            ['F-001','2026-09-30','2026-10-02',null],
            ['F-002','2026-10-01','2026-10-03','891']
        ]);
        assert.deepEqual(pagosOctubre[0].historial_importes.map(Number), [30]);
        await client.query(`INSERT INTO pago_proveedor (id_factura_proveedor, fecha_pago, monto, estado) VALUES
            (1,'2026-11-30',30,'REGISTRADO'), (2,'2026-12-01',20,'REGISTRADO')`);
        const [pagoNoviembre] = await model.pagosProveedoresDelMes(validateMes({ mes: '2026-11' }), client);
        assert.deepEqual(pagoNoviembre.historial_importes.map(Number), [30, 30]);
        assert.equal(Number(pagoNoviembre.abonado_antes_mes), 30);
        assert.equal(Number(pagoNoviembre.saldo_factura_tras_pago), 40);
        const cierreConAbono = await model.saldosAlCierre(validateMes({ mes: '2026-10' }), client);
        assert.deepEqual(cierreConAbono.proveedores_al_cierre.map(({ proveedor, pagado, pendiente }) =>
            [proveedor, pagado, pendiente]), [
            ['Mechita · Otros', 20, 80],
            ['Mechita · Sueldos', 60, 0]
        ]);
        assert.equal(cierreConAbono.proveedores_al_cierre.find(row => row.numero_factura === 'F-001').ultimo_pago, '2026-11-30');
        const rango = await model.cuentasPorCobrar(client, validateCuentas({ desde: '2026-10', hasta: '2026-11' }));
        assert.equal(rango.total_pendiente, '200.00');
        await client.query("UPDATE factura_proveedor SET fecha_emision='2026-09-30' WHERE id_factura_proveedor=2");
        const pagosPorPeriodo = await model.mensual(validateMes({ mes: '2026-10' }), client);
        assert.deepEqual(pagosPorPeriodo.pagos_por_mes_anterior, [{ mes: '2026-09', importe: 20 }]);
        assert.equal(Number(pagosPorPeriodo.pagos_proveedores), 50);
        const noviembre = await model.cuentasPorCobrar(client, validateCuentas({ mes: '2026-11' }));
        assert.equal(Number(noviembre.total_pendiente), 0); // Factura ya pagada.
        await client.query(`ALTER TABLE factura ADD COLUMN renglones jsonb;
            UPDATE liquidacion SET retencion=3.60 WHERE id_liquidacion=4;
            UPDATE factura SET subtotal=303.60, retencion=3.60, renglones='[
                {"mes_desde":"2026-08-01","mes_hasta":"2026-08-01","importe":72,"id_liquidacion":4},
                {"mes_desde":"2026-11-01","mes_hasta":"2026-11-01","importe":228}
            ]' WHERE id_factura=4;
            UPDATE pago SET monto=100 WHERE id_factura=4;
            INSERT INTO pago (id_factura,fecha_pago,monto,estado) VALUES (4,'2026-12-01',50,'ANULADO');`);
        for (const [periodo, neto, abonado, pendiente] of [
            [{ mes: '2026-08' }, 72, 24, 48],
            [{ mes: '2026-11' }, 228, 76, 152],
            [{ desde: '2026-08', hasta: '2026-11' }, 1400, 400, 1000]
        ]) {
            const resultado = await model.cuentasPorCobrar(client, validateCuentas(periodo));
            assert.deepEqual([resultado.total_neto, resultado.total_abonado, resultado.total_pendiente].map(Number),
                [neto, abonado, pendiente]);
            assert.equal(resultado.cantidad_facturas_periodo, periodo.mes ? 1 : 3);
        }
        const agosto = await model.cuentasPorCobrar(client, validateCuentas({ mes: '2026-08' }));
        const facturaAgosto = agosto.clientes[0].facturas[0];
        assert.deepEqual([facturaAgosto.valor_factura, facturaAgosto.retencion].map(Number), [75.60, 3.60]);
        assert.equal(facturaAgosto.fecha_ultimo_cobro, '2026-11-01');
        const vacio = await model.mensual(validateMes({ mes: '2025-01' }), client);
        assert.equal(Number(vacio.ingresos_viajes), 0);
        assert.equal(Number(vacio.total_costos), 0);
        assert.equal(Number(vacio.conceptos[0].importe), 0);
        const cierreAntesDeMechita = await model.saldosAlCierre(validateMes({ mes: '2026-10' }), client);
        await client.query(`
            INSERT INTO proveedor VALUES (2,'Mechita');
            INSERT INTO factura_proveedor (id_factura_proveedor,estado,numero_factura,id_proveedor,total) VALUES
                (3,'REGISTRADA','183032',2,75), (4,'REGISTRADA','MIXTA',2,100), (5,'REGISTRADA','OPERATIVA',2,40);
            INSERT INTO costo_resolucion (id_resolucion,estado,id_factura_proveedor,importe_real) VALUES
                (3,'VIGENTE',4,40), (4,'VIGENTE',5,40);
            INSERT INTO pago_proveedor (id_factura_proveedor,fecha_pago,monto,estado) VALUES
                (3,'2026-10-02',75,'REGISTRADO'), (4,'2026-10-02',50,'REGISTRADO'), (5,'2026-10-02',40,'REGISTRADO');
        `);
        const caja = await model.mensual(validateMes({mes:'2026-10'}),client);
        assert.equal(Number(caja.pagos_proveedores),155);
        assert.equal(Number(caja.desembolsos),155);
        const cierreMechita = await model.saldosAlCierre(validateMes({ mes: '2026-10' }), client);
        assert.deepEqual(cierreMechita.proveedores_al_cierre.filter(row => row.proveedor === 'Mechita · Otros')
            .map(({ numero_factura, total, pagado, pendiente }) => [numero_factura, total, pagado, pendiente]),
        [['183032', 75, 75, 0], ['MIXTA', 60, 30, 30]]);
        assert.equal(Number(cierreMechita.proveedores_total_cierre), 135 + Number(cierreAntesDeMechita.proveedores_total_cierre));
        assert.equal(Number(cierreMechita.proveedores_pagado_cierre), 105 + Number(cierreAntesDeMechita.proveedores_pagado_cierre));
        assert.equal(Number(cierreMechita.proveedores_pendiente_cierre), 30 + Number(cierreAntesDeMechita.proveedores_pendiente_cierre));
    } finally { await client.query('ROLLBACK'); client.release(); await pool.end(); }
});
