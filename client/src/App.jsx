import { AuthProvider } from './modules/auth/context/AuthProvider.jsx';
import { useAuth } from './modules/auth/hooks/useAuth.js';
import { puedeVerRuta } from './app/routePermissions.js';
import { SesionGate } from './modules/login/components/SesionGate.jsx';
import { PerfilProvider } from './modules/perfil/context/PerfilProvider.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AppRoutes } from './app/AppRoutes.jsx';
import { routes } from './app/routes.jsx';
import { getNavigation } from './app/navigation.js';
import { useLocation } from './app/useLocation.js';
import { AvisoOperacion } from './components/AvisoOperacion/AvisoOperacion.jsx';

function Panel() {
    const path = useLocation();
    const { permisos, usuario } = useAuth();
    const route = routes.find(route => route.path === path);
    if (route?.independiente) {
        return <main className="view-content"><AppRoutes path={path} /></main>;
    }
    const navigation = getNavigation(routes.filter(route => puedeVerRuta(route, permisos, usuario)));
    return <AppLayout navigation={navigation} activePath={path} pageTitle={route?.label}><AppRoutes path={path} /></AppLayout>;
}

export function App() {
    return (
        <AuthProvider><PerfilProvider><SesionGate>
            <Panel />
            <AvisoOperacion />
        </SesionGate></PerfilProvider></AuthProvider>
    );
}

export default App;
