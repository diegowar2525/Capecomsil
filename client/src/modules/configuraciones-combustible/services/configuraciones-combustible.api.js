import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { crearVigenciasApi } from '../../../services/vigencias.api.js';
const ruta = '/api/configuraciones-combustible';
export const api = crearCatalogoApi(ruta);
export const vigenciasApi = crearVigenciasApi(() => `${ruta}/vigencias`);
