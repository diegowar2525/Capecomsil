import { CatalogosInlineForm } from '../../../components/CatalogoConectado/CatalogosInlineForm.jsx';
import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { fields } from '../gastos.fields.js';
const descriptors = [{ name: 'id_categoria_gasto', label: 'Categoría', api: crearCatalogoApi('/api/categorias-gasto') }];

export function GastoForm(props) {
    return <CatalogosInlineForm {...props} fields={fields} descriptors={descriptors} />;
}
