import { CircleDollarSign, Fuel } from 'lucide-react';
import { routePermissions } from '../../app/routePermissions.js';
import { ConfiguracionesRemuneracionPage } from '../configuraciones-remuneracion/ConfiguracionesRemuneracionPage.jsx';
import { ConfiguracionesCombustiblePage } from '../configuraciones-combustible/ConfiguracionesCombustiblePage.jsx';

export const configuracionOperativaPath = '/configuracion-operativa';
export const seccionesOperativas = [
    { id: 'remuneracion', rutaAnterior: '/configuraciones-remuneracion', label: 'Remuneración de choferes', Icon: CircleDollarSign, Component: ConfiguracionesRemuneracionPage },
    { id: 'combustible', rutaAnterior: '/configuraciones-combustible', label: 'Combustible', Icon: Fuel, Component: ConfiguracionesCombustiblePage }
].map(seccion => ({ ...seccion, permiso: routePermissions[seccion.rutaAnterior] }));

export const permisosOperativos = [...new Set(seccionesOperativas.map(seccion => seccion.permiso))];

export function enlaceOperativo(id, query = new URLSearchParams()) {
    query.set('seccion', id);
    return `#${configuracionOperativaPath}?${query}`;
}
