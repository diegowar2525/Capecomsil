import { LineasCompra } from '../../facturas-proveedores/FacturaForm.jsx';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { servicioInicial } from '../domain/formulario.js';

export function FacturaMantenimientoForm({ field, factura, trabajo, change, saving, catalogos }) {
    const values = factura ?? {};
    const servicio = {...servicioInicial(trabajo),...values.detalles?.[0],tipo_concepto:'SERVICIO',descripcion:trabajo ?? ''};
    const setFactura = next => change({target:{name:'factura',value:next}});
    const changeHeader = event => setFactura({...values,[event.target.name]:event.target.value});
    return <fieldset className="form-section" disabled={saving}>
        <legend>Factura</legend>
        <CatalogoForm fields={field.fields.filter(item=>item.name !== 'detalles')} values={values} change={changeHeader} saving={saving} catalogos={catalogos} />
        <LineasCompra taller filas={[servicio,...(values.detalles ?? []).slice(1)]}
            catalogos={catalogos} saving={saving} setFilas={detalles=>setFactura({...values,detalles})}/>
    </fieldset>;
}
