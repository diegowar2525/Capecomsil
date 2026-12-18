import { CatalogosInlineForm } from '../../../components/CatalogoConectado/CatalogosInlineForm.jsx';
import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { fields } from '../pagos.fields.js';

const descriptors = [{ name: 'id_banco', label: 'Banco', api: crearCatalogoApi('/api/bancos') }];

export function CobroForm(props) {
    return <CatalogosInlineForm fields={fields} {...props} descriptors={descriptors} />;
}
