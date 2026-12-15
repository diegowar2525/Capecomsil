import { Menu } from 'lucide-react';
import { MarcaCapecomsil } from '../MarcaCapecomsil/MarcaCapecomsil.jsx';
import { NavbarPerfil } from '../../modules/perfil/components/NavbarPerfil.jsx';
import { Notificaciones } from './Notificaciones.jsx';

export function AppNavbar({ activePath, pageTitle, isMobile, isDrawerOpen, menuButtonRef, openSidebar }) {
    return <header className="app-navbar">
        {isMobile && <button ref={menuButtonRef} type="button" className="sidebar-toggle-btn" onClick={openSidebar}
            aria-label="Abrir menú de navegación" aria-expanded={isDrawerOpen} aria-controls="app-sidebar">
            <Menu size={22} aria-hidden="true" />
        </button>}
        <a className="app-navbar-marca" href="#/dashboard" aria-label="Capecomsil S.A. — Ir al Panel de inicio">
            <MarcaCapecomsil />
        </a>
        {pageTitle && <span className="app-navbar-pagina">{pageTitle}</span>}
        <div className="app-navbar-acciones">
            <Notificaciones activePath={activePath} />
            <NavbarPerfil activePath={activePath} />
        </div>
    </header>;
}
