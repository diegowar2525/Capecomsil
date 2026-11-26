import {cambiarVehiculoChofer} from '../../../domain/choferHabitual.js';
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
    const [origen, setOrigen] = useState(initial.origen);
    const [paradas, setParadas] = useState(() => initial.paradas.length ? initial.paradas : [nuevaParada()]);
    const [agregarFinal, setAgregarFinal] = useState(Boolean(initial.destinoFinal));
    const [destinoFinal, setDestinoFinal] = useState(initial.destinoFinal);
    const [seleccion, setSeleccion] = useState(initial.seleccion);
    const [error, setError] = useState('');
    const recorrido = construirRecorrido({ origen, paradas, destinoFinal: agregarFinal ? destinoFinal || 'pendiente:' : '', trayectos, seleccion });
    const lugares = [...opciones(terminales, 'id_terminal').map((item) => ({ ...item, value: punto('terminal', item.value), label: `Terminal: ${item.label}` })),
    ...opciones(gasolineras, 'id_gasolinera').map((item) => ({ ...item, value: punto('gasolinera', item.value), label: `Gasolinera: ${item.label}` }))];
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
    const cambiarCabecera = (campo, value) => setCabecera(actual => cambiarVehiculoChofer(actual,campo,value,vehiculos,choferes));
    const seleccionarTrayecto = (clave, value) => setSeleccion((actual) => ({ ...actual, [clave]: value }));
    const preparar = async () => {
        try {
            const data = prepararViaje({ cabecera, origen, paradas, recorrido });
            setError('');
            await onPrepare?.(data);
        } catch (failure) { setError(failure.message); }
    };
    return {
        cabecera, origen, paradas, agregarFinal, destinoFinal, error, recorrido, lugares, nombre,
        sinTerminales: !terminales.length,
        opcionesVehiculos: opciones(vehiculos, 'id_vehiculo', 'placa'), opcionesChoferes: opciones(choferes, 'id_chofer'),
        opcionesGasolineras: opciones(gasolineras, 'id_gasolinera'), opcionesProductos: opciones(productos, 'id_producto_transportado'),
        cambiarCabecera, setOrigen, setAgregarFinal, setDestinoFinal, cambiarDestino, cambiarProducto,
        agregarProducto, quitarProducto, agregarEntrega, quitarEntrega, moverEntrega, seleccionarTrayecto, preparar
    };
}
