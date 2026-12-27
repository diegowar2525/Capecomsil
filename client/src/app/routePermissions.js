const groups = {
    usuarios: ['usuarios', 'invitaciones'],
    facturas_cliente: ['facturacion'],
    cobros_cliente: ['pagos'],
    catalogos: [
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
    tarifas: ['tarifas', 'tarifas-capacidad'],
    configuraciones: [
        'configuraciones-remuneracion',
        'configuraciones-combustible',
        'feriados'
    ],
    viajes: ['viajes'],
    inventario: ['inventario'],
    recepciones: ['recepciones-compra'],
    informes: [
        'produccion',
        'informes',
        'resumen',
        'dashboard',
        'resumen-periodo',
        'cuentas-por-cobrar',
        'consulta-costos-operativos',
        'consulta-combustible'
    ],
    liquidaciones: ['liquidaciones'],
    mantenimientos: ['mantenimiento'],
    compras: ['facturas-proveedores', 'prestamos'],
    pagos_proveedor: ['pagos-proveedores', 'registro-cheques'],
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
export const puedeVerRuta = (route, permisos, usuario) =>
    (!route.soloJefe || usuario?.rol === 'JEFE') &&
    (route.path !== '/consulta-costos-operativos' || permisos.includes('gastos.consultar')) &&
    (!route.cualquieraDe || route.cualquieraDe.some(permiso => permisos.includes(permiso))) &&
    (!routePermissions[route.path] || permisos.includes(routePermissions[route.path]));
