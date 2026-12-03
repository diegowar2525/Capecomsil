const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateData } = require('../src/utils/validators/tarifa.validators');
const data = { id_gasolinera: 1, id_terminal: 1, valor_por_galon: '0.0350', fecha_inicio: '2026-01-01' };

test('validación de fechas reales, precisión monetaria y tipos', () => {
    assert.equal(Object.hasOwn(validateData(data), "fecha_fin"), false);
    assert.equal(Object.hasOwn(validateData({ ...data, fecha_inicio: "2026-02-29", fecha_fin: "2025-12-31" }), "fecha_inicio"), false);
    for (const patch of [
        { valor_por_galon: '0.03501' }, { valor_por_galon: -1 },
        { valor_por_galon: null }, { id_terminal: true },
        { estado: 'ACTIVO' }, { estado: 'false' }, { estado: null }, { estado: 0 }
    ]) assert.throws(() => validateData({ ...data, ...patch }), { status: 400 });
    assert.equal(validateData(data).estado, true);
    assert.equal(validateData({ ...data, estado: true }).estado, true);
    assert.equal(validateData({ ...data, fecha_inicio: '2024-02-29', estado: false }).estado, false);
});

test('PostgreSQL: períodos e historial (esquema aislado y rollback)', async () => {
    const pool = require('../src/config/database');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('CREATE SCHEMA tarifa_test_' + process.pid);
        await client.query('SET LOCAL search_path TO tarifa_test_' + process.pid + ', public');
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8'));
        const rejected = async (sql, code) => {
            await client.query('SAVEPOINT invalid_case');
            await assert.rejects(client.query(sql), { code });
            await client.query('ROLLBACK TO SAVEPOINT invalid_case');
        };
        await client.query("INSERT INTO gasolinera(nombre) VALUES ('Prueba'), ('Otra'); UPDATE modalidad_tarifa_gasolinera SET fecha_inicio='1900-01-01'; INSERT INTO terminal(nombre) VALUES ('Prueba')");
        await client.query(`INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin,estado)
            VALUES (1,1,0.035,'2026-01-01','2026-08-31',false)`);
        await rejected(`INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio)
            VALUES (1,1,0.04,'2026-08-31')`, '23P01');
        await client.query(`INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio)
            VALUES (1,1,0.04,'2026-09-01'), (2,1,0.05,'2026-01-01')`);
        await rejected("UPDATE tarifa SET fecha_fin='2026-09-01' WHERE id_tarifa=1", '23P01');
        await client.query("INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('TEST',100); INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('Prueba','TEST','DIARIO_FIJO')");
        await client.query("INSERT INTO producto_transportado(nombre,unidad_medida) VALUES ('Diesel','galón')");
        await client.query("INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio) VALUES (1,1,'2026-05-15')");
        await client.query("INSERT INTO detalle_viaje(id_viaje,id_tarifa,id_producto_transportado,galones,tarifa_aplicada,valor_transporte) VALUES (1,1,1,100,0.035,3.50)");
        for (const change of ["valor_por_galon=0.04", 'id_gasolinera=2', "fecha_fin='2026-05-14'", "fecha_inicio='2026-05-16'"]) {
            await rejected('UPDATE tarifa SET ' + change + ' WHERE id_tarifa=1', '23514');
        }
        await rejected('DELETE FROM tarifa WHERE id_tarifa=1', '23503');
        await rejected("UPDATE viaje SET fecha_inicio='2026-09-01' WHERE id_viaje=1", '23514');
        await client.query("INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio) VALUES (1,1,'2026-09-01')");
        await rejected("INSERT INTO detalle_viaje(id_viaje,id_tarifa,id_producto_transportado,galones,tarifa_aplicada,valor_transporte) VALUES (2,1,1,100,0.035,3.50)", '23514');
        await rejected("UPDATE detalle_viaje SET id_viaje=2 WHERE id_viaje=1", '23514');
        // Un mismo viaje puede entregar a otra gasolinera y liquidarse por detalle.
        await client.query("INSERT INTO liquidacion(id_gasolinera,periodo_inicio,periodo_fin) VALUES (2,'2026-05-01','2026-05-31')");
        const entrega = (await client.query("INSERT INTO detalle_viaje(id_viaje,id_tarifa,id_producto_transportado,galones,tarifa_aplicada,valor_transporte) SELECT 1,id_tarifa,1,20,0.05,1 FROM tarifa WHERE id_gasolinera=2 RETURNING id_detalle_viaje")).rows[0].id_detalle_viaje;
        await client.query("INSERT INTO detalle_liquidacion(id_liquidacion,id_detalle_viaje) VALUES (1,$1)",[entrega]);
        await rejected("UPDATE tarifa SET valor_por_galon=0.06 WHERE id_gasolinera=2", '23514');
        await client.query("DELETE FROM detalle_liquidacion WHERE id_liquidacion=1");
        await client.query("DELETE FROM detalle_viaje WHERE id_detalle_viaje=$1",[entrega]);
        await client.query("UPDATE tarifa SET fecha_fin='2026-05-15', estado=true WHERE id_tarifa=1");
        await client.query('DELETE FROM tarifa WHERE id_gasolinera=2');
        await rejected(`INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon,fecha_inicio)
            VALUES (999,1,0.04,'2027-01-01')`, '23503');
        const model = require('../src/models/tarifa.model');
        const originalQuery = pool.query;
        pool.query = client.query.bind(client);
        try {
            const created = await model.create(validateData({ ...data, id_gasolinera: 2 }));
            assert.equal(created.fecha_inicio, (await client.query("SELECT timezone('America/Guayaquil',clock_timestamp())::date::text AS fecha")).rows[0].fecha);
            assert.equal(created.valor_por_galon, '0.0350');
            assert.equal((await model.findById(created.id_tarifa)).estado, true);
            assert.ok((await model.findAll()).length >= 2);
            const updated = await model.update(created.id_tarifa, validateData({ ...data, id_gasolinera: 2, estado: false }));
            assert.equal(updated.estado, true);
            assert.ok(updated.vigente_hasta);
            await assert.rejects(model.remove(created.id_tarifa), { status: 409 });
        } finally {
            pool.query = originalQuery;
        }
    } finally {
        await client.query('ROLLBACK');
        client.release();
        await pool.end();
    }
});
