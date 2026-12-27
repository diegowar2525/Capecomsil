const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {Pool}=require('pg');
const pool=require('../src/config/database');
const service=require('../src/services/remuneraciones.service');
const choferes=require('../src/services/choferes.service');
const {validateData}=require('../src/utils/validators/chofer.validators');

test('Fechas laborales: formato, período y fin opcional',()=>{
 const data={nombre:'Chofer',cedula:'1',tipo_remuneracion:'DIARIO_FIJO',fecha_inicio_trabajo:'2020-01-03'};
 assert.equal(validateData(data).fecha_fin_trabajo,null);
 for(const fecha_fin_trabajo of ['2020-01-02','2020-02-30'])assert.throws(()=>validateData({...data,fecha_fin_trabajo}),{status:400});
});

test('Automática: días sin viajes, reinicio, concurrencia, fechas laborales y cobertura',async t=>{
 const admin=await pool.connect(),schema='auto_remuneraciones_'+process.pid;
 const isolated=new Pool({...pool.options,password:pool.options.password,options:'-c search_path='+schema+',public'});
 try{
  await admin.query('BEGIN');await admin.query(`CREATE SCHEMA ${schema}`);await admin.query(`SET LOCAL search_path TO ${schema},public`);
  await admin.query(fs.readFileSync(path.join(__dirname,'../../database/schema.sql'),'utf8'));
  await admin.query("INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio) VALUES (30,10,'2020-01-01'); INSERT INTO chofer(nombre,cedula,tipo_remuneracion,fecha_inicio_trabajo,fecha_fin_trabajo) VALUES ('Fijo','1','DIARIO_FIJO','2020-01-03','2020-01-07'),('Trabajado','2','DIA_TRABAJADO','2020-01-03','2020-01-07'),('Sin configuración','3','DIARIO_FIJO','2019-12-31','2019-12-31'); INSERT INTO chofer(nombre,cedula,tipo_remuneracion) VALUES ('Anterior','4','DIARIO_FIJO'); INSERT INTO chofer(nombre,cedula,tipo_remuneracion,fecha_inicio_trabajo) VALUES ('Nuevo','5','DIARIO_FIJO',(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date)");
  await admin.query('COMMIT');t.mock.method(pool,'query',isolated.query.bind(isolated));t.mock.method(pool,'connect',isolated.connect.bind(isolated));
  const results=await Promise.all([service.completarPendientes(),service.completarPendientes()]);
  assert.equal(results.reduce((n,r)=>n+r.generadas,0),10);assert.ok(results.every(r=>r.fallos.length===0));
  const fixed=(await isolated.query('SELECT fecha::text,total::text FROM remuneracion_chofer WHERE id_chofer=1 ORDER BY fecha')).rows;
  assert.deepEqual(fixed.map(r=>r.total),['30.00','30.00','0.00','30.00','30.00']);
  assert.equal((await isolated.query('SELECT SUM(total)::text total FROM remuneracion_chofer WHERE id_chofer=2')).rows[0].total,'0.00');
  assert.equal((await service.completarPendientes()).generadas,0);
  const periodo={fecha_desde:'2020-01-03',fecha_hasta:'2020-01-07'};
  const todos=await service.findAll(periodo);
  assert.equal(todos.length,10);
  assert.deepEqual([...new Set(todos.map(row=>row.id_chofer))],[1,2]);
  assert.equal((await service.findAll({...periodo,id_chofer:1})).length,5);
  assert.equal((await service.findAll({fecha_desde:'2018-01-01',fecha_hasta:'2018-01-01'})).length,0);
  const coberturaTodos=await service.cobertura(periodo);
  assert.equal(coberturaTodos.choferes_sin_fecha,1);
  assert.equal(coberturaTodos.dias_pendientes,0);
  assert.equal((await service.cobertura({...periodo,id_chofer:1})).choferes_sin_fecha,0);
  await assert.rejects(service.cobertura({...periodo,id_chofer:99999}),{status:404});
  await assert.rejects(service.findAll({...periodo,id_chofer:'incorrecto'}),{status:400});
  await assert.rejects(service.findAll({...periodo,fecha_hasta:'2022-01-01'}),{status:400});
  const query={id_chofer:3,fecha_desde:'2019-12-31',fecha_hasta:'2019-12-31'};
  assert.equal((await service.cobertura(query)).dias_pendientes,1);
  await isolated.query("INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio,fecha_fin) VALUES (20,10,'2019-12-31','2019-12-31')");
  assert.equal((await service.completarPendientes()).generadas,1);assert.equal((await service.cobertura(query)).dias_pendientes,0);
  assert.equal((await service.cobertura({...query,id_chofer:4})).fecha_inicio_trabajo,null);
  await isolated.query("UPDATE chofer SET fecha_fin_trabajo='2020-01-04' WHERE id_chofer=1");
  assert.equal((await isolated.query('SELECT SUM(total)::text total FROM remuneracion_chofer WHERE id_chofer=1')).rows[0].total,'60.00');
  await isolated.query("UPDATE chofer SET fecha_fin_trabajo='2020-01-08' WHERE id_chofer=1");
  assert.equal((await service.completarPendientes()).generadas,1);
  assert.equal((await isolated.query('SELECT SUM(total)::text total FROM remuneracion_chofer WHERE id_chofer=1')).rows[0].total,'150.00');
  assert.equal((await isolated.query('SELECT COUNT(*)::integer n FROM remuneracion_chofer WHERE id_chofer=5')).rows[0].n,0);

  const ficha = { nombre: 'Temporal', tipo_remuneracion: 'DIARIO_FIJO', fecha_inicio_trabajo: '2020-01-13' };
  const temporal = await choferes.createChofer(ficha);
  const id = temporal.id_chofer;
  const cierre = { ...ficha, fecha_fin_trabajo: '2020-01-14' };
  await choferes.updateChofer(id, cierre);
  assert.equal((await service.completarPendientes()).generadas, 2);
  const intervalo = { id_chofer: id, fecha_desde: '2020-01-13', fecha_hasta: '2020-01-20' };
  assert.equal((await service.cobertura(intervalo)).dias_pendientes, 0);
  await assert.rejects(choferes.updateChofer(id, {
      ...cierre, periodos_adicionales: [{ fecha_inicio: '2020-01-14' }]
  }), { status: 400 });
  const retorno = await choferes.updateChofer(id, {
      ...cierre, periodos_adicionales: [{ fecha_inicio: '2020-01-20' }]
  });
  assert.deepEqual(retorno.periodos_adicionales, [{ fecha_inicio: '2020-01-20', fecha_fin: null }]);
  const segundoCierre = await choferes.updateChofer(id, {
      ...cierre, periodos_adicionales: [{ fecha_inicio: '2020-01-20', fecha_fin: '2020-01-20' }]
  });
  assert.equal(segundoCierre.periodos_adicionales[0].fecha_fin, '2020-01-20');
  assert.equal((await service.cobertura(intervalo)).dias_pendientes, 1);
  assert.equal((await service.completarPendientes()).generadas, 1);
  const dias = (await isolated.query('SELECT fecha::text, total::text FROM remuneracion_chofer WHERE id_chofer=$1 ORDER BY fecha', [id])).rows;
  assert.deepEqual(dias.map(d => [d.fecha, d.total]), [
      ['2020-01-13', '30.00'], ['2020-01-14', '30.00'], ['2020-01-20', '30.00']
  ]);

  await isolated.query(`INSERT INTO vehiculo(placa,capacidad_transporte) VALUES ('REM-096',100);
      INSERT INTO terminal(nombre) VALUES ('Terminal de prueba'); INSERT INTO gasolinera(nombre) VALUES ('Gasolinera de prueba');
      INSERT INTO trayecto(id_terminal_origen,id_gasolinera_destino,kilometros) VALUES(1,1,10);
      INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio) VALUES(1,0,'2020-01-01');
      INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio) VALUES (1,4,'2020-01-12'),(1,4,'2020-01-19');
      INSERT INTO tramo_viaje(id_viaje,orden,id_trayecto,kilometros,id_configuracion_peaje_trayecto,peaje_aplicado)
          SELECT id_viaje,1,1,10,1,0 FROM viaje;
      SELECT recalcular_remuneracion(4,'2020-01-12');`);
  const guardar = require('../src/services/vigencias_remuneracion.service');
  const configuraciones = require('../src/services/configuracion_remuneracion.service');
  const { createAuthenticatedFetch } = require('./helpers/authenticated-fetch');
  const auth = await createAuthenticatedFetch(isolated);
  const app = require('../src/app').listen(0, '127.0.0.1');
  try {
      await new Promise(resolve => app.once('listening', resolve));
      const url = `http://127.0.0.1:${app.address().port}/api/configuraciones-remuneracion/vigencias`;
      const post = (suffix, data) => auth(url + suffix, { method: 'POST', body: JSON.stringify(data) });
      const original = (await (await auth(url)).json()).vigencias.find(v => v.importe === '30.00');
      const datos = { operacion: 'dividir', id_vigencia: original.id, desde: '2020-01-06T10:00',
          importe_diario: '35.00', adicional_dia_especial: '12.00' };
      const previa = await post('/vista-previa', datos);
      assert.equal(previa.status, 200);
      const vista = await previa.json();
      assert.deepEqual(vista.impactos.filter(r => r.chofer === 'Anterior' && r.fecha === '2020-01-12')
          .map(r => [r.guardado, r.propuesto]), [['40.00', '47.00']]);
      assert.equal((await post('', { ...datos, version: vista.version })).status, 400);
      assert.equal((await post('', { ...datos, motivo: 'Prueba histórica', version: 'anterior' })).status, 409);
      const confirmar = await post('', { ...datos, motivo: 'Prueba histórica', version: vista.version });
      assert.equal(confirmar.status, 201);
      const nueva = await confirmar.json();
      const consultarDia = async fecha => (await isolated.query(`SELECT total,id_configuracion_remuneracion FROM remuneracion_chofer
          WHERE id_chofer=4 AND fecha=$1`, [fecha])).rows[0];
      assert.deepEqual(await consultarDia('2020-01-12'), { total: '40.00', id_configuracion_remuneracion: original.id });
      await isolated.query("SELECT recalcular_remuneracion(4,'2020-01-12'); SELECT recalcular_remuneracion(4,'2020-01-19');");
      assert.deepEqual(await consultarDia('2020-01-12'), { total: '40.00', id_configuracion_remuneracion: original.id });
      assert.deepEqual(await consultarDia('2020-01-19'), { total: '47.00', id_configuracion_remuneracion: nueva.id });
      assert.equal((await guardar.listar()).vigencias.some(v => v.id === original.id), false);
      await assert.rejects(configuraciones.remove(original.id), { status: 409 });
      await configuraciones.create({ importe_diario: '50', adicional_dia_especial: '8' });
      const historica = await configuraciones.findById(original.id);
      assert.equal(historica.vigente_hasta, null);
      assert.equal(historica.importe_diario, '30.00');
      assert.ok(historica.reemplazada_en);
      assert.equal((await isolated.query('SELECT motivo FROM revision_vigencia_remuneracion')).rows[0].motivo, 'Prueba histórica');
      const agregarRemuneracion = { operacion: 'completar', desde: '2018-01-01T00:00', hasta: '2019-01-01T00:00',
          importe_diario: '22', adicional_dia_especial: '7' };
      async function guardarRemuneracion(datos) {
          const previa = await post('/vista-previa', datos);
          assert.equal(previa.status, 200, await previa.clone().text());
          const guardado = await post('', { ...datos, motivo: 'Revisión de prueba', version: (await previa.json()).version });
          assert.equal(guardado.status, 201, await guardado.clone().text());
          return guardado.json();
      }
      const agregada = await guardarRemuneracion(agregarRemuneracion);
      const corregida = await guardarRemuneracion({ ...agregarRemuneracion, operacion: 'corregir',
          id_vigencia: agregada.id, importe_diario: '24' });
      assert.notEqual(corregida.id, agregada.id);
      assert.equal((await guardar.listar()).vigencias.find(v => v.id === corregida.id).importe, '24.00');

      await isolated.query(`WITH nuevo AS (
          INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio) VALUES (1,$1,'2020-01-20') RETURNING id_viaje
      )
      INSERT INTO tramo_viaje(id_viaje,orden,id_trayecto,kilometros,id_configuracion_peaje_trayecto,peaje_aplicado)
          SELECT id_viaje,1,1,10,1,0 FROM nuevo`, [id]);
      await isolated.query("SELECT recalcular_remuneracion($1,'2020-01-20')", [id]);
      const periodosUrl = `http://127.0.0.1:${app.address().port}/api/choferes/${id}/periodos-trabajo`;
      const revisarPeriodo = (suffix, data) => auth(periodosUrl + suffix, { method: 'POST', body: JSON.stringify(data) });
      const reingreso = { operacion: 'corregir', periodo: '2020-01-20', fecha_inicio: '2020-01-21', fecha_fin: '2020-01-21' };
      const previaPeriodo = await revisarPeriodo('/vista-previa', reingreso);
      assert.equal(previaPeriodo.status, 200, await previaPeriodo.clone().text());
      const vistaPeriodo = await previaPeriodo.json();
      assert.deepEqual(vistaPeriodo.impactos.map(r => [r.fecha, r.viajes.length, r.guardado, r.propuesto]),
          [['2020-01-20', 1, '30.00', '0.00']]);
      assert.equal((await revisarPeriodo('', { ...reingreso, version: vistaPeriodo.version })).status, 400);
      assert.equal((await revisarPeriodo('', { ...reingreso, motivo: 'Fecha real', version: 'obsoleta' })).status, 409);
      const confirmarPeriodo = await revisarPeriodo('', { ...reingreso, motivo: 'Fecha real', version: vistaPeriodo.version });
      assert.equal(confirmarPeriodo.status, 200, await confirmarPeriodo.clone().text());
      const consultarPeriodos = async () => (await (await auth(periodosUrl)).json()).periodos;
      assert.deepEqual(await consultarPeriodos(), [
          { fecha_inicio: '2020-01-13', fecha_fin: '2020-01-14' },
          { fecha_inicio: '2020-01-21', fecha_fin: '2020-01-21' }
      ]);
      assert.equal((await isolated.query('SELECT motivo FROM revision_periodos_trabajo_chofer WHERE id_chofer=$1', [id])).rows[0].motivo, 'Fecha real');
      await isolated.query("SELECT recalcular_remuneracion($1,'2020-01-20'), recalcular_remuneracion($1,'2020-01-21')", [id]);
      const remuneracionesPeriodo = (await isolated.query(`SELECT fecha::text, total, dentro_periodo_aplicado
          FROM remuneracion_chofer WHERE id_chofer=$1 AND fecha >= '2020-01-20' ORDER BY fecha`, [id])).rows;
      assert.deepEqual(remuneracionesPeriodo.map(r => [r.fecha, r.total, r.dentro_periodo_aplicado]),
          [['2020-01-20', '30.00', true], ['2020-01-21', '35.00', null]]);
      const costo = await isolated.query(`SELECT valor FROM costo_viaje c JOIN viaje v USING (id_viaje)
          WHERE v.id_chofer=$1 AND c.tipo_costo='CHOFER'`, [id]);
      assert.equal(costo.rows[0].valor, '30.00');

      const agregar = await revisarPeriodo('/vista-previa', { operacion: 'agregar', fecha_inicio: '2020-01-15' });
      assert.equal(agregar.status, 200, await agregar.clone().text());
      assert.deepEqual((await agregar.json()).despues[1], { fecha_inicio: '2020-01-15', fecha_fin: '2020-01-20' });
      assert.equal((await revisarPeriodo('/vista-previa', { operacion: 'agregar', fecha_inicio: '2020-01-14' })).status, 400);
      const division = { operacion: 'dividir', periodo: '2020-01-13', fecha_inicio: '2020-01-14' };
      const previaDivision = await revisarPeriodo('/vista-previa', division);
      assert.equal(previaDivision.status, 200, await previaDivision.clone().text());
      const vistaDivision = await previaDivision.json();
      assert.deepEqual(vistaDivision.impactos, []);
      assert.equal((await revisarPeriodo('', { ...division, motivo: 'Separar períodos', version: vistaDivision.version })).status, 200);
      await choferes.updateChofer(id, { nombre: 'Temporal actualizado', tipo_remuneracion: 'DIARIO_FIJO' });
      assert.deepEqual(await consultarPeriodos(), [
          { fecha_inicio: '2020-01-13', fecha_fin: '2020-01-13' },
          { fecha_inicio: '2020-01-14', fecha_fin: '2020-01-14' },
          { fecha_inicio: '2020-01-21', fecha_fin: '2020-01-21' }
      ]);
  } finally {
      await new Promise(resolve => app.close(resolve));
  }
 }finally{await isolated.end();await admin.query('ROLLBACK');await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);admin.release();await pool.end();}
});
