import { useEffect } from 'react';
import { useRouteHash } from './useLocation.js';
import { routes } from './routes.jsx';
import { useAuth } from '../modules/auth/hooks/useAuth.js';
import { puedeVerRuta } from './routePermissions.js';

export function AppRoutes({ path }) {
    const hash = useRouteHash();
    const { permisos, usuario } = useAuth();
    const route = routes.find((item) => item.path === path);
    const destino = route?.redireccionesSeccion?.get(new URLSearchParams(hash.split('?')[1]).get('seccion'));
    useEffect(() => {
        if (destino) window.location.replace(`#${destino}`);
    }, [destino]);
    if (destino) return null;
    if (!route) {
        return (
            <section>
                <h1>Página no encontrada</h1>
                <a href="#/dashboard">Volver al inicio</a>
            </section>
        );
    }
    const { Component } = route;
    if (!puedeVerRuta(route, permisos, usuario)) return <section><h1>Acceso restringido</h1><p>No tienes permiso para consultar esta página.</p></section>;
    return <Component key={route.conservarAlCambiarConsulta ? path : path + hash} />;
}
