import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparTrayectos } from '../src/modules/trayectos/domain/agrupacion.js';
const ida = { id_trayecto: 1, id_terminal_origen: 1, id_gasolinera_destino: 2, nombre_origen: 'Terminal', nombre_destino: 'Estación', kilometros: '11.00', estado: true };
const vuelta = { id_trayecto: 2, id_gasolinera_origen: 2, id_terminal_destino: 1, nombre_origen: 'Estación', nombre_destino: 'Terminal', kilometros: '13.00', estado: false };
test('Agrupa inversos conservando distancias y estados por sentido', () => {
 const [r] = agruparTrayectos([vuelta, ida]);
 assert.equal(r.nombre, 'Terminal ↔ Estación');
 assert.equal(r.distancias, '11.00 km / 13.00 km');
 assert.equal(r.estado_grupo, 'Mixto');
 assert.deepEqual(r.sentidos.map(s => s.id_trayecto), [1, 2]);
});
test('No oculta trayectos sin inverso ni alternativas duplicadas', () => {
 const rows = agruparTrayectos([ida, vuelta, { ...ida, id_trayecto: 3 }]);
 assert.equal(rows.length, 2);
 assert.equal(rows[1].modalidad, 'Solo ida');
 assert.equal(rows.flatMap(r => r.sentidos).length, 3);
 assert.deepEqual(agruparTrayectos([]), []);
});

import { filters } from '../src/modules/trayectos/trayectos.filters.js';
import { filtrarOrdenarCatalogo } from '../src/domain/catalogoFiltros.js';
test('Totales y filtros del registro combinado incluyen ambos sentidos', () => {
 const rows = agruparTrayectos([ida, { ...vuelta, observacion: 'Retorno especial' }]);
 assert.equal(rows[0].kilometros_totales, 24);
 const filtrar = values => filtrarOrdenarCatalogo(rows, { columns: [], rowKey: 'id_trayecto', filters, values });
 assert.equal(filtrar({ nombre_origen: 'Terminal', nombre_destino: 'Estación', estado: 'Mixto', kilometros_min: '24', kilometros_max: '24', observaciones: 'retorno' }).length, 1);
 assert.equal(filtrar({ kilometros_max: '23' }).length, 0);
 assert.equal(filtrar({ nombre_destino: 'Otra' }).length, 0);
 assert.equal(filtrar({ estado: 'Activos' }).length, 0);
 assert.equal(agruparTrayectos([ida])[0].kilometros_totales, 11);
});
