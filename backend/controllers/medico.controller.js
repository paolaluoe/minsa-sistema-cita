const medicoService = require('../services/medico.service');

async function listarCitas(req, res) {
    try {
        const rows = await medicoService.obtenerCitasMedico(req.params.medicoId);
        res.json(rows);
    } catch (err) {
        console.error('Error al listar citas del médico:', err);
        res.status(500).json({ error: err.message });
    }
}

async function cambiarEstadoCita(req, res) {
    try {
        const { estado } = req.body;
        const resultado = await medicoService.actualizarEstadoCitaMedico(req.params.citaId, estado);

        if (resultado.invalido) {
            return res.status(400).json({ success: false, error: 'Estado no permitido para el médico.' });
        }

        res.json({ success: true, mensaje: 'Estado actualizado' });
    } catch (err) {
        console.error('Error al actualizar cita:', err);
        res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = {
    listarCitas,
    cambiarEstadoCita
};