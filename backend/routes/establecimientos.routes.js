const express = require('express');
const router = express.Router();
const establecimientosController = require('../controllers/establecimientos.controller');

router.get('/establecimientos', establecimientosController.getEstablecimientos);
router.get('/establecimientos/:id/especialidades', establecimientosController.getEspecialidades);
router.get('/admin/establecimientos/:id/especialidades', establecimientosController.getEspecialidadesAdmin);
router.put('/establecimientos/:hospId/especialidades/:espId', establecimientosController.updateEstadoEspecialidad);
router.get('/establecimientos/:hospId/especialidades/:espId/medicos-lista', establecimientosController.getMedicosLista);

module.exports = router;