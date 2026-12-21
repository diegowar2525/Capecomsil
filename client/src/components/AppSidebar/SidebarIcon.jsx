import {
    MapPin, Truck, ContactRound, Fuel, Warehouse, Droplets, Building2, MapPinned,
    Handshake, Route, Shapes, Package, Calculator, ClipboardCheck, Wrench,
    CalendarCheck, Receipt, Wallet, FileText, CreditCard, Banknote, Settings2,
    Gauge, Utensils, CircleDollarSign, CalendarDays, Coins,
    Users, MailPlus, Boxes, ChartNoAxesCombined, ChevronRight
} from 'lucide-react';

const icons = {
    '/usuarios': Users, '/invitaciones': MailPlus,
    '/dashboard': ChartNoAxesCombined, '/resumen-periodo': FileText, '/cuentas-por-cobrar': Wallet,
    '/produccion': ChartNoAxesCombined, '/resumen': ChartNoAxesCombined, '/consulta-costos-operativos': Calculator, '/consulta-combustible': Gauge,
    '/empresas': Building2, '/ciudades': MapPin, '/provincias': MapPinned,
    '/vehiculos': Truck, '/choferes': ContactRound, '/gasolineras': Fuel,
    '/terminales': Warehouse, '/productos': Droplets, '/proveedores': Handshake,
    '/trayectos': Coins, '/categorias-producto': Shapes, '/productos-inventario': Package,
    '/viajes': Route, '/costos-viaje': Calculator, '/liquidaciones': ClipboardCheck,
    '/mantenimiento': Wrench, '/planes-mantenimiento': CalendarCheck,
    '/abastecimientos-combustible': Fuel, '/facturacion': Receipt, '/pagos': Wallet,
    '/facturas-proveedores': FileText, '/pagos-proveedores': CreditCard,
    '/prestamos-mechita': Wallet,
    '/gastos': Banknote, '/remuneraciones-chofer': CircleDollarSign,
    '/tarifas': Calculator, '/tarifas-capacidad': Gauge,
    '/configuraciones-viatico': Utensils, '/configuraciones-remuneracion': CircleDollarSign,
    '/configuraciones-combustible': Settings2, '/configuraciones-peaje-trayecto': Receipt,
    '/feriados': CalendarDays,
    '/inventario': Boxes, '/informes': ChartNoAxesCombined
};

export function SidebarIcon({ path }) {
    const Icon = icons[path] ?? ChevronRight;
    return <Icon className="sidebar-link-icon" size={19} strokeWidth={1.8} aria-hidden="true" />;
}
