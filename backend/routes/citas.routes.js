const express = require('express');
const router = express.Router();
const citasController = require('../controllers/citas.controller');

router.get('/establecimientos/:hospId/especialidades/:espId/medicos-horarios', citasController.listarMedicosHorarios);
router.post('/citas', citasController.registrarCita);
router.put('/citas/:id/cancelar', citasController.cancelarCita);
router.get('/usuarios/:usuarioId/citas', citasController.citasPorUsuario);
router.get('/pacientes/:dni/citas', citasController.citasPorDni);
router.get('/usuarios/dni/:dni', citasController.usuarioIdPorDni);

//Guardar horario preferido
router.post('/citas/registrar-preferencia-turno', citasController.registrarPreferenciaTurno);

// Rutas para la vista con flexibilidad
router.get('/citas/filtros-disponibles', citasController.listarFiltrosDisponibles);
router.get('/citas/buscar-flexible', citasController.buscarDisponibilidad);

module.exports = router;