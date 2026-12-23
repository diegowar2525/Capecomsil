const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Pool } = require('pg');
const pool = require('../src/config/database');
const { createAuthenticatedFetch } = require('./helpers/authenticated-fetch');

test('055 incremental y API real: concurrencia, peaje desde recorrido y remuneración', async () => {
    const admin = await pool.connect();
    const name = `paso4_${process.pid}`;
    const originalQuery = pool.query, originalConnect = pool.connect;
    const isolated = new Pool({ ...pool.options, password: pool.options.password, options: `-c search_path=${name},public` });
    let server, vite, browser;
    const authConfig = require('../src/config/auth');
    const originalOrigins = [...authConfig.origins];
    try {
        await admin.query(`CREATE SCHEMA ${name}; SET search_path TO ${name},public`);
        const schema = fs.readFileSync(path.join(__dirname, '../../database/schema.historico.sql'), 'utf8');
        await admin.query(schema.split('-- 055: vigencias por instante')[0]);
        await admin.query(`INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin) VALUES (12,'2026-01-01','2026-01-31')`);
        await admin.query('BEGIN');
        await admin.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/055_vigencias_instante.sql'), 'utf8'));
        await admin.query('COMMIT');
        const historica = (await admin.query('SELECT id_configuracion_viatico,importe_diario,vigente_desde::text,vigente_hasta::text FROM configuracion_viatico')).rows[0];
        assert.deepEqual(historica, { id_configuracion_viatico: 1, importe_diario: '12.00', vigente_desde: '2026-01-01 00:00:00', vigente_hasta: '2026-02-01 00:00:00' });
        await admin.query('DELETE FROM configuracion_viatico');
        // Aserciones SQL de las siete vigencias; el script revierte sus fixtures.
        await admin.query(fs.readFileSync(path.join(__dirname, '055_vigencias_instante.test.sql'), 'utf8'));
        pool.query = isolated.query.bind(isolated); pool.connect = isolated.connect.bind(isolated);
        // La sesión actual también consulta el indicador incorporado en la migración 080.
        await isolated.query('ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_recuperacion_habilitado boolean NOT NULL DEFAULT false');
        const jefe = await createAuthenticatedFetch(isolated), operador = await createAuthenticatedFetch(isolated, 'OPERADOR');
        await isolated.query(`INSERT INTO terminal(nombre) VALUES ('Terminal paso 4'); INSERT INTO gasolinera(nombre) VALUES ('Estación paso 4')`);
        const trayecto = (await isolated.query(`INSERT INTO trayecto(id_terminal_origen,id_gasolinera_destino,kilometros)
            SELECT t.id_terminal,g.id_gasolinera,10 FROM terminal t CROSS JOIN gasolinera g RETURNING id_trayecto`)).rows[0];
        server = require('../src/app').listen(0,'127.0.0.1');
        await new Promise(resolve => server.once('listening',resolve));
        const base = `http://127.0.0.1:${server.address().port}`;
        const request = async (route, data, client = jefe) => {
            const response = await client(base + '/api' + route,{ method:'POST',body:JSON.stringify(data) });
            return { status:response.status, data:await response.json() };
        };
        const route = `/trayectos/${trayecto.id_trayecto}/peaje`;
        assert.equal((await request(route,{importe:5},operador)).status,403);
        const primero = await request(route,{importe:5,observacion:'Desde recorrido',fecha_inicio:'2000-01-01'});
        assert.equal(primero.status,201,JSON.stringify(primero));
        assert.equal(primero.data.observacion,'Desde recorrido');
        assert.notEqual(primero.data.fecha_inicio,'2000-01-01');
        const segundo = await request(route,{importe:7});
        assert.equal(segundo.status,201);
        const anterior = (await isolated.query('SELECT importe,vigente_hasta::text FROM configuracion_peaje_trayecto WHERE id_configuracion_peaje_trayecto=$1',[primero.data.id_configuracion_peaje_trayecto])).rows[0];
        assert.equal(anterior.importe,'5.00');
        assert.equal(anterior.vigente_hasta,segundo.data.vigente_desde);
        const concurrentes = await Promise.all([32,40].map(importe_diario => request('/configuraciones-remuneracion',{importe_diario,adicional_dia_especial:32})));
        assert.deepEqual(concurrentes.map(r=>r.status),[201,201]);
        const versiones = (await isolated.query('SELECT vigente_desde::text,vigente_hasta::text FROM configuracion_remuneracion ORDER BY vigente_desde')).rows;
        assert.equal(versiones.length,2);
        assert.equal(versiones[0].vigente_hasta,versiones[1].vigente_desde);
        assert.equal(versiones[1].vigente_hasta,null);
        if (process.env.PLAYWRIGHT_MODULE) {
            const { createServer } = await import(pathToFileURL(path.join(__dirname,'../../client/node_modules/vite/dist/node/index.js')));
            vite = await createServer({ root:path.join(__dirname,'../../client'), server:{host:'127.0.0.1',port:0,hmr:false,proxy:{'/api':{target:base,changeOrigin:true}}} });
            await vite.listen();
            const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
            authConfig.origins.push(url); // Origen efímero de este servidor de ensayo.
            browser = await require(process.env.PLAYWRIGHT_MODULE).chromium.launch({channel:'msedge',headless:true});
            const context = await browser.newContext({timezoneId:'Asia/Tokyo'});
            const [cookieName,cookieValue] = jefe.cookie.split('=');
            await context.addCookies([{name:cookieName,value:cookieValue,url}]);
            const page = await context.newPage();
            const errors=[]; page.on('pageerror',error=>errors.push(error.message));
            await page.goto(url + '/#/configuraciones-remuneracion');
            await page.getByRole('button',{name:/Nuevo registro/}).click();
            for (const label of ['Importe diario','Adicional por día especial']) {
                await page.getByRole('dialog').getByLabel(label,{exact:false}).click();
                await page.getByRole('dialog').getByLabel(label,{exact:false}).fill('32');
            }
            const response = page.waitForResponse(r=>r.url().endsWith('/api/configuraciones-remuneracion') && r.request().method()==='POST');
            await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
            assert.equal((await response).status(),201);
            await page.getByRole('button',{name:/Nuevo registro/}).waitFor();
            assert.deepEqual(errors,[]);
            assert.equal((await isolated.query('SELECT importe_diario FROM configuracion_remuneracion WHERE vigente_hasta IS NULL')).rows[0].importe_diario,'32.00');
            console.log('Navegador real: remuneración 32/32 guardada sin error 22004.');
        }
    } finally {
        authConfig.origins.splice(0,authConfig.origins.length,...originalOrigins);
        if(browser) await browser.close();
        if(vite) await vite.close();
        if(server) await new Promise(resolve=>server.close(resolve));
        pool.query=originalQuery; pool.connect=originalConnect;
        await isolated.end();
        await admin.query('ROLLBACK');
        await admin.query('SET search_path TO public');
        await admin.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`);
        admin.release(); await pool.end();
    }
});
