const fs = require('fs');
const logger = require('../utils/logger');

// Lista blanca de eventos permitidos desde el Frontend (Sección 10.1 — sin datos personales)
const EVENTOS_FRONTEND_PERMITIDOS = new Set([
    'clic_alto_contraste',
    'clic_aumentar_texto',
    'clic_escuchar_pagina'
]);

function leerConteosJsonl(filePath) {
    const conteos = {};
    if (!fs.existsSync(filePath)) return conteos;

    const contenido = fs.readFileSync(filePath, 'utf8');
    for (const linea of contenido.split(/\r?\n/)) {
        const limpia = linea.trim();
        if (!limpia) continue;
        try {
            const reg = JSON.parse(limpia);
            const clave = reg.source === 'server' && reg.status
                ? `HTTP ${reg.status} (${reg.event || 'solicitud'})`
                : (reg.event || 'desconocido');
            conteos[clave] = (conteos[clave] || 0) + 1;
        } catch (_) {
            // Ignora líneas malformadas sin detener el procesamiento
        }
    }
    return conteos;
}

// POST /api/analitica/frontend — API receptora propia (Sección 10)
function registrarEventoFrontend(req, res) {
    const evento = typeof req.body?.evento === 'string' ? req.body.evento.trim() : '';

    if (!EVENTOS_FRONTEND_PERMITIDOS.has(evento)) {
        return res.status(400).json({
            success: false,
            error: 'Evento no permitido'
        });
    }

    try {
        logger.registrarEventoFrontend(evento, { requestId: req.requestId });
        return res.status(200).json({ success: true, event: evento });
    } catch (err) {
        console.error('Error registrando evento de frontend:', err.message);
        return res.status(500).json({ success: false, error: 'Error al guardar el evento' });
    }
}

// GET /api/analitica/resumen — Publica solo estadísticas agregadas (Sección 15 y 16, sin logs crudos)
function obtenerResumenAgregado(req, res) {
    try {
        // Si existe resultados.json consolidado por el script Python, se usa como base y se mezcla con logs vivos
        let resumen = {
            frontend: leerConteosJsonl(logger.FRONTEND_JSONL_PATH),
            server: leerConteosJsonl(logger.SERVER_JSONL_PATH),
            backend: leerConteosJsonl(logger.JSONL_LOG_PATH),
            database: leerConteosJsonl(logger.DATABASE_JSONL_PATH)
        };

        const tieneDatosVivos = Object.values(resumen).some(g => Object.keys(g).length > 0);
        if (!tieneDatosVivos && fs.existsSync(logger.RESULTADOS_JSON_PATH)) {
            const consolidado = JSON.parse(fs.readFileSync(logger.RESULTADOS_JSON_PATH, 'utf8'));
            resumen = {
                frontend: consolidado.frontend || {},
                server: consolidado.server || {},
                backend: consolidado.backend || {},
                database: consolidado.database || {}
            };
        }

        return res.json(resumen);
    } catch (err) {
        console.error('Error generando resumen de analítica:', err.message);
        return res.status(500).json({ error: 'No se pudo obtener el resumen de analítica' });
    }
}

module.exports = {
    registrarEventoFrontend,
    obtenerResumenAgregado,
    EVENTOS_FRONTEND_PERMITIDOS
};
