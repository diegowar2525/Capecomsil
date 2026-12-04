const assert = require('node:assert/strict');
const liquidaciones = require('../../../../src/models/liquidacion.model');
const detalles = require('../../../../src/models/detalle_liquidacion.model');

// Se ejecuta dentro de la transacción del importador, con el lote ya validado.
// Reconstruye borradores; no inventa facturas ni fechas de confirmación.
async function completarLiquidaciones(client, datos) {
    const grupos = new Map();
    for (const viaje of datos.viajes.filter(v => v.estado === 'REGISTRADO')) {
        if (!grupos.has(viaje.gasolinera)) grupos.set(viaje.gasolinera, []);
        grupos.get(viaje.gasolinera).push(viaje);
    }
    assert.equal(grupos.size, 12);
    let creadas = 0;
    const resumen = [];
    for (const [gasolinera, viajes] of grupos) {
        const origen = async clave => {
            const r = await client.query('SELECT id_destino FROM importacion_origen WHERE clave=$1', [clave]);
            assert.equal(r.rowCount, 1, `Falta correspondencia: ${clave}`);
            return r.rows[0].id_destino;
        };
        const estacion = await origen(`gasolinera:${gasolinera}`);
        const ids = [];
        for (const viaje of viajes) ids.push(await origen(`detalle_viaje:${viaje.fila}`));
        const clave = gasolinera === 'CADME CORP' ? 'liquidacion:FACTURACION:12' : `liquidacion:ENERO-2026:${gasolinera}`;
        const previa = await client.query('SELECT id_destino FROM importacion_origen WHERE clave=$1', [clave]);
        let id = previa.rows[0]?.id_destino;
        if (!id) {
            assert.notEqual(gasolinera, 'CADME CORP', 'Falta la liquidación facturada de Cadme');
            const ocupadas = await client.query(`SELECT dl.id_detalle_viaje FROM detalle_liquidacion dl
                JOIN liquidacion l USING(id_liquidacion)
                WHERE dl.id_detalle_viaje=ANY($1::int[]) AND l.estado<>'ANULADA'`, [ids]);
            assert.equal(ocupadas.rowCount, 0, `Entregas ya reservadas: ${gasolinera}`);
            const nueva = await liquidaciones.create(client, {
                id_gasolinera: estacion, periodo_inicio: '2026-01-01', periodo_fin: '2026-01-31', recargos: [],
                observacion: `Reconstrucción de enero desde TRANS del libro ${datos.fuente.archivo}. Borrador para revisión; el Excel no acredita estado ni fecha de aprobación. No crea factura ni cobro.`
            });
            id = nueva.id_liquidacion;
            await client.query('INSERT INTO importacion_origen VALUES($1,$2,$3)', [clave, 'liquidacion', id]);
            for (let i = 0; i < ids.length; i++) {
                const detalle = await detalles.create(client, id, ids[i]);
                await client.query('INSERT INTO importacion_origen VALUES($1,$2,$3)',
                    [`detalle_liquidacion:TRANS:${viajes[i].fila}`, 'detalle_liquidacion', detalle.id_detalle_liquidacion]);
            }
            await liquidaciones.recalcularTotales(client, id);
            creadas++;
        }
        const liq = await liquidaciones.findById(id, client);
        assert.ok(liq, `Liquidación ausente: ${clave}`);
        assert.equal(liq.id_gasolinera, estacion);
        assert.equal(liq.periodo_inicio, '2026-01-01');
        assert.equal(liq.periodo_fin, '2026-01-31');
        assert.equal(liq.estado, gasolinera === 'CADME CORP' ? 'CONFIRMADA' : 'BORRADOR');
        const filas = await detalles.findByLiquidacion(id, client);
        assert.deepEqual(filas.map(x => x.id_detalle_viaje).sort((a,b) => a-b), ids.sort((a,b) => a-b));
        assert.equal(Number(liq.total_galones), viajes.reduce((n,v) => n + Number(v.galones), 0));
        assert.equal(Math.round(Number(liq.valor_transporte)*100), viajes.reduce((n,v) => n + Math.round(Number(v.transporte)*100), 0));
        resumen.push({gasolinera, id_liquidacion: id, estado: liq.estado, entregas: ids.length,
            galones: liq.total_galones, transporte: liq.valor_transporte, retencion: liq.retencion, total: liq.total_liquidacion});
    }
    const realizados = datos.viajes.filter(v => v.estado === 'REGISTRADO');
    assert.equal(resumen.reduce((n,l) => n + l.entregas, 0), realizados.length);
    assert.equal(resumen.reduce((n,l) => n + Number(l.galones), 0), realizados.reduce((n,v) => n + Number(v.galones), 0));
    assert.equal(resumen.reduce((n,l) => n + Math.round(Number(l.transporte)*100), 0), realizados.reduce((n,v) => n + Math.round(Number(v.transporte)*100), 0));
    return { creadas, resumen };
}

module.exports = { completarLiquidaciones };
