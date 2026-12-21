import { UsuariosPage } from '../modules/usuarios/UsuariosPage.jsx';
import { InvitacionesPage } from '../modules/usuarios/InvitacionesPage.jsx';
import { AbastecimientosPage } from '../modules/abastecimientos-combustible/AbastecimientosPage.jsx';
import { EmpresasPage } from '../modules/empresas/EmpresasPage.jsx';
import { ProduccionPage } from '../modules/produccion/ProduccionPage.jsx';
import { PerfilPage } from '../modules/perfil/PerfilPage.jsx';
import { TarifasCapacidadPage } from '../modules/tarifas-capacidad/TarifasCapacidadPage.jsx';
import { ConsultaCombustiblePage } from '../modules/informes/ConsultaCombustiblePage.jsx';
import { ConsultaCostosOperativosPage } from '../modules/informes/ConsultaCostosOperativosPage.jsx';
import { CuentasPorCobrarPage, ResumenPage, ResumenPeriodoPage } from '../modules/resumen/ResumenPage.jsx';
import { DashboardPage } from '../modules/dashboard/DashboardPage.jsx';
import { InventarioPage } from '../modules/inventario/InventarioPage.jsx';
import { RecepcionesCompraPage } from '../modules/recepciones-compra/RecepcionesCompraPage.jsx';
import { RemuneracionesPage } from '../modules/remuneraciones-chofer/RemuneracionesPage.jsx';
import { PlanesMantenimientoPage } from '../modules/planes-mantenimiento/PlanesMantenimientoPage.jsx';
import { FeriadosPage } from '../modules/feriados/FeriadosPage.jsx';
import { ConfiguracionesPeajePage } from '../modules/configuraciones-peaje-trayecto/ConfiguracionesPeajePage.jsx';
import { ConfiguracionesCombustiblePage } from '../modules/configuraciones-combustible/ConfiguracionesCombustiblePage.jsx';
import { ConfiguracionesRemuneracionPage } from '../modules/configuraciones-remuneracion/ConfiguracionesRemuneracionPage.jsx';
import { ProductosInventarioPage } from '../modules/productos-inventario/ProductosInventarioPage.jsx';
import { CategoriasProductoPage } from '../modules/categorias-producto/CategoriasProductoPage.jsx';
import { TrayectosPage } from '../modules/trayectos/TrayectosPage.jsx';
import { TarifasPage } from '../modules/tarifas/TarifasPage.jsx';
import { Viajes } from '../modules/viajes/ViajesPage.jsx';
import { CostosViajePage } from '../modules/costos-viaje/CostosViajePage.jsx';
import { LiquidacionesPage } from '../modules/liquidaciones/LiquidacionesPage.jsx';
import { FacturacionPage } from '../modules/facturacion/FacturacionPage.jsx';
import { PagosPage } from '../modules/pagos/PagosPage.jsx';
import { FacturasProveedoresPage, RedireccionRegistroCheques } from '../modules/facturas-proveedores/FacturasProveedoresPage.jsx';
import { PagosProveedoresPage } from '../modules/pagos-proveedores/PagosProveedoresPage.jsx';
import { GastosPage } from '../modules/gastos/GastosPage.jsx';
import { MantenimientoPage } from '../modules/mantenimiento/MantenimientoPage.jsx';
import { VehiculosPage } from '../modules/vehiculos/VehiculosPage.jsx';
import { ChoferesPage } from '../modules/choferes/ChoferesPage.jsx';
import { GasolinerasPage } from '../modules/gasolineras/GasolinerasPage.jsx';
import { TerminalesPage } from '../modules/terminales/TerminalesPage.jsx';
import { ProductosPage } from '../modules/productos/ProductosPage.jsx';
import { ProveedoresPage } from '../modules/proveedores/ProveedoresPage.jsx';

import { ProvinciasPage } from '../modules/provincias/ProvinciasPage.jsx';

import { CiudadesPage } from '../modules/ciudades/CiudadesPage.jsx';

export const routes = [
    { path: '/empresas', label: 'Empresas / Clientes', section: 'Catálogos', Component: EmpresasPage },
    { path: '/gasolineras', label: "Gasolineras", section: "Catálogos", Component: GasolinerasPage },
    { path: '/terminales', label: "Terminales de Carga", section: "Catálogos", Component: TerminalesPage },
    { path: '/perfil', label: 'Mi perfil', Component: PerfilPage },
    { path: '/resumen', label: 'Resumen', Component: ResumenPage },
    { path: '/dashboard', label: 'Panel de inicio', Component: DashboardPage },
    { path: '/resumen-periodo', label: 'Resumen', section: 'Consultas e informes', Component: ResumenPeriodoPage },
    { path: '/cuentas-por-cobrar', label: 'Cuentas por cobrar', section: 'Consultas e informes', Component: CuentasPorCobrarPage },
    { path: '/viajes', label: "Viajes", section: "Operaciones", Component: Viajes },
    { path: '/control-combustible', label: 'Vehículos / Tanqueros', Component: VehiculosPage },
    { path: '/costos-viaje', label: "Costos operativos", section: "Operaciones", Component: CostosViajePage },
    { path: '/liquidaciones', label: "Liquidaciones", section: "Operaciones", Component: LiquidacionesPage },
    { path: '/mantenimiento', label: "Mantenimientos y reparaciones", section: "Operaciones", Component: MantenimientoPage },
    { path: '/facturacion', label: "Facturación Clientes", section: "Finanzas y Facturación", Component: FacturacionPage },
    { path: '/pagos', label: "Cobros a clientes", section: "Finanzas y Facturación", Component: PagosPage },
    { path: '/facturas-proveedores', label: "Facturas Proveedores", section: "Finanzas y Facturación", conservarAlCambiarConsulta: true, Component: FacturasProveedoresPage },
    { path: '/prestamos-mechita', label: 'Préstamos a Mechita', section: 'Finanzas y Facturación', Component: PrestamosMechitaPage },
    { path: '/pagos-proveedores', label: "Pagos a proveedores", section: "Finanzas y Facturación", Component: PagosProveedoresPage },
    { path: '/registro-cheques', label: 'Registro de cheques', Component: RedireccionRegistroCheques },
    { path: '/gastos', label: "Gastos adicionales", section: "Finanzas y Facturación", Component: GastosPage },
    { path: '/vehiculos', label: "Vehículos / Tanqueros", section: "Catálogos", Component: VehiculosPage },
    { path: '/choferes', label: "Choferes", section: "Catálogos", Component: ChoferesPage },
    { path: '/productos', label: "Combustibles transportados", section: "Catálogos", Component: ProductosPage },
    { path: '/proveedores', label: "Proveedores", section: "Catálogos", Component: ProveedoresPage },
    { path: '/tarifas', label: 'Tarifas por gasolinera y terminal de carga', section: 'Configuración', Component: TarifasPage },
    { path: '/tarifas-capacidad', label: 'Tarifas por capacidad', section: 'Configuración', Component: TarifasCapacidadPage },
    { path: '/trayectos', label: 'Trayectos, peajes y viáticos', section: 'Configuración', Component: TrayectosPage },
    { path: '/provincias', label: 'Provincias', section: 'Catálogos', Component: ProvinciasPage },
    { path: '/ciudades', label: 'Ciudades', section: 'Catálogos', Component: CiudadesPage },
    { path: '/inventario', label: 'Inventario', section: 'Inventario', Component: InventarioPage },
    { path: '/recepciones-compra', label: 'Recepciones de compra', section: 'Inventario', Component: RecepcionesCompraPage },
    { path: '/productos-inventario', label: 'Productos de inventario', section: 'Inventario', Component: ProductosInventarioPage },
    { path: '/categorias-producto', label: 'Categorías de productos', section: 'Inventario', Component: CategoriasProductoPage },
    { path: '/usuarios', label: 'Usuarios', section: 'Gestión de usuarios', soloJefe: true, Component: UsuariosPage },
    { path: '/invitaciones', label: 'Solicitudes / agregar usuario', section: 'Gestión de usuarios', soloJefe: true, Component: InvitacionesPage },
    { path: '/configuraciones-viatico', label: 'Historial de peajes y viáticos', Component: ConfiguracionesPeajePage },
    { path: '/configuraciones-remuneracion', label: 'Configuración de remuneración', section: 'Configuración', Component: ConfiguracionesRemuneracionPage },
    { path: '/configuraciones-combustible', label: 'Configuración de combustible', section: 'Configuración', Component: ConfiguracionesCombustiblePage },
    { path: '/configuraciones-peaje-trayecto', label: 'Historial de peajes y viáticos', section: 'Consultas e informes', Component: ConfiguracionesPeajePage },
    { path: '/feriados', label: 'Feriados', section: 'Configuración', Component: FeriadosPage },
    { path: '/planes-mantenimiento', label: 'Planes de mantenimiento', section: 'Operaciones', Component: PlanesMantenimientoPage },
    { path: '/abastecimientos-combustible', label: 'Abastecimientos de combustible', section: 'Operaciones', Component: AbastecimientosPage },
    { path: '/remuneraciones-chofer', label: 'Remuneraciones de choferes', section: 'Consultas e informes', Component: RemuneracionesPage },
    { path: '/informes', label: 'Resumen', Component: ResumenPage },
    { path: '/produccion', label: 'Producción de viajes', section: 'Consultas e informes', Component: ProduccionPage },
    { path: '/consulta-costos-operativos', label: 'Consulta de costos operativos', section: 'Consultas e informes', Component: ConsultaCostosOperativosPage },
    { path: '/consulta-combustible', label: 'Consumo de combustible', section: 'Consultas e informes', Component: ConsultaCombustiblePage },
];
import { PrestamosMechitaPage } from '../modules/facturas-proveedores/PrestamosMechitaPage.jsx';
