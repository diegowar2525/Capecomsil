import { FormField } from '../FormField/FormField.jsx';
import { campoVisible, valoresIniciales } from '../../domain/catalogo.js';
import { fechaUnMesDespues } from '../../domain/fechas.js';

export function CatalogoForm({ fields, values, change, saving, catalogos = {}, renderField }) {
    const set = (name, value) => change({ target: { name, value } });
    const updateChild = (field, index, event) => {
        const { name, value, type, checked, multiple, selectedOptions } = event.target;
        const next =
            type === 'checkbox'
                ? checked
                : multiple
                    ? Array.from(selectedOptions, (option) => option.value)
                    : value;
        set(
            field.name,
            index === null
                ? { ...values[field.name], [name]: next }
                : values[field.name].map((row, i) => (i === index ? { ...row, [name]: next } : row))
        );
    };
    return (
        <div className="form-grid">
            {fields
                .filter((field) => campoVisible(field, values))
                .map((field) => {
                    const custom = renderField?.(field);
                    if (custom) return <div key={field.name} className={`form-field-wrapper${field.type === 'textarea' ? ' form-field-wrapper--wide' : ''}`}>{custom}</div>;
                    if (field.type === 'rows' || field.type === 'group')
                        return (
                            <fieldset key={field.name} className="form-section" disabled={saving}>
                                <legend>{field.label}</legend>
                                {field.type === 'group' ? (
                                    <CatalogoForm
                                        fields={field.fields}
                                        values={values[field.name] ?? {}}
                                        change={(event) => updateChild(field, null, event)}
                                        saving={saving}
                                        catalogos={catalogos}
                                    />
                                ) : (
                                    <>
                                        {(values[field.name] ?? []).map((row, index) => (
                                            <fieldset key={index} className="form-item-card">
                                                <legend>
                                                    {field.label} {index + 1}
                                                </legend>
                                                <CatalogoForm
                                                    fields={index < field.persistedCount
                                                        ? field.fields.map(child => field.immutableFields?.includes(child.name)
                                                            ? { ...child, disabled: true }
                                                            : child)
                                                        : field.fields}
                                                    values={row}
                                                    change={(event) =>
                                                        updateChild(field, index, event)
                                                    }
                                                    saving={saving}
                                                    catalogos={catalogos}
                                                />
                                                {!(index < field.persistedCount) && <button
                                                    type="button"
                                                    className="btn btn-outline"
                                                    disabled={
                                                        saving ||
                                                        values[field.name].length <=
                                                        (field.minRows ?? 0)
                                                    }
                                                    onClick={() =>
                                                        set(
                                                            field.name,
                                                            values[field.name].filter(
                                                                (_, i) => i !== index
                                                            )
                                                        )
                                                    }
                                                >
                                                    Quitar
                                                </button>}
                                            </fieldset>
                                        ))}
                                        <button
                                            type="button"
                                            className="btn btn-outline"
                                            disabled={saving || field.disableAdd}
                                            onClick={() =>
                                                set(field.name, [
                                                    ...(values[field.name] ?? []),
                                                    valoresIniciales(field.fields)
                                                ])
                                            }
                                        >
                                            Agregar {field.label.toLowerCase()}
                                        </button>
                                    </>
                                )}
                            </fieldset>
                        );
                    const {
                        when: _when,
                        source,
                        defaultChecked,
                        defaultValue,
                        unMesDespuesDe,
                        requiredWhen,
                        labelKey: _labelKey,
                        field: _field,
                        operator: _operator,
                        rangeLabel: _rangeLabel,
                        ...props
                    } = field;
                    const required = Boolean(
                        field.required ||
                        (requiredWhen && values[requiredWhen.field] === requiredWhen.value)
                    );
                    const label = field.label.replace(/\s*\(opcional\)/gi, '');
                    const optional =
                        !required &&
                        field.type !== 'checkbox' &&
                        !field.disabled &&
                        !field.readOnly;
                    return (
                        <div
                            key={field.name}
                            className={
                                field.type === 'checkbox'
                                    ? 'form-checkbox-wrapper'
                                    : field.type === 'textarea'
                                        ? 'form-field-wrapper form-field-wrapper--wide'
                                        : 'form-field-wrapper'
                            }
                        >
                            <FormField
                                {...props}
                                label={optional ? `${label} (opcional)` : label}
                                required={required}
                                disabled={saving || field.disabled}
                                onChange={change}
                                options={source ? (catalogos[source] ?? []) : field.options}
                                {...(field.type === 'checkbox'
                                    ? { checked: values[field.name] ?? defaultChecked ?? false }
                                    : {
                                        value:
                                            unMesDespuesDe
                                                ? values[field.name] || fechaUnMesDespues(values[unMesDespuesDe])
                                                : values[field.name] ?? defaultValue ?? (field.multiple ? [] : '')
                                    })}
                            />
                        </div>
                    );
                })}
        </div>
    );
}
