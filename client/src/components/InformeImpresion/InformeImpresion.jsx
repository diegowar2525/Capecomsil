import { mostrarValorTemporal, mostrarFechaHora } from '../../domain/fechas.js';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import logo from '../../assets/brand/capecomsil.png';
import icono from '../../assets/brand/icono.png';

export function TablaInforme({ columns, groups, rows, totals, totalLabel = 'Total', fillHeight = false, empty = 'No hay registros para este período.' }) {
    return <div className={`informe-tabla-scroll${fillHeight ? ' informe-tabla-rellena' : ''}`}><table className="informe-tabla">
        {groups?.map(({ label, span, tone }) => <colgroup key={label} span={span} data-tono={tone} />)}
        <thead>{groups && <tr className="informe-grupos">{groups.map(({ label, span, tone }) =>
            <th key={label} colSpan={span} scope="colgroup" data-tono={tone}>{label}</th>)}</tr>}<tr>{columns.map(column => <th key={column.key} scope="col" className={column.numeric ? 'importe' : ''}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map((row, index) => <tr key={row.id_factura ?? row.id_gasolinera ?? `fila-${index}`}>
            {columns.map(column => {
                const colSpan = column.colSpan?.(row);
                if (colSpan === 0) return null;
                return <td key={column.key} colSpan={colSpan} className={column.numeric ? 'importe' : ''}>
                    {column.format ? column.format(row[column.key], row) : mostrarValorTemporal(column, row[column.key])}
                </td>;
            })}
        </tr>) : <tr><td colSpan={columns.length}>{empty}</td></tr>}
            {fillHeight && <tr className="informe-tabla-espacio" aria-hidden="true"><td colSpan={columns.length} /></tr>}
        </tbody>
        {totals && <tfoot className="reporte-totales"><tr>{columns.map((column, index) => <td key={column.key} className={column.numeric ? 'importe' : ''}>
            {column.totalLabel ?? (index === 0 ? totalLabel : totals[column.key] != null ? (column.format ? column.format(totals[column.key], totals) : totals[column.key]) : '—')}
        </td>)}</tr></tfoot>}
    </table></div>;
}

// El portal evita imprimir el menú, modales o solo la página visible de una tabla.
// Se imprime el conjunto completo cargado para el informe seleccionado.
export function InformeImpresion({ title, subtitle, generatedAt, children, disabled = false, orientation = 'portrait', inlineHeading = false, autoPrint = false, onPrinted, heading = 'INFORME DE GESTIÓN', footer = 'Documento de consulta interna · Fin del informe' }) {
    const [printing, setPrinting] = useState(false);
    const [error, setError] = useState('');
    const automaticStarted = useRef(false);
    const print = async (isCancelled = () => false) => {
        setPrinting(true); setError('');
        const previousTitle = document.title;
        try {
            const images = [...document.querySelectorAll('.informe-impresion img')];
            await Promise.all(images.map(img => img.decode()));
            await document.fonts?.ready;
            if (isCancelled()) return;
            document.title = `Capecomsil - ${title} - ${subtitle}`;
            window.print();
            onPrinted?.();
        } catch { setError('No se pudo preparar la impresión. Inténtalo de nuevo.'); }
        finally { document.title = previousTitle; setPrinting(false); }
    };
    useEffect(() => {
        if (!autoPrint || disabled) return;
        let cancelled = false;
        queueMicrotask(() => {
            if (cancelled || automaticStarted.current) return;
            automaticStarted.current = true;
            print(() => cancelled);
        });
        return () => { cancelled = true; };
        // Una impresión automática por documento, incluso con StrictMode.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoPrint, disabled]);
    return <>
        {(!autoPrint || error) && <button type="button" className="btn-icon btn-icon-print informe-print-button" title="Imprimir / PDF" aria-label="Imprimir / PDF" aria-busy={printing} disabled={disabled || printing} onClick={() => print()}>
            <Printer size={18} aria-hidden="true" />
        </button>}
        {error && <p role="alert">{error}</p>}
        {!disabled && createPortal(<article className={`informe-impresion${orientation === 'landscape' ? ' informe-impresion-horizontal' : ''}`} aria-hidden="true">
            <header className="informe-membrete"><img src={logo} alt="Capecomsil S.A. — Transporte de combustible" />
                <div><span>{heading}</span><p>Valores expresados en USD</p></div></header>
            <div className={`informe-titulo${inlineHeading ? ' informe-titulo-linea' : ''}`}><h1>{title}</h1><p>{subtitle}</p>
                <small>Emitido: {mostrarFechaHora(generatedAt)} · Ecuador</small></div>
            {children}
            <footer className="informe-pie"><img src={icono} alt="" /><span>Capecomsil S.A. · {footer}</span></footer>
        </article>, document.body)}
    </>;
}
