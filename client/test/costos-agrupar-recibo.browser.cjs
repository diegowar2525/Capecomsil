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
        let agrupacionPayload = null;
        let crearReciboLlamadas = 0;
        let pending = true;
        const peaje = {
            clave: 'PEAJE:501', fecha: '2026-12-01', concepto: 'PEAJE', placa: 'JAA2001',
            chofer: 'VICUÑA', estimado: '12.00', importe_real: '12.00', situacion: 'RECIBO_MECHITA',
            id_resolucion: 31, id_recibo_mechita: 77, numero_recibo: '2455', fecha_recibo: '2026-12-01',
            motivo: 'Recibo de Mechita', viajes: [501]
        };
        const viatico = () => ({
            clave: 'VIATICO:90', fecha: '2026-12-01', concepto: 'VIATICO', placa: '—',
            chofer: 'VICUÑA', estimado: '12.00', importe_real: pending ? null : '12.00',
            situacion: pending ? 'PENDIENTE_RESOLVER' : 'RECIBO_MECHITA',
            id_resolucion: pending ? null : 32, id_recibo_mechita: pending ? null : 77,
            numero_recibo: pending ? null : '2455', fecha_recibo: pending ? null : '2026-12-01'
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
                return json({ rows: [peaje, viatico()], pendientes_anteriores: 0, combustible: [] });
            }
            if (decodeURIComponent(url.pathname) === '/api/costos-operativos/PEAJE:501' && route.request().method() === 'GET') {
                return json({ ...peaje, historial: [] });
            }
            if (url.pathname === '/api/costos-operativos/agrupar-recibo' && route.request().method() === 'POST') {
                agrupacionPayload = route.request().postDataJSON();
                pending = false;
                return json({ ok: true, id_recibo_mechita: 77, numero_recibo: '2455', costos_agregados: 1 });
            }
            if (url.pathname === '/api/costos-operativos/recibos-mechita') crearReciboLlamadas += 1;
            return json([]);
        });

        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/costos-viaje`);
        await page.getByRole('button', { name: 'Seleccionar costos' }).click();
        await page.getByLabel('Seleccionar PEAJE:501').check();
        await page.getByLabel('Seleccionar VIATICO:90').check();
        await page.getByRole('button', { name: 'Agregar 1 costo(s) al recibo existente' }).click();

        const dialog = page.getByRole('dialog', { name: 'Agregar costos al recibo existente' });
        await dialog.waitFor();
        assert.match(await dialog.innerText(), /2455/);
        assert.match(await dialog.innerText(), /El costo ya resuelto conservará su resolución/);
        await dialog.getByLabel('Viático · VICUÑA · Importe real (IVA incluido)').fill('12.00');
        await dialog.getByLabel('Motivo de la agrupación').fill('Se incorpora al recibo 2455');
        await dialog.getByRole('button', { name: 'Agregar costos al recibo existente', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.deepEqual(agrupacionPayload, {
            id_recibo_mechita: 77,
            referencia_clave: 'PEAJE:501',
            motivo: 'Se incorpora al recibo 2455',
            costos: [{ clave: 'VIATICO:90', importe: '12.00' }]
        });
        assert.equal(crearReciboLlamadas, 0, 'No se debe crear otro recibo de Mechita');
        assert.deepEqual(errors, []);
        console.log('Costos: agrupación de viático pendiente con peaje ya resuelto, reutilizando el recibo existente.');
    } finally {
        await browser?.close();
        await server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
