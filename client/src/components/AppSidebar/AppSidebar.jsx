import { ChevronDown } from 'lucide-react';
import { SidebarIcon } from './SidebarIcon.jsx';
import { MarcaCapecomsil } from '../MarcaCapecomsil/MarcaCapecomsil.jsx';

import { useId, useState } from 'react';

function SidebarLink({ item, activePath, onClose }) {
    const active = activePath === item.path;
    return <a href={`#${item.path}`} aria-current={active ? 'page' : undefined}
        className={`sidebar-link${active ? ' active' : ''}`} onClick={onClose}>
        <SidebarIcon path={item.path} />
        <span className="sidebar-link-label">{item.label}</span>
    </a>;
}

function SidebarGroup({ group, activePath, onClose }) {
    const menuId = useId();
    const [isExpanded, setIsExpanded] = useState(() =>
        group.items.some((item) => item.path === activePath) ||
        (group.section === 'Catálogos' && activePath === '/configuracion-operativa')
    );

    return (
        <div className={group.section === 'Catálogos' ? 'sidebar-catalogos' : undefined}>
            <button
                type="button"
                className="sidebar-section-label"
                aria-expanded={isExpanded}
                aria-controls={menuId}
                onClick={() => setIsExpanded((expanded) => !expanded)}
            >
                <span>{group.section}</span>
                <ChevronDown className="sidebar-section-chevron" size={16} aria-hidden="true" />
            </button>

            <ul id={menuId} className="sidebar-menu-list" hidden={!isExpanded}>
                {group.items.map((item) => (
                    <li key={item.path}>
                        <SidebarLink item={item} activePath={activePath} onClose={onClose} />
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function Sidebar({
    groups,
    activePath,
    isOpen,
    onClose,
    sidebarRef,
    isMobile,
    desktopHidden,
    onBlur
}) {
    return (
        <aside
            id="app-sidebar"
            ref={sidebarRef}
            onBlur={onBlur}
            className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}
            aria-label="Navegación principal"
            aria-modal={isMobile && isOpen ? 'true' : undefined}
            role={isMobile && isOpen ? 'dialog' : undefined}
            inert={desktopHidden || (isMobile && !isOpen)}
        >
            {isMobile && <div className="sidebar-menu-header">
                <button type="button" className="sidebar-close-btn" onClick={onClose} aria-label="Cerrar menú">
                    &times;
                </button>
            </div>}

            <div className="sidebar-brand"><MarcaCapecomsil compacta /></div>
            <nav className="sidebar-nav">
                {groups.map((group) => group.link ? (
                    <SidebarLink key={group.link.path} item={group.link} activePath={activePath} onClose={onClose} />
                ) : (
                    <SidebarGroup
                        key={`${group.section}:${activePath}`}
                        group={group}
                        activePath={activePath}
                        onClose={onClose}
                    />
                ))}
            </nav>
        </aside>
    );
}
