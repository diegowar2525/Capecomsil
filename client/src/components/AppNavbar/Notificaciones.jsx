import { IndicadorCarga } from '../IndicadorCarga/IndicadorCarga.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '../../modules/auth/hooks/useAuth.js';
import { conceptosCosto } from '../../modules/informes/domain/costos-consolidados.js';
import { requestJson } from '../../services/http.js';

const kilometros = new Intl.NumberFormat('es-EC');

export function Notificaciones({ activePath }) {
    const { permisos } = useAuth();
    const disponible = permisos.includes('planes_mantenimiento.consultar') || permisos.includes('gastos.consultar');
    const [abierto, abrir] = useState(false);
    const [datos, setDatos] = useState(null);
    const ref = useRef(null);
    const boton = useRef(null);
    const id = useId();

    useEffect(() => {
        if (!disponible) return;
        let abort;
        const actualizar = () => {
            if (document.hidden) return;
            abort?.abort();
            const consulta = new AbortController();
            abort = consulta;
            requestJson('/api/notificaciones', { signal: consulta.signal })
                .then(data => { if (!consulta.signal.aborted) setDatos(data); })
                .catch(() => { if (!consulta.signal.aborted) setDatos({ error: true }); });
        };
        actualizar();
        const intervalo = setInterval(actualizar, 60000);
        window.addEventListener('focus', actualizar);
        return () => {
            abort?.abort();
            clearInterval(intervalo);
            window.removeEventListener('focus', actualizar);
        };
    }, [disponible, activePath, abierto]);

    useEffect(() => {
        const nodo = ref.current;
        if (!abierto || !nodo) return;
        const fuera = event => { if (!ref.current?.contains(event.target)) abrir(false); };
        const escape = event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                abrir(false);
                boton.current?.focus();
            }
        };
        document.addEventListener('pointerdown', fuera);
        nodo.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', fuera);
            nodo.removeEventListener('keydown', escape);
        };
    }, [abierto, disponible]);

    if (!disponible) return null;
    const mantenimientos = datos?.mantenimientos ?? [];
    const costos = datos?.costos ?? [];
    const total = mantenimientos.length + costos.reduce((suma, grupo) => suma + grupo.cantidad, 0);

    return <div ref={ref} className="app-notificaciones">
        <button ref={boton} className="app-notificaciones-boton" type="button"
            aria-label={total ? `Notificaciones, ${total} pendientes` : 'Notificaciones'}
            aria-expanded={abierto} aria-controls={id} onClick={() => abrir(valor => !valor)}>
            <Bell size={21} aria-hidden="true" />
            {total > 0 && <span aria-hidden="true">{total > 99 ? '99+' : total}</span>}
        </button>
        {abierto && <section className="app-notificaciones-panel" id={id} aria-label="Notificaciones">
            <h2>Notificaciones</h2>
            {!datos && <IndicadorCarga etiqueta="Cargando avisos…" compacto />}
            {datos?.error && <p role="status">No se pudieron consultar los avisos.</p>}
            {datos && !datos.error && !total && <p>Sin avisos pendientes.</p>}
            {mantenimientos.length > 0 && <>
                <h3>Mantenimientos</h3>
                <ul>{mantenimientos.map(plan => <li key={plan.id}>
                    <a href={`#/planes-mantenimiento?detalle=${plan.id}`} onClick={() => abrir(false)}>
                        <strong>{plan.placa} · {plan.nombre}</strong>
                        <span data-vencido={plan.situacion === 'VENCIDO'}>{plan.situacion === 'VENCIDO'
                            ? `Vencido · ${kilometros.format(plan.kilometros_excedidos)} km excedidos`
                            : `Próximo · ${kilometros.format(plan.kilometros_restantes)} km restantes`}</span>
                    </a>
                </li>)}</ul>
            </>}
            {costos.length > 0 && <>
                <h3>Costos por resolver</h3>
                <ul>{costos.map(({ concepto, cantidad, desde, hasta }) => <li key={concepto}>
                    <a href={'#/costos-viaje?' + new URLSearchParams({ concepto, desde, hasta })} onClick={() => abrir(false)}>
                        <strong>{conceptosCosto[concepto] ?? concepto}</strong>
                        <span>{cantidad} {cantidad === 1 ? 'pendiente' : 'pendientes'}</span>
                    </a>
                </li>)}</ul>
            </>}
        </section>}
    </div>;
}
