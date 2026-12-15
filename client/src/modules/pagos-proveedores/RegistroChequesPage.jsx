import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BackButton } from '../../components/BackButton/BackButton.jsx';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { enlaceMes, periodoDesdeHash } from '../../domain/atajosResumen.js';
import { mostrarPeriodoMensual } from '../../domain/fechas.js';
import { dinero } from '../../domain/dinero.js';
import { requestJson } from '../../services/http.js';
import { HojaCheques } from './components/HojaCheques.jsx';
import { CalendarioCheques } from './components/CalendarioCheques.jsx';
import { SeguimientoCheques } from './components/SeguimientoCheques.jsx';
import { useRouteHash } from '../../app/useLocation.js';

const ruta = '/registro-cheques';
const api = '/api/pagos-proveedor/registro-cheques';
const claveMes = 'capecomsil.registro-cheques.mes';
const mostrarGrupo = meses => meses.map(mes => mostrarPeriodoMensual(mes)).join(' · ');

export function RegistroChequesPage() {
    const hash = useRouteHash();
    const solicitado = periodoDesdeHash(hash)?.mes;
    const [periodos, setPeriodos] = useState(null);
    const [recordado, recordar] = useState(() => sessionStorage.getItem(claveMes));
    const meses = periodos?.meses ?? [];
    const mes = [solicitado, recordado].find(valor => meses.includes(valor)) ?? meses[0];
    const periodo = mostrarPeriodoMensual(mes);
    const filtros = new URLSearchParams(hash.split('?')[1]);
    const vistaActiva = filtros.get('vista') ?? (filtros.has('cheque') ? 'calendario' : 'seguimiento');
    const lista = vistaActiva === 'lista';
    const seguimiento = !lista && vistaActiva !== 'calendario';
    const vista = seguimiento ? {} : { vista: vistaActiva };
    const posicion = meses.indexOf(mes);
    const anterior = meses[posicion - 1];
    const siguiente = posicion < 0 ? undefined : meses[posicion + 1];
    const inicioSeguimiento = Math.max(0, Math.floor(posicion / 3) * 3);
    const mesesVisibles = meses.slice(inicioSeguimiento, inicioSeguimiento + 3);
    const rangoSeguimiento = mostrarGrupo(mesesVisibles);
    const gruposMeses = seguimiento ? meses.filter((_, i) => i % 3 === 0) : meses;
    const cambiarMes = destino => { window.location.hash = enlaceMes(ruta, destino, vista); };
    const [consulta, setConsulta] = useState(null);
    const { cheques = null, error = '' } = consulta && consulta.mes === mes ? consulta : {};
    const barra = useRef(null);
    const mesPosicionado = useRef(null);
    useEffect(() => {
        const abort = new AbortController();
        requestJson(api + '/meses', { signal: abort.signal })
            .then(meses => { if (!abort.signal.aborted) setPeriodos({ meses }); })
            .catch(error => { if (!abort.signal.aborted) setPeriodos({ error: error.message }); });
        return () => abort.abort();
    }, []);
    useEffect(() => {
        const nav = barra.current;
        const enlace = nav?.querySelector('[aria-current]');
        if (!enlace) return;
        const left = nav.scrollLeft + enlace.getBoundingClientRect().left - nav.getBoundingClientRect().left
            - (nav.clientWidth - enlace.offsetWidth) / 2;
        const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        nav.scrollTo({ left, behavior: mesPosicionado.current && !reducirMovimiento ? 'smooth' : 'instant' });
        mesPosicionado.current = mes;
    }, [mes]);
    useEffect(() => {
        if (!mes) return;
        sessionStorage.setItem(claveMes, mes);
        recordar(mes);
        if (seguimiento) return;
        const abort = new AbortController();
        requestJson(api + '?' + new URLSearchParams({ mes }), { signal: abort.signal })
            .then(filas => { if (!abort.signal.aborted) setConsulta({ mes, cheques: filas }); })
            .catch(fallo => { if (!abort.signal.aborted) setConsulta({ mes, error: fallo.message }); });
        return () => abort.abort();
    }, [mes, seguimiento]);
    const total = (cheques ?? []).reduce((suma, cheque) => suma + Math.round(Number(cheque.importe) * 100), 0) / 100;
    const chequeAbierto = cheques?.find(cheque =>
        cheque.numero_cheque === filtros.get('cheque') && cheque.fecha_pago === filtros.get('fecha') &&
        String(cheque.id_proveedor) === filtros.get('proveedor'));
    function actualizarAjuste(id, ajuste) {
        setConsulta(previa => previa?.cheques ? { ...previa, cheques: previa.cheques.map(cheque => ({
            ...cheque, facturas: cheque.facturas.map(factura => factura.id_factura === id
                ? { ...factura, ...ajuste, saldo: '0.00', dias_atraso: 0 } : factura)
        })) } : previa);
    }

    return <section className="registro-cheques" data-seguimiento={seguimiento}>
        <div className="registro-cheques-cabecera">
            <BackButton label="Volver a Pagos a proveedores" onClick={() => { window.location.hash = '#/pagos-proveedores'; }} />
            <PageHeader title="Calendario de cheques" subtitle={seguimiento ? rangoSeguimiento : periodo} extraActions={mes && (
                <nav className="registro-cheques-vistas" aria-label="Vista de cheques">
                    <a href={enlaceMes(ruta, mes)} aria-current={seguimiento ? 'page' : undefined}>Seguimiento</a>
                    <a href={enlaceMes(ruta, mes, { vista: 'calendario' })} aria-current={vistaActiva === 'calendario' ? 'page' : undefined}>Calendario</a>
                    <a href={enlaceMes(ruta, mes, { vista: 'lista' })} aria-current={lista ? 'page' : undefined}>Lista</a>
                </nav>
            )} />
        </div>
        <div className="registro-cheques-hoja" data-seguimiento={seguimiento}>
            {mes && <div className="registro-cheques-navegacion" data-seguimiento={seguimiento}>
                {!seguimiento && <button type="button" aria-label="Mes anterior" disabled={!anterior} onClick={() => cambiarMes(anterior)}>
                    <ChevronLeft size={18} aria-hidden="true" />
                </button>}
                <nav ref={barra} className="registro-cheques-meses" aria-label={seguimiento ? 'Grupos de meses' : 'Meses del calendario'}>
                    {gruposMeses.map((destino, i) => <a key={destino} href={enlaceMes(ruta, destino, vista)}
                        aria-current={(seguimiento ? mesesVisibles[0] : mes) === destino ? 'page' : undefined}>
                        {seguimiento ? mostrarGrupo(meses.slice(i * 3, i * 3 + 3)) : mostrarPeriodoMensual(destino)}
                    </a>)}
                </nav>
                {!seguimiento && <button type="button" aria-label="Mes siguiente" disabled={!siguiente} onClick={() => cambiarMes(siguiente)}>
                    <ChevronRight size={18} aria-hidden="true" />
                </button>}
            </div>}
            {periodos?.error || (!seguimiento && error) ? <p role="alert">{periodos?.error || error}</p>
                : periodos && !mes ? <p>Sin meses con cheques registrados.</p>
                : seguimiento && mes ? <>
                    <nav className="registro-cheques-flechas-hoja" aria-label="Navegación entre bloques">
                        <button type="button" aria-label="Bloque anterior" disabled={inicioSeguimiento === 0}
                            onClick={() => cambiarMes(meses[inicioSeguimiento - 3])}><ChevronLeft size={18} aria-hidden="true" /></button>
                        <span>{rangoSeguimiento}</span>
                        <button type="button" aria-label="Bloque siguiente" disabled={!meses[inicioSeguimiento + 3]}
                            onClick={() => cambiarMes(meses[inicioSeguimiento + 3])}><ChevronRight size={18} aria-hidden="true" /></button>
                    </nav>
                    <SeguimientoCheques mes={mes} meses={meses} inicio={inicioSeguimiento} api={api} cambiarMes={cambiarMes} />
                </>
                : cheques == null ? <p role="status">Cargando cheques…</p>
                : lista ? <HojaCheques key={mes} cheques={cheques} periodo={periodo} total={total} />
                    : <>
                        <CalendarioCheques key={mes + hash} mes={mes} cheques={cheques} chequeAbierto={chequeAbierto}
                            alAjustar={actualizarAjuste} />
                        <p className="registro-cheques-total">{cheques.length ? 'Total del mes' : 'Sin cheques registrados'} <strong>{dinero(total)}</strong></p>
                    </>}
        </div>
    </section>;
}
