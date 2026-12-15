import { Avatar } from './Avatar.jsx';
import { usePerfil } from '../hooks/usePerfil.js';

export function NavbarPerfil({ activePath }) {
    const { usuario } = usePerfil();
    return <a className="navbar-profile" href="#/perfil"
        aria-label={usuario ? `Editar perfil de ${usuario.nombre}` : 'Consultar mi perfil'}
        aria-current={activePath === '/perfil' ? 'page' : undefined}>
        <Avatar nombre={usuario?.nombre} url={usuario?.imagen_url} />
    </a>;
}
