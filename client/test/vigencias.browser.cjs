const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, timezoneId: 'Asia/Tokyo' });
        await page.clock.install({ time: new Date('2026-12-01T15:00:00Z') });
        const errors = [], payloads = [];
        let failure = 0, listar = 0;
        let permisos = ['tarifas.consultar', 'tarifas.crear', 'tarifas.editar', 'tarifas.eliminar', 'catalogos.consultar'];
        const rows = [
            { id_tarifa: 1, vigente_desde: '2026-12-01 08:00:00', vigente_hasta: '2026-12-01 09:00:00' },
            { id_tarifa: 2, vigente_desde: '2026-12-01 09:00:00', vigente_hasta: null },
            { id_tarifa: 3, vigente_desde: '2099-01-01 00:00:00', vigente_hasta: null, id_gasolinera: 2 }
        ].map(row => ({ id_gasolinera: 1, id_terminal: 1, nombre_gasolinera: 'Estación prueba', nombre_terminal: 'Terminal prueba', valor_por_galon: '0.12', estado: true, fecha_inicio: row.vigente_desde.slice(0, 10), ...row }));
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/api/**', async route => {
            const req = route.request(), path = new URL(req.url()).pathname;
            const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
            if (path === '/api/auth/me') return json({ usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true }, permisos, fecha_expiracion: '2099-01-01' });
            if (path === '/api/gasolineras') return json([{ id_gasolinera: 1, nombre: 'Estación prueba', estado: true }]);
            if (path === '/api/terminales') return json([{ id_terminal: 1, nombre: 'Terminal prueba', estado: true }]);
            if (path.startsWith('/api/tarifas')) {
                const id = Number(path.split('/')[3]);
                if (req.method() === 'GET') {
                    if (path.endsWith('/vigencias')) {
                        const tarifa = rows.find(row => row.id_tarifa === id);
                        return json({ ahora: '2026-12-01 10:00:00', vigencias: rows
                            .filter(row => row.id_gasolinera === tarifa.id_gasolinera && row.id_terminal === tarifa.id_terminal)
                            .map(row => ({ id: row.id_tarifa, desde: row.vigente_desde, hasta: row.vigente_hasta,
                                importe: row.valor_por_galon, valor_por_galon: row.valor_por_galon })) });
                    }
                    if (!id) listar++;
                    return json(id ? rows.find(row => row.id_tarifa === id) : rows);
                }
                if (failure) return json({ message: failure === 409 ? 'La vigencia ya fue finalizada' : 'No tienes permiso para esta operación' }, failure);
                const instante = '2026-12-01 10:00:00';
                if (req.method() === 'DELETE') {
                    const row = rows.find(row => row.id_tarifa === id);
                    row.vigente_hasta = instante;
                    return json(row);
                }
                const data = req.postDataJSON();
                payloads.push(data);
                for (const key of ['fecha_inicio', 'fecha_fin', 'vigente_desde', 'vigente_hasta', 'estado']) assert.ok(!Object.hasOwn(data, key));
                const previous = rows.find(row => row.id_gasolinera === Number(data.id_gasolinera) && row.id_tarifa !== 3 && !row.vigente_hasta);
                if (previous) previous.vigente_hasta = instante;
                const row = { ...rows[0], ...data, id_gasolinera: Number(data.id_gasolinera), id_tarifa: rows.length + 1, vigente_desde: instante, vigente_hasta: null };
                rows.push(row);
                return json(row);
            }
            return json([]);
        });
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/tarifas`);
        await page.getByRole('cell', { name: 'Futura', exact: true }).waitFor();
        const historic = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Finalizada', exact: true }) });
        assert.equal(await historic.getByRole('button', { name: 'Editar', exact: true }).count(), 0);
        assert.equal(await historic.getByRole('button', { name: 'Cerrar vigencia', exact: true }).isDisabled(), true);
        const future = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Futura', exact: true }) });
        assert.equal(await future.getByRole('button', { name: 'Editar', exact: true }).count(), 0);
        await historic.getByRole('cell', { name: 'Estación prueba' }).click();
        let dialog = page.getByRole('dialog');
        await dialog.getByText('01/12/2026 · 08:00', { exact: true }).waitFor();
        await dialog.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
        await page.getByRole('button', { name: /Nuevo registro/ }).click();
        dialog = page.getByRole('dialog');
        assert.equal(await dialog.locator('input[type=date], input[type=datetime-local], input[type=checkbox]').count(), 0);
        await dialog.getByLabel('Gasolinera', { exact: true }).selectOption('1');
        await dialog.getByLabel('Terminal', { exact: true }).selectOption('1');
        await dialog.getByLabel('Valor por galón').fill('0.25');
        await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByRole('cell', { name: '0.25', exact: true }).waitFor();
        let current = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Vigente', exact: true }) });
        assert.equal(await current.getByRole('button', { name: 'Editar', exact: true }).count(), 0);
        await current.getByRole('button', { name: 'Vigencias', exact: true }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByLabel('Operación').selectOption('corregir');
        await dialog.getByLabel('Valor por galón').waitFor();
        assert.equal(await dialog.getByLabel('Gasolinera', { exact: true }).count(), 0);
        assert.equal(await dialog.getByLabel('Terminal', { exact: true }).count(), 0);
        await dialog.getByRole('button', { name: 'Cerrar modal' }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(rows.length, 4);
        assert.ok(listar >= 2);
        await page.setViewportSize({ width: 390, height: 844 });
        current = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Vigente', exact: true }) });
        await current.getByRole('button', { name: 'Opciones del registro' }).click();
        await page.getByRole('group', { name: 'Acciones del registro' }).getByRole('button', { name: 'Cerrar vigencia', exact: true }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByRole('heading', { name: '¿Cerrar esta vigencia?' }).waitFor();
        assert.equal(await dialog.getByRole('button', { name: 'Eliminar', exact: true }).count(), 0);
        if (process.env.VIGENCIAS_SCREENSHOT) await page.screenshot({ path: process.env.VIGENCIAS_SCREENSHOT });
        await dialog.getByRole('button', { name: 'Cerrar vigencia', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByText('Vigencia finalizada correctamente.', { exact: false }).waitFor();
        assert.equal(rows.length, 4);
        assert.equal(await page.getByRole('cell', { name: 'Finalizada', exact: true }).count(), 3);
        await page.getByRole('button', { name: /Nuevo registro/ }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByLabel('Gasolinera', { exact: true }).selectOption('1');
        await dialog.getByLabel('Terminal', { exact: true }).selectOption('1');
        await dialog.getByLabel('Valor por galón').fill('0.40');
        failure = 409;
        await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
        await dialog.getByRole('alert').filter({ hasText: 'La vigencia ya fue finalizada' }).waitFor();
        await dialog.getByRole('button', { name: 'Actualizar lista' }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: /Nuevo registro/ }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByLabel('Gasolinera', { exact: true }).selectOption('1');
        await dialog.getByLabel('Terminal', { exact: true }).selectOption('1');
        await dialog.getByLabel('Valor por galón').fill('0.40');
        failure = 403;
        await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
        await dialog.getByRole('alert').filter({ hasText: 'No tienes permiso' }).waitFor();
        permisos = ['tarifas.consultar', 'catalogos.consultar'];
        await page.reload();
        await page.getByRole('cell', { name: 'Futura', exact: true }).waitFor();
        assert.equal(await page.getByRole('button', { name: /Nuevo registro/ }).count(), 0);
        assert.deepEqual(errors, []);
        assert.equal(payloads.length, 1);
        console.log('Vigencias: alta, acceso al editor histórico, cierre, zona Tokio, móvil, refresco, permisos y errores 409/403 verificados con API simulada.');
    } finally { await browser?.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
