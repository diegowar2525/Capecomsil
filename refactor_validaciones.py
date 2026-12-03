exec(open('refactor_costos.py',encoding='utf-8').read().split("schema=read")[0])
p='server/test/informes.test.js';s=read(p)
start=s.index('        const gasto = async');end=s.index('        const carga = async',start)
s=s[:start]+'''        let numero=0;
        const resolver=async(clave,importe)=>req('/costos-operativos/resolver','POST',{
          resolucion:'FACTURA',costos:[{clave,importe}],id_proveedor:1,numero_factura:'INF-'+(++numero),fecha:'2026-10-02',pagado:false
        },201);
        await resolver('PEAJE:'+v1.id_viaje,'7');
        await isolated.query("INSERT INTO costo_resolucion(id_viaje,estimado,importe_real,historico,estado,motivo) VALUES($1,2,99,true,'ANULADA','Duplicado')",[v1.id_viaje]);
        const diario = (await isolated.query("SELECT id_viatico_chofer FROM viatico_chofer WHERE fecha='2026-10-02'")).rows[0].id_viatico_chofer;
        const doc=await resolver('VIATICO:'+diario,'14');
        for(const [fecha,monto] of [['2026-10-02','6'],['2026-11-01','8']]) await req('/pagos-proveedor','POST',{
          id_factura_proveedor:doc.id_factura_proveedor,fecha_pago:fecha,monto,forma_pago:'EFECTIVO'
        },201);
        await req('/gastos','POST',{fecha:'2026-10-02',descripcion:'Compra adicional',monto:'11'},201);
'''+s[end:]
s=s.replace("concepto==='Viáticos desembolsados').importe, '6.00'","concepto==='Viáticos resueltos').importe, '14.00'").replace("concepto==='Combustible registrado'","concepto==='Combustible adquirido'").replace('periodo.gastos_registrados_periodo,"210.00"','periodo.gastos_registrados_periodo,"218.00"').replace('tipo==="VIATICO").gasto_registrado,"6.00"','tipo==="VIATICO").gasto_registrado,"14.00"').replace('await gasto({id_viaje:cancelado.id_viaje,monto:"5"});',"await resolver('PEAJE:'+cancelado.id_viaje,'5');")
write(p,s)
p='server/test/mantenimientos.test.js';s=read(p).replace(".body.total_pagado,'0'",".body.total_pagado,'0.00'");write(p,s)
p='server/test/costos-independientes-migracion.test.js';s=read(p)
s=s.replace("   INSERT INTO costo_viaje(id_viaje,tipo_costo,valor)","""   INSERT INTO terminal(nombre) VALUES('Origen'),('Destino');
   INSERT INTO trayecto(nombre,id_terminal_origen,id_terminal_destino,kilometros) VALUES('Tramo',1,2,10);
   INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) VALUES(1,5,'2026-01-01');
   INSERT INTO tramo_viaje(id_viaje,id_trayecto,orden,kilometros,id_configuracion_peaje_trayecto,peaje_aplicado)
   VALUES(1,1,1,10,1,5),(2,1,1,10,1,5);
   INSERT INTO costo_viaje(id_viaje,tipo_costo,valor)""")
write(p,s)
# Etiquetas de presentación: los nombres de propiedades se conservan para compatibilidad.
p='client/src/modules/resumen/domain/resumen.js';s=read(p).replace("concepto: 'Gastos pagados'","concepto: 'Desembolsos directos'")
start=s.index('export const criterioMensual =');end=s.index('\n',start)
s=s[:start]+"export const criterioMensual = 'Ingresos por fecha del viaje. Peajes y viáticos resueltos por día operativo; remuneraciones por día calculado; mantenimiento por fecha del trabajo; combustible adquirido por fecha de compra; adicionales por fecha de desembolso. Los costos pendientes de resolver no tienen un importe real conocido. La caja incluye únicamente pagos registrados por su fecha efectiva, separados de los costos y de las cuentas pendientes. El resultado no representa el saldo bancario.';"+s[end:];write(p,s)
for p in ['client/src/modules/informes/informes.config.js','client/src/modules/informes/informes.actions.js']:
 s=read(p).replace('gastos registrados','costos reales registrados').replace('Gastos registrados','Costos reales registrados').replace('Gastos directos','Costos reales directos').replace('Desembolso registrado','Importe real registrado').replace('desembolso y estimado','real y estimado');write(p,s)
