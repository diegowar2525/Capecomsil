const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
    await server.listen();
    let browser;
    let releaseCoverage;
    try {
        browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
        const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, timezoneId: 'Asia/Tokyo' });
        page.setDefaultTimeout(10000);
        await page.clock.setFixedTime(new Date('2026-12-14T12:00:00-05:00'));
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        let fail = false;
        let empty = false;
        const coverage = new Promise(resolve => { releaseCoverage = resolve; });
        await page.route('**/api/**', async route => {
            const url = new URL(route.request().url());
            const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
            if (url.pathname === '/api/auth/me') return json({ usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true },
                permisos: ['informes.consultar', 'gastos.consultar', 'catalogos.consultar', 'remuneraciones.consultar', 'configuraciones.consultar'], fecha_expiracion: '2099-01-01' });
            if (url.pathname === '/api/vehiculos') return json([{ id_vehiculo: 1, placa: 'ABC-1234' }]);
            if (url.pathname === '/api/choferes') return json([{ id_chofer: 1, nombre: 'Chofer de prueba' }]);
            if (url.pathname === '/api/terminales') return json([{ id_terminal: 1, nombre: 'Terminal de prueba' }]);
            if (url.pathname === '/api/configuraciones-peaje-trayecto/historial') return json([
                { clave: 'P:1', concepto: 'Peaje', nombre_trayecto: 'Trayecto octubre', id_trayecto: 1, importe: 10,
                    fecha_inicio: '2026-10-05', vigente_desde: '2026-10-05 12:00:00', vigente_hasta: null },
                { clave: 'V:2', concepto: 'Viático por viaje', nombre_trayecto: 'Trayecto noviembre', id_trayecto: 2, importe: 15,
                    fecha_inicio: '2026-11-05', vigente_desde: '2026-11-05 12:00:00', vigente_hasta: null }
            ]);
            if (url.pathname === '/api/informes/resumen-mensual') return json({
                generado_en: '2026-12-12T12:00:00',
                cantidad_viajes: 45,
                ingresos_viajes: 8500,
                total_costos: 3000,
                resultado: url.searchParams.get('mes') === '2026-11' ? 5100 : 5500,
                flujo_registrado: url.searchParams.get('mes') === '2026-11' ? 3000 : 2700,
                vencido_al_corte: url.searchParams.get('mes') === '2026-11' ? 600 : 800,
                cobros: 4500,
                pagos_proveedores: 1700,
                pagos_por_mes_anterior: [{ mes: '2025-11', importe: 1000 }],
                gastos_pagados: 100,
                desembolsos: 1800,
                cobros_por_mes_servicio: [
                    { desde: '2025-12', hasta: '2025-12', importe: 4000 },
                    { desde: '2026-01', hasta: '2026-01', importe: 500 }
                ],
                cobros_pendientes: 4500,
                proveedores_total_cierre: 2700,
                proveedores_pagado_cierre: 1800,
                proveedores_pendiente_cierre: url.searchParams.get('mes') === '2026-11' ? 950 : 900,
                facturacion: Array.from({ length: url.searchParams.get('mes') === '2026-02' ? 45 : 11 }, (_, index) => ({
                    gasolinera: index === 5 ? '1PETRILLO, 2JIPIJAPA, 2PETRILLO, 3JIPIJAPA' : `Gasolinera ${index + 1}`,
                    numero_factura: 123 + index, viajes: 4, total_cobrable: 5500, total_cobrado: 4200, pendiente: 1300
                })),
                conceptos: ['Viáticos resueltos', 'Combustible adquirido', 'Peajes registrados', 'Gastos adicionales', 'Mantenimientos y reparaciones']
                    .map(concepto => ({ concepto, importe: 600 })),
                proveedores_al_cierre: Array.from({ length: 6 }, (_, index) => ({
                    proveedor: `Proveedor ${index + 1}`, total: 450, pagado: 300, pendiente: 150
                }))
            });
            if (url.pathname === '/api/informes/cuentas-por-cobrar') return json({ clientes: [], generado_en: '2026-12-12T12:00:00' });
            if (url.pathname.endsWith('/cobertura')) {
                await coverage;
                return json({ dias_pendientes: 1, choferes_sin_fecha: 0, hasta_procesable: '2026-10-31' });
            }
            if (fail) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Fallo de consulta de prueba' }) });
            if (empty) return json([]);
            if (url.pathname === '/api/informes/costos-operativos') return json([
                { clave: 'VIATICO:1', concepto: 'VIATICO', id_chofer: 1, chofer: 'Chofer de prueba', estimado: '12', importe_real: null, situacion: 'PENDIENTE_RESOLVER' },
                { clave: 'VIATICO:2', concepto: 'VIATICO', id_chofer: 1, chofer: 'Chofer de prueba', estimado: '12', importe_real: '0', situacion: 'SIN_COSTO' }
            ]);
            if (url.pathname === '/api/informes/combustible-costos') return json([
                { id_vehiculo: 1, placa: 'ABC-1234', estimado: '20', adquirido: '30', diferencia: null, pendientes_estimacion: 1 }
            ]);
            if (url.pathname === '/api/informes/produccion') return json([
                { id_vehiculo: 1, placa: 'ABC-1234', viajes: 1, entregas: 2, galones: '300', ingresos: '30', costo_estimado: '5', margen_estimado: null,
                    pendientes_estimacion: 1, anulados: 1, costo_anulados: '2', pendientes_anulados: 1, participacion: '100', gasolineras: 'Estación',
                    terminales: [{ id_terminal: 1, terminal: 'Terminal de prueba', ingresos: '30' }] }
            ]);
            if (url.pathname === '/api/remuneraciones-chofer') return json([
                { id_remuneracion_chofer: 1, id_chofer: 1, nombre_chofer: 'Chofer de prueba', fecha: '2026-10-01', total: '30', costo_asignado: '10', costo_sin_asignar: '20' }
            ]);
            return json([]);
        });
        const base = `http://127.0.0.1:${server.httpServer.address().port}`;
        const screen = page.locator('.consulta-costos-resumen.resumen-page');
        const print = page.locator('.informe-impresion');
        const printButton = page.getByRole('button', { name: 'Imprimir / PDF', exact: true });
        const compare = async (periodo = 'Octubre 2026') => {
            assert.deepEqual(await screen.locator('.resumen-kpi').allTextContents(), await print.locator('.resumen-kpi').allTextContents());
            // El relleno de tablas solo es visual y no añade datos en pantalla.
            const tableRows = '.informe-tabla tr:not(.informe-tabla-espacio)';
            assert.deepEqual(await screen.locator(tableRows).allTextContents(), await print.locator(tableRows).allTextContents());
            assert.equal(await screen.locator('.consulta-costos-periodo strong').innerText(), periodo);
            assert.equal(await print.locator('.informe-titulo p').textContent(), periodo);
        };
        await page.goto(base);
        await page.getByRole('heading', { name: 'Panel de inicio', exact: true }).waitFor();
        const dashboard = page.locator('.dashboard-page');
        await dashboard.locator('.dashboard-columnas a').first().waitFor();
        for (const [titulo, importe] of [
            ['Resultado operativo', '+$32.600,00'],
            ['Flujo neto', '+$16.500,00'],
            ['Costos y gastos', '$18.000,00'],
            ['Saldo de clientes', '$0,00'],
            ['Saldo vencido', '+$800,00'],
            ['Por pagar', '+$900,00'],
            ['Tendencia de flujo', '+$2.800,00']
        ]) {
            const kpi = dashboard.locator('.resumen-kpi').filter({ hasText: titulo });
            assert.equal(await kpi.locator('strong').textContent(), importe);
            assert.equal(await kpi.locator('.resumen-kpi-estado, .resumen-kpi-icono').count(), 0);
        }
        assert.equal(await dashboard.locator('.dashboard-columnas a').count(), 6);
        const dona = dashboard.locator('.dashboard-dona');
        await dona.waitFor();
        assert.match(await dona.evaluate(element => getComputedStyle(element).backgroundImage), /^conic-gradient/);
        const grafico = dashboard.locator('.dashboard-evolucion');
        assert.equal(await grafico.locator('.dashboard-segmento').count(), 5);
        assert.equal(await grafico.locator('.dashboard-referencia').count(), 1);
        await grafico.locator('.dashboard-columnas a').nth(4).focus();
        assert.match(await grafico.locator('.dashboard-tendencia-lectura').textContent(), /noviembre.*2026/);
        const ingresos = grafico.getByRole('button', { name: 'Ingresos', exact: true });
        await ingresos.click();
        assert.equal(await ingresos.getAttribute('aria-pressed'), 'true');
        assert.equal(await grafico.locator('.dashboard-referencia').count(), 0);
        await dashboard.getByRole('heading', { name: 'Clientes con mayor saldo pendiente', exact: true }).waitFor();
        await dashboard.getByLabel('Hasta el mes').fill('2026-11');
        await dashboard.locator('.dashboard-columnas a').nth(4).waitFor();
        assert.equal(await dashboard.locator('.dashboard-columnas a').count(), 5);
        assert.equal(await dashboard.locator('.dashboard-marca-parcial').count(), 0);
        assert.equal(await dashboard.locator('.resumen-kpi').filter({ hasText: 'Costos y gastos' }).locator('strong').textContent(), '$15.000,00');
        for (const route of ['consulta-costos-operativos', 'consulta-combustible', 'produccion', 'remuneraciones-chofer']) {
            await page.goto(`${base}/#/${route}?mes=2026-10`);
            await screen.locator('.resumen-kpi').first().waitFor();
            if (route === 'remuneraciones-chofer') {
                assert.equal(await printButton.isDisabled(), true);
                assert.equal(await print.count(), 0);
                releaseCoverage();
                await screen.getByText(/Días pendientes de generar: 1/).waitFor();
            }
            await page.waitForFunction(() => !document.querySelector('.informe-print-button')?.disabled);
            await compare();
            if (route !== 'remuneraciones-chofer') assert.match(await screen.innerText(), /\*/);
            await page.evaluate(() => { window.print = () => { window.printCalled = true; }; });
            await printButton.click();
            await page.waitForFunction(() => window.printCalled);
            await page.emulateMedia({ media: 'print' });
            assert.equal(await print.isVisible(), true);
            await page.emulateMedia({ media: 'screen' });
            await page.setViewportSize({ width: 390, height: 844 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, route);
            await page.setViewportSize({ width: 1440, height: 1050 });
            if (route === 'consulta-costos-operativos') {
                await page.screenshot({ path: path.join(os.tmpdir(), 'capecomsil-informes-compartidos.png'), fullPage: true });
                await page.locator('.consulta-form').getByRole('button', { name: /^Concepto \(opcional\)/ }).click();
                await page.getByRole('option', { name: 'Viáticos', exact: true }).click();
                assert.equal(await page.getByRole('button', { name: 'Consultar', exact: true }).count(), 0);
                await screen.getByRole('heading', { name: 'Viáticos por chofer', exact: true }).waitFor();
                await compare();
            }
            await page.getByLabel('Hasta el mes', { exact: true }).fill('2026-11');
            await screen.getByText('Octubre 2026 — Noviembre 2026', { exact: true }).waitFor();
            await page.waitForFunction(() => !document.querySelector('.informe-print-button')?.disabled);
            await compare('Octubre 2026 — Noviembre 2026');
        }
        await page.goto(`${base}/#/configuraciones-peaje-trayecto?mes=2026-10`);
        await page.getByRole('cell', { name: 'Trayecto octubre', exact: true }).waitFor();
        assert.equal(await page.getByRole('cell', { name: 'Trayecto noviembre', exact: true }).count(), 0);
        await page.getByLabel('Hasta el mes', { exact: true }).fill('2026-11');
        await page.getByRole('cell', { name: 'Trayecto noviembre', exact: true }).waitFor();
        assert.equal(await screen.locator('.consulta-costos-periodo strong').innerText(), 'Octubre 2026 — Noviembre 2026');
        assert.equal(await print.locator('.informe-titulo p').textContent(), 'Octubre 2026 — Noviembre 2026');
        assert.match(await print.locator('.informe-tabla').textContent(), /Trayecto noviembre/);
        await page.goto(`${base}/#/cuentas-por-cobrar?mes=2026-10`);
        await page.getByRole('heading', { name: 'Octubre 2026', exact: true }).waitFor();
        const cuentasActualizadas = page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/api/informes/cuentas-por-cobrar' && url.searchParams.get('hasta') === '2026-11';
        });
        await page.getByLabel('Hasta el mes', { exact: true }).fill('2026-11');
        await cuentasActualizadas;
        await page.getByRole('heading', { name: 'Octubre 2026 — Noviembre 2026', exact: true }).waitFor();
        assert.match(await print.locator('.informe-titulo p').textContent(), /Octubre 2026 — Noviembre 2026/);
        await page.goto(`${base}/#/resumen-periodo?mes=2026-01`);
        await print.locator('.resumen-mes-impreso').waitFor({ state: 'attached' });
        const detalleResumen = page.locator('.resumen-mes-detalle').first();
        await detalleResumen.locator('summary').click();
        const filaCostos = detalleResumen.locator('.resumen-minitabla tr').filter({ hasText: 'Costos y gastos' });
        await filaCostos.locator('td').last().click({ force: true });
        assert.equal(await page.locator(':focus h2').textContent(), 'Costos y gastos del mes');
        const fondosMiniTablas = listas => listas.evaluateAll(tablas =>
            tablas.map(tabla => getComputedStyle(tabla).backgroundColor));
        const fondosPantalla = await fondosMiniTablas(detalleResumen.locator('.resumen-minitabla'));
        assert.equal(new Set(fondosPantalla).size, 3);
        const cabeceras = tablas => tablas.evaluateAll(elements => elements.map(tabla => {
            const estilo = getComputedStyle(tabla.querySelector('caption'));
            return { alineacion: estilo.textAlign, fondo: estilo.backgroundColor };
        }));
        const cabecerasPantalla = await cabeceras(detalleResumen.locator('.resumen-minitabla'));
        assert.ok(cabecerasPantalla.every(({ alineacion, fondo }, i) => alineacion === 'center' && fondo !== fondosPantalla[i]));
        await page.emulateMedia({ media: 'print' });
        const mesImpreso = print.locator('.resumen-mes-impreso');
        assert.deepEqual(await fondosMiniTablas(mesImpreso.locator('.resumen-minitabla:visible')), fondosPantalla);
        assert.deepEqual(await cabeceras(mesImpreso.locator('.resumen-minitabla:visible')), cabecerasPantalla);
        const cobrosResumen = mesImpreso.locator('.resumen-minitabla:visible').nth(1);
        const facturacionImpresa = mesImpreso.locator('.resumen-tablas-facturacion > section').first();
        for (const [fila, columna] of [[1, 6], [2, 7]]) {
            assert.equal(await cobrosResumen.locator('.resumen-minitabla-importe').nth(fila).textContent(),
                (await facturacionImpresa.locator('tfoot td').nth(columna).textContent()).replace(/^\+/, ''));
        }
        assert.equal(await mesImpreso.locator('tr').filter({ hasText: 'Mechita · Sueldos' }).count(), 0);
        assert.equal(await mesImpreso.locator('.resumen-movimientos thead th').count(), 1);
        assert.doesNotMatch(await mesImpreso.locator('.resumen-movimientos').textContent(), /Total de cobros|4\.000,00/);
        assert.doesNotMatch(await mesImpreso.locator('.resumen-movimientos tbody').textContent(), /enero 2026/);
        const pagos = mesImpreso.locator('.resumen-movimientos table').last();
        assert.doesNotMatch(await pagos.locator('tbody').textContent(), /Pagos a proveedores|1\.700,00/);
        assert.match(await pagos.locator('tbody').textContent(), /noviembre 2025[\s\S]*1\.000,00/);
        assert.match(await pagos.locator('tfoot').textContent(), /Total de salidas[\s\S]*1\.100,00/);
        assert.doesNotMatch(await mesImpreso.locator('.resumen-movimientos').textContent(), /combustible histórico|Diferencia entre cobros y pagos/);
        const columnasImpresas = await mesImpreso.evaluate(mes => {
            const [facturacion, costos, proveedores, dinero] = Array.from(mes.querySelectorAll('.resumen-tablas-facturacion > section'), element => element.getBoundingClientRect());
            return {
                proporcion: facturacion.width / (facturacion.width + costos.width),
                juntos: facturacion.top === costos.top,
                proveedoresDebajo: proveedores.left === facturacion.left && proveedores.top >= facturacion.bottom && dinero.left === costos.left && dinero.top === proveedores.top
            };
        });
        assert.ok(Math.abs(columnasImpresas.proporcion - 0.7) < 0.02, JSON.stringify(columnasImpresas));
        assert.ok(columnasImpresas.juntos && columnasImpresas.proveedoresDebajo);
        const grupos = mesImpreso.locator('.resumen-minitablas:visible');
        assert.doesNotMatch(await grupos.textContent(), /Total cobrado a clientes/);
        assert.deepEqual(await grupos.locator('caption').allTextContents(), ['Operaciones', 'Cobros a clientes', 'Proveedores']);
        assert.equal(await grupos.evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length), 3);
        assert.deepEqual(await grupos.locator('.resumen-signo').allTextContents(), ['+', '−', '=', '+', '−', '=', '+', '−', '=']);
        assert.match(await mesImpreso.locator('.resumen-movimientos tbody').first().textContent(), /diciembre 2025/);
        const paginas = bytes => (bytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
        const pdfMes = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: process.env.RESUMEN_PDF_PATH });
        assert.equal(paginas(pdfMes), 1 + await print.locator('.resumen-mes-dividido').count());
        await page.emulateMedia({ media: 'screen' });
        await page.getByLabel('Hasta el mes', { exact: true }).fill('2026-12');
        await print.locator('.resumen-mes-impreso').nth(11).waitFor({ state: 'attached' });
        await page.emulateMedia({ media: null });
        const mesesDivididos = print.locator('.resumen-mes-dividido');
        assert.ok((await mesesDivididos.locator('.resumen-continuacion-impresa > h2').allTextContents()).includes('febrero de 2026 · continuación'));
        const totalEsperado = 12 + await mesesDivididos.count();
        const escalas = await print.locator('.resumen-mes-contenido-impreso, .resumen-parte-impresa')
            .evaluateAll(bloques => bloques.map(bloque => bloque.style.zoom));
        assert.ok(escalas.every(escala => escala === '' || escala === '0.95'));
        const pdfAnual = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: process.env.RESUMEN_PDF_PRUEBA_PATH });
        assert.equal(paginas(pdfAnual), totalEsperado, `El resumen anual ocupó ${paginas(pdfAnual)} páginas`);
        console.log(`Resumen PDF: ${paginas(pdfMes)} página para un mes y ${paginas(pdfAnual)} para 12 meses.`);
        await page.emulateMedia({ media: 'screen' });
        const resumenScreen = page.locator('.resumen-page');
        await page.getByRole('button', { name: 'Consolidado', exact: true }).click();
        await resumenScreen.getByRole('heading', { name: 'Totales del período' }).waitFor();
        assert.equal(await page.getByLabel('Hasta el mes', { exact: true }).inputValue(), '2026-12');
        assert.equal(await resumenScreen.locator('.resumen-consolidado tbody tr').count(), 12);
        assert.equal(await resumenScreen.locator('.resumen-consolidado .resumen-kpi').count(), 4);
        assert.equal(await print.locator('.informe-titulo h1').textContent(), 'Consolidado');
        assert.match(await print.locator('.informe-titulo p').textContent(), /Enero 2026 — Diciembre 2026/);
        assert.equal(await print.locator('.resumen-consolidado tbody tr').count(), 12);
        await page.emulateMedia({ media: null });
        const pdfConsolidado = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        const papel = pdfConsolidado.toString('latin1').match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
        assert.ok(papel && Number(papel[1]) > Number(papel[2]), 'Consolidado debe imprimirse en horizontal');
        assert.equal(paginas(pdfConsolidado), 1);
        await resumenScreen.getByRole('button', { name: 'febrero de 2026', exact: true }).click();
        await resumenScreen.locator('details[open] summary').filter({ hasText: 'febrero de 2026' }).waitFor();
        assert.equal(await page.getByLabel('Hasta el mes', { exact: true }).inputValue(), '2026-12');
        empty = true;
        await page.goto(`${base}/#/consulta-costos-operativos?mes=2026-10`);
        await screen.getByText('No hay registros para este período.').first().waitFor();
        await compare();
        fail = true;
        await page.goto(`${base}/#/produccion?mes=2026-10`);
        await page.getByRole('alert').filter({ hasText: 'Fallo de consulta de prueba' }).waitFor();
        assert.equal(await print.count(), 0);
        assert.equal(await printButton.count(), 0);
        assert.deepEqual(errors, []);
        if (process.env.RESUMEN_DATOS_PATH) {
            const datos = JSON.parse(require('node:fs').readFileSync(process.env.RESUMEN_DATOS_PATH, 'utf8'));
            await page.route('**/api/informes/resumen-mensual?*', route => {
                const mes = new URL(route.request().url()).searchParams.get('mes');
                return route.fulfill({ json: datos[mes] });
            });
            await page.setViewportSize({ width: 1920, height: 1080 });
            await page.goto(`${base}/#/resumen-periodo?mes=2026-12&desde=2026-01`);
            await print.locator('.resumen-mes-impreso').nth(11).waitFor({ state: 'attached' });
            await page.emulateMedia({ media: null });
            const continuaciones = print.locator('.resumen-mes-dividido .resumen-continuacion-impresa > h2');
            const mesesConContinuacion = await continuaciones.allTextContents();
            assert.ok(mesesConContinuacion.includes('agosto de 2026 · continuación'));
            assert.ok(mesesConContinuacion.includes('noviembre de 2026 · continuación'));
            const totalHojas = 12 + await continuaciones.count();
            const pdf = await page.pdf({ preferCSSPageSize: true, path: process.env.RESUMEN_PDF_REAL_PATH });
            assert.equal(paginas(pdf), totalHojas, 'Cada mes debe ocupar una hoja y los meses densos dos');
            const pdfFormatoA4 = await page.pdf({ format: 'A4', landscape: true });
            assert.equal(paginas(pdfFormatoA4), totalHojas, 'La paginación A4 debe mantenerse al volver a imprimir');
            console.log('Resumen real 2026:', totalHojas, 'hojas A4 en ambas impresiones.');
        }
        console.log('Informes: pantalla e impresión equivalentes, filtros, parciales, cobertura, vacío, error y móvil verificados con API simulada.');
    } finally {
        releaseCoverage?.();
        await browser?.close();
        await server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
