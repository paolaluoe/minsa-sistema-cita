const express = require('express');
const router = express.Router();
const medicoController = require('../controllers/medico.controller');

router.get('/:medicoId/citas', medicoController.listarCitas);
router.put('/citas/:citaId/estado', medicoController.cambiarEstadoCita);

module.exports = router;