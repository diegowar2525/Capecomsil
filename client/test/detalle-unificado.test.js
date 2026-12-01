import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';

test('Detalles con cabecera y acciones sujetas a estado y permisos', async () => {
    const server = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
    try {
        const { AccionCatalogo } = await server.ssrLoadModule('/src/components/CatalogoConectado/AccionCatalogo.jsx');
        const { AuthContext } = await server.ssrLoadModule('/src/modules/auth/context/auth.context.js');
        const actions = [
            { id: 'detail', label: 'Ver detalle', readOnly: true },
            { id: 'edit', icon: 'pencil', label: 'Editar', permission: 'editar', states: ['BORRADOR'] },
            { id: 'delete', icon: 'trash', label: 'Eliminar', permission: 'eliminar', states: ['BORRADOR'] },
            { id: 'annul', icon: 'ban', label: 'Anular', permission: 'anular', states: ['CONFIRMADO'] }
        ];
        const detail = (estado, permisos) => render(h(AuthContext.Provider, { value: { permisos } }, h(AccionCatalogo, {
            definition: { columns: [{ key: 'nombre', label: 'Nombre' }], fields: [], actions },
            action: actions[0], registro: { nombre: 'Registro de prueba', estado }, catalogos: {},
            onAction() {}, onClose() {}, onBack() {}, backLabel: 'Volver al detalle'
        })));
        const { Modal } = await server.ssrLoadModule('/src/components/Modal/Modal.jsx');
        const back = render(h(Modal, { isOpen: true, title: 'Editar', onBack() {}, backLabel: 'Volver al detalle', backDisabled: true }));
        assert.match(back, /class="back-button"[^>]*disabled=""[^>]*aria-label="Volver al detalle"/);
        assert.match(back, /lucide-arrow-left/);
        const borrador = detail('BORRADOR', ['editar', 'eliminar', 'anular']);
        assert.match(borrador, /catalogo-detalle__imagen/);
        assert.match(borrador, /<header[\s\S]*aria-label="Editar"[\s\S]*<\/header>/);
        assert.doesNotMatch(borrador.split('class="modal-footer"')[1], /aria-label="Editar"/);
        assert.match(borrador, /<h3>Registro de prueba<\/h3>/);
        assert.match(borrador, /<button[^>]*aria-label="Editar"[^>]*><svg/);
        assert.match(borrador, /<button[^>]*aria-label="Eliminar"[^>]*><svg/);
        assert.doesNotMatch(borrador, /aria-label="Anular"/);
        const confirmado = detail('CONFIRMADO', ['editar', 'eliminar', 'anular']);
        assert.match(confirmado, /<button[^>]*disabled=""[^>]*aria-label="Editar"/);
        assert.match(confirmado, /aria-label="Anular"/);
        assert.doesNotMatch(confirmado, /aria-label="Eliminar"/);
        assert.match(detail('BORRADOR', []), /<button[^>]*disabled=""[^>]*aria-label="Editar"/);
    } finally {
        await server.close();
    }
});
