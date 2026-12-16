const assert = require('node:assert/strict');
(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
    try {
        const { CuentasContenido } = await server.ssrLoadModule('/src/modules/resumen/components/CuentasContenido.jsx');
        const { PeriodoContenido } = await server.ssrLoadModule('/src/modules/resumen/components/PeriodoContenido.jsx');
        const { ConsolidadoContenido } = await server.ssrLoadModule('/src/modules/resumen/components/ConsolidadoContenido.jsx');
        const React = require('react');
        const { renderToStaticMarkup } = require('react-dom/server');
        const data = { total_pendiente:90,total_vencido:90,cantidad_facturas:1,cantidad_clientes:1,
            clientes:[{id_empresa:1,empresa:'MAXFUEL',cantidad_facturas:1,saldo:90,vencido:90,cobrado:10,
                facturas:[{id_factura:133,numero_factura:'133',valor_neto:100,cobrado:10,saldo:90,
                    fecha_emision:'2025-12-31',historico:false,importe_pagado_previo:0,
                    cobros:[{fecha:'2026-01-15',importe:10,estado:'REGISTRADO',comprobante:'ABC'}],
                    liquidaciones:[{id_liquidacion:1,gasolinera:'Jipijapa',desde:'2025-12-01',hasta:'2025-12-31',total:100}]}]}] };
        for (const print of [false,true]) {
            const html = renderToStaticMarkup(React.createElement(CuentasContenido,{data,print}));
            for (const text of ['MAXFUEL','Jipijapa','ABC','Empresas con deuda','Liquidaciones por gasolinera','Total']) assert.ok(html.includes(text),text);
            assert.match(html, /importe-visual--rojo[^>]*>\+/);
            assert.match(html, /importe-visual--verde[^>]*>\+/);
            if (print) assert.ok(!html.includes('<details'));
        }
        data.clientes[0].facturas[0] = {...data.clientes[0].facturas[0],historico:true,archivo_origen:'ENERO.xlsm',hoja_origen:'FACTURAS',fila_origen:12,importe_pagado_previo:10,liquidaciones:[]};
        const html = renderToStaticMarkup(React.createElement(CuentasContenido,{data,print:true}));
        assert.ok(html.includes('ENERO.xlsm'));
        assert.ok(html.includes('Pagado antes del período migrado'));
        assert.ok(!html.includes('Liquidaciones por gasolinera'));

        const { filtrarCuentas } = await server.ssrLoadModule('/src/modules/resumen/domain/resumen.js');
        const { mesesPeriodo, totalesPeriodo } = await server.ssrLoadModule('/src/domain/resumen-periodo.js');
        const conPagadas = { ...data, clientes: [data.clientes[0], {
            id_empresa: 2, empresa: 'PLUMAROL', facturas: [
                { id_factura: 244, numero_factura: '244', valor_neto: '25.50', cobrado: '25.50', saldo: '0.00' },
                { id_factura: 245, numero_factura: '245', valor_neto: '40.00', cobrado: '5.00', saldo: '35.00', vencida: true }
            ]
        }], saldos_a_favor: [{ id_empresa: 2, empresa: 'PLUMAROL', importe: '5.00' }] };
        const pagadas = filtrarCuentas(conPagadas, '2', 'pagada');
        assert.equal(pagadas.total_abonado, 25.5);
        assert.equal(pagadas.total_pendiente, 0);
        assert.equal(pagadas.cantidad_facturas, 0);
        assert.equal(pagadas.cantidad_facturas_periodo, 1);
        assert.equal(pagadas.saldos_a_favor.length, 1);
        const vencidas = filtrarCuentas(conPagadas, '2', 'vencida');
        assert.equal(vencidas.total_vencido, 35);
        assert.deepEqual(vencidas.saldos_a_favor, []);
        assert.equal(filtrarCuentas(conPagadas, '', 'pendiente').cantidad_facturas, 2);
        for (const print of [false, true]) {
            const filtrado = renderToStaticMarkup(React.createElement(CuentasContenido, { data: pagadas, print }));
            assert.match(filtrado, /PLUMAROL/);
            assert.match(filtrado, />244</);
            assert.doesNotMatch(filtrado, /MAXFUEL|>245</);
            assert.equal((filtrado.match(/resumen-kpi--rojo/g) ?? []).length, 3);
            assert.doesNotMatch(filtrado, /resumen-kpi-estado/);
        }
        assert.deepEqual(mesesPeriodo('2025-12', '2026-02'), ['2025-12', '2026-01', '2026-02']);
        assert.throws(() => mesesPeriodo('2026-02', '2026-01'));
        assert.throws(() => mesesPeriodo('', '2026-01'));
        const meses = mesesPeriodo('2025-12', '2026-02').map((mes, i) => ({
            mes, cantidad_viajes: i, galones: i * 100, ingresos_viajes: i * 0.1,
            cobros_pendientes: i * 10, total_costos: 0, resultado: i * 0.1, conceptos: [],
            remuneraciones_hasta: '2026-02-28', sueldos_estimados: 90,
            facturacion: [
                { id_factura: 245, numero_factura: '245', fecha_emision: '2026-03-07', viajes: 1, galones: 10000,
                    total_cobrado: 5, fecha_ultimo_cobro: '2026-03-23' },
                { id_factura: 246, numero_factura: '246', total_cobrado: 0 }
            ],
            proveedores_al_cierre: [
                { proveedor: 'Taller Norte', total: 120, pagado: 60, pendiente: 60, incierto: 0 },
                { proveedor: 'Mechita · Sueldos', tipo_prestamo_mechita: 'SUELDOS', total: 80, pagado: 30, pendiente: 50, incierto: 0 }
            ]
        }));
        const totales = totalesPeriodo(meses);
        assert.equal(totales.ingresos_viajes, 0.3);
        assert.equal(totales.cantidad_viajes, 3);
        assert.equal(totales.cobros_pendientes, 30);
        for (const print of [false, true]) {
            const html = renderToStaticMarkup(React.createElement(PeriodoContenido, { data: { meses, totales }, print }));
            for (const label of ['diciembre de 2025', 'enero de 2026', 'febrero de 2026'])
                assert.ok(html.includes(label), label);
            assert.doesNotMatch(html, /Totales del período/);
            assert.equal((html.match(/<details/g) ?? []).length, print ? 0 : 3);
            assert.match(html, /Facturación y cobros por gasolinera[\s\S]*Costos y gastos del mes[\s\S]*Pagos a proveedores/);
            assert.match(html, /Pagos a proveedores<\/h2>[\s\S]*Total a pagar<\/th>[\s\S]*Pagado<\/th>[\s\S]*Pendiente<\/th>[\s\S]*Taller Norte[\s\S]*>Mechita · Sueldos<\/td>/);
            assert.doesNotMatch(html, /Mechita · Sueldos del período<\/h2>/);
            assert.match(html, />Viajes<\/th>/);
            assert.match(html, />Galones<\/th>/);
            assert.doesNotMatch(html, />Empresa dueña<\/th>/);
            assert.match(html, />Emisión<\/th>/);
            assert.match(html, />Último cobro<\/th>/);
            assert.match(html, /<time[^>]*>23\/03\/2026<\/time><\/td><\/tr>/);
            assert.match(html, />246<\/td>(?:<td[^>]*>(?:(?!<\/td>)[\s\S])*<\/td>){4}<td[^>]*>—<\/td><\/tr>/);
            assert.match(html, /<\/td><td[^>]*><time[^>]*>07\/03\/2026<\/time><\/td>/);
            assert.match(html, /Otros pagos de enero 2026<\/h2>[\s\S]*<th scope="col"[^>]*>Pagos<\/th><\/tr>[\s\S]*Otros egresos registrados[\s\S]*Total de salidas/);
            assert.doesNotMatch(html, /Total de cobros|Otros movimientos de dinero/);
            assert.doesNotMatch(html, /combustible histórico|Diferencia entre cobros y pagos/);
            assert.doesNotMatch(html, /Total cobrado a clientes/);
            assert.match(html, />Por cobrar<[\s\S]*>Total a pagar a proveedores<[\s\S]*>Pagado a proveedores<[\s\S]*>Por pagar</);
            assert.doesNotMatch(html, /al cierre|El cierre considera las facturas|Remuneraciones automáticas|resumen-kpi-estado/);
        }
        const consolidado = renderToStaticMarkup(React.createElement(ConsolidadoContenido, {data: { meses, totales }}));
        for (const texto of ['Totales del período', 'Operación', 'Movimientos de dinero', 'Flujo neto', 'Saldos'])
            assert.ok(consolidado.includes(texto), texto);
        assert.match(consolidado, /<td class="importe">—<\/td><td class="importe">—<\/td><\/tr><\/tfoot>/);
        const filtrado = renderToStaticMarkup(React.createElement(CuentasContenido, {data}));
        assert.doesNotMatch(filtrado, /Saldo actual de las facturas vigentes/);
        console.log('Resumen: pantalla e impresión, desglose y documentos históricos correctos.');
    } finally { await server.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
