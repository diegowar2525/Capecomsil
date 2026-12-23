const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const trayectos = [], peajes = [];
        await page.route('**/api/**', route => {
            const path = new URL(route.request().url()).pathname;
            const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
            if (path === '/api/auth/me') return json({ usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true }, permisos: ['catalogos.consultar', 'catalogos.crear', 'viajes.consultar', 'viajes.crear', 'configuraciones.consultar', 'configuraciones.crear'], fecha_expiracion: '2099-01-01' });
            if (path === '/api/terminales') return json([{ id_terminal: 1, nombre: 'La Troncal', estado: true }]);
            if (path === '/api/gasolineras') return json([{ id_gasolinera: 2, nombre: 'RIRCAY', estado: true }]);
            if (path === '/api/vehiculos') return json([{ id_vehiculo: 1, placa: 'AAA111', estado: true }]);
            if (path === '/api/choferes') return json([{ id_chofer: 1, nombre: 'Chofer', estado: true }]);
            if (path === '/api/trayectos') {
                if (route.request().method() === 'POST') {
                    const row = { ...route.request().postDataJSON(), id_trayecto: 10, nombre: 'La Troncal → RIRCAY' };
                    trayectos.push(row); return json(row);
                }
                return json(trayectos);
            }
            if (path === '/api/configuraciones-peaje-trayecto') {
                if (route.request().method() === 'POST') {
                    const row = { ...route.request().postDataJSON(), id_configuracion_peaje_trayecto: 20 };
                    peajes.push(row); return json(row);
                }
                return json(peajes);
            }
            return json([]);
        });
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/viajes`);
        await page.getByRole('button', { name: /Registrar viaje/ }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Fecha del viaje', { exact: true }).fill('2026-11-26');
        await dialog.getByLabel('Vehículo', { exact: true }).selectOption('1');
        await dialog.getByLabel('Punto de partida del vehículo').selectOption('terminal:1');
        assert.equal(await dialog.getByLabel('Terminal de carga', { exact: true }).count(), 0);
        const otraCarga = dialog.getByLabel('Cargar en otro terminal');
        await otraCarga.check();
        await dialog.getByLabel('Terminal de carga', { exact: true }).waitFor();
        await otraCarga.uncheck();
        assert.equal(await dialog.getByRole('button', { name: 'Crear trayecto', exact: true }).count(), 0);
        await dialog.getByLabel('Gasolinera de destino', { exact: true }).selectOption('2');
        await dialog.getByRole('button', { name: 'Crear trayecto', exact: true }).click();
        await dialog.getByLabel('Terminal de origen', { exact: true }).waitFor();
        assert.equal(await page.locator('.viaje-form').isVisible(), false);
        assert.equal(await dialog.getByLabel('Terminal de origen', { exact: true }).inputValue(), '1');
        assert.equal(await dialog.locator('.viaje-registro-conexion').getByLabel('Gasolinera de destino', { exact: true }).inputValue(), '2');
        await dialog.getByRole('button', { name: /Volver al viaje/ }).click();
        assert.equal(await dialog.getByLabel('Vehículo', { exact: true }).inputValue(), '1');
        await dialog.getByRole('button', { name: 'Crear trayecto', exact: true }).click();
        await dialog.getByLabel('Kilómetros').fill('50');
        await dialog.locator('.viaje-registro-conexion').getByRole('button', { name: /Guardar/ }).click();
        await dialog.getByRole('button', { name: 'Configurar peaje', exact: true }).waitFor();
        assert.equal(trayectos.length, 1);
        await dialog.getByRole('button', { name: 'Configurar peaje', exact: true }).click();
        await dialog.getByLabel('Inicio de vigencia').waitFor();
        assert.equal(await dialog.getByLabel('Inicio de vigencia').inputValue(), '2026-11-26');
        await dialog.getByLabel('Importe', { exact: true }).fill('0');
        await dialog.locator('.viaje-registro-conexion').getByRole('button', { name: /Guardar/ }).click();
        await dialog.getByText(/Sin costo/).waitFor();
        assert.equal(peajes.length, 1);
        assert.equal(String(peajes[0].id_trayecto), '10');
        assert.equal(await dialog.getByLabel('Vehículo', { exact: true }).inputValue(), '1');
        assert.equal(await page.locator('form form').count(), 0);
        await page.setViewportSize({ width: 390, height: 844 });
        await dialog.locator('.viaje-recorrido').scrollIntoViewIfNeeded();
        assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await page.screenshot({ path: process.env.TEMP + '/viajes-recorrido-mobile.png' });
        assert.deepEqual(errors, []);
        console.log('Trayecto y peaje cero creados; borrador conservado al cancelar y guardar; móvil sin desbordamiento.');
    } finally {
        await browser?.close();
        await server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
