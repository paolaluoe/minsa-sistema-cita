const db = require('../config/db');

async function listarEstablecimientosActivos() {
    const [rows] = await db.query(
        "SELECT id, nombre, ubicacion FROM establecimientos WHERE estado = 'activo'"
    );
    return rows.map(h => ({
        id: h.id,
        nombre: h.nombre,
        direccion: h.ubicacion,
        mapa_url: `https://maps.google.com/maps?q=${encodeURIComponent(h.nombre + ' ' + h.ubicacion)}&t=&z=15&ie=UTF8&iwloc=&output=embed`
    }));
}

async function listarEspecialidadesHabilitadas(establecimientoId) {
    const [rows] = await db.query(
        `SELECT e.id, e.nombre, e.descripcion, e.icono
         FROM especialidades e
         JOIN establecimiento_especialidad ee ON e.id = ee.especialidad_id
         WHERE ee.establecimiento_id = ? AND ee.estado = 'Habilitado'`,
        [establecimientoId]
    );
    return rows;
}

async function listarEspecialidadesAdmin(establecimientoId) {
    const [rows] = await db.query(
        `SELECT e.id, e.nombre, e.descripcion, e.icono, ee.estado
         FROM especialidades e
         JOIN establecimiento_especialidad ee ON e.id = ee.especialidad_id
         WHERE ee.establecimiento_id = ?`,
        [establecimientoId]
    );
    return rows;
}

async function actualizarEstadoEspecialidad(hospId, espId, estado) {
    await db.query(
        `UPDATE establecimiento_especialidad
         SET estado = ?
         WHERE establecimiento_id = ? AND especialidad_id = ?`,
        [estado, hospId, espId]
    );
}

async function listarMedicosPorSedeYEspecialidad(hospId, espId) {
    const [rows] = await db.query(
        `SELECT id, CONCAT(nombres, ' ', apellidos) as nombre_completo
         FROM medicos
         WHERE establecimiento_id = ? AND especialidad_id = ?`,
        [hospId, espId]
    );
    return rows;
}

module.exports = {
    listarEstablecimientosActivos,
    listarEspecialidadesHabilitadas,
    listarEspecialidadesAdmin,
    actualizarEstadoEspecialidad,
    listarMedicosPorSedeYEspecialidad
};