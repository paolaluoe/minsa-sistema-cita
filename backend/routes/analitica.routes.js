const express = require('express');
const router = express.Router();
const analiticaController = require('../controllers/analitica.controller');

// API receptora propia de eventos del Frontend (Sección 10)
router.post('/frontend', analiticaController.registrarEventoFrontend);

// Resumen agregado de las 4 fuentes para el dashboard (Secciones 15 y 16 — sin logs crudos)
router.get('/resumen', analiticaController.obtenerResumenAgregado);

module.exports = router;
