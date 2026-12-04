const citasService = require('../services/citas.service');
const logger = require('../utils/logger');

async function listarMedicosHorarios(req, res) {
    const { hospId, espId } = req.params;
    try {
        const rows = await citasService.obtenerMedicosHorarios(hospId, espId);
        res.json(rows);
    } catch (err) {
        console.error("Error en medicos-horarios:", err.message);
        res.status(500).json({ error: err.message });
    }
}

async function registrarCita(req, res) {
    const inicioMs = Date.now();
    const { usuario_id, horario_id, establecimiento_id, especialidad_id, medico_id } = req.body || {};

    // Evento 1 (inicio de operación real)
    logger.info('inicio_reserva', {
        status: 'started',
        requestId: req.requestId
    });

    // Rama de validación fallida (campos obligatorios faltantes)
    if (!usuario_id || !horario_id || !establecimiento_id || !especialidad_id || !medico_id) {
        logger.warn('reserva_rechazada', {
            status: 'invalid_input',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        return res.status(400).json({ success: false, error: 'Datos incompletos para registrar la cita' });
    }

    try {
        const codigoAtencion = await citasService.crearCita({
            usuario_id,
            horario_id,
            establecimiento_id,
            especialidad_id,
            medico_id
        });
        // Evento 2 (éxito confirmado solo después de persistir en MySQL)
        logger.info('reserva_exitosa', {
            status: 'ok',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        res.json({ success: true, codigo_atencion: codigoAtencion });
    } catch (err) {
        // Evento 3 (rechazo/error en operación de reserva)
        logger.warn('reserva_rechazada', {
            status: 'error',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        console.error("Error al registrar cita:", err.message);
        res.status(500).json({ error: err.message || 'Error al registrar la cita' });
    }
}

async function cancelarCita(req, res) {
    const inicioMs = Date.now();
    const { id } = req.params;
    try {
        const resultado = await citasService.cancelarCita(id);
        if (!resultado.encontrada) {
            logger.warn('cancelacion_rechazada', {
                status: 'not_found',
                durationMs: Date.now() - inicioMs,
                requestId: req.requestId
            });
            return res.status(404).json({ error: 'Cita no encontrada' });
        }
        logger.info('cancelacion_exitosa', {
            status: 'ok',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        res.json({ success: true, message: 'Cita cancelada y horario liberado exitosamente.' });
    } catch (err) {
        logger.error('cancelacion_error', {
            status: 'error',
            durationMs: Date.now() - inicioMs,
            requestId: req.requestId
        });
        console.error("Error al cancelar cita:", err.message);
        res.status(500).json({ error: 'Error al procesar la cancelación' });
    }
}

async function citasPorUsuario(req, res) {
    const { usuarioId } = req.params;
    try {
        const rows = await citasService.obtenerCitasPorUsuario(usuarioId);
        res.json(rows);
    } catch (err) {
        console.error("Error al obtener citas del usuario:", err);
        res.status(500).json({ error: err.message });
    }
}

async function citasPorDni(req, res) {
    const { dni } = req.params;
    try {
        const rows = await citasService.obtenerCitasPorDni(dni);
        res.json(rows);
    } catch (err) {
        console.error("Error al obtener citas por DNI:", err);
        res.status(500).json({ error: err.message });
    }
}

async function usuarioIdPorDni(req, res) {
    const { dni } = req.params;
    try {
        const id = await citasService.obtenerUsuarioIdPorDni(dni);
        if (id !== null) {
            res.json({ success: true, id });
        } else {
            res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}


//PARA VISTA CON FLEXIBILIDAD//

async function listarFiltrosDisponibles(req, res) {
    try {
        const data = await citasService.obtenerFiltrosDisponibles();
        res.json(data);
    } catch (err) {
        console.error("Error al obtener filtros disponibles:", err.message);
        res.status(500).json({ error: err.message });
    }
}

async function buscarDisponibilidad(req, res) {
    const { especialidad_id, establecimiento_id, medico_id, fecha, turno } = req.query;
    try {
        const rows = await citasService.buscarDisponibilidadFlexible({
            especialidad_id,
            establecimiento_id,
            medico_id,
            fecha,
            turno
        });
        res.json(rows);
    } catch (err) {
        console.error("Error en búsqueda flexible:", err.message);
        res.status(500).json({ error: err.message });
    }
}

//GAURDAR HORARIO
async function registrarPreferenciaTurno(req, res) {
    try {
        const id = await citasService.registrarPreferenciaTurno(req.body);
        res.status(201).json({
            success: true,
            id,
            mensaje: 'Preferencia horaria registrada correctamente'
        });
    } catch (err) {
        console.error('Error al registrar preferencia de turno:', err);
        res.status(500).json({ error: err.message || 'Error al registrar preferencia horaria' });
    }
}

module.exports = {
    listarMedicosHorarios,
    registrarCita,
    cancelarCita,
    citasPorUsuario,
    citasPorDni,
    usuarioIdPorDni,
    //PARA VISTA CON FLEXIBILIDAD//
    
    listarFiltrosDisponibles,
    buscarDisponibilidad,

    //HORARIO
    registrarPreferenciaTurno
};