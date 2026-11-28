const adminService = require('../services/admin.service');

async function listarEspecialidadesAdmin(req, res) {
    const { id } = req.params;
    try {
        const rows = await adminService.obtenerEspecialidadesAdmin(id);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

async function cambiarEstadoEspecialidad(req, res) {
    const { hospId, espId } = req.params;
    const { estado } = req.body;
    try {
        await adminService.actualizarEstadoEspecialidad(hospId, espId, estado);
        res.json({ success: true, mensaje: 'Estado actualizado correctamente' });
    } catch (error) {
        console.error("Error al actualizar estado de especialidad:", error);
        res.status(500).json({ success: false, error: error.message });
    }
}

async function listarMedicos(req, res) {
    const { hospId, espId } = req.params;
    try {
        const rows = await adminService.listarMedicosPorEspecialidad(hospId, espId);
        res.json(rows);
    } catch (err) {
        console.error("Error al listar médicos:", err);
        res.status(500).json({ error: err.message });
    }
}

async function registrarHorario(req, res) {
    const { medico_id, fecha, hora_inicio, hora_fin } = req.body;
    try {
        await adminService.crearHorario({ medico_id, fecha, hora_inicio, hora_fin });
        res.status(201).json({ success: true, mensaje: 'Horario agregado con éxito' });
    } catch (err) {
        console.error("Error al registrar horario:", err);
        res.status(500).json({ error: err.message });
    }
}

async function registrarMedico(req, res) {
    try {
        await adminService.crearMedico(req.body);
        res.status(201).json({ success: true, mensaje: 'Médico registrado con éxito' });
    } catch (err) {
        console.error("Error al registrar médico:", err);
        // Captura duplicados lanzados por las restricciones UNIQUE de MySQL
        if (err.code === 'ER_DUP_ENTRY') {
            const detalle = err.message || '';
            if (detalle.includes('uq_medicos_cmp')) {
                return res.status(400).json({
                    success: false,
                    error: 'Ya existe un médico registrado con ese número de CMP.'
                });
            }
            if (detalle.includes('uq_medicos_rne')) {
                return res.status(400).json({
                    success: false,
                    error: 'Ya existe un médico registrado con ese número de RNE.'
                });
            }
            return res.status(400).json({
                success: false,
                error: 'Ya existe un médico registrado con esos datos duplicados.'
            });
        }

        res.status(500).json({ success: false, error: err.message });
    }
}

async function metricas(req, res) {
    try {
        const data = await adminService.obtenerMetricas();
        res.json(data);
    } catch (err) {
        console.error("Error al obtener métricas:", err);
        res.status(500).json({ error: err.message });
    }
}

async function citasRecientes(req, res) {
    try {
        const rows = await adminService.obtenerCitasRecientes();
        res.json(rows);
    } catch (err) {
        console.error("Error al obtener citas recientes:", err);
        res.status(500).json({ error: err.message });
    }
}

async function eliminarHorario(req, res) {
    try {
        const { id } = req.params;
        const resultado = await adminService.desactivarHorario(id);

        if (resultado.bloqueado) {
            return res.status(400).json({
                success: false,
                error: 'No se puede eliminar este turno porque ya cuenta con una cita reservada por un paciente.'
            });
        }

        res.json({ success: true, message: 'Turno desactivado correctamente' });
    } catch (err) {
        console.error("Error al actualizar el estado del horario:", err);
        res.status(500).json({ success: false, error: 'Error al procesar la solicitud' });
    }
}

async function horariosPorMedico(req, res) {
    const { id } = req.params;
    try {
        const rows = await adminService.obtenerHorariosMedico(id);
        res.json(rows);
    } catch (err) {
        console.error("Error al obtener los horarios del médico:", err);
        res.status(500).json({ error: 'Error al cargar los horarios' });
    }
}

async function graficoEspecialidades(req, res) {
    try {
        const rows = await adminService.obtenerGraficoEspecialidades();
        res.json(rows);
    } catch (err) {
        console.error("Error al obtener gráfico de especialidades:", err);
        res.status(500).json({ error: err.message });
    }
}

async function dashboardCompleto(req, res) {
    try {
        const data = await adminService.obtenerDashboardCompleto();
        res.json(data);
    } catch (err) {
        console.error("Error en dashboard completo:", err);
        res.status(500).json({ error: err.message });
    }
}

//HORARIO
async function preferenciasHorarias(req, res) {
    try {
        const data = await adminService.obtenerPreferenciasHorarias();
        res.json({ success: true, ...data });
    } catch (err) {
        console.error('Error al obtener preferencias horarias:', err);
        res.status(500).json({ error: err.message });
    }
}

module.exports = {
    listarEspecialidadesAdmin,
    cambiarEstadoEspecialidad,
    listarMedicos,
    registrarHorario,
    registrarMedico,
    metricas,
    citasRecientes,
    eliminarHorario,
    horariosPorMedico,
    graficoEspecialidades,
    dashboardCompleto,
    //HORARIO
    preferenciasHorarias
};