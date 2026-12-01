const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [], requests = [];
        let saved;
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/api/**', async route => {
            const req = route.request(), url = new URL(req.url());
            requests.push(url.pathname);
            const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
            if (url.pathname === '/api/auth/me') return json({ usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true }, permisos: ['gastos.consultar', 'gastos.crear', 'catalogos.consultar'], fecha_expiracion: '2099-01-01' });
            if (url.pathname === '/api/gastos' && req.method() === 'POST') { saved = req.postDataJSON(); return json({ id_gasto: 1, ...saved }); }
            if (url.pathname === '/api/gastos') return json(saved ? [{ id_gasto: 1, ...saved, estado: 'REGISTRADO' }] : []);
            return json([]);
        });
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/gastos`);
        await page.getByRole('button', { name: /Registrar gasto/ }).click();
        const dialog = page.getByRole('dialog');
        assert.equal(await dialog.locator('[name="id_tipo_gasto"]').count(), 0);
        await dialog.getByLabel('Fecha del desembolso').fill('2026-11-26');
        await dialog.getByLabel('Monto desembolsado').fill('12.50');
        assert.equal(await dialog.getByLabel('Descripción', { exact: true }).getAttribute('required'), '');
        await dialog.getByLabel('Descripción', { exact: true }).fill('Mouse para la PC de oficina');
        await page.setViewportSize({ width: 390, height: 844 });
        await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(saved.descripcion, 'Mouse para la PC de oficina');
        assert.equal(saved.id_tipo_gasto, undefined);
        assert.equal(saved.id_viaje, undefined);
        assert.equal(requests.includes('/api/viajes'), false);
        assert.equal(await page.getByRole('columnheader', {name: 'Viaje', exact: true}).count(), 0);
        await page.getByRole('cell', { name: 'Mouse para la PC de oficina', exact: true }).waitFor();
        assert.equal(requests.includes('/api/tipos-gasto'), false);
        assert.equal(await page.getByRole('link', { name: 'Tipos de gasto operativo', exact: true }).count(), 0);
        assert.deepEqual(errors, []);
        console.log('Gasto adicional guardado sin categoría; descripción visible y formulario móvil verificados.');
    } finally { await browser?.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
