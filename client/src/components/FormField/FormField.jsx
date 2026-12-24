import { useId } from 'react';
import { SelectField } from './SelectField.jsx';
import { numericOptions } from '../NumericInput/numeric.js';
import { NumericInput } from '../NumericInput/NumericInput.jsx';
import { ejemploCampo } from '../../domain/ejemplosCampos.js';

export function FormField({ name, label, type = 'text', options = [], searchable = true, numeric, ...props }) {
    const id = useId();
    return (
        <div className="form-group">
            <label htmlFor={id} className="form-label">{label}</label>
            {type === 'select' ? (
                <SelectField id={id} name={name} label={label} options={options} searchable={searchable}
                    emptyLabel="Seleccionar…" {...props} />
            ) : type === 'number' || type === 'money' ? (
                <NumericInput id={id} name={name}
                    {...numericOptions({ name, step: props.step, numeric: type === 'money' ? { ...numeric, money: true } : numeric })}
                    {...props} />
            ) : type === 'textarea' ? (
                <textarea id={id} name={name} className="form-control" placeholder={ejemploCampo(name, type)} {...props} />
            ) : (
                <input id={id} name={name} type={type} className={type === 'checkbox' ? undefined : 'form-control'} placeholder={ejemploCampo(name, type)} {...props} />
            )}
        </div>
    );
}
