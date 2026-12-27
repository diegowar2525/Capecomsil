import { CatalogoConectado } from '../../../components/CatalogoConectado/CatalogoConectado.jsx';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { RowActions } from '../../../components/RowActions/RowActions.jsx';
import { vigenciaEditable } from '../../../domain/vigencias.js';

const accionesVigencia = ['edit', 'vigencias', 'delete'];

export function ConfiguracionVigente({ definition, controller }) {
    const campos = definition.columns.filter(({ table, key }) => table && key !== 'situacion');
    const renderSummary = (registros, { actions, open, allowed }) => {
        if (controller.loading) return <IndicadorCarga etiqueta="Cargando parámetros…" />;
        if (controller.error) return <>
            <FormNotice variant="error">{controller.error}</FormNotice>
            <button type="button" className="btn btn-outline" onClick={controller.recargar}>Reintentar</button>
        </>;
        const vigente = registros.find(vigenciaEditable);
        const opciones = actions.filter(action => accionesVigencia.includes(action.id) && allowed(action, vigente));
        return <section aria-label="Vigencia actual">
            <div className="configuracion-vigente-cabecera">
                <h3>Vigencia actual</h3>
                <RowActions actions={opciones} onAction={action => open(action, vigente?.[definition.rowKey])} />
            </div>
            {vigente ? <dl className="catalogo-detalle__campos">
                {campos.map(({ key, label, render, renderDetail }) => <div className="catalogo-detalle__campo" key={key}>
                    <dt>{label}</dt>
                    <dd>{(renderDetail ?? render)?.(vigente) ?? vigente[key] ?? '—'}</dd>
                </div>)}
            </dl> : <p className="detalle-sin-dato">Sin vigencia actual.</p>}
        </section>;
    };
    return <CatalogoConectado definition={{ ...definition, showList: false }}
        controller={{ ...controller, renderSummary }} headerLevel="h2" />;
}
