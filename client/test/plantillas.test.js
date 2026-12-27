import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { inicializarViaje } from '../src/modules/viajes/domain/edicion.js';

test('Las rutas y formularios conectados se renderizan sin advertencias', async () => {
    const server = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
    const previousWindow = globalThis.window;
    globalThis.window = { location: { hash: '' } };
    const warnings = [];
    const originalError = console.error;
    console.error = (...args) => warnings.push(args.join(' '));
    try {
        const { routes } = await server.ssrLoadModule('/src/app/routes.jsx');
        assert.equal(new Set(routes.map((route) => route.path)).size, routes.length);
        const { puedeVerRuta } = await server.ssrLoadModule('/src/app/routePermissions.js');
        const { getNavigation } = await server.ssrLoadModule('/src/app/navigation.js');
        const { configuracionOperativaPath, seccionesOperativas } = await server.ssrLoadModule(
            '/src/modules/configuracion-operativa/configuracion-operativa.js'
        );
        const operativa = routes.find(route => route.path === configuracionOperativaPath);
        assert.equal(puedeVerRuta(operativa, ['catalogos.consultar']), false);
        assert.equal(puedeVerRuta(operativa, ['tarifas.consultar']), false);
        assert.equal(puedeVerRuta(operativa, ['configuraciones.consultar']), true);
        const navegacion = getNavigation(routes);
        const configuracion = navegacion.find(grupo => grupo.section === 'Configuración').items;
        assert.deepEqual(configuracion.map(item => item.path), ['/trayectos', '/tarifas', '/tarifas-capacidad', configuracionOperativaPath]);
        assert.equal(configuracion.at(-1).label, 'Parámetros operativos');
        assert.deepEqual(seccionesOperativas.map(seccion => seccion.id), ['remuneracion', 'combustible']);
        const catalogos = navegacion.find(grupo => grupo.section === 'Catálogos').items;
        assert.ok(catalogos.some(item => item.path === '/feriados'));
        assert.ok(!catalogos.some(item => item.path === '/trayectos'));
        const redirecciones = ['/registro-cheques', ...seccionesOperativas.map(seccion => seccion.rutaAnterior)];
        assert.ok(!routes.some(route => /(?:^|\/)(?:auth|roles|permisos|cuenta)(?:\/|$)/.test(route.path)));
        for (const path of ['/usuarios','/invitaciones']) {
            const route = routes.find(item => item.path === path);
            assert.ok(route, path);
            assert.equal(puedeVerRuta(route, ['usuarios.consultar'], {rol:'OPERADOR'}), false);
            assert.equal(puedeVerRuta(route, [], {rol:'JEFE'}), false);
            assert.equal(puedeVerRuta(route, ['usuarios.consultar'], {rol:'JEFE'}), true);
        }
        for (const route of routes) {
            const html = renderToStaticMarkup(createElement(route.Component));
            if (redirecciones.includes(route.path)) assert.equal(html, '', route.path);
            else assert.match(html, /<h1/, route.path);
        }
        const { CatalogoForm } = await server.ssrLoadModule('/src/components/CatalogoConectado/CatalogoForm.jsx');
        const { valoresIniciales } = await server.ssrLoadModule('/src/domain/catalogo.js');
        for (const directory of await readdir('src/modules', { withFileTypes: true })) {
            if (!directory.isDirectory()) continue;
            for (const file of await readdir(`src/modules/${directory.name}`)) {
                if (!/\.(fields|actions|filters)\.js$/.test(file)) continue;
                const loaded = await server.ssrLoadModule(`/src/modules/${directory.name}/${file}`);
                const fieldSets = loaded.fields ? [loaded.fields] : loaded.filters ? [loaded.filters] : (loaded.actions ?? []).map((action) => action.fields ?? []);
                for (const fields of fieldSets) {
                    // Renderiza también cada rama condicional (recepción inicial, materiales externos, etc.).
                    const initialValues = Object.fromEntries(fields.filter((field) => field.when).map((field) => [field.when.field, field.when.value]));
                    const html = renderToStaticMarkup(createElement(CatalogoForm, { fields: fields.map(({ matches: _matches, ...field }) => field), values: valoresIniciales(fields, initialValues), change: () => {}, catalogos: {} }));
                    assert.ok(html.includes('form-grid'));
                }
            }
        }
        assert.deepEqual(warnings, [], 'React no debe emitir advertencias por selects múltiples o atributos inválidos');
    } finally {
        console.error = originalError;
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
        await server.close();
    }
});

test('La plantilla de liquidaciones respeta sus transiciones y los estados de compras son femeninos', async () => {
    const { actions } = await import('../src/modules/liquidaciones/liquidaciones.actions.js');
    assert.deepEqual(actions.find((action) => action.id === 'annul').states, ['PREPARADA', 'CONFIRMADA']);
    assert.deepEqual(actions.find((action) => action.id === 'edit').states, ['BORRADOR']);
    assert.deepEqual(actions.find((action) => action.id === 'confirm').states, ['PREPARADA']);
    assert.deepEqual(actions.find((action) => action.id === 'delete').states, ['BORRADOR']);
    for (const slug of ['facturas-proveedores', 'recepciones-compra']) {
        const { actions: purchaseActions } = await import(`../src/modules/${slug}/${slug}.actions.js`);
        assert.deepEqual(purchaseActions.find((action) => action.id === 'annul').states, ['REGISTRADA']);
    }
});

test('Edición reconstruye el orden de entregas y distingue regreso opcional', () => {
    const viaje = { id_vehiculo: 1, id_chofer: 2, detalles: [
        { id_detalle_viaje: 10, id_gasolinera: 5, id_producto_transportado: 1, galones: '100' },
        { id_detalle_viaje: 11, id_gasolinera: 5, id_producto_transportado: 2, galones: '200' }
    ], tramos: [
        { id_tramo_viaje: 20, orden: 1, id_trayecto: 3, id_terminal_origen: 4, id_gasolinera_destino: 5 }
    ] };
    const initial = inicializarViaje(viaje);
    assert.equal(initial.origen, 'terminal:4');
    assert.equal(initial.paradas.length, 1);
    assert.equal(initial.paradas[0].productos.length, 2);
    assert.equal(initial.destinoFinal, '');
    viaje.tramos.unshift({ id_tramo_viaje: 21, orden: 2, id_trayecto: 4, id_gasolinera_origen: 5, id_terminal_destino: 4 });
    assert.equal(inicializarViaje(viaje).destinoFinal, 'terminal:4');
});
