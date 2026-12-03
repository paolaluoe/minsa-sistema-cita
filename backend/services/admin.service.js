const db = require('../config/db');

const MIN_JORNADA_MIN = 7 * 60;  // 07:00
const MAX_JORNADA_MIN = 21 * 60; // 21:00
const DURACION_JORNADA_MIN = 8 * 60; // 480 min (8 horas)
const DURACION_BLOQUE_MIN = 45;     // 45 min de cita
const DESCANSO_BLOQUE_MIN = 15;     // 15 min libres entre bloques

function crearErrorValidacion(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

function normalizarHora(horaStr) {
    if (!horaStr || typeof horaStr !== 'string') return null;
    const partes = horaStr.trim().split(':');
    if (partes.length < 2) return null;
    const hh = partes[0].padStart(2, '0');
    const mm = partes[1].padStart(2, '0');
    const ss = (partes[2] || '00').padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
}

function horaAMinutos(horaStr) {
    const norm = normalizarHora(horaStr);
    if (!norm) return null;
    const [hh, mm] = norm.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    return hh * 60 + mm;
}

function obtenerFechaHoyPeru() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}

function validarJornadaOchoHoras(jornadaInicio, jornadaFin) {
    const inicioNorm = normalizarHora(jornadaInicio);
    const finNorm = normalizarHora(jornadaFin);
    const minIni = horaAMinutos(inicioNorm);
    const minFin = horaAMinutos(finNorm);

    if (minIni === null || minFin === null) {
        throw crearErrorValidacion('La jornada del médico debe tener hora de inicio y fin válidas.');
    }
    if (minIni < MIN_JORNADA_MIN || minFin > MAX_JORNADA_MIN) {
        throw crearErrorValidacion('La jornada médica debe estar dentro del horario MINSA (07:00 a 21:00).');
    }
    if (minFin - minIni !== DURACION_JORNADA_MIN) {
        throw crearErrorValidacion('La jornada laboral del médico debe ser exactamente de 8 horas.');
    }

    return { jornada_inicio: inicioNorm, jornada_fin: finNorm };
}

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
        `SELECT id, CONCAT(nombres, ' ', apellidos) as nombre_completo, cmp, jornada_inicio, jornada_fin
         FROM medicos 
         WHERE establecimiento_id = ? AND especialidad_id = ?`,
        [hospId, espId]
    );
    return rows;
}

async function crearHorario({ medico_id, fecha, hora_inicio, hora_fin }) {
    if (!medico_id || !fecha || !hora_inicio || !hora_fin) {
        throw crearErrorValidacion('Debe completar médico, fecha, hora de inicio y hora de fin.');
    }

    const fechaStr = String(fecha).slice(0, 10);
    const hoyPeru = obtenerFechaHoyPeru();
    if (fechaStr < hoyPeru) {
        throw crearErrorValidacion(`No se pueden asignar horarios en fechas pasadas (hoy en Perú es ${hoyPeru}).`);
    }

    const iniNorm = normalizarHora(hora_inicio);
    const finNorm = normalizarHora(hora_fin);
    const minIni = horaAMinutos(iniNorm);
    const minFin = horaAMinutos(finNorm);

    if (minIni === null || minFin === null) {
        throw crearErrorValidacion('Formato de hora inválido.');
    }
    if (minFin - minIni !== DURACION_BLOQUE_MIN) {
        throw crearErrorValidacion('Cada bloque de atención debe durar exactamente 45 minutos.');
    }

    const [medRows] = await db.query(
        'SELECT id, jornada_inicio, jornada_fin FROM medicos WHERE id = ?',
        [medico_id]
    );
    if (!medRows || medRows.length === 0) {
        throw crearErrorValidacion('El médico seleccionado no existe.', 404);
    }

    const medico = medRows[0];
    const jInicioMin = horaAMinutos(medico.jornada_inicio || '07:00:00');
    const jFinMin = horaAMinutos(medico.jornada_fin || '15:00:00');

    if (minIni < jInicioMin || minFin > jFinMin) {
        throw crearErrorValidacion(
            `El horario (${iniNorm.slice(0, 5)} - ${finNorm.slice(0, 5)}) está fuera de la jornada asignada al médico (${String(medico.jornada_inicio).slice(0, 5)} - ${String(medico.jornada_fin).slice(0, 5)}).`
        );
    }

    // Verificar cruces y margen de 15 minutos libres con horarios activos del mismo día
    const [existentes] = await db.query(
        `SELECT hora_inicio, hora_fin 
         FROM horarios_medicos 
         WHERE medico_id = ? AND fecha = ? AND COALESCE(estado, '') != 'Inactivo'`,
        [medico_id, fechaStr]
    );

    const hayCruceOMargen = existentes.some((h) => {
        const exIni = horaAMinutos(h.hora_inicio);
        const exFin = horaAMinutos(h.hora_fin);
        if (exIni === null || exFin === null) return false;
        // Se exige al menos 15 min libres entre el fin de un bloque y el inicio del siguiente
        return minIni < (exFin + DESCANSO_BLOQUE_MIN) && minFin > (exIni - DESCANSO_BLOQUE_MIN);
    });

    if (hayCruceOMargen) {
        throw crearErrorValidacion('El bloque se cruza con otro turno o no respeta los 15 minutos libres entre atenciones.');
    }

    await db.query(
        `INSERT INTO horarios_medicos (medico_id, fecha, hora_inicio, hora_fin, disponible, estado)
         VALUES (?, ?, ?, ?, TRUE, 'Disponible')`,
        [medico_id, fechaStr, iniNorm, finNorm]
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
    idiomas,
    jornada_inicio,
    jornada_fin
}) {
    const jornada = validarJornadaOchoHoras(
        jornada_inicio || '07:00:00',
        jornada_fin || '15:00:00'
    );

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
            idiomas,
            jornada_inicio,
            jornada_fin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            nombres,
            apellidos,
            establecimiento_id,
            especialidad_id,
            cmp || null,
            rne || null,
            Number.isNaN(Number(anios_experiencia)) ? 0 : Number(anios_experiencia),
            formacion || null,
            idiomas || 'Español',
            jornada.jornada_inicio,
            jornada.jornada_fin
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

async function obtenerCitasRecientes(filtros = {}) {
    const f = construirFiltroAnalitica(filtros, { aliasCita: 'c', aliasHorario: 'hm' });
    const query = `
        SELECT c.id as cita_id, u.nombres as paciente_nombre, esp.nombre as especialidad_name,
               est.nombre as establecimiento_name, c.estado
        FROM citas c
        LEFT JOIN horarios_medicos hm ON c.horario_id = hm.id
        INNER JOIN usuarios u ON c.usuario_id = u.id
        INNER JOIN especialidades esp ON c.especialidad_id = esp.id
        INNER JOIN establecimientos est ON c.establecimiento_id = est.id
        WHERE c.estado = 'RESERVADA' ${f.andSql}
        ORDER BY c.id DESC
        LIMIT 5
    `;
    const [rows] = await db.query(query, f.params);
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

async function obtenerDashboardCompleto(filtros = {}) {
    const f = construirFiltroAnalitica(filtros, { aliasCita: 'c', aliasHorario: 'hm' });
    const joinHorario = f.andSql.includes('hm.fecha') ? 'LEFT JOIN horarios_medicos hm ON c.horario_id = hm.id' : '';

    const [totalCitas] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} ${f.whereSql}`, f.params);
    const [citasAtendidas] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} WHERE c.estado = 'ATENDIDA' ${f.andSql}`, f.params);
    const [citasCanceladas] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} WHERE c.estado = 'CANCELADA' ${f.andSql}`, f.params);
    const [citasInasistencia] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} WHERE c.estado = 'NO_ASISTIO' ${f.andSql}`, f.params);
    const [citasReservadas] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} WHERE c.estado = 'RESERVADA' ${f.andSql}`, f.params);

    const totalGral = totalCitas[0].total || 1;
    const prog = totalCitas[0].total;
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
        LEFT JOIN horarios_medicos hm ON c.horario_id = hm.id
        INNER JOIN establecimientos est ON est.id = c.establecimiento_id
        ${f.whereSql}
        GROUP BY est.id, est.nombre
        ORDER BY total_atenciones DESC
    `, f.params);

    const [porEspecialidad] = await db.query(`
        SELECT esp.nombre as especialidad_nombre, COUNT(c.id) as total
        FROM citas c
        LEFT JOIN horarios_medicos hm ON c.horario_id = hm.id
        JOIN especialidades esp ON c.especialidad_id = esp.id
        ${f.whereSql}
        GROUP BY esp.id, esp.nombre
    `, f.params);

    const [reprogramadasRows] = await db.query(`SELECT COUNT(*) as total FROM citas c ${joinHorario} WHERE c.estado = 'REPROGRAMADA' ${f.andSql}`, f.params);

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

async function obtenerPreferenciasHorarias(filtros = {}) {
    const fCitas = construirFiltroAnalitica(filtros, { aliasCita: 'c', aliasHorario: 'hm' });
    const fPrefs = construirFiltroAnalitica({ ...filtros, establecimientoId: null }, { aliasCita: 'c', aliasPref: 'p' });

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
        WHERE LOWER(TRIM(p.turno_solicitado)) IN ('manana', 'tarde', 'noche') ${fPrefs.andSql}
    `, fPrefs.params);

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
        WHERE UPPER(COALESCE(c.estado, '')) != 'CANCELADA' ${fCitas.andSql}
    `, fCitas.params);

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

async function obtenerMedicoMasSolicitado(filtros = {}) {
    const f = construirFiltroAnalitica(filtros, { aliasCita: 'c', aliasHorario: 'hm' });

    const [rows] = await db.query(`
        SELECT
            m.id AS medico_id,
            CONCAT_WS(' ', m.nombres, m.apellidos) AS medico_nombre,
            m.cmp,
            m.rne,
            esp.nombre AS especialidad_nombre,
            est.nombre AS establecimiento_nombre,
            COUNT(c.id) AS total_solicitudes,
            SUM(CASE WHEN UPPER(COALESCE(c.estado, '')) IN ('RESERVADA', 'CONFIRMADA', 'ATENDIDA') THEN 1 ELSE 0 END) AS citas_confirmadas,
            SUM(CASE WHEN UPPER(COALESCE(c.estado, '')) IN ('CANCELADA', 'NO_ASISTIO') THEN 1 ELSE 0 END) AS otras
        FROM citas c
        INNER JOIN horarios_medicos hm ON c.horario_id = hm.id
        INNER JOIN medicos m ON hm.medico_id = m.id
        LEFT JOIN especialidades esp ON esp.id = COALESCE(m.especialidad_id, c.especialidad_id)
        LEFT JOIN establecimientos est ON est.id = COALESCE(m.establecimiento_id, c.establecimiento_id)
        ${f.whereSql}
        GROUP BY
            m.id,
            m.nombres,
            m.apellidos,
            m.cmp,
            m.rne,
            esp.nombre,
            est.nombre
        ORDER BY total_solicitudes DESC, citas_confirmadas DESC
    `, f.params);

    return rows;
}
function construirFiltroAnalitica(filtros = {}, { aliasCita = 'c', aliasHorario = null, aliasPref = null } = {}) {
    const conds = [];
    const params = [];

    if (filtros.establecimientoId && String(filtros.establecimientoId) !== 'TODAS') {
        conds.push(`${aliasCita}.establecimiento_id = ?`);
        params.push(filtros.establecimientoId);
    }

    const dias = Number(filtros.dias);
    if (!Number.isNaN(dias) && dias > 0) {
        const exprFecha = aliasHorario
            ? `COALESCE(DATE(${aliasHorario}.fecha), DATE(${aliasCita}.created_at))`
            : aliasPref
                ? `DATE(${aliasPref}.fecha_preferida)`
                : `DATE(${aliasCita}.created_at)`;

        conds.push(`${exprFecha} >= DATE_SUB(CURDATE(), INTERVAL ? DAY)`);
        params.push(dias);
    }

    return {
        whereSql: conds.length ? `WHERE ${conds.join(' AND ')}` : '',
        andSql: conds.length ? `AND ${conds.join(' AND ')}` : '',
        params
    };
}

async function obtenerPacientesAdmin() {
    const [rows] = await db.query(
        `SELECT id, dni, nombres, apellidos, correo, rol, created_at
         FROM usuarios
         WHERE LOWER(TRIM(rol)) = 'paciente'
         ORDER BY id DESC`
    );
    return rows;
}

async function actualizarPacienteAdmin(id, { nombres, apellidos, dni, correo, password }) {
    const nombresLimpio = String(nombres || '').trim();
    const apellidosLimpio = String(apellidos || '').trim();
    const dniLimpio = String(dni || '').trim();
    const correoLimpio = String(correo || '').trim();
    const passwordLimpio = password !== undefined ? String(password).trim() : '';

    if (passwordLimpio) {
        const [result] = await db.query(
            `UPDATE usuarios
             SET nombres = ?, apellidos = ?, dni = ?, correo = ?, password = ?
             WHERE id = ? AND LOWER(TRIM(rol)) = 'paciente'`,
            [nombresLimpio, apellidosLimpio, dniLimpio, correoLimpio, passwordLimpio, id]
        );
        return result.affectedRows > 0;
    }

    const [result] = await db.query(
        `UPDATE usuarios
         SET nombres = ?, apellidos = ?, dni = ?, correo = ?
         WHERE id = ? AND LOWER(TRIM(rol)) = 'paciente'`,
        [nombresLimpio, apellidosLimpio, dniLimpio, correoLimpio, id]
    );
    return result.affectedRows > 0;
}

async function eliminarPacienteAdmin(id) {
    const [citasRows] = await db.query(
        `SELECT COUNT(*) AS total FROM citas WHERE usuario_id = ?`,
        [id]
    );
    if (citasRows[0] && Number(citasRows[0].total) > 0) {
        return { eliminado: false, tieneCitas: true };
    }

    const [result] = await db.query(
        `DELETE FROM usuarios WHERE id = ? AND LOWER(TRIM(rol)) = 'paciente'`,
        [id]
    );
    return { eliminado: result.affectedRows > 0, tieneCitas: false };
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
    obtenerPreferenciasHorarias,
    obtenerMedicoMasSolicitado,
    construirFiltroAnalitica,
    obtenerPacientesAdmin,
    actualizarPacienteAdmin,
    eliminarPacienteAdmin
};