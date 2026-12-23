import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {valoresIniciales, prepararCampos} from '../src/domain/catalogo.js';

test('Factura simple, varios productos, taller y devolución inmediata', async () => {
    const vite = await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
    try {
        const base = '/src/modules/facturas-proveedores/';
        const {FacturaForm,camposCompra,prepararCompra} = await vite.ssrLoadModule(base+'FacturaForm.jsx');
        const {AuthContext} = await vite.ssrLoadModule('/src/modules/auth/context/auth.context.js');
        const {FacturaMantenimientoForm} = await vite.ssrLoadModule('/src/modules/mantenimiento/components/FacturaMantenimientoForm.jsx');
        const {fields} = await vite.ssrLoadModule('/src/modules/mantenimiento/mantenimiento.fields.js');
        const values = valoresIniciales(camposCompra,{id_proveedor:'1',numero_factura:'123',fecha_emision:'2026-01-01',
            id_categoria_compra:'1',descripcion_compra:'Compra',detalles:[{precio_unitario:'20',porcentaje_impuesto:'15'}]});
        const render = () => renderToStaticMarkup(createElement(AuthContext.Provider,{value:{permisos:[]}},
            createElement(FacturaForm,{catalogos:{},form:{values,change(){}}})));
        values.consumo = true;
        values.periodo_consumo = '2026-01';
        assert.match(render(),/Mes de consumo/);
        assert.doesNotMatch(render(),/Agregar producto/);
        assert.equal(prepararCompra(values).periodo_consumo,'2026-01');
        values.consumo = false;
        assert.equal(prepararCompra(values).periodo_consumo,undefined);
        const html = render();
        assert.match(html,/Subtotal sin IVA.*Agregar producto/);
        assert.doesNotMatch(html,/Quitar producto|form-item-card|Producto (opcional)/);
        assert.doesNotMatch(html,/Conceptos|Precio unitario|Cantidad|Agregar otro producto/);
        assert.equal(prepararCompra(values).detalles[0].tipo_concepto,'SERVICIO');
        values.detalles.push({id_producto:'4',cantidad:'2',precio_unitario:'5',porcentaje_impuesto:'0'});
        assert.match(render(),/Producto 1.*Quitar producto 1.*Agregar otro producto/);
        assert.equal(prepararCompra(values).detalles.length,2);
        values.detalles[0] = {};
        assert.deepEqual(prepararCompra(values).detalles.map(d=>d.id_producto),['4']);
        values.detalles.push({...values.detalles[1],id_producto:'5'});
        const productos = render();
        assert.equal(productos.match(/form-item-card/g)?.length, 2);
        assert.match(productos,/Producto 1.*Quitar producto 1.*Producto 2.*Quitar producto 2.*Agregar otro producto/);
        assert.deepEqual(prepararCompra(values).detalles.map(d=>d.id_producto),['4','5']);
        const taller = renderToStaticMarkup(createElement(FacturaMantenimientoForm,{
            field:fields.find(f=>f.name==='factura'),trabajo:'Vulcanización',catalogos:{}}));
        assert.match(taller,/Mano de obra/);
        assert.doesNotMatch(taller,/Conceptos|Cantidad|Tipo de concepto|Descripción/);
        const {camposPrestamo,camposSegunTipo} = await vite.ssrLoadModule(base+'PrestamosPage.jsx');
        const rol = tipo => camposSegunTipo({tipo}).find(c=>c.name==='persona').label;
        assert.equal(rol('RECIBIDO'),'Prestamista');
        assert.equal(rol('OTORGADO'),'Prestatario');
        assert.equal(rol(''),'Persona o entidad');
        const prestamo = {persona:'Ejemplo',tipo:'RECIBIDO',medio:'EFECTIVO',fecha:'2026-01-01',monto:'10',
            devuelto:true,devolucion:{fecha:'2026-01-02',medio:'CHEQUE',numero_cheque:'123'}};
        assert.equal(prepararCampos(camposPrestamo,prestamo).devolucion.numero_cheque,'123');
        assert.equal(prepararCampos(camposPrestamo,{...prestamo,devuelto:false}).devolucion,undefined);
    } finally { await vite.close(); }
});
