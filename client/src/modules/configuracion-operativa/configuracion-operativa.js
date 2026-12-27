import { CircleDollarSign, Fuel, Gauge, Warehouse } from 'lucide-react';
import { routePermissions } from '../../app/routePermissions.js';
import { TarifasPage } from '../tarifas/TarifasPage.jsx';
import { TarifasCapacidadPage } from '../tarifas-capacidad/TarifasCapacidadPage.jsx';
import { ConfiguracionesRemuneracionPage } from '../configuraciones-remuneracion/ConfiguracionesRemuneracionPage.jsx';
import { ConfiguracionesCombustiblePage } from '../configuraciones-combustible/ConfiguracionesCombustiblePage.jsx';

export const configuracionOperativaPath = '/configuracion-operativa';
export const seccionesOperativas = [
    { id: 'tarifas', rutaAnterior: '/tarifas', label: 'Tarifas por gasolinera y terminal', Icon: Warehouse, Component: TarifasPage },
    { id: 'capacidad', rutaAnterior: '/tarifas-capacidad', label: 'Tarifas por capacidad', Icon: Gauge, Component: TarifasCapacidadPage },
    { id: 'remuneracion', rutaAnterior: '/configuraciones-remuneracion', label: 'Remuneración de choferes', Icon: CircleDollarSign, Component: ConfiguracionesRemuneracionPage },
    { id: 'combustible', rutaAnterior: '/configuraciones-combustible', label: 'Combustible', Icon: Fuel, Component: ConfiguracionesCombustiblePage }
].map(seccion => ({ ...seccion, permiso: routePermissions[seccion.rutaAnterior] }));

export const permisosOperativos = [...new Set(seccionesOperativas.map(seccion => seccion.permiso))];

export function enlaceOperativo(id, query = new URLSearchParams()) {
    query.set('seccion', id);
    return `#${configuracionOperativaPath}?${query}`;
}
