import { Banknote, Receipt, Calculator, Wallet, FileText, Building2, CircleAlert } from 'lucide-react';
import { Kpis } from '../../../components/Kpis/Kpis.jsx';

const iconos = {
    'Ingresos por viajes': Banknote, 'Costos y gastos': Receipt,
    'Resultado del período': Calculator, 'Flujo neto': Wallet,
    'Total por cobrar': Wallet, 'Saldo vencido': CircleAlert,
    'Facturas pendientes': FileText, 'Empresas con deuda': Building2
};

const colores = {
    'Ingresos por viajes': 'verde', 'Costos y gastos': 'rojo',
    'Resultado del período': 'violeta', 'Flujo neto': 'violeta',
    'Total por cobrar': 'rojo', 'Saldo vencido': 'rojo',
    'Facturas pendientes': 'rojo', 'Empresas con deuda': 'azul'
};

export function KpisResumen({ items, estados = {} }) {
    const configuracion = Object.fromEntries(items.map(([label]) => {
        const color = estados[label]?.color ?? colores[label];
        return [label, { icon: iconos[label], color }];
    }));
    return <Kpis items={items} estados={estados} configuracion={configuracion} />;
}
