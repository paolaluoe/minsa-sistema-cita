const db = require('../config/db');

async function obtenerMedicosHorarios(hospId, espId) {
    const query = `
        SELECT h.id as horario_id, h.fecha, h.hora_inicio, h.hora_fin, h.disponible,
               m.id as medico_id, CONCAT(m.nombres, ' ', m.apellidos) as medico_nombre,
               m.cmp, m.rne, m.anios_experiencia, m.formacion, m.idiomas,
               e.id as especialidad_id, e.nombre as especialidad_name
        FROM horarios_medicos h
        INNER JOIN medicos m ON h.medico_id = m.id
        INNER JOIN especialidades e ON m.especialidad_id = e.id
        WHERE m.establecimiento_id = ?
          AND m.especialidad_id = ?
          AND h.estado != 'Inactivo'
          AND (h.disponible = 1 OR h.disponible = TRUE)
          AND TIMESTAMP(h.fecha, h.hora_inicio) >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 HOUR)
    `;
    const [rows] = await db.query(query, [hospId, espId]);
    return rows;
}

async function crearCita({ usuario_id, horario_id, establecimiento_id, especialidad_id, medico_id }) {
    const [result] = await db.query(
        `INSERT INTO citas (usuario_id, horario_id, establecimiento_id, especialidad_id, medico_id, estado) 
         VALUES (?, ?, ?, ?, ?, 'RESERVADA')`,
        [usuario_id, horario_id, establecimiento_id, especialidad_id, medico_id]
    );

    await db.query(
        `UPDATE horarios_medicos SET disponible = FALSE WHERE id = ?`,
        [horario_id]
    );

    return `M-${1000 + result.insertId}`;
}

async function cancelarCita(id) {
    const [citaRows] = await db.query(`SELECT horario_id FROM citas WHERE id = ?`, [id]);
    if (citaRows.length === 0) {
        return { encontrada: false };
    }

    const horarioId = citaRows[0].horario_id;

    await db.query(`UPDATE citas SET estado = 'CANCELADA' WHERE id = ?`, [id]);
    await db.query(`UPDATE horarios_medicos SET disponible = TRUE WHERE id = ?`, [horarioId]);

    return { encontrada: true };
}

async function obtenerCitasPorUsuario(usuarioId) {
    const query = `
        SELECT c.id as cita_id, c.estado, c.created_at,
               DATE_FORMAT(h.fecha, '%Y-%m-%d') as fecha, h.hora_inicio, h.hora_fin,
               est.nombre as establecimiento_name, est.ubicacion as establecimiento_direccion,
               esp.nombre as especialidad_name,
               CONCAT(m.nombres, ' ', m.apellidos) as medico_nombre
        FROM citas c
        INNER JOIN horarios_medicos h ON c.horario_id = h.id
        INNER JOIN establecimientos est ON c.establecimiento_id = est.id
        INNER JOIN especialidades esp ON c.especialidad_id = esp.id
        INNER JOIN medicos m ON h.medico_id = m.id
        WHERE c.usuario_id = ?
          AND UPPER(TRIM(c.estado)) = 'RESERVADA'
          AND TIMESTAMP(h.fecha, h.hora_fin) >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 HOUR)
        ORDER BY h.fecha ASC, h.hora_inicio ASC
    `;
    const [rows] = await db.query(query, [usuarioId]);
    return rows;
}

async function obtenerCitasPorDni(dni) {
    const query = `
        SELECT c.id as cita_id, c.estado, c.created_at,
               DATE_FORMAT(h.fecha, '%Y-%m-%d') as fecha, h.hora_inicio, h.hora_fin,
               est.nombre as establecimiento_name, est.ubicacion as establecimiento_direccion,
               esp.nombre as especialidad_name,
               CONCAT(m.nombres, ' ', m.apellidos) as medico_nombre
        FROM citas c
        INNER JOIN usuarios u ON c.usuario_id = u.id
        INNER JOIN horarios_medicos h ON c.horario_id = h.id
        INNER JOIN establecimientos est ON c.establecimiento_id = est.id
        INNER JOIN especialidades esp ON c.especialidad_id = esp.id
        INNER JOIN medicos m ON h.medico_id = m.id
        WHERE u.dni = ?
          AND UPPER(TRIM(c.estado)) = 'RESERVADA'
          AND TIMESTAMP(h.fecha, h.hora_fin) >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 HOUR)
        ORDER BY h.fecha ASC, h.hora_inicio ASC
    `;
    const [rows] = await db.query(query, [dni]);
    return rows;
}

async function obtenerUsuarioIdPorDni(dni) {
    const [rows] = await db.query("SELECT id FROM usuarios WHERE dni = ?", [dni]);
    return rows.length > 0 ? rows[0].id : null;
}
// NUEVA VISTA PARA FLEXIBILDIAD//
async function obtenerFiltrosDisponibles() {
    const filtroDisponibleVigente = `
        h.estado != 'Inactivo'
        AND (h.disponible = 1 OR h.disponible = TRUE)
        AND TIMESTAMP(h.fecha, h.hora_inicio) >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 HOUR)
    `;

    const [especialidades] = await db.query(
        `SELECT DISTINCT e.id, e.nombre
         FROM especialidades e
         INNER JOIN medicos m ON m.especialidad_id = e.id
         INNER JOIN horarios_medicos h ON h.medico_id = m.id
         WHERE ${filtroDisponibleVigente}
         ORDER BY e.nombre ASC`
    );

    const [establecimientos] = await db.query(
        `SELECT DISTINCT est.id, est.nombre, est.ubicacion
         FROM establecimientos est
         INNER JOIN medicos m ON m.establecimiento_id = est.id
         INNER JOIN horarios_medicos h ON h.medico_id = m.id
         WHERE ${filtroDisponibleVigente}
         ORDER BY est.nombre ASC`
    );

    const [medicos] = await db.query(
        `SELECT DISTINCT m.id, CONCAT(m.nombres, ' ', m.apellidos) AS nombre,
                m.especialidad_id, m.establecimiento_id
         FROM medicos m
         INNER JOIN horarios_medicos h ON h.medico_id = m.id
         WHERE ${filtroDisponibleVigente}
         ORDER BY nombre ASC`
    );

    return { especialidades, establecimientos, medicos };
}

async function buscarDisponibilidadFlexible({ especialidad_id, establecimiento_id, medico_id, fecha, turno }) {
    let query = `
        SELECT h.id AS horario_id,
               DATE_FORMAT(h.fecha, '%Y-%m-%d') AS fecha,
               h.hora_inicio,
               h.hora_fin,
               h.disponible,
               m.id AS medico_id,
               CONCAT(m.nombres, ' ', m.apellidos) AS medico_nombre,
               m.cmp,
               m.rne,
               m.anios_experiencia,
               m.formacion,
               m.idiomas,
               e.id AS especialidad_id,
               e.nombre AS especialidad_name,
               est.id AS establecimiento_id,
               est.nombre AS establecimiento_name,
               est.ubicacion AS establecimiento_direccion
        FROM horarios_medicos h
        INNER JOIN medicos m ON h.medico_id = m.id
        INNER JOIN especialidades e ON m.especialidad_id = e.id
        INNER JOIN establecimientos est ON m.establecimiento_id = est.id
        WHERE h.estado != 'Inactivo'
          AND (h.disponible = 1 OR h.disponible = TRUE)
          AND TIMESTAMP(h.fecha, h.hora_inicio) >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 HOUR)
    `;

    const params = [];

    if (especialidad_id) {
        query += ` AND m.especialidad_id = ?`;
        params.push(especialidad_id);
    }
    if (establecimiento_id) {
        query += ` AND m.establecimiento_id = ?`;
        params.push(establecimiento_id);
    }
    if (medico_id) {
        query += ` AND m.id = ?`;
        params.push(medico_id);
    }
    if (fecha) {
        query += ` AND DATE(h.fecha) = ?`;
        params.push(fecha);
    }
    if (turno === 'manana') {
        query += ` AND h.hora_inicio >= '07:00:00' AND h.hora_inicio < '12:00:00'`;
    } else if (turno === 'tarde') {
        query += ` AND h.hora_inicio >= '12:00:00' AND h.hora_inicio < '18:00:00'`;
    } else if (turno === 'noche') {
        query += ` AND h.hora_inicio >= '18:00:00' AND h.hora_inicio <= '21:00:00'`;
    }

    query += ` ORDER BY h.fecha ASC, h.hora_inicio ASC`;

    const [rows] = await db.query(query, params);
    return rows;
}

//GUARDAR HISROTIAL HORARIO
async function registrarPreferenciaTurno({
    usuario_id = null,
    turno_solicitado = 'todos',
    especialidad_id = null,
    establecimiento_id = null,
    fecha_preferida = null,
    origen_flujo = 'paso_a_paso',
    tuvo_disponibilidad = 0,
    cita_confirmada = 0
}) {
    const turnosValidos = ['todos', 'manana', 'tarde', 'noche'];
    const turnoLimpio = turnosValidos.includes(String(turno_solicitado).toLowerCase())
        ? String(turno_solicitado).toLowerCase()
        : 'todos';

    const origenLimpio = ['paso_a_paso', 'busqueda_flexible'].includes(origen_flujo)
        ? origen_flujo
        : 'paso_a_paso';

    const [result] = await db.query(
        `INSERT INTO preferencias_horarias_pacientes (
            usuario_id,
            turno_solicitado,
            especialidad_id,
            establecimiento_id,
            fecha_preferida,
            origen_flujo,
            tuvo_disponibilidad,
            cita_confirmada
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            usuario_id || null,
            turnoLimpio,
            especialidad_id || null,
            establecimiento_id || null,
            fecha_preferida || null,
            origenLimpio,
            tuvo_disponibilidad ? 1 : 0,
            cita_confirmada ? 1 : 0
        ]
    );

    return result.insertId;
}


module.exports = {
    obtenerMedicosHorarios,
    crearCita,
    cancelarCita,
    obtenerCitasPorUsuario,
    obtenerCitasPorDni,
    obtenerUsuarioIdPorDni,
    //AGREGAR PARA NEUVAS VISTAS //
    obtenerFiltrosDisponibles,
    buscarDisponibilidadFlexible,
    //HORARIO
    registrarPreferenciaTurno
};