const service = require("../services/acceso_correo.service");

const solicitarCodigo = async (req, res) => res.status(202).json(await service.solicitarCodigo(req.body, req.ip));
const recuperar = async (req, res) => res.json(await service.recuperar(req.body, req.ip));
const registrar = async (req, res) => res.status(201).json(await service.registrar(req.body, req.ip));
module.exports = { solicitarCodigo, recuperar, registrar };
