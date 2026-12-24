import { useEffect, useRef, useState } from 'react';
import { formatNumeric, numericError, parseNumeric } from './numeric.js';

export function NumericInput({ id, name, value = '', onChange, unit, money = false, grouping = true, dotThousands = false, decimals = 2, min, max, step, required, onBlur, onFocus, ...props }) {
    const input = useRef(null);
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const [touched, setTouched] = useState(false);
    const [invalidDraft, setInvalidDraft] = useState(false);
    const [previousValue, setPreviousValue] = useState(value);
    if (previousValue !== value) {
        setPreviousValue(value);
        if (!editing) { setInvalidDraft(false); setTouched(false); }
    }
    const raw = editing || invalidDraft ? draft : String(value ?? '');
    const parsed = parseNumeric(raw, { dotThousands: dotThousands && (editing || invalidDraft) });
    const error = numericError(parsed, { min, max, step, required, decimals });
    useEffect(() => { input.current?.setCustomValidity(error); }, [error]);
    const description = [props['aria-describedby'], unit ? `${id}-unit` : '', touched && error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
    return <>
        <div className={`numeric-input${money ? ' numeric-input--money' : ''}${unit ? ' numeric-input--unit' : ''}`}>
            {money && <span className="numeric-input__prefix" aria-hidden="true">$</span>}
            <input {...props} ref={input} id={id} name={name} type="text" inputMode={decimals ? 'decimal' : 'numeric'} required={required}
                className="form-control" aria-describedby={description} aria-invalid={touched && !!error}
                value={editing || invalidDraft ? draft : formatNumeric(value, decimals, money, grouping)}
                onFocus={event => { setDraft(invalidDraft ? draft : String(value ?? '').replace('.', ',')); setEditing(true); onFocus?.(event); }}
                onChange={event => {
                    const next = event.target.value;
                    const parsedNext = parseNumeric(next, { dotThousands });
                    const nextError = numericError(parsedNext, { min, max, step, required, decimals });
                    setDraft(next);
                    setInvalidDraft(!!nextError);
                    event.target.setCustomValidity(nextError);
                    if (parsedNext !== null) onChange?.({ target: { name, type: 'text', value: parsedNext } });
                }}
                onBlur={event => { setEditing(false); setTouched(true); setInvalidDraft(!!error); onBlur?.(event); }}
                onInvalid={event => { event.preventDefault(); setTouched(true); }} />
            {unit && <span id={`${id}-unit`} className="numeric-input__suffix">{unit}</span>}
        </div>
        {touched && error && <small id={`${id}-error`} className="numeric-input__error" role="alert">{error}</small>}
    </>;
}
