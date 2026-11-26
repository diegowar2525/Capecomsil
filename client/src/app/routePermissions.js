const groups = {
    facturas_cliente: ['facturacion'],
    cobros_cliente: ['pagos'],
    catalogos: [
        'tipos-gasto',
        'vehiculos',
        'choferes',
        'gasolineras',
        'terminales',
        'productos',
        'proveedores',
        'trayectos',
        'categorias-producto',
        'productos-inventario'
    ],
    tarifas: ['tarifas', 'tarifas-capacidad', 'modalidades-tarifa'],
    configuraciones: [
        'configuraciones-viatico',
        'configuraciones-remuneracion',
        'configuraciones-combustible',
        'configuraciones-peaje-trayecto',
        'feriados'
    ],
    viajes: ['viajes'],
    inventario: ['inventario'],
    informes: [
        'produccion',
        'informes',
        'resumen',
        'dashboard',
        'consulta-viajes',
        'consulta-viaticos',
        'consulta-combustible'
    ],
    recepciones: ['recepciones-compra'],
    liquidaciones: ['liquidaciones'],
    mantenimientos: ['mantenimiento'],
    compras: ['facturas-proveedores'],
    pagos_proveedor: ['pagos-proveedores'],
    gastos: ['gastos', 'costos-viaje'],
    planes_mantenimiento: ['planes-mantenimiento'],
    abastecimientos: ['abastecimientos-combustible'],
    remuneraciones: ['remuneraciones-chofer']
};
export const routePermissions = Object.fromEntries(
    Object.entries(groups).flatMap(([resource, paths]) =>
        paths.map((path) => [`/${path}`, `${resource}.consultar`])
    )
);
export const puedeVerRuta = (route, permisos) =>
    !routePermissions[route.path] ||
    permisos.includes(routePermissions[route.path]);
