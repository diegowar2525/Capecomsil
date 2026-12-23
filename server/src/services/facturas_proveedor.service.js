const { validateRangoListado } = require('../utils/validators/common.validators');
const { createRecepcionEnTransaccion } = require("./recepciones_compra.service");
const detalleFacturaProveedorModel = require("../models/detalle_factura_proveedor.model");
const proveedorModel = require("../models/proveedor.model");
const recepcionCompraModel = require("../models/recepcion_compra.model");
const productoModel = require("../models/producto.model");
const pool = require("../config/database");
const facturaProveedorModel = require("../models/factura_proveedor.model");
const { validateData } = require("../utils/validators/factura_proveedor.validators");
const { validateId, validateOptionalText, validateDecimal } = require("../utils/validators/common.validators");
const { validateMes } = require("../utils/validators/resumen.validators");
const { validateMotivo } = require("../utils/validators/anulacion.validators");
const { createHttpError } = require("../utils/errors/http.error");

const getFacturasProveedor = async (query) => {
    return await facturaProveedorModel.findAll(undefined, validateRangoListado(query));
};

const getFacturaProveedorById = async (id) => {
    const factura = await facturaProveedorModel.findById(validateId(id));
    if (!factura) {
        throw createHttpError("Factura de proveedor no encontrada", 404);
    }
    return factura;
};

const createFacturaEnTransaccion = async (client, data) => {
    const datosValidados = validateData(data);
    const proveedor = await proveedorModel.findByIdForShare(
        client,
        datosValidados.id_proveedor
    );
    if (!proveedor) {
        throw createHttpError("El proveedor indicado no existe", 400);
    }
    if (data.periodo_consumo != null && data.id_categoria_compra == null) throw createHttpError('Selecciona Consumo mensual.',400);
    if (data.id_categoria_compra != null || data.categoria_mantenimiento === true) {
        const mantenimiento = data.categoria_mantenimiento === true;
        const {rows:[categoria]} = await client.query(
            'SELECT * FROM categoria_compra WHERE estado AND ' +
            (mantenimiento ? "codigo='MANTENIMIENTO'" : "id_categoria_compra=$1") + " FOR SHARE",
            mantenimiento ? [] : [validateId(data.id_categoria_compra)]);
        if (!categoria) throw createHttpError('Selecciona una categoría activa.',400);
        datosValidados.id_categoria_compra = categoria.id_categoria_compra;
        datosValidados.descripcion_compra = validateOptionalText(data.descripcion_compra,'descripción',1000);
        if (!datosValidados.descripcion_compra) throw createHttpError('Indica la descripción de la factura.',400);
        if (categoria.codigo === 'CONSUMO_MENSUAL') {
            if (proveedor.nombre.trim().toUpperCase() !== 'MECHITA') throw createHttpError('El consumo mensual corresponde a Mechita.',400);
            if (datosValidados.detalles.some(d => d.id_producto != null) || datosValidados.recepcion_inicial)
                throw createHttpError('La liquidación mensual no genera entradas de inventario.',400);
            datosValidados.periodo_consumo = validateMes({mes:data.periodo_consumo}).fecha_desde;
        } else if (data.periodo_consumo != null) throw createHttpError('El mes de consumo requiere la categoría Consumo mensual.',400);
        if (categoria.codigo === 'SUELDOS') {
            datosValidados.periodo_sueldos = validateMes({mes:data.periodo_sueldos}).fecha_desde;
        }
    }
    // Bloqueo en orden estable para evitar interbloqueos entre compras.
    const productos = [
        ...new Set(
            datosValidados.detalles
                .filter((d) => {
                    return d.id_producto !== null;
                })
                .map((d) => {
                    return d.id_producto;
                })
        )
    ].sort((a, b) => {
        return a - b;
    });
    for (const id of productos) {
        if (!(await productoModel.findByIdForUpdate(client, id))) {
            throw createHttpError("El producto indicado no existe", 400);
        }
    }
    const factura = await facturaProveedorModel.create(client, datosValidados);
    if (datosValidados.periodo_consumo) {
        try {
            await client.query('INSERT INTO consumo_mechita(id_factura_proveedor,periodo) VALUES ($1,$2)',
                [factura.id_factura_proveedor,datosValidados.periodo_consumo]);
        } catch (error) {
            if (error.constraint === 'consumo_mechita_mes_activo') throw createHttpError('Este mes ya tiene una factura de consumo vigente.',409);
            throw error;
        }
    }
    if (datosValidados.periodo_sueldos && proveedor.nombre?.trim().toUpperCase() === 'MECHITA') {
        await client.query(`INSERT INTO prestamo_mechita(id_factura_proveedor,tipo_prestamo_mechita,mes_sueldos,respaldo_prestamo)
            VALUES ($1,'SUELDOS',$2,$3)`,[factura.id_factura_proveedor,datosValidados.periodo_sueldos,datosValidados.descripcion_compra]);
    }
    const detalles = [];
    for (const detalle of datosValidados.detalles) {
        detalles.push(
            await detalleFacturaProveedorModel.create(
                client,
                factura.id_factura_proveedor,
                detalle
            )
        );
    }
    const resultado = await facturaProveedorModel.updateTotales(
        client,
        factura.id_factura_proveedor
    );
    let recepcion = null;
    if (datosValidados.recepcion_inicial) {
        recepcion = await createRecepcionEnTransaccion(client, {
            id_factura_proveedor: factura.id_factura_proveedor,
            fecha_recepcion: datosValidados.recepcion_inicial.fecha_recepcion,
            detalles: datosValidados.recepcion_inicial.detalles.map((recibido) => {
                return {
                    id_detalle_factura_proveedor:
                        detalles[recibido.numero_detalle - 1].id_detalle_factura_proveedor,
                    cantidad_recibida: recibido.cantidad_recibida
                };
            })
        });
    }
    const resumen = await facturaProveedorModel.findById(factura.id_factura_proveedor, client);

    return {
        ...resultado,
        categoria: resumen.categoria,
        periodo_consumo: resumen.periodo_consumo,
        total_pagado: resumen.total_pagado,
        saldo_pendiente: resumen.saldo_pendiente,
        estado_pago: resumen.estado_pago,
        vencida: resumen.vencida,
        detalles,
        recepcion_inicial: recepcion
    };
};

const createFacturaProveedor = async (data, prestamoMechita = false) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const resultado = prestamoMechita
            ? await createPrestamoMechitaEnTransaccion(client, data)
            : await createFacturaEnTransaccion(client, data);
        await client.query("COMMIT");
        return resultado;
    } catch (error) {
        await client.query("ROLLBACK");
        if (error.code === "22003") {
            throw createHttpError("Los importes calculados exceden el límite monetario permitido",400);
        }
        throw error;
    } finally {
        client.release();
    }
};

async function createPrestamoMechitaEnTransaccion(client, data) {
    const tipo = data?.tipo_prestamo_mechita;
    if (!['SUELDOS', 'OTROS'].includes(tipo)) throw createHttpError('Selecciona el destino del préstamo', 400);
    const motivo = validateOptionalText(data.motivo, 'motivo', 200);
    if (!motivo) throw createHttpError('Ingresa el motivo del préstamo', 400);
    const importe = validateDecimal(data.importe, 'importe', 10, 2);
    if (Number(importe) <= 0) throw createHttpError('El importe debe ser positivo', 400);
    const mes = tipo === 'SUELDOS' ? validateMes({ mes: data.mes_sueldos }).fecha_desde : null;
    const { rows } = await client.query("SELECT id_proveedor FROM proveedor WHERE upper(btrim(nombre))='MECHITA'");
    if (rows.length !== 1) throw createHttpError('Debe existir un único proveedor llamado Mechita', 409);

    const factura = await createFacturaEnTransaccion(client, {
        id_proveedor: rows[0].id_proveedor,
        numero_factura: data.numero_factura,
        fecha_emision: data.fecha_emision,
        fecha_vencimiento: data.fecha_vencimiento,
        detalles: [{
            tipo_concepto: 'SERVICIO', descripcion: motivo, cantidad: 1,
            precio_unitario: importe, descuento: 0, porcentaje_impuesto: 0
        }]
    });
    const { rows: [clasificacion] } = await client.query(`
        INSERT INTO prestamo_mechita (id_factura_proveedor,tipo_prestamo_mechita,mes_sueldos,respaldo_prestamo)
        VALUES ($1,$2,$3,$4) RETURNING tipo_prestamo_mechita, mes_sueldos, respaldo_prestamo
    `, [factura.id_factura_proveedor, tipo, mes, motivo]);
    return { ...factura, ...clasificacion };
}
const getRecepciones = async (id) => {
    const factura = await getFacturaProveedorById(id);
    return await recepcionCompraModel.findByFactura(factura.id_factura_proveedor);
};

const getPendientesRecepcion = async (id) => {
    const factura = await getFacturaProveedorById(id);
    return await detalleFacturaProveedorModel.findPendientesByFactura(factura.id_factura_proveedor);
};

const anularFacturaProveedor = async (id, data) => {
    id = validateId(id);
    const motivo = validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        // Pagos y recepciones también bloquean esta fila antes de registrarse.
        const factura = await facturaProveedorModel.findByIdForUpdate(client, id);
        if (!factura) {
            throw createHttpError("Factura de proveedor no encontrada", 404);
        }
        if (factura.estado === "ANULADA") {
            throw createHttpError("La factura ya está anulada", 409);
        }
        if (Number(factura.importe_pagado_previo)>0) throw createHttpError("La factura tiene pagos previos reconocidos", 409);
        if (Number(factura.importe_ajuste_cierre) > 0) throw createHttpError("La factura está liquidada por ajuste", 409);
        const dependencias = await facturaProveedorModel.getDependenciasVigentes(client, id);
        if (dependencias.tiene_pagos || dependencias.tiene_recepciones) {
            const pendientes = [];
            if (dependencias.tiene_pagos) {
                pendientes.push("pagos");
            }
            if (dependencias.tiene_recepciones) {
                pendientes.push("recepciones");
            }
            throw createHttpError(
                `Debes anular primero los siguientes registros vigentes de la factura: ${pendientes.join(" y ")}`,
                409
            );
        }
        await facturaProveedorModel.anular(client, id, motivo);
        const resultado = await facturaProveedorModel.findById(id, client);
        await client.query("COMMIT");
        return resultado;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

module.exports = { createFacturaEnTransaccion,
    anularFacturaProveedor,
    getRecepciones,
    getPendientesRecepcion,
    getFacturasProveedor,
    getFacturaProveedorById,
    createFacturaProveedor
};
