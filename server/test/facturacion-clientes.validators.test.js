const { test } = require("node:test");
const assert = require("node:assert/strict");
const factura = require("../src/utils/validators/factura_cliente.validators");
const cobro = require("../src/utils/validators/cobro_cliente.validators");
test("Facturación externa: fechas, importes inmutables y filtros estrictos", () => {
    const data = { id_empresa: 1, id_liquidaciones: [1], numero_factura: " 001-001-00001 ", fecha_emision: "2026-10-01" };
    assert.equal(factura.validateData(data).numero_factura, "001-001-00001");
    assert.equal(factura.validateData({ ...data, fecha_emision: "2028-01-31" }).fecha_vencimiento, "2028-02-29");
    assert.equal(factura.validateData({ ...data, fecha_vencimiento: null }).fecha_vencimiento, null);
    for (const changes of [{ numero_factura: " " }, { fecha_vencimiento: false }, { fecha_vencimiento: "2026-09-30" }, { fecha_emision: "2026-02-30" }, { subtotal: "1" }, { estado: "ANULADA" }, { id_usuario_creacion: 1 }]) {
        assert.throws(() => factura.validateData({ ...data, ...changes }), { status: 400 });
    }
    for (const query of [{ offset: [] }, { offset: "-1" }, { estado: [] }, { limit: "201" }, { estado_cobro: "OTRO" }, { desconocido: 1 }]) assert.throws(() => factura.validateFiltros(query), { status: 400 });
    assert.equal(factura.validateAnulacion({ motivo: " Corrección " }).motivo, "Corrección");
    assert.throws(() => factura.validateAnulacion({ motivo: " " }), { status: 400 });
});
test("Cobros: monto positivo preciso y comprobante para transferencia o cheque", () => {
    const data = { id_factura: 1, fecha_pago: "2026-10-01", monto: "0.01", forma_pago: "EFECTIVO" };
    assert.equal(cobro.validateData(data).monto, "0.01");
    for (const changes of [{ monto: "0" }, { monto: "-1" }, { monto: "1.001" }, { forma_pago: "OTRO-MEDIO" }, { forma_pago: "TRANSFERENCIA" }, { forma_pago: "CHEQUE" }, { saldo: "1" }]) {
        assert.throws(() => cobro.validateData({ ...data, ...changes }), { status: 400 });
    }
    assert.equal(cobro.validateData({ ...data, forma_pago: "CHEQUE", numero_comprobante: "123" }).numero_comprobante, "123");
});

test("Factura agrupada: exige empresa, selección no vacía y sin duplicados", () => {
    const data = { id_empresa: 1, id_liquidaciones: [1,2], numero_factura: "F-1", fecha_emision: "2026-01-01" };
    assert.deepEqual(factura.validateData(data).id_liquidaciones,[1,2]);
    for (const changes of [{id_empresa:null},{id_liquidaciones:[]},{id_liquidaciones:[1,"1"]},{id_liquidaciones:[true]},{id_liquidaciones:null},{id_liquidacion:1}]) {
        assert.throws(() => factura.validateData({...data,...changes}), {status:400});
    }
});
