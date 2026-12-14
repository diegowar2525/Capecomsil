import { useEffect } from 'react';

export function usePaginacionImpresion(informe, data, print) {
    useEffect(() => {
        if (!print) return;
        const articulo = informe.current.closest('.informe-impresion');
        const paginas = [...informe.current.querySelectorAll('.resumen-mes-contenido-impreso')];
        const limpiar = () => paginas.forEach(pagina => {
            pagina.parentElement.classList.remove('resumen-mes-dividido', 'resumen-minitablas-en-continuacion');
            pagina.style.removeProperty('zoom');
            [...pagina.children].forEach(parte => {
                parte.classList.remove('resumen-parte-densa', 'resumen-movimientos-paginados');
                parte.style.removeProperty('zoom');
            });
        });
        const ajustar = () => {
            // La geometría paginada puede incluir saltos en las medidas del navegador.
            if (window.matchMedia('print').matches) return;
            limpiar();
            articulo.classList.add('informe-impresion-midiendo');
            // A4 horizontal con 19 mm de márgenes y 11 mm de reserva.
            const alto = 180 * 96 / 25.4;
            const encabezado = informe.current.offsetTop;
            const escalaReducida = 0.95;
            const cabe = (bloque, limite) => bloque.getBoundingClientRect().height <= limite;
            paginas.forEach((pagina, i) => {
                const disponible = alto - (i === 0 ? encabezado : 0);
                if (cabe(pagina, disponible)) return;
                pagina.style.zoom = String(escalaReducida);
                if (cabe(pagina, disponible)) return;

                pagina.style.removeProperty('zoom');
                pagina.parentElement.classList.add('resumen-mes-dividido');
                const partes = [...pagina.children];
                const limites = [disponible, alto];
                if (!partes.every((parte, indice) => cabe(parte, limites[indice]))) {
                    partes.forEach(parte => { parte.style.zoom = String(escalaReducida); });
                    partes.forEach((parte, indice) => {
                        if (!cabe(parte, limites[indice])) parte.classList.add('resumen-parte-densa');
                    });
                    if (!cabe(partes[0], disponible)) {
                        pagina.parentElement.classList.add('resumen-minitablas-en-continuacion');
                    }
                    if (!cabe(partes[1], alto)) partes[1].classList.add('resumen-movimientos-paginados');
                }
            });
            articulo.classList.remove('informe-impresion-midiendo');
        };
        ajustar();
        const imagen = articulo.querySelector('.informe-membrete img');
        imagen?.addEventListener('load', ajustar);
        window.addEventListener('beforeprint', ajustar);
        return () => {
            limpiar();
            imagen?.removeEventListener('load', ajustar);
            window.removeEventListener('beforeprint', ajustar);
        };
    }, [informe, data, print]);
}
