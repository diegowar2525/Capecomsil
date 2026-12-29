export const fields = [
    {
        "name": "id_vehiculo",
        "label": "Vehículo",
        "type": "select",
        "required": true,
        "source": "id_vehiculo"
    },
    {
        "name": "id_proveedor",
        "label": "Proveedor",
        "type": "select",
        "required": true,
        "source": "id_proveedor"
    },
    {
        "name": "fecha_hora",
        "label": "Fecha y hora",
        "type": "datetime-local",
        "step": 60,
        "required": true
    },
    {
        "name": "kilometraje_odometro",
        numeric: { unit: 'km', decimals: 2 },
        "label": "Odómetro",
        "type": "number",
        "min": 0,
        "step": 0.01
    },
    {
        "name": "galones",
        numeric: { unit: 'gal', decimals: 4 },
        "label": "Galones",
        "type": "number",
        "required": true,
        "min": 0.0001,
        "step": 0.0001
    },
    {
        "name": "monto",
        numeric: { money: true, decimals: 2 },
        "label": "Total del abastecimiento (IVA incluido)",
        "type": "number",
        "required": true,
        "min": 0.01,
        "step": 0.01,
        "placeholder": "Ej.: 115.50"
    },
    {
        "name": "tanque_lleno",
        "label": "Tanque lleno",
        "type": "checkbox",
        "required": false
    },
    {
        "name": "numero_comprobante",
        "label": "N.º de factura o recibo",
        "type": "text",
        "required": true,
        "maxLength": 100
    },
    {name:'recibo_mechita', label:'Recibo de Mechita · incluir en la factura mensual', type:'checkbox'},
    {hiddenWhen:'recibo_mechita', name:'pagado',label:'Factura pagada',type:'checkbox',defaultChecked:true},
    {hiddenWhen:'recibo_mechita', name:'forma_pago',label:'Forma de pago',type:'select',defaultValue:'EFECTIVO',required:true,when:{field:'pagado',value:true},options:['EFECTIVO','TRANSFERENCIA','CHEQUE','OTRO'].map(value=>({value,label:value}))},
    {hiddenWhen:'recibo_mechita', name:'comprobante_pago',label:'Comprobante del pago',requiredWhen:{field:'forma_pago',value:'TRANSFERENCIA'},when:{field:'pagado',value:true}},
    {hiddenWhen:'recibo_mechita', name:'numero_cheque',label:'Número de cheque',required:true,when:{field:'forma_pago',value:'CHEQUE'}},
    {hiddenWhen:'recibo_mechita', name:'fecha_pago',label:'Fecha del pago (vacío: fecha del abastecimiento)',type:'date',when:{field:'pagado',value:true}},
    {
        "name": "observacion",
        "label": "Observación",
        "type": "textarea",
        "required": false
    }
];
