import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { requestJson } from '../../services/http.js';
import { CatalogosInlineForm } from '../../components/CatalogoConectado/CatalogosInlineForm.jsx';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { crearCatalogoApi } from '../../services/catalogo.api.js';
import { prepararCampos } from '../../domain/catalogo.js';
import { dinero } from '../../domain/dinero.js';
import { fields } from './facturas-proveedores.fields.js';

const categoria = 'id_categoria_compra';
const descriptors = [{name:categoria,label:'Categoría',api:crearCatalogoApi('/api/facturas-proveedor/categorias')}];
const cabecera = [...fields.slice(0,4),
    {name:categoria,label:'Categoría',type:'select',required:true},
    {name:'periodo_consumo',label:'Mes de consumo',type:'month',required:true,when:{field:'consumo',value:true}},
    {name:'periodo_sueldos',label:'Mes de sueldos',type:'month',required:true,when:{field:'sueldos',value:true}},
    {name:'descripcion_compra',label:'Descripción',type:'textarea',required:true,maxLength:1000}
];
export const camposCompra = [...cabecera,fields[4]];
export function prepararCompra(values) {
    const datos = prepararCampos(cabecera,values);
    const [base,...productos] = values.detalles;
    if (values.consumo && (productos.length || base.id_producto)) throw new Error('Quita los productos para registrar el consumo mensual.');
    const soloProductos = productos.length > 0 && !base.precio_unitario && !base.id_producto;
    if (soloProductos && (Number(base.descuento) || Number(base.porcentaje_impuesto))) {
        throw new Error('Indica el subtotal al que corresponden el descuento o el IVA.');
    }
    datos.detalles = values.detalles.flatMap((row,i) => {
        if (!i && soloProductos) return [];
        if (i && !row.id_producto) throw new Error('Selecciona el producto adicional.');
        return {
            tipo_concepto:row.id_producto?'PRODUCTO':'SERVICIO',
            id_producto:row.id_producto || null,
            descripcion:row.id_producto && row.descripcion ? row.descripcion : datos.descripcion_compra,
            cantidad:row.id_producto ? row.cantidad : '1', precio_unitario:row.precio_unitario,
            descuento:row.descuento || '0', porcentaje_impuesto:row.porcentaje_impuesto
        };
    });
    return datos;
}

function Conciliacion({mes,total}) {
    const [info,setInfo] = useState(null);
    useEffect(()=>{
        if (!mes) return;
        const controller = new AbortController();
        requestJson('/api/facturas-proveedor/consumo-mechita?mes='+encodeURIComponent(mes),{signal:controller.signal})
            .then(setInfo).catch(error=>{if (!controller.signal.aborted) setInfo({error:error.message});});
        return ()=>controller.abort();
    },[mes]);
    if (!mes) return <span>Selecciona el mes financiado por Mechita.</span>;
    if (!info) return <span>Consultando consumo…</span>;
    if (info.error) return <span role="alert">{info.error}</span>;
    if (info.numero_factura) return <span role="alert">Ya existe la factura {info.numero_factura} para este mes. Saldo actual {dinero(info.saldo)}</span>;
    return <span role="status">Costos registrados {dinero(info.registrado)} · Diferencia con IVA {dinero((total-Math.round(info.registrado*100))/100)}</span>;
}

export function LineasCompra({filas, setFilas, catalogos, saving, taller=false, consumo=false, mes}) {
    const [,producto,,cantidad,precio,descuento,iva] = fields[4].fields;
    const total = filas.reduce((suma,row)=>{
        const base = Math.round(Number(row.cantidad||1)*Number(row.precio_unitario||0)*100)-Math.round(Number(row.descuento||0)*100);
        return suma + base + Math.round(base*Number(row.porcentaje_impuesto||0)/100);
    },0);
    return <div className="factura-lineas">
        {filas.map((row,i)=>{
            const servicio = i===0;
            const campos = [
                ...(servicio ? [] : [{...producto,when:null,required:true}]),
                ...(servicio ? [{...precio,required:taller || filas.length===1,
                    label:taller?'Mano de obra sin IVA':filas.length===1?'Subtotal sin IVA':'Subtotal sin productos ni IVA'}] : [cantidad,precio]),
                {...descuento,required:false},{...iva,label:'IVA (%)',required:!servicio || taller || filas.length===1 || !!row.precio_unitario}
            ];
            const change = ({target:{name,value}}) => {
                const next = {...row,[name]:value};
                if (name==='id_producto') {
                    next.tipo_concepto = value ? 'PRODUCTO' : 'SERVICIO';
                    next.cantidad = '1';
                    next.descripcion = catalogos.id_producto?.find(p=>p.value===String(value))?.label || '';
                }
                setFilas(filas.map((prev,j)=>i===j?next:prev));
            };
            const numero = i;
            return <div key={i} className={servicio ? undefined : 'form-item-card'}>
                {!servicio && <div className="form-item-header">
                    <span>Producto {numero}</span>
                    <button type="button" className="btn btn-outline factura-quitar" disabled={saving}
                        aria-label={`Quitar producto ${numero}`}
                        onClick={()=>setFilas(filas.filter((_,j)=>i!==j))}>
                        <Trash2 size={16} aria-hidden="true"/> Quitar producto
                    </button>
                </div>}
                <CatalogoForm fields={campos} values={row} change={change} catalogos={catalogos} saving={saving}/>
            </div>;
        })}
        <div className="factura-lineas-pie">
            {consumo ? <Conciliacion key={mes} mes={mes} total={total}/> :
            <button type="button" className="btn btn-outline" disabled={saving}
            onClick={()=>setFilas([...filas,{tipo_concepto:'PRODUCTO',cantidad:'1',descuento:'0'}])}>
                <Plus size={16} aria-hidden="true"/> {filas.length===1?'Agregar producto':'Agregar otro producto'}</button>}
            <strong>Total con IVA · {dinero(total/100)}</strong>
        </div>
    </div>;
}

export function FacturaForm({form,catalogos,saving,onBusy}) {
    const {values,change} = form;
    const general = catalogos[categoria]?.find(o=>o.registro.codigo==='GENERAL')?.value;
    useEffect(()=>{
        if (general && !values[categoria]) change({target:{name:categoria,value:general}});
    },[general,values[categoria],change]);
    return <>
        <CatalogosInlineForm fields={cabecera} descriptors={descriptors} form={form} saving={saving}
            catalogos={catalogos} onBusy={onBusy}
            onSelected={(_,row)=>{
                change({target:{name:'sueldos',value:row?.codigo==='SUELDOS'}});
                change({target:{name:'consumo',value:row?.codigo==='CONSUMO_MENSUAL'}});
            }}/>
        <LineasCompra consumo={values.consumo} mes={values.periodo_consumo} filas={values.detalles} catalogos={catalogos} saving={saving}
            setFilas={value=>change({target:{name:'detalles',value}})}/>
    </>;
}
