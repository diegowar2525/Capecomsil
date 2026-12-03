const assert = require('node:assert/strict');
(async () => {
    const { createServer } = await import('vite');
    const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
    try {
        const React = require('react');
        const { renderToStaticMarkup } = require('react-dom/server');
        const { DataTable } = await server.ssrLoadModule('/src/components/DataTable/DataTable.jsx');
        const { CatalogoDetalle } = await server.ssrLoadModule('/src/components/CatalogoConectado/CatalogoDetalle.jsx');
        for (const [module, expected, hidden] of [
            ['facturacion', ['Total a cobrar', 'Cobrado', 'Pendiente', 'Vencimiento'], 'Liquidaciones'],
            ['facturas-proveedores', ['Total', 'Pagado', 'Saldo', 'Vencimiento'], 'Subtotal'],
            ['gastos', ['Fecha', 'Monto', 'Descripción'], 'Comprobante'],
            ['pagos-proveedores', ['Monto', 'Proveedor', 'Fecha de pago'], 'N° Cheque']
        ]) {
            const { columns } = await server.ssrLoadModule('/src/modules/' + module + '/' + module + '.columns.js');
            const html = renderToStaticMarkup(React.createElement(DataTable, {
                columns: [...columns, { key: 'actions', label: 'Acciones' }],
                data: [{ id: 1, valor_neto: 100, total_cobrado: 40, saldo: 60 }]
            }));
            for (const label of expected) assert.ok(html.includes('>' + label + '</th>'), module + ': ' + label);
            assert.ok(!html.includes('>' + hidden + '</th>'));
            if (module === 'gastos') assert.ok(!columns.some(column => column.key === 'id_tipo_gasto' || column.label === 'Tipo de gasto'));
            const detail = renderToStaticMarkup(React.createElement(CatalogoDetalle, {
                columns, registro: {}, fields: []
            }));
            assert.ok(detail.includes(hidden), 'Detalle conserva ' + hidden);
        }
        console.log('Columnas prioritarias visibles y datos secundarios conservados en detalle.');
    } finally { await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
