const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));

        let importe = '24.00';
        let ultimoPayload = null;
        let resolucion = 31;
        const costo = () => ({
            clave: 'PEAJE:501', fecha: '2026-12-01', concepto: 'PEAJE', placa: 'JAA2001',
            chofer: 'VICUÑA', estimado: '12.00', importe_real: importe,
            situacion: 'RECIBO_MECHITA', id_resolucion: resolucion,
            id_recibo_mechita: 77, numero_recibo: 'RM-077',
            fecha_recibo: '2026-12-01', motivo: 'Recibo de Mechita', viajes: [501]
        });
        await page.route('**/api/**', async route => {
            const url = new URL(route.request().url());
            const json = data => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
            if (url.pathname === '/api/auth/me') return json({
                usuario: { id_usuario: 1, nombre: 'Prueba', rol: 'JEFE', activo: true },
                permisos: ['gastos.consultar', 'gastos.crear', 'compras.crear', 'compras.consultar'],
                fecha_expiracion: '2099-01-01'
            });
            if (url.pathname === '/api/vehiculos') return json([{ id_vehiculo: 1, placa: 'JAA2001', estado: 'ACTIVO' }]);
            if (url.pathname === '/api/choferes') return json([{ id_chofer: 1, nombre: 'VICUÑA' }]);
            if (url.pathname === '/api/proveedores') return json([{ id_proveedor: 1, nombre: 'Mechita', estado: 'ACTIVO' }]);
            if (url.pathname === '/api/costos-operativos' && route.request().method() === 'GET') {
                return json({ rows: [costo()], pendientes_anteriores: 0, combustible: [] });
            }
            if (decodeURIComponent(url.pathname) === '/api/costos-operativos/PEAJE:501' && route.request().method() === 'GET') return json({
                ...costo(), historial: [
                    { fecha_creacion: '2026-12-01', importe_real: importe, motivo: 'Recibo de Mechita', estado: 'VIGENTE' }
                ]
            });
            if (url.pathname.endsWith('/corregir-recibo') && route.request().method() === 'POST') {
                ultimoPayload = route.request().postDataJSON();
                importe = ultimoPayload.importe_real;
                resolucion += 1;
                return json({ ok: true });
            }
            return json([]);
        });

        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/costos-viaje`);
        const row = page.locator('.costos-operativos .data-table tbody tr').first();
        await row.waitFor();

        // El botón de la fila debe abrir el formulario de corrección del recibo.
        await row.getByRole('button', { name: 'Corregir importe del recibo' }).click();
        let dialog = page.getByRole('dialog', { name: 'Corregir importe del recibo' });
        await dialog.waitFor();
        assert.equal(await dialog.getByLabel('Importe real corregido').inputValue(), '24.00');
        await dialog.getByLabel('Importe real corregido').fill('12.00');
        await dialog.getByLabel('Motivo de la corrección').fill('El recibo correcto era de $12');
        await dialog.getByRole('button', { name: 'Corregir importe del recibo', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.deepEqual(ultimoPayload, { importe_real: '12.00', motivo: 'El recibo correcto era de $12' });
        assert.equal(importe, '12.00');

        // La misma corrección debe estar disponible desde el detalle del costo.
        await row.click();
        const detalle = page.getByRole('dialog', { name: 'Detalle del costo' });
        await detalle.waitFor();
        await detalle.getByRole('button', { name: 'Corregir importe del recibo' }).click();
        dialog = page.getByRole('dialog', { name: 'Corregir importe del recibo' });
        await dialog.waitFor();
        assert.equal(await dialog.getByLabel('Importe real corregido').inputValue(), '12.00');
        await dialog.getByLabel('Importe real corregido').fill('10.00');
        await dialog.getByLabel('Motivo de la corrección').fill('Segunda corrección de prueba');
        await dialog.getByRole('button', { name: 'Corregir importe del recibo', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.deepEqual(ultimoPayload, { importe_real: '10.00', motivo: 'Segunda corrección de prueba' });
        assert.equal(importe, '10.00');
        assert.deepEqual(errors, []);
        console.log('Costos Mechita: corrección desde fila y detalle, precarga y payload verificados.');
    } finally {
        await browser?.close();
        await server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
