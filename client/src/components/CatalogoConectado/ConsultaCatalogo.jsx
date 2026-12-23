import { limitesMes, periodoDesdeHash } from '../../domain/atajosResumen.js';
import { mesActual } from '../../domain/fechas.js';
import { useEffect, useMemo, useState } from 'react';
import { CatalogoConectado } from './CatalogoConectado.jsx';
import { CatalogoForm } from './CatalogoForm.jsx';
import { PageHeader } from '../PageHeader/PageHeader.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { useForm } from '../../hooks/useForm.js';
import { prepararCampos, valoresIniciales } from '../../domain/catalogo.js';
import { AccionesInformeContext } from '../InformeConsulta/AccionesInformeContext.js';

function Resultado({ definition, params, options }) {
    const api = useMemo(
        () => ({
            ...definition.api,
            listar: (signal) => definition.api.buscar(params, signal)
        }),
        [definition.api, params]
    );
    const controller = useCatalogo(api, definition.rowKey);
    return (
        <CatalogoConectado
            definition={definition}
            showHeader={false}
            controller={{
                ...controller,
                renderFooter: (data) =>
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
function prepararConsulta(fields, values) {
    try {
        const params = prepararCampos(fields, values);
        for (const name of ['fecha_desde', 'fecha_hasta']) {
            if (params[name]) {
                const limites = limitesMes(params[name]);
                if (!limites) throw new Error('Selecciona un mes válido.');
                params[name] = limites[name];
            }
        }
        if (params.fecha_desde > params.fecha_hasta) throw new Error('El mes inicial debe ser anterior o igual al final.');
        return { params, errorFiltros: '' };
    } catch (failure) {
        return { params: null, errorFiltros: failure.message };
    }
}

export function ConsultaCatalogo({ definition, fields }) {
    const [initialValues] = useState(() => {
        const mes = periodoDesdeHash()?.mes ?? mesActual();
        const values = valoresIniciales(fields);
        for (const name of ['fecha_desde', 'fecha_hasta']) {
            if (Object.hasOwn(values, name)) values[name] = mes;
        }
        if (definition.initialFilters) Object.assign(values,definition.initialFilters());
        return values;
    });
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
    const { values, change } = useForm({ initialValues });
    const { params, errorFiltros } = useMemo(() => prepararConsulta(fields, values), [fields, values]);
    const dateFields = ['fecha_desde', 'fecha_hasta']
        .map(name => fields.find(field => field.name === name))
        .filter(Boolean);
    const otherFields = fields.filter(field => !dateFields.includes(field));
    const formProps = {
        values,
        change,
        catalogos: options
    };
    const toolbar = (
        <div className="consulta-form">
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
                    <div ref={setPrintTarget} className="consulta-filtros-impresion" />
                </div>
            </div>
            {(errorFiltros || error) && <p role="alert">{errorFiltros || error}</p>}
        </div>
    );
    return (
        <section>
            <PageHeader title={definition.page.title} subtitle={definition.page.subtitle} />
            {toolbar}
            <AccionesInformeContext.Provider value={printTarget}>
                {params && <Resultado
                    key={JSON.stringify(params)}
                    definition={definition}
                    params={params}
                    options={options}
                />}
            </AccionesInformeContext.Provider>
        </section>
    );
}
