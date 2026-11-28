const db = require('../config/db');

async function obtenerCitasMedico(medicoId) {
    const [rows] = await db.query(
        `SELECT 
            c.id,
            c.estado,
            u.dni,
            CONCAT(u.nombres, ' ', u.apellidos) AS paciente,
            h.fecha,
            h.hora_inicio,
            h.hora_fin
         FROM citas c
         INNER JOIN usuarios u ON c.usuario_id = u.id
         LEFT JOIN horarios_medicos h ON c.horario_id = h.id
         WHERE c.medico_id = ?
         ORDER BY h.fecha DESC, h.hora_inicio ASC`,
        [medicoId]
    );
    return rows;
}

async function actualizarEstadoCitaMedico(citaId, estado) {
    const permitidos = ['ATENDIDA', 'NO_ASISTIO'];
    if (!permitidos.includes(estado)) {
        return { invalido: true };
    }

    const [result] = await db.query(
        'UPDATE citas SET estado = ? WHERE id = ?',
        [estado, citaId]
    );
    return { invalido: false, afectadas: result.affectedRows };
}

module.exports = {
    obtenerCitasMedico,
    actualizarEstadoCitaMedico
};