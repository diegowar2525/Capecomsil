from pathlib import Path
root=Path(__file__).parent
def read(p): return (root/p).read_text(encoding='utf-8-sig')
def write(p,s): (root/p).write_text(s,encoding='utf-8')
def change(p,a,b):
 s=read(p)
 if a not in s: raise Exception(f'No encontrado {p}: {a[:80]}')
 write(p,s.replace(a,b))
schema=read('database/schema.sql')
write('database/schema.sql',schema+'\n-- Migración 056: costos independientes de gasto.\n'+read('database/migrations/056_costos_independientes.sql'))
p='server/src/services/costos_operativos.service.js';s=read(p)
start=s.index('const facturaYPago =');end=s.index('const resolver =')
shared="const { createFacturaEnTransaccion } = require('./facturas_proveedor.service');\nconst pagoModel = require('../models/pago_proveedor.model');\nconst pagoValidator = require('../utils/validators/pago_proveedor.validators');\nconst { createHttpError } = require('../utils/errors/http.error');\n"+s[start:end]+"module.exports = { facturaYPago };\n"
write('server/src/services/documento_operativo.service.js',shared)
s=s[:start]+s[end:]
for line in ["const { createFacturaEnTransaccion } = require('./facturas_proveedor.service');\n","const pagoModel = require('../models/pago_proveedor.model');\n","const pagoValidator = require('../utils/validators/pago_proveedor.validators');\n","const gastoModel = require('../models/gasto.model');\n"]: s=s.replace(line,'')
s="const { facturaYPago } = require('./documento_operativo.service');\n"+s
start=s.index('      let gasto;');end=s.index('\n    }\n    await client.query',start)
s=s[:start]+'''      await client.query(`INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,id_factura_proveedor,
   estimado,importe_real,motivo,id_usuario) VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [c.id_viaje, c.id_viatico_chofer, factura?.id_factura_proveedor, c.estimado, c.importe, motivo, usuario]);'''+s[end:]
s=s.replace('r.fecha_creacion,r.importe_real,r.motivo,r.estado,','r.fecha_creacion,r.importe_real,r.motivo,r.estado,r.fecha_anulacion,r.motivo_anulacion,r.historico,')
write(p,s)

p='server/src/services/abastecimientos_combustible.service.js';s=read(p).replace("require('./costos_operativos.service')","require('./documento_operativo.service')").replace('const gastoModel = require("../models/gasto.model");\n','').replace('require("./gastos.service")','require("./referencias_operativas.service")')
start=s.index('        const gasto =');end=s.index("        await client.query('INSERT INTO abastecimiento_factura",start)
s=s[:start]+'''        const nuevo = await abastecimientoCombustibleModel.create(client, datosValidados);
'''+s[end:]
s=s.replace('gastoModel.anular(client, carga.id_gasto, motivo)','abastecimientoCombustibleModel.anular(client, id, motivo)')
write(p,s)
p='server/src/models/abastecimiento_combustible.model.js';s=read(p)
s=s.replace('            JOIN gasto g ON g.id_gasto = a.id_gasto\n','').replace('                    JOIN gasto g USING (id_gasto)\n','').replace('g.','a.')
s=s.replace('const create = async (client, data, idGasto)', 'const create = async (client, data)')
s=s.replace('                id_gasto,','                monto, id_proveedor, numero_comprobante,').replace('($1, $2, $3, $4, $5, $6, $7)','($1, $2, $8, $9, $3, $4, $5, $6, $7)')
s=s.replace('            idGasto,','            data.monto,').replace('            data.observacion\n','            data.observacion, data.id_proveedor, data.numero_comprobante\n')
s=s.replace('module.exports = {','''const anular = async (client,id,motivo) => (await client.query(`UPDATE abastecimiento_combustible
 SET estado='ANULADO',fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_abastecimiento_combustible=$1 AND estado='REGISTRADO' RETURNING *`,[id,motivo])).rows[0];

module.exports = { anular,''')
write(p,s)
p='server/src/services/control_combustible.service.js';s=read(p).replace('JOIN gasto g USING(id_gasto)','').replace("g.estado='REGISTRADO'","a.estado='REGISTRADO'");write(p,s)

write('server/src/services/referencias_operativas.service.js','''const { createHttpError } = require('../utils/errors/http.error');
const validarReferencias = async (client, data) => {
 for (const [campo,tabla] of [['id_vehiculo','vehiculo'],['id_proveedor','proveedor']]) {
  if (data[campo] && !(await client.query(`SELECT 1 FROM ${tabla} WHERE ${campo}=$1 FOR SHARE`,[data[campo]])).rowCount)
   throw createHttpError(`No existe la referencia ${campo}`,400);
 }
};
module.exports={validarReferencias};
''')
p='server/src/services/gastos.service.js';s=read(p)
start=s.index('const validarReferencias =');end=s.index('const getGastos',start)
s=s[:start]+"const { validarReferencias } = require('./referencias_operativas.service');\n\n"+s[end:]
start=s.index('        if ((await client.query(`SELECT 1 FROM costo_resolucion');end=s.index('        await validarReferencias',start);s=s[:start]+s[end:]
start=s.index("        if ((await client.query('SELECT 1 FROM costo_resolucion");end=s.index('        if (!(await gastoModel.anular',start);s=s[:start]+s[end:]
s=s.replace('const mantenimientoModel = require("../models/mantenimiento.model");\n','');write(p,s)
write('server/src/models/gasto.model.js','''const pool=require('../config/database');
const select=`SELECT g.*,v.placa,p.nombre nombre_proveedor,'Gastos adicionales' nombre_tipo_gasto,
 to_char(g.fecha,'YYYY-MM-DD') fecha,to_char(g.fecha_anulacion,'YYYY-MM-DD"T"HH24:MI:SS') fecha_anulacion
 FROM gasto g LEFT JOIN vehiculo v USING(id_vehiculo) LEFT JOIN proveedor p USING(id_proveedor)`;
const findAll=async(f,client=pool)=>(await client.query(select+`
 WHERE ($1::int IS NULL OR g.id_vehiculo=$1) AND ($2::int IS NULL OR g.id_proveedor=$2)
 AND ($3::date IS NULL OR g.fecha >= $3) AND ($4::date IS NULL OR g.fecha <= $4)
 AND ($5::text IS NULL OR g.estado=$5) ORDER BY g.fecha DESC,g.id_gasto DESC LIMIT $6 OFFSET $7`,
 [f.id_vehiculo,f.id_proveedor,f.fecha_desde,f.fecha_hasta,f.estado,f.limit,f.offset])).rows;
const findById=async(id,client=pool)=>(await client.query(select+' WHERE g.id_gasto=$1',[id])).rows[0]??null;
const create=async(client,d)=>(await client.query(`INSERT INTO gasto(id_vehiculo,id_proveedor,fecha,monto,descripcion,numero_comprobante,observacion)
 VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id_gasto`,[d.id_vehiculo,d.id_proveedor,d.fecha,d.monto,d.descripcion,d.numero_comprobante,d.observacion])).rows[0];
const anular=async(client,id,motivo)=>(await client.query(`UPDATE gasto SET estado='ANULADO',
 fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_gasto=$1 AND estado='REGISTRADO' RETURNING id_gasto`,[id,motivo])).rows[0];
module.exports={findAll,findById,create,anular};
''')
p='server/src/utils/validators/gasto.validators.js';s=read(p)
start=s.index('    const origen =');end=s.index('    return {',start)
s=s[:start]+'''    for (const campo of ['origen','id_viaje','id_viatico_chofer','id_mantenimiento','id_pago_proveedor']) {
        if (data[campo] !== undefined) throw createHttpError('Los gastos adicionales no admiten '+campo,400);
    }
    const descripcion = validateOptionalText(data.descripcion, 'descripcion');
    if (!descripcion) throw createHttpError('Describa el gasto adicional',400);
    const monto = validateDecimal(data.monto,'monto',12,2);
    if (Number(monto)<=0) throw createHttpError('El monto debe ser mayor que cero',400);
'''+s[end:]
s=s.replace('        id_viaje,\n','').replace('        id_viatico_chofer,\n','').replace('        origen,\n','')
start=s.index('    if (query.origen !==');end=s.index('    const fecha_desde',start)
s=s[:start]+'''    for (const campo of ['origen','id_viaje','id_viatico_chofer','id_mantenimiento','id_pago_proveedor','adicionales']) {
        if (query[campo] !== undefined) throw createHttpError('Filtro no admitido: '+campo,400);
    }
'''+s[end:]
for l in ["        adicionales: query.adicionales === 'true',\n","        id_viaje: optionalId(query.id_viaje),\n","        id_viatico_chofer: optionalId(query.id_viatico_chofer),\n","        origen: validateOptionalText(query.origen, \"origen\", 20)\n"]:s=s.replace(l,'')
write(p,s)
change('server/src/utils/validators/abastecimiento_combustible.validators.js','El gasto se genera automáticamente','El abastecimiento no se vincula a gastos')

write('server/src/models/pago_mantenimiento.model.js','''const pool=require('../config/database');
const findByMantenimiento=async(id,client=pool)=>(await client.query(`SELECT *,fecha::text FROM mantenimiento_pago WHERE id_mantenimiento=$1 ORDER BY fecha DESC,clave`,[id])).rows;
const resumen=async(id,client=pool)=>(await client.query(`SELECT
 (COALESCE(f.importe_pagado_previo,0)+COALESCE(p.total,0))::text total_pagado,
 (m.monto-COALESCE(f.importe_pagado_previo,0)-COALESCE(p.total,0))::text saldo_pendiente
 FROM mantenimiento m LEFT JOIN factura_proveedor f USING(id_factura_proveedor)
 LEFT JOIN LATERAL(SELECT sum(monto) total FROM mantenimiento_pago WHERE id_mantenimiento=m.id_mantenimiento AND estado='REGISTRADO') p ON true
 WHERE m.id_mantenimiento=$1`,[id])).rows[0];
const create=async(client,d)=>(await client.query(`INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto,numero_comprobante,descripcion,observacion)
 VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[d.id_mantenimiento,d.fecha,d.monto,d.numero_comprobante,d.descripcion,d.observacion])).rows[0];
const anular=async(client,id,motivo)=>(await client.query(`UPDATE pago_mantenimiento_directo SET estado='ANULADO',
 fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_pago_mantenimiento=$1 AND estado='REGISTRADO' RETURNING *`,[id,motivo])).rows[0];
module.exports={findByMantenimiento,resumen,create,anular};
''')
for p in ['server/src/services/mantenimiento_facturacion.service.js','server/src/services/mantenimientos_edicion.service.js','server/src/services/anulaciones.service.js']:
 s=read(p).replace("require('../models/gasto.model')","require('../models/pago_mantenimiento.model')").replace('require("../models/gasto.model")','require("../models/pago_mantenimiento.model")').replace('gastoModel','pagoDirectoModel').replace('pago.id_gasto','pago.id_pago_mantenimiento').replace('gasto.id_gasto','gasto.id_pago_mantenimiento');write(p,s)
p='server/src/services/pagos_mantenimiento.service.js';s=read(p).replace('const gastoModel = require("../models/gasto.model");\n','').replace('gastoModel.create','pagoMantenimientoModel.create').replace('        const gasto = await gastoModel.findById(creado.id_gasto, client);','        const gasto = creado;');write(p,s)
change('server/src/models/viaje.model.js','SELECT EXISTS(SELECT 1 FROM gasto WHERE id_viaje=$1) AS existe','SELECT EXISTS(SELECT 1 FROM costo_resolucion WHERE id_viaje=$1) AS existe')
change('server/src/services/viajes_edicion.service.js','un viaje con gastos vinculados','un viaje con resoluciones vinculadas')

p='server/src/models/costos_operativos.model.js';s=read(p)
s='\n'.join(l for l in s.split('\n') if 'OR EXISTS(SELECT 1 FROM gasto' not in l)
start=s.index(' ELSE COALESCE(o.real_base,g.importe,');end=s.index(' COALESCE((SELECT json_agg',start)
s=s[:start]+''' ELSE o.real_base END importe_real,
 COALESCE(g.importe,0) desembolsado_directo,
'''+s[end:]
start=s.index(' SELECT sum(g.monto) importe FROM gasto_clasificado');end=s.index(' ) g ON true',start)
s=s[:start]+''' SELECT sum(p.monto) importe FROM mantenimiento_pago p
 WHERE p.estado='REGISTRADO' AND p.id_mantenimiento=o.id_mantenimiento
'''+s[end:]
s=s.replace("FROM gasto WHERE estado='REGISTRADO' AND origen='COMBUSTIBLE'","FROM combustible_adquisicion WHERE estado='REGISTRADO'")
write(p,s)

change('client/src/modules/gastos/services/gastos.api.js','{ adicionales: true }','{}')
change('client/src/modules/gastos/gastos.filters.js',", seleccion('origen','Origen')",'')
change('client/src/modules/gastos/gastos.actions.js','        available: row => !row.id_pago_proveedor && !row.pago_directo_automatico,\n','')
change('client/src/modules/mantenimiento/mantenimiento.actions.js','rowKey: "id_gasto"','rowKey: "clave"')
