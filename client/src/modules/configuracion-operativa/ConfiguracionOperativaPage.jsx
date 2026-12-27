import { useEffect } from 'react';
import { useLocation, useRouteHash } from '../../app/useLocation.js';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { enlaceOperativo, seccionesOperativas } from './configuracion-operativa.js';
import { SelectorConfiguracionOperativa } from './components/SelectorConfiguracionOperativa.jsx';
import '../../styles/modules/configuracion-operativa/configuracion-operativa.css';

export function ConfiguracionOperativaPage() {
    const hash = useRouteHash();
    const { permisos } = useAuth();
    const secciones = seccionesOperativas.filter(seccion => permisos.includes(seccion.permiso));
    const elegida = new URLSearchParams(hash.split('?')[1]).get('seccion');
    const activa = secciones.find(seccion => seccion.id === elegida) ?? secciones[0];
    const Component = activa?.Component;
    return <section className="configuracion-operativa">
        <PageHeader title="Configuración operativa" />
        {Component && <>
            <SelectorConfiguracionOperativa secciones={secciones} activa={activa.id} />
            <div className="configuracion-operativa-contenido">
                <Component key={activa.id} integrado />
            </div>
        </>}
    </section>;
}

export function RedireccionConfiguracionOperativa() {
    const path = useLocation();
    const hash = useRouteHash();
    useEffect(() => {
        const seccion = seccionesOperativas.find(item => item.rutaAnterior === path);
        if (seccion) window.location.replace(enlaceOperativo(seccion.id, new URLSearchParams(hash.split('?')[1])));
    }, [path, hash]);
    return null;
}
