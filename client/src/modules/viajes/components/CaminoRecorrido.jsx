import { Fragment } from 'react';
import { ArrowDown, ArrowRight, Fuel, MapPin, Warehouse } from 'lucide-react';

function Parada({ punto, nombre }) {
    const terminal = punto?.startsWith('terminal:');
    const gasolinera = punto?.startsWith('gasolinera:');
    const Icono = terminal ? Warehouse : gasolinera ? Fuel : MapPin;
    return <div className="recorrido-lugar">
        <span className="recorrido-lugar-icono"><Icono size={23} aria-hidden="true" /></span>
        <div>
            <small>{terminal ? 'Terminal' : gasolinera ? 'Gasolinera' : 'Destino'}</small>
            <strong>{nombre.replace(/^(Terminal|Gasolinera):\s*/, '')}</strong>
        </div>
    </div>;
}

function distancia(kilometros) {
    return kilometros == null || kilometros === '' ? null
        : Number(kilometros).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km';
}

function Enlace({ tramo, continuidad = false, izquierda = false }) {
    return <li className={continuidad ? 'recorrido-enlace recorrido-continuidad' : 'recorrido-enlace'}
        data-izquierda={continuidad && izquierda ? 'true' : undefined}>
        <div className="recorrido-flecha">
            <ArrowRight className="recorrido-flecha-horizontal" size={20} aria-hidden="true" />
            <ArrowDown className="recorrido-flecha-vertical" size={20} aria-hidden="true" />
        </div>
        <div className="recorrido-enlace-datos"><span>{tramo.etiqueta}</span><small>{distancia(tramo.kilometros)}</small></div>
    </li>;
}

function Cadena({ tramos }) {
    const paradas = [{ punto: tramos[0].origen, nombre: tramos[0].nombreOrigen },
        ...tramos.map(tramo => ({ punto: tramo.destino, nombre: tramo.nombreDestino }))];
    const cuadros = [];
    for (let inicio = 0; inicio < paradas.length; inicio += 3) {
        const izquierda = cuadros.length % 2 === 1;
        const fin = Math.min(inicio + 3, paradas.length);
        cuadros.push(<Fragment key={inicio}>
            <li className="recorrido-cuadro" data-izquierda={izquierda ? 'true' : undefined}>
                <ol className="recorrido-camino" aria-label="Paradas en orden">
                    {paradas.slice(inicio, fin).map((parada, offset) => <Fragment key={offset}>
                        {offset > 0 && <Enlace tramo={tramos[inicio + offset - 1]} />}
                        <li className="recorrido-parada"><Parada {...parada} /></li>
                    </Fragment>)}
                </ol>
            </li>
            {fin < paradas.length && <Enlace tramo={tramos[fin - 1]} continuidad izquierda={izquierda} />}
        </Fragment>);
    }
    return <ol className={cuadros.length > 1 ? 'recorrido-cadena recorrido-cadena-extendida' : 'recorrido-cadena'}
        aria-label="Secuencia del recorrido">{cuadros}</ol>;
}

export function CaminoRecorrido({ tramos }) {
    const cadenas = [];
    for (const tramo of tramos) {
        const anterior = cadenas.at(-1)?.at(-1);
        if (anterior && tramo.origen && tramo.origen !== 'pendiente:' && anterior.destino === tramo.origen) {
            cadenas.at(-1).push(tramo);
        } else {
            cadenas.push([tramo]);
        }
    }
    return <div className="recorrido-caminos">
        {cadenas.map(cadena => <Cadena key={cadena[0].clave} tramos={cadena} />)}
    </div>;
}
