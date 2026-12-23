import {cambiarVehiculoChofer} from '../../../domain/choferHabitual.js';
import { usePartida } from './usePartida.js';
import { useState } from 'react';
import { inicializarViaje } from '../domain/edicion.js';
import { construirRecorrido, prepararViaje, punto } from '../domain/recorrido.js';

// Claves locales de React: no son IDs del servidor ni requieren criptografía/HTTPS.
let siguienteClave = 0;
const claveFormulario = () => `viaje-nuevo-${++siguienteClave}`;

const nuevoProducto = () => ({ key: claveFormulario(), id_producto_transportado: '', galones: '' });
const nuevaParada = () => ({ key: claveFormulario(), id_gasolinera: '', productos: [nuevoProducto()] });
const opciones = (items, id, label = 'nombre') => items.filter((item) => item.estado !== false)
    .map((item) => ({ value: String(item[id]), label: item[label] }));

export function useViajeForm(catalogos = {}, onPrepare, initialViaje) {
    const { terminales = [], gasolineras = [], vehiculos = [], choferes = [], productos = [], trayectos = [] } = catalogos;
    const [initial] = useState(() => inicializarViaje(initialViaje));
    const [cabecera, setCabecera] = useState(initial.cabecera);
    const [terminalElegido, setOrigen] = useState(initial.partida === initial.origen ? null : initial.origen || null);
    const [paradas, setParadas] = useState(() => initial.paradas.length ? initial.paradas : [nuevaParada()]);
    const [agregarFinal, setAgregarFinal] = useState(Boolean(initial.destinoFinal));
    const [destinoFinal, setDestinoFinal] = useState(initial.destinoFinal);
    const [seleccion, setSeleccion] = useState(initial.seleccion);
    const [error, setError] = useState(null);
    const ubicacion = usePartida(cabecera, initial.partida || initial.origen, Boolean(initialViaje?.id_viaje || initialViaje?.tramos?.length));
    const desdeTerminal = ubicacion.partida.startsWith('terminal:');
    const origen = terminalElegido ?? (desdeTerminal ? ubicacion.partida : '');
    const salida = {
        ...ubicacion,
        desdeTerminal,
        elegirCarga: terminalElegido !== null,
        setPartida(value) {
            ubicacion.setPartida(value);
            setOrigen(null);
        }
    };
    const recorrido = construirRecorrido({ partida: salida.partida, origen, paradas, destinoFinal: agregarFinal ? destinoFinal || 'pendiente:' : '', trayectos, seleccion });
    const lugares = [
        ...opciones(terminales, 'id_terminal').map(item => ({ ...item, value: punto('terminal', item.value) })),
        ...opciones(gasolineras, 'id_gasolinera').map(item => ({ ...item, value: punto('gasolinera', item.value) }))
    ];
    const nombre = (value) => lugares.find((item) => item.value === value)?.label ?? 'Por seleccionar';
    const actualizarParada = (key, transformar) => setParadas((items) => items.map((item) => item.key === key ? transformar(item) : item));
    const cambiarDestino = (key, value) => actualizarParada(key, (item) => ({ ...item, id_gasolinera: value }));
    const cambiarProducto = (key, productoKey, campo, value) => actualizarParada(key, (parada) => ({
        ...parada,
        productos: parada.productos.map((producto) => producto.key === productoKey ? { ...producto, [campo]: value } : producto)
    }));
    const agregarProducto = (key) => {
        const producto = nuevoProducto();
        actualizarParada(key, (parada) => ({ ...parada, productos: [...parada.productos, producto] }));
    };
    const quitarProducto = (key, productoKey) => actualizarParada(key, (parada) => parada.productos.length === 1 ? parada : ({
        ...parada,
        productos: parada.productos.filter((producto) => producto.key !== productoKey)
    }));
    const agregarEntrega = () => {
        const parada = nuevaParada();
        setParadas((items) => [...items, parada]);
    };
    const quitarEntrega = (key) => setParadas((items) => items.length === 1 ? items : items.filter((item) => item.key !== key));
    const moverEntrega = (index, direccion) => setParadas((items) => {
        if (index + direccion < 0 || index + direccion >= items.length) return items;
        const copia = [...items];
        [copia[index], copia[index + direccion]] = [copia[index + direccion], copia[index]];
        return copia;
    });
    const cambiarCabecera = (campo, value) => {
        if (!initialViaje?.tramos?.length && ['fecha_inicio', 'id_vehiculo'].includes(campo)) {
            salida.setPartida(null);
        }
        setCabecera(actual => cambiarVehiculoChofer(actual,campo,value,vehiculos,choferes));
    };
    const seleccionarTrayecto = (clave, value) => setSeleccion((actual) => ({ ...actual, [clave]: value }));
    const preparar = async () => {
        try {
            if (salida.cargando) throw new Error('Espera a que termine la consulta del último viaje.');
            if (!salida.partida) throw new Error('Indica el punto de partida.');
            const data = prepararViaje({ cabecera, origen, paradas, recorrido });
            setError(null);
            await onPrepare?.(data);
        } catch (failure) { setError(failure); }
    };
    return {
        salida, cabecera, origen, paradas, agregarFinal, destinoFinal, error, limpiarError: () => setError(null), recorrido, lugares, nombre,
        sinTerminales: !terminales.length,
        opcionesVehiculos: opciones(vehiculos, 'id_vehiculo', 'placa'), opcionesChoferes: opciones(choferes, 'id_chofer'),
        opcionesGasolineras: opciones(gasolineras, 'id_gasolinera'), opcionesProductos: opciones(productos, 'id_producto_transportado'),
        cambiarCabecera, setOrigen, setAgregarFinal, setDestinoFinal, cambiarDestino, cambiarProducto,
        agregarProducto, quitarProducto, agregarEntrega, quitarEntrega, moverEntrega, seleccionarTrayecto, preparar
    };
}
