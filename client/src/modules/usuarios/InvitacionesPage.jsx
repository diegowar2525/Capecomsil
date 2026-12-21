import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { invitacionesApi } from './services/usuarios.api.js';
import { invitacionesCatalogo } from './invitaciones.catalogo.js';

export function InvitacionesPage() {
    const controller = useCatalogo(invitacionesApi, invitacionesCatalogo.rowKey);
    return <CatalogoConectado definition={invitacionesCatalogo} controller={controller} />;
}
