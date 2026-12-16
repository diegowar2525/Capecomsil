import logo from '../../assets/brand/capecomsil.png';
import icono from '../../assets/brand/icono.jpeg';

export function MarcaCapecomsil({ compacta = false }) {
    return <img
        className={compacta ? 'marca-capecomsil marca-capecomsil-compacta' : 'marca-capecomsil'}
        src={compacta ? icono : logo}
        alt="Capecomsil S.A."
    />;
}
