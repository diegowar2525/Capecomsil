import { Calculator, FileText, Menu, Receipt, Truck, Wrench } from 'lucide-react';
import { MarcaCapecomsil } from '../MarcaCapecomsil/MarcaCapecomsil.jsx';
import { NavbarPerfil } from '../../modules/perfil/components/NavbarPerfil.jsx';
import { Notificaciones } from './Notificaciones.jsx';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';
import { puedeVerRuta } from '../../app/routePermissions.js';

const accesosRapidos = [
    { path: '/resumen-periodo', label: 'Resumen', Icon: FileText },
    { path: '/viajes', label: 'Viajes', Icon: Truck },
    { path: '/costos-viaje', label: 'Costos operativos', Icon: Calculator },
    { path: '/liquidaciones', label: 'Liquidaciones', Icon: Receipt },
    { path: '/mantenimiento', label: 'Mantenimientos', Icon: Wrench }
];

export function AppNavbar({ activePath, pageTitle, isMobile, isDrawerOpen, menuButtonRef, openSidebar }) {
    const { permisos } = useAuth();
    const puedeVerInformes = puedeVerRuta({ path: '/dashboard' }, permisos);
    const accesos = accesosRapidos.filter(acceso => puedeVerRuta(acceso, permisos));
    const marca = <><MarcaCapecomsil /><span className="app-navbar-franjas" aria-hidden="true" /></>;
    return <header className="app-navbar">
        <div className="app-navbar-identidad">
        {isMobile && <button ref={menuButtonRef} type="button" className="sidebar-toggle-btn" onClick={openSidebar}
            aria-label="Abrir menú de navegación" aria-expanded={isDrawerOpen} aria-controls="app-sidebar">
            <Menu size={22} aria-hidden="true" />
        </button>}
        {puedeVerInformes ? <a className="app-navbar-marca" href="#/dashboard" aria-label="Capecomsil S.A. — Ir al Panel de inicio"
            aria-current={activePath === '/dashboard' ? 'page' : undefined}>
            {marca}
        </a> : <span className="app-navbar-marca">{marca}</span>}
        </div>
            {accesos.length > 0 && <nav className="app-navbar-accesos" aria-label="Accesos rápidos">
                {accesos.map(({ path, label, Icon }) => (
                    <a key={path} className="app-navbar-acceso" href={`#${path}`} aria-label={label}
                        title={label} aria-current={activePath === path ? 'page' : undefined}>
                        <Icon size={17} aria-hidden="true" />
                        <span>{label}</span>
                    </a>
                ))}
            </nav>}
        <div className="app-navbar-acciones">
            <Notificaciones activePath={activePath} />
            <NavbarPerfil activePath={activePath} />
        </div>
    </header>;
}
