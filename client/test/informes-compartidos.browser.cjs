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
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, timezoneId: 'Asia/Tokyo' });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        let fail = false;
        let empty = false;
        const coverage = new Promise(resolve => { releaseCoverage = resolve; });
        await page.route('**/api/**', async route => {
            const url = new URL(route.request().url());
            const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
            if (url.pathname === '/api/auth/me') return json({ usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true },
                permisos: ['informes.consultar', 'gastos.consultar', 'catalogos.consultar', 'remuneraciones.consultar'], fecha_expiracion: '2099-01-01' });
            if (url.pathname === '/api/vehiculos') return json([{ id_vehiculo: 1, placa: 'ABC-1234' }]);
            if (url.pathname === '/api/choferes') return json([{ id_chofer: 1, nombre: 'Chofer de prueba' }]);
            if (url.pathname === '/api/terminales') return json([{ id_terminal: 1, nombre: 'Terminal de prueba' }]);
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
        const compare = async () => {
            assert.deepEqual(await screen.locator('.resumen-kpi').allTextContents(), await print.locator('.resumen-kpi').allTextContents());
            // El relleno de tablas solo es visual y no añade datos en pantalla.
            const tableRows = '.informe-tabla tr:not(.informe-tabla-espacio)';
            assert.deepEqual(await screen.locator(tableRows).allTextContents(), await print.locator(tableRows).allTextContents());
            assert.match(await screen.locator('.consulta-costos-periodo').innerText(), /01\/10\/2026.*31\/10\/2026/);
            assert.match(await print.locator('.informe-titulo').innerText(), /01\/10\/2026.*31\/10\/2026/);
        };
        for (const route of ['consulta-costos-operativos', 'consulta-combustible', 'produccion', 'remuneraciones-chofer']) {
            await page.goto(`${base}/#/${route}?mes=2026-10`);
            await screen.locator('.resumen-kpi').first().waitFor();
            if (route === 'remuneraciones-chofer') {
                assert.equal(await printButton.isDisabled(), true);
                assert.equal(await print.count(), 0);
                releaseCoverage();
                await screen.getByText(/Hay 1 días pendientes/).waitFor();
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
                await page.locator('.consulta-form').getByLabel('Concepto (opcional)', { exact: true }).selectOption('VIATICO');
                await page.getByRole('button', { name: 'Consultar', exact: true }).click();
                await screen.getByRole('heading', { name: 'Viáticos por chofer', exact: true }).waitFor();
                await compare();
            }
        }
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
        console.log('Informes: pantalla e impresión equivalentes, filtros, parciales, cobertura, vacío, error y móvil verificados con API simulada.');
    } finally {
        releaseCoverage?.();
        await browser?.close();
        await server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
