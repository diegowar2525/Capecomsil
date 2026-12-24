import { rangoFechas, rangoImporte } from '../../domain/filtrosOperativos.js';

export const filters = [...rangoFechas('fecha_inicio'), ...rangoImporte('precio_por_galon','Precio por galón',{money:true,decimals:4}), ...rangoImporte('consumo_galones_km','Consumo',{money:false,unit:'gal/km',decimals:6})];
