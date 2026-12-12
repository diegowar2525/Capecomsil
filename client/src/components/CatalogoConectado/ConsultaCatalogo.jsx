import { limitesMes, periodoDesdeHash } from '../../domain/atajosResumen.js';
import { useEffect, useMemo, useState } from 'react';
import { CatalogoConectado } from './CatalogoConectado.jsx';
import { CatalogoForm } from './CatalogoForm.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { useForm } from '../../hooks/useForm.js';
import { prepararCampos, valoresIniciales } from '../../domain/catalogo.js';
import { AccionesInformeContext } from '../InformeConsulta/AccionesInformeContext.js';
import './consulta-catalogo.css';

function Resultado({ definition, params, toolbar, options }) {
    const api = useMemo(
        () => ({
            ...definition.api,
            listar: (signal) =>
                params ? definition.api.buscar(params, signal) : Promise.resolve([])
        }),
        [definition.api, params]
    );
    const controller = useCatalogo(api, definition.rowKey);
    return (
        <CatalogoConectado
            definition={definition}
            controller={{
                ...controller,
                toolbar,
                renderFooter: (data) =>
                    params &&
                    definition.Footer && (
                        <definition.Footer
                            params={params}
                            options={options}
                            data={data}
                            loading={controller.loading}
                            error={controller.error}
                        />
                    ),
                renderSummary: (data) =>
                    params &&
                    definition.Summary && (
                        <definition.Summary
                            params={params}
                            options={options}
                            data={data}
                            loading={controller.loading}
                            error={controller.error}
                        />
                    )
            }}
        />
    );
}
export function ConsultaCatalogo({ definition, fields }) {
    const prepararConsulta = values => {
        const params = prepararCampos(fields, values);
        for (const name of ['fecha_desde', 'fecha_hasta']) {
            if (params[name]) {
                const limites = limitesMes(params[name]);
                if (!limites) throw new Error('Selecciona un mes válido.');
                params[name] = limites[name];
            }
        }
        if (params.fecha_desde > params.fecha_hasta) throw new Error('El mes inicial debe ser anterior o igual al final.');
        return params;
    };
    const [initialValues] = useState(() => {
        const periodo = periodoDesdeHash();
        return { ...valoresIniciales(fields), ...(periodo ? { fecha_desde: periodo.mes, fecha_hasta: periodo.mes } : {}) };
    });
    const [params, setParams] = useState(() => periodoDesdeHash() ? prepararConsulta(initialValues) : null);
    const [options, setOptions] = useState({});
    const [error, setError] = useState('');
    const [printTarget, setPrintTarget] = useState(null);
    useEffect(() => {
        const abort = new AbortController();
        definition.api
            .opciones?.(abort.signal, 'search')
            .then(setOptions)
            .catch((failure) => {
                if (!abort.signal.aborted) setError(failure.message);
            });
        return () => abort.abort();
    }, [definition.api]);
    const form = useForm({
        initialValues,
        prepare: prepararConsulta,
        onSubmit: async (values) => setParams(values)
    });
    const dateFields = ['fecha_desde', 'fecha_hasta']
        .map(name => fields.find(field => field.name === name))
        .filter(Boolean);
    const otherFields = fields.filter(field => !dateFields.includes(field));
    const formProps = {
        values: form.values,
        change: form.change,
        catalogos: options,
        saving: form.saving
    };
    const toolbar = (
        <form className="consulta-form" onSubmit={form.submit}>
            <div className="consulta-filtros">
                {dateFields.length > 0 && (
                    <div className="consulta-filtros-periodo" role="group" aria-label="Período de consulta">
                        <CatalogoForm fields={dateFields.map(field => ({ ...field, type: 'month', min: '1900-01', max: '2199-12',
                            label: field.name === 'fecha_desde' ? 'Desde el mes' : 'Hasta el mes' }))} {...formProps} />
                    </div>
                )}
                {otherFields.length > 0 && (
                    <div className="consulta-filtros-criterios">
                        <CatalogoForm fields={otherFields} {...formProps} />
                    </div>
                )}
                <div className="consulta-filtros-acciones">
                    <button className="btn btn-primary" type="submit">
                        Consultar
                    </button>
                    <div ref={setPrintTarget} className="consulta-filtros-impresion" />
                </div>
            </div>
            {(error || form.error) && <p role="alert">{error || form.error}</p>}
            {!params && (
                <p role="status">
                    Seleccione los criterios y pulse Consultar para cargar los registros.
                </p>
            )}
        </form>
    );
    return (
        <AccionesInformeContext.Provider value={printTarget}>
            <Resultado
                key={JSON.stringify(params)}
                definition={definition}
                params={params}
                toolbar={toolbar}
                options={options}
            />
        </AccionesInformeContext.Provider>
    );
}
