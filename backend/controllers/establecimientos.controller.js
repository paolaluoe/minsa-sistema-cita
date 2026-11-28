const establecimientosService = require('../services/establecimientos.service');

async function getEstablecimientos(req, res) {
    try {
        const hospitales = await establecimientosService.listarEstablecimientosActivos();
        res.json(hospitales);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

async function getEspecialidades(req, res) {
    try {
        const rows = await establecimientosService.listarEspecialidadesHabilitadas(req.params.id);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

async function getEspecialidadesAdmin(req, res) {
    try {
        const rows = await establecimientosService.listarEspecialidadesAdmin(req.params.id);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

async function updateEstadoEspecialidad(req, res) {
    const { hospId, espId } = req.params;
    const { estado } = req.body;
    try {
        await establecimientosService.actualizarEstadoEspecialidad(hospId, espId, estado);
        res.json({ success: true, mensaje: 'Estado actualizado correctamente' });
    } catch (error) {
        console.error('Error al actualizar estado de especialidad:', error);
        res.status(500).json({ success: false, error: error.message });
    }
}

async function getMedicosLista(req, res) {
    const { hospId, espId } = req.params;
    try {
        const rows = await establecimientosService.listarMedicosPorSedeYEspecialidad(hospId, espId);
        res.json(rows);
    } catch (err) {
        console.error('Error al listar médicos:', err);
        res.status(500).json({ error: err.message });
    }
}

module.exports = {
    getEstablecimientos,
    getEspecialidades,
    getEspecialidadesAdmin,
    updateEstadoEspecialidad,
    getMedicosLista
};