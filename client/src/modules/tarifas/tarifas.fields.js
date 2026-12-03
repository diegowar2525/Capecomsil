export const fields = [
    {
        "name": "id_gasolinera",
        "label": "Gasolinera",
        "type": "select",
        "required": true,
        "source": "id_gasolinera"
    },
    {
        "name": "id_terminal",
        "label": "Terminal",
        "type": "select",
        "required": true,
        "source": "id_terminal"
    },
    {
        "name": "valor_por_galon",
        "label": "Valor por galón",
        "type": "number",
        "required": true,
        "min": 0,
        "step": 0.0001
    },
];
