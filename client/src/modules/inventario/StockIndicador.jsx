import { CircleAlert, TriangleAlert } from 'lucide-react';
import './stock-indicador.css';

export function StockIndicador({ registro }) {
    const valor = registro.stock_actual;
    const stock = valor == null || valor === '' ? NaN : Number(valor);
    const minimo = Number(registro.stock_minimo);
    const sinStock = stock === 0;
    const bajo = stock > 0 && stock < minimo;
    const Icon = sinStock ? CircleAlert : TriangleAlert;
    return <span className="inventario-stock">
        <span>{valor ?? '—'}</span>
        {(sinStock || bajo) && <span className={`inventario-stock__alerta inventario-stock__alerta--${sinStock ? 'agotado' : 'bajo'}`}>
            <Icon size={15} aria-hidden="true" />
            {sinStock ? 'Sin stock' : 'Stock bajo'}
        </span>}
    </span>;
}
