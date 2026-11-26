import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { fields } from '../gastos.fields.js';
export function GastoForm({ form, catalogos, saving }) {
 return <CatalogoForm fields={fields} values={form.values} change={form.change} saving={saving} catalogos={catalogos} />;
}
