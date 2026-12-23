-- Control de lectura después de 091 y 092. El pendiente documental no es otra deuda.
BEGIN READ ONLY;
SELECT to_char(fecha_operativa,'YYYY-MM') mes,
       count(DISTINCT id_recibo_mechita) recibos,
       count(*) FILTER (WHERE numero IS NULL) sin_numero,
       coalesce(sum(monto) FILTER (WHERE numero IS NULL),0) importe_sin_numero,
       sum(monto) consumo
FROM estado_recibo_mechita GROUP BY 1 ORDER BY 1;

SELECT clave,fecha_operativa,concepto,monto FROM estado_recibo_mechita
WHERE numero IS NULL OR importe_modificado ORDER BY fecha_operativa,clave;

SELECT a.numero_comprobante, a.monto, a.estado carga, f.estado documento_previo,
       r.fecha,r.numero
FROM reclasificacion_abastecimiento_mechita x JOIN factura_proveedor f USING(id_factura_proveedor)
JOIN abastecimiento_combustible a ON a.id_abastecimiento_combustible=x.id_abastecimiento_combustible
JOIN recibo_mechita r ON r.id_recibo_mechita=x.id_recibo_mechita;

-- Estas consultas deben devolver cero filas.
SELECT clave FROM estado_recibo_mechita GROUP BY clave HAVING count(*)>1;
SELECT fecha_operativa,concepto,origen FROM detalle_recibo_mechita
WHERE monto<=0 OR importe_modificado;
SELECT id_abastecimiento_combustible FROM abastecimiento_combustible
JOIN abastecimiento_factura USING(id_abastecimiento_combustible)
WHERE id_recibo_mechita IS NOT NULL;
SELECT id_mantenimiento FROM mantenimiento m WHERE m.id_recibo_mechita IS NOT NULL
AND EXISTS (SELECT FROM mantenimiento_pago p WHERE p.id_mantenimiento=m.id_mantenimiento AND p.estado='REGISTRADO');
COMMIT;
