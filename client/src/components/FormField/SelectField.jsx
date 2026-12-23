import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { compararOpciones, normalizar } from '../../domain/catalogoFiltros.js';

function NativeSelect({ options, emptyLabel, ...props }) {
    return <select {...(props.value === undefined ? { defaultValue: '' } : {})} {...props}>
        {!props.multiple && emptyLabel != null && <option value="">{emptyLabel}</option>}
        {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select>;
}

export function SelectField({ searchable = false, label, options, className = 'form-select', ...props }) {
    const ordenadas = useMemo(() => [...options].sort(compararOpciones), [options]);
    return searchable && !props.multiple
        ? <SearchableSelect {...props} options={ordenadas} className={className} label={label} />
        : <NativeSelect {...props} options={ordenadas} className={className} />;
}

function SearchableSelect({ id, label, options, emptyLabel, value, defaultValue = '', className, onChange, onInvalid, ...props }) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [active, setActive] = useState(-1);
    const [localValue, setLocalValue] = useState(defaultValue);
    const root = useRef(null);
    const trigger = useRef(null);
    const input = useRef(null);
    const native = useRef(null);
    const list = useRef(null);
    const menu = useRef(null);
    const selected = String(value ?? localValue);
    const selectedLabel = options.find(option => String(option.value) === selected)?.label ?? emptyLabel;
    const query = normalizar(search);
    const visibles = options.filter(option => normalizar(option.label).includes(query));
    if (!query && emptyLabel != null) visibles.unshift({ value: '', label: emptyLabel });
    const current = visibles[active];
    const listId = id + '-options';

    const close = (focus = false) => {
        setOpen(false);
        if (focus) trigger.current?.focus();
    };

    const show = () => {
        setSearch('');
        setActive(-1);
        setOpen(true);
    };

    useLayoutEffect(() => {
        if (!open) return;
        const place = event => {
            if (event?.target instanceof Node && menu.current?.contains(event.target)) return;
            const anchor = trigger.current;
            const popup = menu.current;
            if (!anchor || !popup) return;
            if (typeof popup.showPopover === 'function' && !popup.matches(':popover-open')) popup.showPopover();
            const bounds = anchor.getBoundingClientRect();
            const margin = 12;
            const gap = 4;
            const viewport = document.documentElement;
            const modal = anchor.closest('.modal-body')?.getBoundingClientRect();
            if (bounds.bottom <= (modal?.top ?? 0) || bounds.top >= (modal?.bottom ?? viewport.clientHeight)) {
                setOpen(false);
                return;
            }
            const below = viewport.clientHeight - bounds.bottom - margin - gap;
            const above = bounds.top - margin - gap;
            const opensAbove = below < 240 && above > below;
            popup.style.setProperty('--select-menu-anchor-width', `${bounds.width}px`);
            const left = Math.max(margin, Math.min(bounds.left, viewport.clientWidth - popup.offsetWidth - margin));
            popup.style.setProperty('--select-menu-left', `${left}px`);
            popup.style.setProperty('--select-menu-top', `${bounds.bottom + gap}px`);
            popup.style.setProperty('--select-menu-bottom', `${viewport.clientHeight - bounds.top + gap}px`);
            popup.style.setProperty('--select-menu-space', `${Math.max(0, opensAbove ? above : below)}px`);
            popup.dataset.arriba = String(opensAbove);
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open, search, options]);

    useEffect(() => {
        if (!open) return;
        input.current?.focus({ preventScroll: true });
        function dismiss(event) {
            if (!root.current?.contains(event.target)) setOpen(false);
        }
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [open]);

    useEffect(() => {
        if (active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const elegir = option => {
        if (!option || option.disabled) return;
        const next = String(option.value);
        if (next !== native.current.value) {
            native.current.value = next;
            native.current.dispatchEvent(new Event('change', { bubbles: true }));
        }
        close(true);
    };

    const navegar = event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            elegir(current ?? visibles.find(option => !option.disabled));
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            let next = active < 0 && step < 0 ? visibles.length - 1 : active + step;
            while (visibles[next]?.disabled) next += step;
            if (visibles[next]) setActive(next);
        }
    };

    return <div className="select-buscable" ref={root}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
        <select {...props} ref={native} className="select-buscable-nativo" tabIndex={-1} aria-hidden="true" value={selected}
            onInvalid={event => { event.preventDefault(); show(); onInvalid?.(event); }}
            onChange={event => { setLocalValue(event.target.value); onChange?.(event); }}>
            {emptyLabel != null && <option value="">{emptyLabel}</option>}
            {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
        </select>
        <button type="button" id={id} ref={trigger} className={className + ' select-buscable-boton'} disabled={props.disabled}
            aria-label={selectedLabel ? label + ': ' + selectedLabel : label} aria-expanded={open}
            aria-controls={open ? listId : undefined} aria-haspopup="listbox"
            onClick={() => open ? close() : show()}
            onKeyDown={event => {
                if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                    event.preventDefault();
                    show();
                }
            }}>
            <span>{selectedLabel}</span><ChevronDown size={16} aria-hidden="true" />
        </button>
        {open && <div className="select-buscable-menu" popover="manual" ref={menu}>
            <input ref={input} type="search" className="form-control" role="combobox" aria-label={'Buscar opciones de ' + label}
                aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
                aria-activedescendant={current ? listId + '-' + active : undefined}
                placeholder="Escribe para buscar…" value={search}
                onChange={event => { setSearch(event.target.value); setActive(-1); }} onKeyDown={navegar} />
            <div ref={list} id={listId} role="listbox" aria-label={label} className="select-buscable-opciones">
                {visibles.map((option, index) => <div key={option.value} id={listId + '-' + index}
                    role="option" aria-selected={String(option.value) === selected} aria-disabled={option.disabled || undefined}
                    className={index === active ? 'select-buscable-activa' : undefined}
                    onMouseDown={event => event.preventDefault()} onClick={() => elegir(option)}>{option.label}</div>)}
            </div>
            {!visibles.length && <small role="status">No hay opciones que coincidan.</small>}
        </div>}
    </div>;
}
