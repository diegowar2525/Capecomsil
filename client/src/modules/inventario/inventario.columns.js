import { createElement } from 'react';
import { StockIndicador } from './StockIndicador.jsx';

const mostrarStock = registro => createElement(StockIndicador, { registro });

export const columns = [
    {
        "key": "nombre",
        "label": "Nombre",
        table: true
    },
    { key: 'imagen_url', label: 'Foto', type: 'image', labelKey: 'nombre', table: true },
    {
        "key": "stock_actual",
        "label": "Existencias",
        render: mostrarStock,
        renderDetail: mostrarStock,
        table: true
    },
    {
        "key": "stock_minimo",
        "label": "Mínimo",
        table: false
    },
    {
        "key": "unidad_medida",
        "label": "Unidad",
        table: true
    },
    {
        "key": "id_producto",
        "label": "Producto",
        table: false
    }
];
