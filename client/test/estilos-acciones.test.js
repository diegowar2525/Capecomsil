import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';

test('Consulta y acciones conservan formularios, botones y fechas legibles', async () => {
    const server = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
    try {
        const { AccionCatalogo } = await server.ssrLoadModule('/src/components/CatalogoConectado/AccionCatalogo.jsx');
        const { CatalogoDetalle } = await server.ssrLoadModule('/src/components/CatalogoConectado/CatalogoDetalle.jsx');
        const { AuthContext } = await server.ssrLoadModule('/src/modules/auth/context/auth.context.js');
        const { relatedAction } = await server.ssrLoadModule('/src/modules/vehiculos/vehiculos.actions.js');
        const actionMarkup = action => render(h(AuthContext.Provider, { value: { permisos: [] } }, h(AccionCatalogo, {
            definition: { fields: [], columns: [] }, action, registro: {}, catalogos: {}, embedded: true
        })));
        const query = actionMarkup({ ...relatedAction, query: true, message: 'Fecha opcional.' });
        assert.match(query, /catalogo-form-panel-body/);
        assert.match(query, /type="datetime-local"/);
        assert.equal((query.match(/>Consultar<\/button>/g) ?? []).length, 1);
        assert.match(query, /<form[^>]*id="([^"]+)"[\s\S]*<button[^>]*form="\1"/);
        assert.match(query, /form-actions[\s\S]*Consultar[\s\S]*<\/section>[\s\S]*<\/form>/);
        for (const id of ['annul', 'invoice']) {
            const html = actionMarkup({ id, label: id, fields: [{ name: 'motivo', type: 'textarea', label: 'Motivo', required: true }] });
            assert.match(html, /catalogo-form-panel/);
            assert.match(html, /<textarea[^>]*required/);
        }
        const dates = render(h(CatalogoDetalle, {
            columns: [{ key: 'inicio', label: 'Inicio', type: 'datetime-local' }, { key: 'fecha', label: 'Fecha', type: 'date' }],
            registro: { inicio: '2026-01-01T00:00:00', fecha: '2026-12-01' }
        }));
        assert.match(dates, /01\/01\/2026 · 00:00<\/dd>/);
        assert.match(dates, /01\/12\/2026/);
        assert.doesNotMatch(dates, /2026-01-01T/);
    } finally {
        await server.close();
    }
});
