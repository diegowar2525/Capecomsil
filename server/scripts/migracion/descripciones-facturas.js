const pool = require('../../src/config/database');
const fs = require('node:fs');

async function recuperar(fuentes, aplicar) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        // Algunos documentos representan varios comprobantes, incluso de filas no contiguas.
        const agrupadas = await client.query(`
            INSERT INTO descripcion_factura_historica(id_factura_proveedor,texto)
            SELECT f.id_factura_proveedor,string_agg(DISTINCT l.numero_comprobante || ' · ' || l.descripcion, E'\\n')
            FROM factura_proveedor f JOIN costo_resolucion r USING(id_factura_proveedor)
            JOIN costo_resolucion_legado l USING(id_resolucion)
            WHERE f.historico AND f.numero_factura LIKE 'HIST-ENE-MECHITA-%' AND f.descripcion_compra IS NULL
            GROUP BY f.id_factura_proveedor
            HAVING sum(l.monto)=f.total AND bool_and(l.descripcion IS NOT NULL AND l.numero_comprobante IS NOT NULL)
                AND count(DISTINCT l.numero_comprobante)>1
            ON CONFLICT DO NOTHING`);
        // Actualizar únicamente el texto importado previamente de CHEQUES. Preservar ediciones posteriores.
        const cambios = await client.query(`
            WITH excel AS (
                SELECT *,count(*) OVER(PARTITION BY archivo,hoja,fila) coincidencias
                FROM jsonb_to_recordset($1::jsonb) AS x(archivo text,hoja text,fila int,texto text,importe numeric,
                    referencia text,original text,cheque text,registro text, "filaRegistro" int)
            )
            UPDATE descripcion_factura_historica h SET texto=x.texto
            FROM factura_proveedor f JOIN excel x
                ON (x.archivo,x.hoja,x.fila)=(f.archivo_origen,f.hoja_origen,f.fila_origen)
            WHERE h.id_factura_proveedor=f.id_factura_proveedor AND f.historico AND f.descripcion_compra IS NULL
                AND x.archivo='ENERO -2026-new.xlsm' AND x.hoja='CHEQUES' AND x.coincidencias=1
                AND h.texto=x.original AND h.texto<>x.texto AND x.importe=f.total
                AND regexp_replace(x.referencia,'[^0-9]','','g')=f.numero_factura
                AND EXISTS(SELECT FROM pago_proveedor p WHERE p.id_factura_proveedor=f.id_factura_proveedor
                    AND p.numero_cheque=x.cheque AND p.estado='REGISTRADO')
            RETURNING f.numero_factura, x.fila, x."filaRegistro", x.cheque, x.original, x.registro, h.texto
        `,[JSON.stringify(fuentes)]);
        for (const fila of cambios.rows) console.log(fila.numero_factura, fila.cheque, fila.texto);
        console.log('Descripciones conciliadas:', cambios.rowCount);
        // La versión vigente desplazó el cheque 959. La fila antigua pertenece ahora al IESS.
        const sri = fuentes.filter(x=>x.hoja==='CHEQUES' && x.proveedor==='SRI' && x.cheque==='959');
        if (sri.length===1) {
            const recuperada = await client.query(`
                INSERT INTO descripcion_factura_historica(id_factura_proveedor,texto)
                SELECT f.id_factura_proveedor,$1 FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
                WHERE f.historico AND f.numero_factura='PROV-SRI-959' AND pr.nombre='SRI'
                    AND f.archivo_origen=$2 AND f.hoja_origen='CHEQUES' AND f.total=$3 AND f.descripcion_compra IS NULL
                    AND EXISTS(SELECT FROM pago_proveedor p WHERE p.id_factura_proveedor=f.id_factura_proveedor
                        AND p.estado='REGISTRADO' AND p.numero_cheque='959' AND p.monto=f.total)
                ON CONFLICT DO NOTHING`,[sri[0].texto,sri[0].archivo,sri[0].importe]);
            console.log('Recuperadas SRI:',recuperada.rowCount);
        }
        const {rows} = await client.query(`
            WITH excel AS (
                SELECT *,count(*) OVER(PARTITION BY archivo,hoja,fila) coincidencias
                FROM jsonb_to_recordset($1::jsonb) AS x(archivo text,hoja text,fila int,texto text,importe numeric,referencia text)
            )
            SELECT f.id_factura_proveedor,f.numero_factura,f.fila_origen,f.hoja_origen,x.texto,
                x.referencia,x.importe,f.total
            FROM factura_proveedor f LEFT JOIN excel x ON (x.archivo,x.hoja,x.fila)=(f.archivo_origen,f.hoja_origen,f.fila_origen)
                AND x.coincidencias=1 AND btrim(x.texto)<>''
            WHERE f.historico AND f.descripcion_compra IS NULL
                AND NOT EXISTS(SELECT FROM descripcion_factura_historica h WHERE h.id_factura_proveedor=f.id_factura_proveedor) FOR UPDATE OF f`,[JSON.stringify(fuentes)]);
        let recuperadas = 0;
        for (const f of rows) {
            const numero = f.numero_factura;
            const ref = (f.referencia || '').replace(/\D/g,'');
            const flete = numero==='10318' && f.hoja_origen==='GASTO MECHITA' && f.texto?.includes('#10318,');
            const sintetica = flete || /^(HIST-ENE-MECHITA-|HIST-FLETE-|HIST-IESS-|HIST-ARCH-|HIST-JUL26-)/.test(numero);
            if (!f.texto || Math.round(Number(f.importe)*100)!==Math.round(Number(f.total)*100)
                || (!sintetica && (!ref || Number(ref)!==Number(numero)))) {
                console.log('Revisar',numero,f.hoja_origen,f.fila_origen,f.referencia,f.importe,f.total);
                continue;
            }
            await client.query('INSERT INTO descripcion_factura_historica(texto,id_factura_proveedor) VALUES($1,$2)',
                [f.texto,f.id_factura_proveedor]);
            recuperadas++;
        }
        await client.query(aplicar?'COMMIT':'ROLLBACK');
        console.log(aplicar?'Actualizadas':'Simulación',recuperadas + agrupadas.rowCount,'de',rows.length + agrupadas.rowCount);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {client.release();}
}
recuperar(JSON.parse(fs.readFileSync(0,'utf8')),process.argv.includes('--aplicar'))
    .catch(error=>{console.error(error.message); process.exitCode=1;}).finally(()=>pool.end());
