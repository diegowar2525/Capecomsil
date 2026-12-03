exec(open('refactor_costos.py',encoding='utf-8').read().split("schema=read")[0])
p='server/scripts/importar-enero.js';s=read(p)
start=s.index('    for(const e of d.gastos) {');end=s.index('    const empresasFactura=',start)
s=s[:start]+"    await require('./costos-operativos-enero').importarCostos({c,d,mapas,id,guardar,documento,cfgV});\n"+s[end:]
s=s.replace("    const gastos=await q('SELECT sum(monto)::text total FROM gasto');", """    const gastos=await q(`SELECT ((SELECT COALESCE(sum(monto),0) FROM importacion_costo_fuente)+
     (SELECT COALESCE(sum(monto),0) FROM importacion_costo_incidencia))::text total`);
    const incidencias=await q('SELECT * FROM importacion_costo_incidencia ORDER BY origen');""")
s=s.replace("assert.equal(Number(efectivo[0].total),6452.19);", "assert.equal(cent(efectivo[0].total),645219+Number((await q(\"SELECT COALESCE(sum(monto),0)*100 total FROM importacion_costo_fuente WHERE tabla='costo_resolucion'\"))[0].total));")
s=s.replace("SELECT sum(monto) total FROM gasto WHERE origen='COMBUSTIBLE'",'SELECT sum(monto) total FROM combustible_desembolso_historico')
s=s.replace("'viatico_chofer','importacion_origen'","'viatico_chofer','costo_resolucion','costo_resolucion_legado','combustible_desembolso_historico','pago_mantenimiento_directo','importacion_costo_fuente','importacion_costo_incidencia','importacion_origen'")
s=s.replace('return {base:destino,fuente:d.fuente,viajes,gastos,','return {arquitectura_costos:56,incidencias_costos:incidencias,promovible:incidencias.length===0,base:destino,fuente:d.fuente,viajes,gastos,')
s=s.replace("    for(const e of d.empresas_propuestas) {", "    await c.query(\"SET LOCAL capecomsil.carga_historica = 'on'\");\n    for(const e of d.empresas_propuestas) {")
s=s.replace("    for(const t of new Set(d.viajes.map(v=>v.terminal)))", "    await c.query(\"INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio,fecha_fin) SELECT id_gasolinera,'POR_TERMINAL','2026-01-01','2026-01-31' FROM gasolinera\");\n    for(const t of new Set(d.viajes.map(v=>v.terminal)))")
s=s.replace("            const existe=(await c.query(\"SELECT to_regclass('public.importacion_lote') tabla\")).rows[0].tabla;", "            if(!(await c.query(\"SELECT to_regclass('public.importacion_costo_fuente') tabla\")).rows[0].tabla) throw new Error('Ensayo con arquitectura antigua: crear un nuevo ensayo, no reutilizarlo');\n            const existe=(await c.query(\"SELECT to_regclass('public.importacion_lote') tabla\")).rows[0].tabla;")
write(p,s)
p='server/scripts/promover-enero.js';s=read(p).replace("assert.equal(esperado.base,origen);", "assert.equal(esperado.arquitectura_costos,56,'Requiere ensayo con costos especializados');\nassert.equal(esperado.promovible,true,'Resolver incidencias de costos antes de promover');\nassert.equal(esperado.incidencias_costos.length,0);\nassert.equal(esperado.base,origen);")
s=s.replace('(SELECT sum(monto) FROM gasto) gastos','(SELECT sum(monto) FROM importacion_costo_fuente) gastos')
s=s.replace("        assert.equal(resumen.viajes,318);", "        assert.equal(Number((await c.query('SELECT count(*) n FROM importacion_costo_incidencia')).rows[0].n),0);\n        assert.equal(Number(resumen.pagos_proveedores),Number(esperado.pagos_proveedores[0].total));\n        assert.equal(resumen.viajes,318);")
s=s.replace(',pagos_proveedores:6452.19','');write(p,s)

# Admite desconocimiento explícito únicamente en pagos de documentos históricos.
sql='''
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT conname FROM pg_constraint WHERE conrelid='pago_proveedor'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%forma_pago%' LOOP
  EXECUTE format('ALTER TABLE pago_proveedor DROP CONSTRAINT %I',r.conname);
 END LOOP;
END $$;
ALTER TABLE pago_proveedor ADD CONSTRAINT pago_proveedor_forma CHECK(forma_pago IN ('EFECTIVO','TRANSFERENCIA','CHEQUE','NO_DOCUMENTADA'));
CREATE FUNCTION validar_pago_forma_historica() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.forma_pago='NO_DOCUMENTADA' AND NOT EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'La forma no documentada solo se admite en pagos históricos' USING ERRCODE='23514';
 END IF;
 IF NEW.forma_pago='CHEQUE' AND NULLIF(btrim(NEW.numero_cheque),'') IS NULL THEN
  RAISE EXCEPTION 'Indique el número de cheque' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_forma_historica BEFORE INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION validar_pago_forma_historica();
'''
for p in ['database/schema.sql','database/migrations/056_costos_independientes.sql']:write(p,read(p)+sql)
change('server/scripts/costos-operativos-enero.js',"forma_pago:'EFECTIVO'","forma_pago:'NO_DOCUMENTADA'")
change('server/test/esquema-planes-abastecimientos.test.js',"rows[0].n,0)","rows[0].n,1)")
