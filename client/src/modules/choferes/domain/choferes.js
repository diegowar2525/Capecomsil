import { prepararCampos } from '../../../domain/catalogo.js';
import { camposFicha, fields } from '../choferes.fields.js';

export const prepare = (values, _catalogos, registro) => prepararCampos(registro ? camposFicha : fields, values);
