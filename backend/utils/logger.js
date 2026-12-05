const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Directorio protegido de registros (excluido de Git en backend/.gitignore — Ley N.° 29733)
const LOG_DIR = path.join(__dirname, '..', 'logs');
const TEXT_LOG_PATH = path.join(LOG_DIR, 'backend.log');
const JSONL_LOG_PATH = path.join(LOG_DIR, 'backend.jsonl');
const FRONTEND_JSONL_PATH = path.join(LOG_DIR, 'frontend.jsonl');
const SERVER_JSONL_PATH = path.join(LOG_DIR, 'server.jsonl');
const SERVER_ACCESS_LOG_PATH = path.join(LOG_DIR, 'access.log');
const SERVER_ERROR_LOG_PATH = path.join(LOG_DIR, 'error.log');
const DATABASE_JSONL_PATH = path.join(LOG_DIR, 'database.jsonl');
const RESULTADOS_JSON_PATH = path.join(LOG_DIR, 'resultados.json');

function asegurarDirectorioLogs() {
    try {
        if (!fs.existsSync(LOG_DIR)) {
            fs.mkdirSync(LOG_DIR, { recursive: true });
        }
    } catch (err) {
        console.error('No se pudo crear el directorio de logs:', err.message);
    }
}

// Normaliza una ruta HTTP removiendo query strings e IDs/DNI numéricos para no registrar PII
function normalizarRutaHttp(originalUrl = '/') {
    const sinQuery = String(originalUrl || '/').split('?')[0];
    return sinQuery
        .replace(/\/\d{6,10}(?=\/|$)/g, '/:dni')
        .replace(/\/\d+(?=\/|$)/g, '/:id');
}

// Middleware que asigna request_id correlacionable (P07) y registra el Server LOG HTTP (Sección 12)
function requestContextMiddleware(req, res, next) {
    const incomingId = req.headers['x-request-id'];
    const requestId = (typeof incomingId === 'string' && incomingId.trim())
        ? incomingId.trim().slice(0, 64)
        : `REQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    req.requestId = requestId;
    req.requestStartTime = Date.now();
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
        const rutaLimpia = normalizarRutaHttp(req.originalUrl || req.url);
        // Distinguir tráfico de negocio del tráfico de la propia API de analítica y recursos estáticos CSS/JS
        const esApiNegocio = rutaLimpia.startsWith('/api/') && !rutaLimpia.startsWith('/api/analitica');
        const esVistaHtml = rutaLimpia === '/' || rutaLimpia.endsWith('.html');
        if (!esApiNegocio && !esVistaHtml) return;

        const durationMs = Math.max(0, Date.now() - req.requestStartTime);
        const timestamp = new Date().toISOString();
        const eventoHttp = `${req.method}_${rutaLimpia.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9:_/-]/g, '_') || 'home'}`;

        const registroServer = {
            timestamp,
            source: 'server',
            event: eventoHttp,
            status: String(res.statusCode),
            duration_ms: durationMs,
            request_id: requestId
        };

        const lineaAccess = `${timestamp} ${req.method} ${rutaLimpia} HTTP/${req.httpVersion} ${res.statusCode} ${durationMs}ms request_id=${requestId}`;

        try {
            asegurarDirectorioLogs();
            fs.appendFileSync(SERVER_ACCESS_LOG_PATH, `${lineaAccess}\n`, 'utf8');
            fs.appendFileSync(SERVER_JSONL_PATH, `${JSON.stringify(registroServer)}\n`, 'utf8');
            if (res.statusCode >= 400) {
                fs.appendFileSync(SERVER_ERROR_LOG_PATH, `${lineaAccess}\n`, 'utf8');
            }
        } catch (err) {
            console.error('Error escribiendo Server LOG:', err.message);
        }
    });

    next();
}

/**
 * Registra un evento de negocio del Backend sin datos personales (Ley N.° 29733).
 * Escribe en backend.log (legible), backend.jsonl (formato común Sección 15) y stdout (Render).
 */
function registrarEventoBackend(level, event, { status = 'ok', durationMs = null, requestId = '' } = {}) {
    const timestamp = new Date().toISOString();
    const duracionNormalizada = typeof durationMs === 'number' && Number.isFinite(durationMs)
        ? Math.max(0, Math.round(durationMs))
        : '';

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

    if (level === 'ERROR') {
        console.error(lineaTexto);
    } else if (level === 'WARN') {
        console.warn(lineaTexto);
    } else {
        console.log(lineaTexto);
    }

    try {
        asegurarDirectorioLogs();
        fs.appendFileSync(TEXT_LOG_PATH, `${lineaTexto}\n`, 'utf8');
        fs.appendFileSync(JSONL_LOG_PATH, `${JSON.stringify(registroComun)}\n`, 'utf8');
    } catch (err) {
        console.error('Error escribiendo archivo de log del backend:', err.message);
    }
}

/**
 * Registra un evento validado del Frontend en frontend.jsonl (Sección 10 — Plataforma propia).
 */
function registrarEventoFrontend(event, { requestId = '' } = {}) {
    const registro = {
        timestamp: new Date().toISOString(),
        source: 'frontend',
        event,
        status: 'ok',
        duration_ms: '',
        request_id: requestId || ''
    };

    asegurarDirectorioLogs();
    fs.appendFileSync(FRONTEND_JSONL_PATH, `${JSON.stringify(registro)}\n`, 'utf8');
    return registro;
}

const logger = {
    info: (event, meta) => registrarEventoBackend('INFO', event, meta),
    warn: (event, meta) => registrarEventoBackend('WARN', event, meta),
    error: (event, meta) => registrarEventoBackend('ERROR', event, meta),
    registrarEventoFrontend,
    requestContextMiddleware,
    LOG_DIR,
    TEXT_LOG_PATH,
    JSONL_LOG_PATH,
    FRONTEND_JSONL_PATH,
    SERVER_JSONL_PATH,
    SERVER_ACCESS_LOG_PATH,
    SERVER_ERROR_LOG_PATH,
    DATABASE_JSONL_PATH,
    RESULTADOS_JSON_PATH
};

module.exports = logger;
