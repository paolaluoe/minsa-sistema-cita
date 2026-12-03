const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');

router.get('/admin/establecimientos/:id/especialidades', adminController.listarEspecialidadesAdmin);
router.put('/establecimientos/:hospId/especialidades/:espId', adminController.cambiarEstadoEspecialidad);
router.get('/establecimientos/:hospId/especialidades/:espId/medicos-lista', adminController.listarMedicos);
router.post('/admin/horarios', adminController.registrarHorario);
router.post('/admin/medicos', adminController.registrarMedico);
router.get('/admin/metricas', adminController.metricas);
router.get('/admin/citas-recientes', adminController.citasRecientes);
router.delete('/horarios/:id', adminController.eliminarHorario);
router.get('/medicos/:id/horarios', adminController.horariosPorMedico);
router.get('/admin/grafico-especialidades', adminController.graficoEspecialidades);
router.get('/admin/dashboard-completo', adminController.dashboardCompleto);

//Guardar horario preferido
router.get('/dashboard/preferencias-horarias', adminController.preferenciasHorarias);
router.get('/admin/medico-mas-solicitado', adminController.medicoMasSolicitado);

router.get('/admin/pacientes', adminController.listarPacientesAdmin);
router.put('/admin/pacientes/:id', adminController.editarPacienteAdmin);
router.delete('/admin/pacientes/:id', adminController.eliminarPacienteAdmin);

module.exports = router;
