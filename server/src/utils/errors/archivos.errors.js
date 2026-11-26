const { translateTableError } = require("./common.errors");

const translateArchivosTableError = (error) => {
    return translateTableError(error, ["usuario_foto", "archivo_borrado_pendiente", "catalogo_foto"], "archivos");
};

module.exports = {
    translateArchivosTableError
};
