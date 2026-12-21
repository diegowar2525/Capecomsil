import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { useAuth } from '../auth/hooks/useAuth.js';
import { usuariosApi } from './services/usuarios.api.js';
import { usuariosCatalogo } from './usuarios.catalogo.jsx';

export function UsuariosPage() {
    const controller = useCatalogo(usuariosApi, usuariosCatalogo.rowKey);
    const { usuario, actualizarUsuario } = useAuth();
    const guardar = async (id, data) => {
        const actualizado = await controller.guardar(id, data);
        if (id === usuario.id_usuario) actualizarUsuario(actualizado);
        return actualizado;
    };
    const actions = usuariosCatalogo.actions.map(action => action.id === 'password'
        ? { ...action, available: row => row?.id_usuario !== usuario.id_usuario }
        : action);
    return <CatalogoConectado definition={{ ...usuariosCatalogo, actions }} controller={{ ...controller, guardar }} />;
}
