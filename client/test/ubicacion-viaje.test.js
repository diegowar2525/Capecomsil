import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lugarConTipo, construirRecorrido, prepararViaje } from '../src/modules/viajes/domain/recorrido.js';
import { inicializarViaje } from '../src/modules/viajes/domain/edicion.js';

test('La partida y el destino distinguen los tipos incluso con nombres únicos', () => {
    assert.equal(lugarConTipo({ value: 'terminal:1', label: 'LA TRONCAL' }).label, 'LA TRONCAL (terminal)');
    assert.equal(lugarConTipo({ value: 'gasolinera:2', label: 'MECHITA' }).label, 'MECHITA (gasolinera)');
});

test('La cabecera reutiliza la partida y permite una carga diferente', async () => {
    const vite = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
    try {
        const { useViajeForm } = await vite.ssrLoadModule('/src/modules/viajes/hooks/useViajeForm.js');
        const { ViajeCabecera } = await vite.ssrLoadModule('/src/modules/viajes/components/ViajeCabecera.jsx');
        function Formulario({ partida, otro }) {
            const form = useViajeForm();
            const [paso, avanzar] = useState(0);
            if (!paso) {
                form.salida.setPartida(partida);
                avanzar(1);
            } else if (paso === 1 && otro) {
                form.setOrigen(otro);
                avanzar(2);
            } else {
                assert.equal(form.origen, otro ?? (partida.startsWith('terminal:') ? partida : ''));
            }
            return createElement(ViajeCabecera, form);
        }
        const mostrar = (partida, otro) => renderToStaticMarkup(createElement(Formulario, { partida, otro }));
        assert.doesNotMatch(mostrar('terminal:1'), /Terminal de carga/);
        assert.match(mostrar('terminal:1', 'terminal:2'), /Terminal de carga/);
        assert.match(mostrar('gasolinera:9'), /Terminal de carga/);
    } finally {
        await vite.close();
    }
});

const trayectos = [
    { id_trayecto: 1, id_gasolinera_origen: 9, id_terminal_destino: 2 },
    { id_trayecto: 2, id_terminal_origen: 2, id_gasolinera_destino: 3 },
    { id_trayecto: 3, id_gasolinera_origen: 3, id_terminal_destino: 2 }
];
const datos = { origen: 'terminal:2', partida: 'gasolinera:9', trayectos,
    cabecera: { id_vehiculo: 1, id_chofer: 1, fecha_inicio: '2026-12-02' },
    paradas: [{ id_gasolinera: 3, productos: [{ id_producto_transportado: 1, galones: '100' }] }] };

test('La salida en vacío se conserva al editar y la tarifa usa el terminal de carga', () => {
    const recorrido = construirRecorrido(datos);
    const viaje = prepararViaje({ ...datos, recorrido });
    assert.deepEqual(viaje.tramos.map(t => t.id_trayecto), [1, 2]);
    assert.equal(viaje.detalles.length, 1);
    assert.equal(viaje.detalles[0].id_terminal, 2);
    const form = inicializarViaje({ ...viaje, tramos: viaje.tramos.map((t,i) => ({ ...t, ...trayectos[i] })) });
    assert.equal(form.partida, datos.partida);
    assert.equal(form.origen, datos.origen);
    assert.equal(form.destinoFinal, '');
    assert.deepEqual(construirRecorrido({ ...form, trayectos }).map(t => t.id_trayecto), [1, 2]);
});

test('Evita repetir el retorno y exige una conexión conocida si la salida cambia', () => {
    const ruta = construirRecorrido({ ...datos, partida: datos.origen, destinoFinal: datos.origen });
    assert.deepEqual(ruta.map(t => t.id_trayecto), [2, 3]);
    assert.equal(construirRecorrido({ ...datos, partida: '' }).length, 1);
    const recorrido = construirRecorrido({ ...datos, partida: 'terminal:4' });
    assert.throws(() => prepararViaje({ ...datos, recorrido }), /recorrido/);
});
