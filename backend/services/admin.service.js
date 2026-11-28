const db = require('../config/db');

async function obtenerEspecialidadesAdmin(hospId) {
    const [rows] = await db.query(`
        SELECT e.id, e.nombre, e.descripcion, e.icono, ee.estado 
        FROM especialidades e
        JOIN establecimiento_especialidad ee ON e.id = ee.especialidad_id
        WHERE ee.establecimiento_id = ?
    `, [hospId]);
    return rows;
}

async function actualizarEstadoEspecialidad(hospId, espId, estado) {
    await db.query(`
        UPDATE establecimiento_especialidad 
        SET estado = ? 
        WHERE establecimiento_id = ? AND especialidad_id = ?
    `, [estado, hospId, espId]);
}

async function listarMedicosPorEspecialidad(hospId, espId) {
    const [rows] = await db.query(
        `SELECT id, CONCAT(nombres, ' ', apellidos) as nombre_completo 
         FROM medicos 
         WHERE establecimiento_id = ? AND especialidad_id = ?`,
        [hospId, espId]
    );
    return rows;
}

async function crearHorario({ medico_id, fecha, hora_inicio, hora_fin }) {
    await db.query(
        `INSERT INTO horarios_medicos (medico_id, fecha, hora_inicio, hora_fin, disponible) VALUES (?, ?, ?, ?, TRUE)`,
        [medico_id, fecha, hora_inicio, hora_fin]
    );
}

async function crearMedico({
    nombres,
    apellidos,
    establecimiento_id,
    especialidad_id,
    cmp,
    rne,
    anios_experiencia,
    formacion,
    idiomas
}) {
    await db.query(
        `INSERT INTO medicos (
            nombres,
            apellidos,
            establecimiento_id,
            especialidad_id,
            cmp,
            rne,
            anios_experiencia,
            formacion,
            idiomas
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            nombres,
            apellidos,
            establecimiento_id,
            especialidad_id,
            cmp || null,
            rne || null,
            Number.isNaN(Number(anios_experiencia)) ? 0 : Number(anios_experiencia),
            formacion || null,
            idiomas || 'Español'
        ]
    );
}

async function obtenerMetricas() {
    const [citas] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'RESERVADA'");
    const [medicos] = await db.query("SELECT COUNT(*) as total FROM medicos");
    const [pacientes] = await db.query("SELECT COUNT(*) as total FROM usuarios WHERE rol = 'paciente'");
    const [hospitales] = await db.query("SELECT COUNT(*) as total FROM establecimientos");

    return {
        citas_activas: citas[0].total,
        total_medicos: medicos[0].total,
        total_pacientes: pacientes[0].total,
        total_hospitales: hospitales[0].total
    };
}

async function obtenerCitasRecientes() {
    const query = `
        SELECT c.id as cita_id, u.nombres as paciente_nombre, esp.nombre as especialidad_name,
               est.nombre as establecimiento_name, c.estado
        FROM citas c
        INNER JOIN usuarios u ON c.usuario_id = u.id
        INNER JOIN especialidades esp ON c.especialidad_id = esp.id
        INNER JOIN establecimientos est ON c.establecimiento_id = est.id
        WHERE c.estado = 'RESERVADA'
        ORDER BY c.id DESC
        LIMIT 5
    `;
    const [rows] = await db.query(query);
    return rows;
}

async function desactivarHorario(id) {
    const [horarioRows] = await db.query("SELECT disponible FROM horarios_medicos WHERE id = ?", [id]);

    if (horarioRows.length > 0 && (horarioRows[0].disponible == 0 || horarioRows[0].disponible === false)) {
        return { bloqueado: true };
    }

    await db.query(
        "UPDATE horarios_medicos SET estado = 'Inactivo' WHERE id = ?",
        [id]
    );

    return { bloqueado: false };
}

async function obtenerHorariosMedico(medicoId) {
    const [rows] = await db.query(
        "SELECT * FROM horarios_medicos WHERE medico_id = ? AND estado != 'Inactivo'",
        [medicoId]
    );
    return rows;
}

async function obtenerGraficoEspecialidades() {
    const query = `
        SELECT 
            esp.nombre as especialidad_nombre,
            COUNT(c.id) as total
        FROM citas c
        INNER JOIN especialidades esp ON c.especialidad_id = esp.id
        WHERE c.estado = 'RESERVADA'
        GROUP BY esp.id, esp.nombre
    `;
    const [rows] = await db.query(query);
    return rows;
}

async function obtenerDashboardCompleto() {
    const [totalCitas] = await db.query("SELECT COUNT(*) as total FROM citas");
    const [citasAtendidas] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'ATENDIDA'");
    const [citasCanceladas] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'CANCELADA'");
    const [citasInasistencia] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'NO_ASISTIO'");
    const [citasReservadas] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'RESERVADA'");

    const totalGral = totalCitas[0].total || 1;
    const prog = totalGral;
    const aten = citasAtendidas[0].total;
    const canc = citasCanceladas[0].total;
    const inas = citasInasistencia[0].total;
    const resv = citasReservadas[0].total;

    const tasaInasistencia = ((inas / totalGral) * 100).toFixed(1);
    const pctAtendidas = ((aten / totalGral) * 100).toFixed(1);
    const pctCanceladas = ((canc / totalGral) * 100).toFixed(1);

    const [porHospital] = await db.query(`
        SELECT 
            est.id,
            est.nombre AS hospital_nombre,
            COUNT(c.id) AS total_atenciones
        FROM citas c
        INNER JOIN establecimientos est ON est.id = c.establecimiento_id
        GROUP BY est.id, est.nombre
        ORDER BY total_atenciones DESC
    `);

    const [porEspecialidad] = await db.query(`
        SELECT esp.nombre as especialidad_nombre, COUNT(c.id) as total
        FROM citas c
        JOIN especialidades esp ON c.especialidad_id = esp.id
        GROUP BY esp.id, esp.nombre
    `);

    const [reprogramadasRows] = await db.query("SELECT COUNT(*) as total FROM citas WHERE estado = 'REPROGRAMADA'");

    const distribucionEstados = {
        reservadas: prog,
        reprogramadas: reprogramadasRows[0].total,
        atendidas: aten,
        canceladas: canc,
        inasistencias: inas
    };

    return {
        tarjetas: {
            programadas: prog,
            activas: resv,
            atendidas: aten,
            canceladas: canc,
            inasistencias: inas,
            tasaInasistencia,
            pctAtendidas,
            pctCanceladas
        },
        porHospital,
        porEspecialidad,
        distribucionEstados
    };
}

//HORARIO 

async function obtenerPreferenciasHorarias() {
    const [prefsRows] = await db.query(`
        SELECT
            p.usuario_id,
            TRIM(CONCAT_WS(' ', u.nombres, u.apellidos)) AS paciente_nombre,
            LOWER(TRIM(p.turno_solicitado)) AS turno_solicitado,
            p.fecha_preferida,
            COALESCE(p.tuvo_disponibilidad, 1) AS tuvo_disponibilidad,
            COALESCE(p.cita_confirmada, 0) AS cita_confirmada
        FROM preferencias_horarias_pacientes p
        LEFT JOIN usuarios u ON u.id = p.usuario_id
        WHERE LOWER(TRIM(p.turno_solicitado)) IN ('manana', 'tarde', 'noche')
    `);

    const [citasRows] = await db.query(`
        SELECT
            c.usuario_id,
            TRIM(CONCAT_WS(' ', u.nombres, u.apellidos)) AS paciente_nombre,
            hm.fecha,
            hm.hora_inicio,
            CASE
                WHEN HOUR(hm.hora_inicio) >= 7 AND HOUR(hm.hora_inicio) < 12 THEN 'manana'
                WHEN HOUR(hm.hora_inicio) >= 12 AND HOUR(hm.hora_inicio) < 18 THEN 'tarde'
                WHEN HOUR(hm.hora_inicio) >= 18 AND HOUR(hm.hora_inicio) <= 21 THEN 'noche'
                ELSE NULL
            END AS turno_calculado
        FROM citas c
        INNER JOIN horarios_medicos hm ON hm.id = c.horario_id
        LEFT JOIN usuarios u ON u.id = c.usuario_id
        WHERE UPPER(COALESCE(c.estado, '')) != 'CANCELADA'
    `);

    const mapaTurnos = {
        manana: { turno_solicitado: 'manana', total_solicitudes: 0, con_disponibilidad: 0, sin_disponibilidad: 0, citas_confirmadas: 0 },
        tarde: { turno_solicitado: 'tarde', total_solicitudes: 0, con_disponibilidad: 0, sin_disponibilidad: 0, citas_confirmadas: 0 },
        noche: { turno_solicitado: 'noche', total_solicitudes: 0, con_disponibilidad: 0, sin_disponibilidad: 0, citas_confirmadas: 0 }
    };

    const mapaDetalle = new Map();

    function sumarDetalle(usuarioId, pacienteNombre, turno, confirmada) {
        if (!mapaTurnos[turno]) return;
        const key = `${usuarioId ?? 'invitado'}`;
        if (!mapaDetalle.has(key)) {
            mapaDetalle.set(key, {
                usuario_id: usuarioId ?? null,
                paciente_nombre: pacienteNombre || null,
                turno_solicitado: turno,
                conteoTurnos: { manana: 0, tarde: 0, noche: 0 },
                veces_elegido: 0,
                atendidos_en_turno: 0
            });
        }
        const entry = mapaDetalle.get(key);
        entry.conteoTurnos[turno] += 1;
        entry.veces_elegido += 1;
        if (confirmada) entry.atendidos_en_turno += 1;
        if (!entry.paciente_nombre && pacienteNombre) {
            entry.paciente_nombre = pacienteNombre;
        }
    }
    const tieneCitaValida = (p) => {
        const fechaPref = p.fecha_preferida ? String(p.fecha_preferida).slice(0, 10) : null;
        return citasRows.some((c) => {
            if (c.turno_calculado !== p.turno_solicitado) return false;
            const mismoUsuario = (c.usuario_id ?? null) === (p.usuario_id ?? null);
            if (!mismoUsuario) return false;
            const fechaCita = c.fecha ? String(c.fecha).slice(0, 10) : null;
            return !fechaPref || (fechaPref && fechaCita && fechaPref === fechaCita);
        });
    };

    // 1. Preferencias explícitas: solo cuentan como confirmadas si tienen cita válida asociada
    for (const p of prefsRows) {
        const turno = p.turno_solicitado;
        if (!mapaTurnos[turno]) continue;

        const esSinCupo = Number(p.tuvo_disponibilidad) === 0;
        const esConfirmada = Number(p.cita_confirmada) === 1 && tieneCitaValida(p);

        mapaTurnos[turno].total_solicitudes += 1;
        if (esSinCupo) {
            mapaTurnos[turno].sin_disponibilidad += 1;
        } else {
            mapaTurnos[turno].con_disponibilidad += 1;
        }
        if (esConfirmada) {
            mapaTurnos[turno].citas_confirmadas += 1;
        }

        sumarDetalle(p.usuario_id, p.paciente_nombre, turno, esConfirmada);
    }

    // 2. Citas históricas / no canceladas que aún no tengan preferencia confirmada equivalente
    for (const c of citasRows) {
        const turno = c.turno_calculado;
        if (!turno || !mapaTurnos[turno]) continue;

        const fechaCita = c.fecha ? String(c.fecha).slice(0, 10) : null;

        const yaRegistradaEnPrefs = prefsRows.some((p) => {
            if (Number(p.cita_confirmada) !== 1) return false;
            if (p.turno_solicitado !== turno) return false;
            const mismoUsuario = (p.usuario_id ?? null) === (c.usuario_id ?? null);
            if (!mismoUsuario) return false;

            const fechaPref = p.fecha_preferida ? String(p.fecha_preferida).slice(0, 10) : null;
            return (fechaPref && fechaCita && fechaPref === fechaCita) || !fechaPref;
        });

        if (yaRegistradaEnPrefs) continue;

        mapaTurnos[turno].total_solicitudes += 1;
        mapaTurnos[turno].con_disponibilidad += 1;
        mapaTurnos[turno].citas_confirmadas += 1;

        sumarDetalle(c.usuario_id, c.paciente_nombre, turno, true);
    }

    const resumenPorTurno = Object.values(mapaTurnos).sort(
        (a, b) => b.total_solicitudes - a.total_solicitudes
    );

    const etiquetaTurno = {
        manana: 'Mañana',
        tarde: 'Tarde',
        noche: 'Noche'
    };

    const detallePorPaciente = Array.from(mapaDetalle.values())
        .map(({ conteoTurnos, ...rest }) => {
            const total = rest.veces_elegido || 1;
            const turnosOrdenados = Object.entries(conteoTurnos)
                .filter(([, cant]) => cant > 0)
                .sort((a, b) => b[1] - a[1]);

            const turnoPrincipal = turnosOrdenados.length > 0 ? turnosOrdenados[0][0] : rest.turno_solicitado;
            const resumenTurnos = turnosOrdenados
                .map(([t, cant]) => {
                    const pct = Math.round((cant / total) * 100);
                    return `${etiquetaTurno[t]} ${pct}% (${cant})`;
                })
                .join(' · ');

            return {
                ...rest,
                turno_solicitado: turnoPrincipal,
                resumen_turnos: resumenTurnos
            };
        })
        .sort((a, b) => b.veces_elegido - a.veces_elegido)
        .slice(0, 50);

    const rangoMasSolicitado = resumenPorTurno.length > 0 && resumenPorTurno[0].total_solicitudes > 0
        ? resumenPorTurno[0].turno_solicitado
        : null;

    return {
        rangoMasSolicitado,
        resumenPorTurno,
        detallePorPaciente
    };
}
module.exports = {
    obtenerEspecialidadesAdmin,
    actualizarEstadoEspecialidad,
    listarMedicosPorEspecialidad,
    crearHorario,
    crearMedico,
    obtenerMetricas,
    obtenerCitasRecientes,
    desactivarHorario,
    obtenerHorariosMedico,
    obtenerGraficoEspecialidades,
    obtenerDashboardCompleto,

    //HORARIO
    obtenerPreferenciasHorarias
};