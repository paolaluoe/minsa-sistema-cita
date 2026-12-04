const authService = require('../services/auth.service');
const logger = require('../utils/logger');

async function login(req, res) {
    const inicioMs = Date.now();
    const { dni, correo, password } = req.body || {};
    const identificador = (correo || dni || '').trim();
    try {
        const usuario = await authService.loginUsuario(identificador, password);
        if (usuario) {
            logger.info('login_exitoso', {
                status: 'ok',
                durationMs: Date.now() - inicioMs,
                requestId: req.requestId
            });
            return res.json({ success: true, usuario });
        }
        logger.warn('login_fallido', {
            status: 'unauthorized',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        return res.status(401).json({ success: false, mensaje: 'Credenciales incorrectas' });
    } catch (error) {
        logger.error('login_error', {
            status: 'error',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        return res.status(500).json({ error: error.message });
    }
}

async function registro(req, res) {
    const inicioMs = Date.now();
    try {
        await authService.registrarPaciente(req.body);
        logger.info('registro_exitoso', {
            status: 'ok',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        return res.status(201).json({ success: true, mensaje: 'Usuario registrado con éxito' });
    } catch (error) {
        logger.warn('registro_rechazado', {
            status: 'error',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        console.error('Error al registrar paciente:', error.message);
        return res.status(500).json({
            success: false,
            mensaje: 'El DNI o correo ya se encuentran registrados.'
        });
    }
}


module.exports = {
    login,
    registro
};