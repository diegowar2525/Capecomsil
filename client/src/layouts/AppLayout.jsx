
import { useEffect, useRef, useState } from 'react';
import { AppNavbar } from '../components/AppNavbar/AppNavbar.jsx';
import { Sidebar } from '../components/AppSidebar/AppSidebar.jsx';

const MOBILE_BREAKPOINT = '(max-width: 1023px)';

export function AppLayout({ navigation, activePath, pageTitle, children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [sidebarVisible, setSidebarVisible] = useState(false);
    const [isMobile, setIsMobile] = useState(
        () => window.matchMedia(MOBILE_BREAKPOINT).matches
    );

    const sidebarRef = useRef(null);
    const menuButtonRef = useRef(null);
    const previousFocusRef = useRef(null);
    const edgeRef = useRef(null);
    const edgeTimer = useRef(null);
    const enfocarMenu = useRef(false);

    const isDrawerOpen = isMobile && sidebarOpen;

    // Detectar cambios de tamaño de pantalla
    useEffect(() => {
        const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT);

        const handleChange = (event) => {
            setIsMobile(event.matches);
            setSidebarOpen(false);
            setSidebarVisible(false);
            clearTimeout(edgeTimer.current);
        };

        mediaQuery.addEventListener('change', handleChange);

        return () => {
            clearTimeout(edgeTimer.current);
            mediaQuery.removeEventListener('change', handleChange);
        };
    }, []);

    // Cerrar al cambiar de sección
    useEffect(() => {
        setSidebarOpen(false);
        setSidebarVisible(false);
        clearTimeout(edgeTimer.current);
    }, [activePath]);

    useEffect(() => {
        if (!sidebarVisible || isMobile) return;
        if (enfocarMenu.current) {
            enfocarMenu.current = false;
            sidebarRef.current?.querySelector('a')?.focus();
        }
        const cerrarConEscape = event => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            const focoEnMenu = sidebarRef.current?.contains(document.activeElement);
            setSidebarVisible(false);
            if (focoEnMenu) edgeRef.current?.focus();
        };
        const cerrarAlSalir = event => {
            const sidebar = sidebarRef.current;
            if (event.pointerType === 'mouse' && sidebar && !sidebar.contains(event.target) &&
                !sidebar.contains(document.activeElement)) setSidebarVisible(false);
        };
        document.addEventListener('keydown', cerrarConEscape);
        window.addEventListener('pointermove', cerrarAlSalir);
        return () => {
            document.removeEventListener('keydown', cerrarConEscape);
            window.removeEventListener('pointermove', cerrarAlSalir);
        };
    }, [sidebarVisible, isMobile]);

    // Bloquear scroll y administrar el foco
    useEffect(() => {
        if (!isDrawerOpen) return;

        const sidebar = sidebarRef.current;
        if (!sidebar) return;

        const previousOverflow = document.body.style.overflow;
        const previousFocus = previousFocusRef.current;

        document.body.style.overflow = 'hidden';

        const getFocusableElements = () => {
            return Array.from(
                sidebar.querySelectorAll(
                    'a[href], button:not([disabled]), ' +
                    'input:not([disabled]), ' +
                    'select:not([disabled]), ' +
                    'textarea:not([disabled]), ' +
                    '[tabindex]:not([tabindex="-1"])'
                )
            ).filter((element) => {
                return element.getClientRects().length > 0;
            });
        };

        // Enviar el foco al botón de cierre
        const closeButton = sidebar.querySelector(
            '.sidebar-close-btn'
        );

        closeButton?.focus();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setSidebarOpen(false);
                return;
            }

            if (event.key !== 'Tab') return;

            const focusableElements = getFocusableElements();

            if (focusableElements.length === 0) {
                event.preventDefault();
                return;
            }

            const first = focusableElements[0];
            const last = focusableElements[
                focusableElements.length - 1
            ];

            const activeElement = document.activeElement;

            if (!sidebar.contains(activeElement)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
                return;
            }

            if (event.shiftKey && activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener(
                'keydown',
                handleKeyDown
            );

            if (previousFocus?.isConnected) {
                previousFocus.focus();
            } else {
                menuButtonRef.current?.focus();
            }
        };
    }, [isDrawerOpen]);

    const openSidebar = () => {
        previousFocusRef.current = document.activeElement;
        setSidebarOpen(true);
    };

    const closeSidebar = () => {
        setSidebarOpen(false);
        setSidebarVisible(false);
    };

    return (
        <div className="app-layout" data-sidebar-hidden={!isMobile && !sidebarVisible}>
            <Sidebar
                groups={navigation}
                activePath={activePath}
                isOpen={isDrawerOpen}
                onClose={closeSidebar}
                sidebarRef={sidebarRef}
                isMobile={isMobile}
                desktopHidden={!isMobile && !sidebarVisible}
                onBlur={!isMobile ? event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setSidebarVisible(false);
                } : undefined}
            />

            {isDrawerOpen && (
                <div
                    className="sidebar-overlay"
                    onClick={closeSidebar}
                    aria-hidden="true"
                />
            )}

            {!isMobile && <button type="button" ref={edgeRef} className="desktop-sidebar-edge"
                onPointerEnter={event => {
                    if (event.pointerType !== 'mouse' || sidebarVisible) return;
                    clearTimeout(edgeTimer.current);
                    edgeTimer.current = setTimeout(() => setSidebarVisible(true), 180);
                }}
                onPointerLeave={() => clearTimeout(edgeTimer.current)}
                onClick={() => {
                    clearTimeout(edgeTimer.current);
                    if (sidebarVisible) sidebarRef.current?.querySelector('a')?.focus();
                    else {
                        enfocarMenu.current = true;
                        setSidebarVisible(true);
                    }
                }}
                aria-label="Abrir menú de navegación"
                aria-expanded={sidebarVisible} aria-controls="app-sidebar" />}
            <div
                className="main-container"
                inert={isDrawerOpen}
            >
                <AppNavbar activePath={activePath} pageTitle={pageTitle} isMobile={isMobile}
                    isDrawerOpen={isDrawerOpen} menuButtonRef={menuButtonRef} openSidebar={openSidebar} />

                <main className="view-content">
                    {children}
                </main>
            </div>
        </div>
    );
}
