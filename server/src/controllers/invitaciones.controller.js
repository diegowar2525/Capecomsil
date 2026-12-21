const service = require("../services/acceso_correo.service");

const listar = async (req, res) => res.json(await service.listar());
const consultar = async (req, res) => res.json(await service.consultar(req.params.id));
const invitar = async (req, res) => res.status(201).json(await service.invitar(req.body, req.auth.usuario.id_usuario));
const reenviar = async (req, res) => res.status(201).json(await service.invitar(null, req.auth.usuario.id_usuario, req.params.id));
const revocar = async (req, res) => res.json(await service.revocar(req.params.id, req.auth.usuario.id_usuario));

module.exports = { listar, consultar, invitar, reenviar, revocar };
