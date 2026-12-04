const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Directorio protegido de registros del Backend (excluido de Git en .gitignore)
const LOG_DIR = path.join(__dirname, '..', 'logs');
const TEXT_LOG_PATH = path.join(LOG_DIR, 'backend.log');
const JSONL_LOG_PATH = path.join(LOG_DIR, 'backend.jsonl');

function asegurarDirectorioLogs() {
    try {
        if (!fs.existsSync(LOG_DIR)) {
            fs.mkdirSync(LOG_DIR, { recursive: true });
        }
    } catch (err) {
        console.error('No se pudo crear el directorio de logs:', err.message);
    }
}

// Middleware que asigna un request_id correlacionable por cada solicitud HTTP (P07)
function requestContextMiddleware(req, res, next) {
    const incomingId = req.headers['x-request-id'];
    const requestId = (typeof incomingId === 'string' && incomingId.trim())
        ? incomingId.trim().slice(0, 64)
        : `REQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    req.requestId = requestId;
    req.requestStartTime = Date.now();
    res.setHeader('X-Request-Id', requestId);
    next();
}

/**
 * Registra un evento de negocio del Backend sin datos personales (Ley N.° 29733).
 * Escribe en backend.log (legible), backend.jsonl (formato común Sección 15) y stdout (Render).
 */
function registrarEventoBackend(level, event, { status = 'ok', durationMs = null, requestId = '' } = {}) {
    const timestamp = new Date().toISOString(); // UTC ISO-8601 consistente
    const duracionNormalizada = typeof durationMs === 'number' && Number.isFinite(durationMs)
        ? Math.max(0, Math.round(durationMs))
        : '';

    // Formato común de 6 campos (Práctica de Campo 15 - Sección 15)
    const registroComun = {
        timestamp,
        source: 'backend',
        event,
        status,
        duration_ms: duracionNormalizada,
        request_id: requestId || ''
    };

    const lineaTexto = `${timestamp} ${level} ${event} status=${status}` +
        (duracionNormalizada !== '' ? ` duration_ms=${duracionNormalizada}` : '') +
        (requestId ? ` request_id=${requestId}` : '');

    // Salida estructurada en consola (visible en Render Logs sin datos personales)
    if (level === 'ERROR') {
        console.error(lineaTexto);
    } else if (level === 'WARN') {
        console.warn(lineaTexto);
    } else {
        console.log(lineaTexto);
    }

    // Persistencia local en archivos protegidos (backend.log y backend.jsonl)
    try {
        asegurarDirectorioLogs();
        fs.appendFileSync(TEXT_LOG_PATH, `${lineaTexto}\n`, 'utf8');
        fs.appendFileSync(JSONL_LOG_PATH, `${JSON.stringify(registroComun)}\n`, 'utf8');
    } catch (err) {
        console.error('Error escribiendo archivo de log del backend:', err.message);
    }
}

const logger = {
    info: (event, meta) => registrarEventoBackend('INFO', event, meta),
    warn: (event, meta) => registrarEventoBackend('WARN', event, meta),
    error: (event, meta) => registrarEventoBackend('ERROR', event, meta),
    requestContextMiddleware,
    LOG_DIR,
    TEXT_LOG_PATH,
    JSONL_LOG_PATH
};

module.exports = logger;
