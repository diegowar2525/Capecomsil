async function vencimientoCliente(c, fechaEmision) {
    const { rows } = await c.query(
        "SELECT ($1::date + interval '1 month')::date::text AS vencimiento",
        [fechaEmision]
    );
    return rows[0].vencimiento;
}

module.exports = { vencimientoCliente };
