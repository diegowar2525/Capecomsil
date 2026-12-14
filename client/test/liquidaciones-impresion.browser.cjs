const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const fs = require('node:fs');
(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false } });
    await server.listen();
    let browser;
    try {
        const { resumenLiquidacion } = await server.ssrLoadModule('/src/modules/liquidaciones/domain/impresion.js');
        const detalles = Array.from({ length: 31 }, (_, i) => ({
            id_detalle_viaje: i + 1, id_producto_transportado: 1,
            nombre_producto_transportado: 'Diésel', id_terminal: i % 2 + 1, nombre_terminal: i % 2 ? 'Pascuales' : 'La Troncal',
            fecha_inicio: `2026-01-${String(i + 1).padStart(2, '0')}`, galones: '100.25', tarifa_aplicada: i % 3 ? '0.0160' : '0.0200', valor_transporte: '1.60'
        }));
        const resumen = resumenLiquidacion(detalles);
        assert.equal(resumen.dias.length, 31);
        assert.equal(resumen.totales.total, 310775);
        assert.equal(resumen.terminales.length, 2);
        assert.equal(resumen.terminales[0].filas.length, 2);
        assert.equal(resumen.terminales.flatMap(t => t.filas).reduce((a, r) => a + r.importe, 0), 4960);
        const registro = {
            id_liquidacion: 12, nombre_empresa: 'Empresa de prueba', ruc_empresa: '0990000000001',
            nombre_gasolinera: 'Estación de prueba', periodo_inicio: '2026-01-01', periodo_fin: '2026-01-31', estado: 'ANULADA',
            motivo_anulacion: 'Corrección del período', total_galones: '3107.75', valor_transporte: '49.60', tasa_retencion: '0.01',
            retencion: '0.50', recargo: '20.00', total_liquidacion: '69.10', recargos: [{ concepto: 'Viaje no concretado', importe: '20.00' }], detalles
        };
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await page.clock.setFixedTime(new Date('2026-01-15T12:00:00-05:00'));
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/api/**', route => {
            assert.equal(route.request().method(), 'GET');
            const url = new URL(route.request().url()).pathname;
            let data = [];
            if (url === '/api/auth/me') data = { usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true }, permisos: ['liquidaciones.consultar'], fecha_expiracion: '2099-01-01' };
            else if (url === '/api/liquidaciones') data = [registro];
            else if (url === '/api/liquidaciones/12') data = registro;
            return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
        });
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/liquidaciones`);
        await page.locator('.data-table tbody tr').filter({ hasText: 'Estación de prueba' }).click();
        const detalle = page.getByRole('dialog');
        await detalle.getByRole('button', { name: 'Imprimir / PDF', exact: true }).waitFor();
        assert.match(await page.locator('.informe-impresion').textContent(), /Resumen diario de galones/);
        await page.evaluate(() => { window.print = () => { window.printed = true; }; });
        await detalle.getByRole('button', { name: 'Imprimir / PDF', exact: true }).click();
        await page.waitForFunction(() => window.printed);
        assert.equal(await page.locator('.informe-impresion').count(), 1);
        assert.ok((await page.locator('.informe-impresion').textContent()).includes('31/01/2026'));
        await page.emulateMedia({ media: 'print' });
        const output = path.resolve('../.local-migracion/impresion-liquidacion');
        fs.mkdirSync(output, { recursive: true });
        await page.pdf({ path: path.join(output, 'liquidacion.pdf'), preferCSSPageSize: true, printBackground: true });
        await page.screenshot({ path: path.join(output, 'impresion.png'), fullPage: true });
        assert.equal(await page.locator('.informe-impresion').isVisible(), true);
        assert.deepEqual(errors, []);
        console.log('Impresión: acceso, 31 días, tarifas separadas, importes históricos, anulación y PDF correctos.');
    } finally { await browser?.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
