let pacienteDni = '';
let pacienteNombre = '';
let listaHospitalesGlobal = [];
let listaEspecialidadesActuales = [];
let horariosDisponiblesGlobal = [];

let listaMedicosAgrupadosPaso2 = [];
let medicoSeleccionadoIdPaso2 = null;
let horariosBaseTurnoPaso2 = [];
let citaIdParaCancelar = null; // Variable global para recordar qué cita se va a cancelar
let preferenciaTurnoActual = 'todos';

// Estado del calendario dinámico alineado a la fecha actual de Perú
let anioCalendarioActual = null;
let mesCalendarioActual = null; // 0-11 (Enero = 0, Diciembre = 11)

const ZONA_HORARIA_PERU = 'America/Lima';
const MESES_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function obtenerFechaActualPeruYMD() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: ZONA_HORARIA_PERU,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date()); // Ej: "2026-12-03"
}

function obtenerHoyPeruDate() {
    const [y, m, d] = obtenerFechaActualPeruYMD().split('-').map(Number);
    return new Date(y, m - 1, d);
}

function esFechaPasadaEnPeru(fechaYMD) {
    if (!fechaYMD) return false;
    const limpia = String(fechaYMD).split('T')[0].trim();
    return limpia < obtenerFechaActualPeruYMD();
}

function formatearFechaLegiblePeru(fechaYMD) {
    const limpia = String(fechaYMD || '').split('T')[0].trim();
    const partes = limpia.split('-');
    if (partes.length !== 3) return fechaYMD;
    const anio = parseInt(partes[0], 10);
    const mesIdx = parseInt(partes[1], 10) - 1;
    const diaNum = parseInt(partes[2], 10);
    const nombreMes = MESES_ES[mesIdx] || partes[1];
    return `${diaNum} de ${nombreMes} de ${anio}`;
}

function configurarLimitesFechaFlexible() {
    const inputFecha = document.getElementById('flexFecha');
    if (!inputFecha) return;

    const hoyStr = obtenerFechaActualPeruYMD();
    const hoyDate = obtenerHoyPeruDate();
    const maxDate = new Date(hoyDate.getFullYear(), hoyDate.getMonth(), hoyDate.getDate() + 60);
    const maxStr = [
        maxDate.getFullYear(),
        String(maxDate.getMonth() + 1).padStart(2, '0'),
        String(maxDate.getDate()).padStart(2, '0')
    ].join('-');

    inputFecha.min = hoyStr;
    inputFecha.max = maxStr;
}

function inicializarReserva() {
    pacienteDni = localStorage.getItem('pacienteDni');
    pacienteNombre = localStorage.getItem('pacienteNombre');

    if (!pacienteDni) {
        alert('Por favor inicie sesión primero.');
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('lblPacienteNombre').textContent = pacienteNombre || 'Paciente';
    cargarHospitalesSelect();
    cargarOpcionesModalFlexible();
    abrirModalBusquedaFlexible();
}

async function seleccionarPreferenciaTurno(turno) {
    preferenciaTurnoActual = turno;
    document.querySelectorAll('.turno-pill').forEach(btn => btn.classList.remove('active'));
    const pillActiva = document.getElementById(`pill-turno-${turno}`);
    if (pillActiva) pillActiva.classList.add('active');

    await cargarHospitalesSelect();
}

function cumplePreferenciaTurno(horaInicio, turno) {
    if (turno === 'todos' || !horaInicio) return true;
    const horaNum = parseInt(String(horaInicio).split(':')[0], 10);
    if (Number.isNaN(horaNum)) return true;
    if (turno === 'manana') return horaNum >= 7 && horaNum < 12;
    if (turno === 'tarde') return horaNum >= 12 && horaNum < 18;
    if (turno === 'noche') return horaNum >= 18 && horaNum <= 21;
    return true;
}

function esHorarioDisponible(horario) {
    return horario && (horario.disponible == 1 || horario.disponible === true);
}

async function cargarHospitalesSelect() {
    try {
        if (listaHospitalesGlobal.length === 0) {
            const res = await fetch(`${API_URL}/api/establecimientos`);
            listaHospitalesGlobal = await res.json();
        }

        const select = document.getElementById('selectHospital');
        const hospitalPrevio = select.value;
        select.innerHTML = '';

        const hospitalesFiltrados = [];

        for (const h of listaHospitalesGlobal) {
            if (preferenciaTurnoActual === 'todos') {
                hospitalesFiltrados.push(h);
                continue;
            }

            // Consultamos las especialidades de este hospital y sus horarios
            const resEsp = await fetch(`${API_URL}/api/establecimientos/${h.id}/especialidades`);
            const especialidades = await resEsp.json();

            let tieneCuposEnTurno = false;
            for (const esp of especialidades) {
                const resHor = await fetch(`${API_URL}/api/establecimientos/${h.id}/especialidades/${esp.id}/medicos-horarios`);
                const horarios = await resHor.json();
                if (horarios.some(hor => cumplePreferenciaTurno(hor.hora_inicio, preferenciaTurnoActual))) {
                    tieneCuposEnTurno = true;
                    break;
                }
            }

            if (tieneCuposEnTurno) {
                hospitalesFiltrados.push(h);
            }
        }

        if (hospitalesFiltrados.length === 0) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'No hay hospitales con cupos en este horario';
            select.appendChild(opt);
            document.getElementById('contenedorEspecialidades').innerHTML =
                '<div class="col-12 text-center text-danger small py-3">No hay centros de salud disponibles para el turno seleccionado.</div>';
            document.getElementById('especialidadSeleccionadaId').value = '';
            const badge = document.getElementById('badgeCuposSede');
            if (badge) badge.textContent = '0 cupos disponibles';
            return;
        }

        hospitalesFiltrados.forEach(h => {
            const opt = document.createElement('option');
            opt.value = h.id;
            opt.textContent = h.nombre;
            select.appendChild(opt);
        });

        // Mantener el hospital anterior si sigue teniendo cupos; si no, elegir el primero disponible
        if (hospitalPrevio && hospitalesFiltrados.some(h => String(h.id) === String(hospitalPrevio))) {
            select.value = hospitalPrevio;
        }

        cambiarHospitalSeleccionado();
    } catch (err) {
        console.error(err);
    }
}

function cambiarHospitalSeleccionado() {
    const hospId = document.getElementById('selectHospital').value;
    const hospital = listaHospitalesGlobal.find(h => h.id == hospId);

    if (hospital) {
        document.getElementById('iframeMapa').src = hospital.mapa_url;
        document.getElementById('lblDireccionHospital').innerHTML = `<i class="fa-solid fa-location-dot text-danger me-1"></i> ${hospital.direccion}`;
        cargarEspecialidadesGrid(hospId);
    }
}


async function cargarEspecialidadesGrid(hospId) {
    try {
        const contenedor = document.getElementById('contenedorEspecialidades');
        document.getElementById('especialidadSeleccionadaId').value = '';

        if (!hospId) {
            contenedor.innerHTML = '<div class="col-12 text-center text-danger small py-3">No hay especialidades habilitadas en este hospital actualmente.</div>';
            return;
        }

        const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades`);
        listaEspecialidadesActuales = await res.json();
        contenedor.innerHTML = '';

        if (!listaEspecialidadesActuales || listaEspecialidadesActuales.length === 0) {
            contenedor.innerHTML = '<div class="col-12 text-center text-danger small py-3">No hay especialidades habilitadas en este hospital actualmente.</div>';
            actualizarBadgeCuposSede();
            return;
        }

        const especialidadesUnicas = [];
        const idsVistos = new Set();
        listaEspecialidadesActuales.forEach(esp => {
            if (!idsVistos.has(esp.id)) {
                idsVistos.add(esp.id);
                especialidadesUnicas.push(esp);
            }
        });

        const datosPorEsp = await Promise.all(
            especialidadesUnicas.map(async (esp) => {
                try {
                    const rHor = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades/${esp.id}/medicos-horarios`);
                    const horarios = await rHor.json();
                    const filtrados = Array.isArray(horarios)
                        ? horarios.filter(h => esHorarioDisponible(h) && cumplePreferenciaTurno(h.hora_inicio, preferenciaTurnoActual))
                        : [];
                    const medicosUnicos = new Set(filtrados.map(h => h.medico_nombre).filter(Boolean));
                    return {
                        espId: esp.id,
                        cupos: filtrados.length,
                        medicos: medicosUnicos.size
                    };
                } catch (_) {
                    return { espId: esp.id, cupos: 0, medicos: 0 };
                }
            })
        );

        const mapaStats = new Map(datosPorEsp.map(d => [String(d.espId), d]));
        let primeraConCuposSeleccionada = false;

        especialidadesUnicas.forEach((esp) => {
            const stats = mapaStats.get(String(esp.id)) || { cupos: 0, medicos: 0 };
            const tieneCupos = stats.cupos > 0;
            const esSeleccionada = tieneCupos && !primeraConCuposSeleccionada;

            if (esSeleccionada) {
                primeraConCuposSeleccionada = true;
                document.getElementById('especialidadSeleccionadaId').value = esp.id;
            }

            const textoBadge = tieneCupos
                ? `${stats.cupos} ${stats.cupos === 1 ? 'cupo' : 'cupos'} • ${stats.medicos} ${stats.medicos === 1 ? 'médico' : 'médicos'}`
                : 'Sin cupos en este turno';

            const claseBadge = esSeleccionada
                ? 'bg-primary text-white'
                : (tieneCupos ? 'bg-success text-white' : 'bg-secondary text-white');

            const div = document.createElement('div');
            div.className = 'col-6 col-md-3';
            div.innerHTML = `
                        <div class="card p-3 h-100 text-center especialidad-card d-flex flex-column justify-content-between ${esSeleccionada ? 'selected border-primary bg-light' : 'border'} ${!tieneCupos ? 'opacity-50' : ''}"
                             id="esp-${esp.id}"
                             data-tiene-cupos="${tieneCupos ? '1' : '0'}"
                             onclick="${tieneCupos ? `seleccionarEspecialidad(${esp.id})` : ''}"
                             style="cursor: ${tieneCupos ? 'pointer' : 'not-allowed'}; transition: all 0.2s;">
                            <div>
                                <span class="fs-2 mb-2 d-block">${esp.icono || '🩺'}</span>
                                <h6 class="fw-bold text-dark mb-3" style="font-size: 0.95rem;">${esp.nombre}</h6>
                            </div>
                            <span class="badge rounded-pill px-2 py-2 fw-semibold w-100 ${claseBadge}"
                                  id="badge-${esp.id}"
                                  style="font-size: 0.75rem;">
                                ${textoBadge}
                            </span>
                        </div>
                    `;
            contenedor.appendChild(div);
        });

        if (typeof indiceNivelTexto !== 'undefined' && indiceNivelTexto > 0 && typeof aplicarNivelTextoGrande === 'function') {
            aplicarNivelTextoGrande(indiceNivelTexto);
        }

        actualizarBadgeCuposSede();
    } catch (err) {
        console.error(err);
    }
}

function seleccionarEspecialidad(id) {
    const cardSelect = document.getElementById(`esp-${id}`);
    if (!cardSelect || cardSelect.dataset.tieneCupos !== '1') return;

    document.getElementById('especialidadSeleccionadaId').value = id;

    document.querySelectorAll('.especialidad-card').forEach(c => {
        c.classList.remove('selected', 'border-primary', 'bg-light');
        c.classList.add('border');
        const badge = c.querySelector('.badge');
        if (badge) {
            const tieneCupos = c.dataset.tieneCupos === '1';
            badge.classList.remove('bg-primary', 'bg-success', 'bg-secondary');
            badge.classList.add(tieneCupos ? 'bg-success' : 'bg-secondary');
        }
    });

    cardSelect.classList.add('selected', 'border-primary', 'bg-light');
    cardSelect.classList.remove('border');

    const badgeSelect = document.getElementById(`badge-${id}`);
    if (badgeSelect) {
        badgeSelect.classList.remove('bg-success', 'bg-secondary');
        badgeSelect.classList.add('bg-primary');
    }
}

async function actualizarBadgeCuposSede() {
    const badge = document.getElementById('badgeCuposSede');
    const hospId = document.getElementById('selectHospital').value;
    if (!badge || !hospId) return;

    const etiquetas = {
        todos: 'Todo el día',
        manana: 'Mañana (07:00 - 12:00)',
        tarde: 'Tarde (12:00 - 18:00)',
        noche: 'Noche (18:00 - 21:00)'
    };

    try {
        let totalCupos = 0;
        for (const esp of listaEspecialidadesActuales) {
            const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades/${esp.id}/medicos-horarios`);
            const horarios = await res.json();
            const filtrados = horarios.filter(h => cumplePreferenciaTurno(h.hora_inicio, preferenciaTurnoActual));
            totalCupos += filtrados.length;
        }
        badge.textContent = `${totalCupos} cupos en esta sede (${etiquetas[preferenciaTurnoActual]})`;
    } catch (e) {
        badge.textContent = `Turno: ${etiquetas[preferenciaTurnoActual]}`;
    }
}

function actualizarIndicadorPasos(pasoActual) {
    const c1 = document.getElementById('stepCircle1');
    const t1 = document.getElementById('stepText1');
    const l1 = document.getElementById('stepLine1');

    const c2 = document.getElementById('stepCircle2');
    const t2 = document.getElementById('stepText2');
    const l2 = document.getElementById('stepLine2');

    const c3 = document.getElementById('stepCircle3');
    const t3 = document.getElementById('stepText3');

    if (!c1 || !c2 || !c3) return;

    // Restablecer estilos
    c1.className = "rounded-circle bg-light border text-muted d-inline-flex align-items-center justify-content-center fw-bold";
    c2.className = "rounded-circle bg-light border text-muted d-inline-flex align-items-center justify-content-center fw-bold";
    c3.className = "rounded-circle bg-light border text-muted d-inline-flex align-items-center justify-content-center fw-bold";

    t1.className = "small fw-bold text-muted mt-1";
    t2.className = "small fw-bold text-muted mt-1";
    t3.className = "small fw-bold text-muted mt-1";

    if (l1) l1.style.backgroundColor = "#cbd5e1";
    if (l2) l2.style.backgroundColor = "#cbd5e1";

    c1.innerHTML = "1";
    c2.innerHTML = "2";
    c3.innerHTML = "3";

    if (pasoActual === 1) {
        c1.className = "rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold";
        t1.className = "small fw-bold text-primary mt-1";
    }
    else if (pasoActual === 2) {
        c1.className = "rounded-circle bg-success text-white d-inline-flex align-items-center justify-content-center fw-bold";
        c1.innerHTML = '<i class="fa-solid fa-check"></i>';
        t1.className = "small fw-bold text-success mt-1";
        if (l1) l1.style.backgroundColor = "#059669";

        c2.className = "rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold";
        t2.className = "small fw-bold text-primary mt-1";
    }
    else if (pasoActual === 3) {
        c1.className = "rounded-circle bg-success text-white d-inline-flex align-items-center justify-content-center fw-bold";
        c1.innerHTML = '<i class="fa-solid fa-check"></i>';
        t1.className = "small fw-bold text-success mt-1";
        if (l1) l1.style.backgroundColor = "#059669";

        c2.className = "rounded-circle bg-success text-white d-inline-flex align-items-center justify-content-center fw-bold";
        c2.innerHTML = '<i class="fa-solid fa-check"></i>';
        t2.className = "small fw-bold text-success mt-1";
        if (l2) l2.style.backgroundColor = "#059669";

        c3.className = "rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold";
        t3.className = "small fw-bold text-primary mt-1";
    }
}

function obtenerEtiquetaTurno(turno) {
    const mapa = {
        todos: 'Todo el día',
        manana: 'Mañana (07:00 - 12:00)',
        tarde: 'Tarde (12:00 - 18:00)',
        noche: 'Noche (18:00 - 21:00)'
    };
    return mapa[turno] || 'Todo el día';
}

function obtenerInicialesMedico(nombreCompleto) {
    const partes = String(nombreCompleto || '')
        .replace(/^(dr\.?|dra\.?|dr\(a\)\.?)\s+/i, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (partes.length === 0) return 'MD';
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function formatearColegiatura(medico) {
    const cmp = medico.cmp && String(medico.cmp).trim().toUpperCase() !== 'NULL'
        ? String(medico.cmp).trim()
        : '';
    const rne = medico.rne && String(medico.rne).trim().toUpperCase() !== 'NULL'
        ? String(medico.rne).trim()
        : '';

    if (cmp && rne) return `CMP ${cmp} | RNE ${rne}`;
    if (cmp) return `CMP ${cmp}`;
    if (rne) return `RNE ${rne}`;
    return 'No registrado';
}

function renderizarFichaMedico(medico) {
    const ficha = document.getElementById('fichaMedicoSeleccionado');
    if (!ficha || !medico) {
        if (ficha) ficha.classList.add('d-none');
        return;
    }

    const anios = Number(medico.anios_experiencia);
    const expTexto = !Number.isNaN(anios) && anios > 0
        ? `${anios} ${anios === 1 ? 'año de experiencia' : 'años de experiencia'}`
        : 'No especificado';

    document.getElementById('fichaMedicoNombre').textContent = medico.nombreCompleto;
    document.getElementById('fichaMedicoColegiatura').textContent = formatearColegiatura(medico);
    document.getElementById('fichaMedicoExperiencia').textContent = expTexto;
    document.getElementById('fichaMedicoFormacion').textContent =
        (medico.formacion && String(medico.formacion).trim().toUpperCase() !== 'NULL')
            ? String(medico.formacion).trim()
            : 'No especificado';
    document.getElementById('fichaMedicoIdiomas').textContent =
        (medico.idiomas && String(medico.idiomas).trim().toUpperCase() !== 'NULL')
            ? String(medico.idiomas).trim()
            : 'Español';

    ficha.classList.remove('d-none');
}

function renderizarMedicosPaso2(horariosFiltrados) {
    const contenedor = document.getElementById('contenedorMedicosPaso2');
    const badge = document.getElementById('badgeMedicosDisponibles');
    if (!contenedor) return;

    const mapaMedicos = new Map();
    (horariosFiltrados || []).forEach((h) => {
        const medId = String(h.medico_id ?? h.medico_nombre);
        const nombreBase = h.medico_nombre || 'Médico especialista';
        const nombreConPrefijo = /^dr/i.test(nombreBase.trim())
            ? nombreBase.trim()
            : `Dr(a). ${nombreBase.trim()}`;

        if (!mapaMedicos.has(medId)) {
            mapaMedicos.set(medId, {
                id: medId,
                nombreCompleto: nombreConPrefijo,
                cmp: h.cmp ?? h.medico_cmp ?? '',
                rne: h.rne ?? h.medico_rne ?? '',
                anios_experiencia: h.anios_experiencia ?? h.medico_anios_experiencia ?? 0,
                formacion: h.formacion ?? h.medico_formacion ?? '',
                idiomas: h.idiomas ?? h.medico_idiomas ?? '',
                horarios: []
            });
        }
        mapaMedicos.get(medId).horarios.push(h);
    });

    listaMedicosAgrupadosPaso2 = Array.from(mapaMedicos.values());
    const totalMedicos = listaMedicosAgrupadosPaso2.length;

    if (badge) {
        badge.textContent = `${totalMedicos} ${totalMedicos === 1 ? 'médico disponible' : 'médicos disponibles'}`;
    }

    if (totalMedicos === 0) {
        contenedor.innerHTML = '<div class="col-12 text-center text-muted small py-3">No hay médicos con cupos en este turno.</div>';
        renderizarFichaMedico(null);
        horariosDisponiblesGlobal = [];
        construirCalendarioNoviembre2026();
        return;
    }

    const claseColumna = totalMedicos === 1 ? 'col-12' : 'col-12 col-md-6';
    const primerMedico = listaMedicosAgrupadosPaso2[0];
    medicoSeleccionadoIdPaso2 = primerMedico.id;
    window.medicoIdSeleccionado = primerMedico.id;
    horariosDisponiblesGlobal = primerMedico.horarios;

    contenedor.innerHTML = '';
    listaMedicosAgrupadosPaso2.forEach((med, idx) => {
        const esElegido = idx === 0;
        const cupos = med.horarios.length;
        const textoCupos = `${cupos} ${cupos === 1 ? 'cupo libre' : 'cupos libres'}`;
        const anios = Number(med.anios_experiencia);
        const expCorta = !Number.isNaN(anios) && anios > 0
            ? `${anios} ${anios === 1 ? 'año de experiencia' : 'años de experiencia'}`
            : '';

        const col = document.createElement('div');
        col.className = claseColumna;
        col.innerHTML = `
                    <div class="card p-3 h-100 medico-card ${esElegido ? 'activa' : ''} rounded-3"
                         id="medico-card-${med.id}"
                         onclick="seleccionarMedicoPaso2('${med.id}')"
                         style="cursor: pointer; background-color: ${esElegido ? '#f0f6ff' : '#ffffff'}; border: ${esElegido ? '2px solid #0056b3' : '1px solid #dee2e6'} ; box-shadow: ${esElegido ? '0 0.25rem 0.75rem rgba(0, 86, 179, 0.14)' : '0 0.125rem 0.25rem rgba(0, 0, 0, 0.05)'}; transition: all 0.2s;">
                        <div class="d-flex align-items-center gap-3 pb-3 mb-3 border-bottom">
                            <div class="rounded-circle text-white fw-bold d-flex align-items-center justify-content-center flex-shrink-0"
                                 style="width: 46px; height: 46px; font-size: 0.95rem; background-color: #003b73;">
                                ${obtenerInicialesMedico(med.nombreCompleto)}
                            </div>
                            <div>
                                <div class="fw-bold text-dark" style="font-size: 1rem;">
                                    ${med.nombreCompleto}
                                </div>
                                ${expCorta ? `<div class="fw-semibold small text-primary mt-1"><i class="fa-solid fa-briefcase-medical me-1"></i>${expCorta}</div>` : ''}
                            </div>
                        </div>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="fw-semibold small" style="color: #0f766e;">${textoCupos}</span>
                            <button type="button"
                                    id="btn-medico-${med.id}"
                                    class="btn btn-sm px-3 py-1 fw-semibold rounded-2 text-white"
                                    style="background-color: ${esElegido ? '#0056b3' : '#6c757d'}; border: none;">
                                ${esElegido ? '<i class="fa-solid fa-check me-1"></i> Elegido' : 'Seleccionar'}
                            </button>
                        </div>
                    </div>
                `;
        contenedor.appendChild(col);
    });

    renderizarFichaMedico(primerMedico);
    construirCalendarioNoviembre2026();
}

function seleccionarMedicoPaso2(medId) {
    const medico = listaMedicosAgrupadosPaso2.find(m => String(m.id) === String(medId));
    if (!medico) return;

    medicoSeleccionadoIdPaso2 = medico.id;
    window.medicoIdSeleccionado = medico.id;

    listaMedicosAgrupadosPaso2.forEach((m) => {
        const card = document.getElementById(`medico-card-${m.id}`);
        const btn = document.getElementById(`btn-medico-${m.id}`);
        const activo = String(m.id) === String(medico.id);

        if (card) {
            card.classList.toggle('activa', activo);
            card.style.backgroundColor = activo ? '#f0f6ff' : '#ffffff';
            card.style.setProperty('border', activo ? '2px solid #0056b3' : '1px solid #dee2e6', 'important');
            card.style.boxShadow = activo
                ? '0 0.25rem 0.75rem rgba(0, 86, 179, 0.14)'
                : '0 0.125rem 0.25rem rgba(0, 0, 0, 0.05)';
        }
        if (btn) {
            btn.className = 'btn btn-sm px-3 py-1 fw-semibold rounded-2 text-white';
            btn.style.backgroundColor = activo ? '#0056b3' : '#6c757d';
            btn.style.border = 'none';
            btn.innerHTML = activo
                ? '<i class="fa-solid fa-check me-1"></i> Elegido'
                : 'Seleccionar';
        }
    });

    renderizarFichaMedico(medico);

    horariosDisponiblesGlobal = medico.horarios || [];
    construirCalendarioNoviembre2026();
}

async function irAVistaHorarios() {
    window.vinoDesdeBusquedaFlexible = false;

    const hospId = document.getElementById('selectHospital')?.value;
    const espId = document.getElementById('especialidadSeleccionadaId')?.value;
    if (!espId) {
        alert('Debe seleccionar una especialidad médica.');
        return;
    }

    const espObj = listaEspecialidadesActuales.find(e => e.id == espId);
    const hospObj = listaHospitalesGlobal.find(h => h.id == hospId);

    if (espObj) {
        const elEsp = document.getElementById('lblNombreEspecialidad');
        if (elEsp) elEsp.textContent = espObj.nombre;

        const elEspCard = document.getElementById('lblEspecialidadCardLabel');
        if (elEspCard) elEspCard.textContent = `Especialidad: ${espObj.nombre}`;
    }

    if (hospObj) {
        const elHosp = document.getElementById('lblNombreHospitalText');
        if (elHosp) elHosp.textContent = hospObj.nombre;
    }

    const lblTurno = document.getElementById('lblTurnoPaso2');
    const turnoActual = typeof preferenciaTurnoActual !== 'undefined' ? preferenciaTurnoActual : 'todos';
    if (lblTurno) {
        lblTurno.textContent = obtenerEtiquetaTurno(turnoActual);
    }

    try {
        const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades/${espId}/medicos-horarios`);
        const todosHorarios = await res.json();

        const horariosFiltrados = Array.isArray(todosHorarios)
            ? todosHorarios.filter(h => cumplePreferenciaTurno(h.hora_inicio, turnoActual))
            : [];

        horariosBaseTurnoPaso2 = horariosFiltrados;

        document.getElementById('vistaPaso1')?.classList.add('d-none');
        document.getElementById('vistaPaso2')?.classList.remove('d-none');
        actualizarIndicadorPasos(2);

        renderizarMedicosPaso2(horariosFiltrados);
    } catch (err) {
        console.error(err);
        alert('Error al obtener los horarios de los médicos.');
    }
}

function regresarAPaso1() {
    document.getElementById('vistaPaso2').classList.add('d-none');
    document.getElementById('vistaPaso1').classList.remove('d-none');
    actualizarIndicadorPasos(1);
}

function irAVistaConfirmacion() {
    const horarioId = document.getElementById('inputHorarioId').value;
    if (!horarioId) {
        alert('Debe seleccionar un horario disponible.');
        return;
    }

    const hospId = document.getElementById('selectHospital').value;
    const hospitalObj = listaHospitalesGlobal.find(h => h.id == hospId);
    const espId = document.getElementById('especialidadSeleccionadaId').value;
    const espObj = listaEspecialidadesActuales.find(e => e.id == espId);
    const fecha = document.getElementById('inputFecha').value;
    const hora = document.getElementById('inputHora').value;
    const medico = document.getElementById('inputMedico').value;

    document.getElementById('resumenPaciente').textContent = pacienteNombre;
    document.getElementById('resumenDni').textContent = pacienteDni;
    document.getElementById('resumenHospital').textContent = hospitalObj ? hospitalObj.nombre : '';
    document.getElementById('resumenEspecialidad').textContent = espObj ? espObj.nombre : '';
    document.getElementById('resumenMedico').textContent = medico;
    document.getElementById('resumenFecha').textContent = fecha;
    document.getElementById('resumenHora').textContent = hora;

    document.getElementById('vistaPaso2').classList.add('d-none');
    document.getElementById('vistaPaso3').classList.remove('d-none');
    actualizarIndicadorPasos(3);
}
function regresarAPaso2() {
    document.getElementById('vistaPaso3')?.classList.add('d-none');

    if (window.vinoDesdeBusquedaFlexible && typeof resultadosBusquedaFlexible !== 'undefined' && resultadosBusquedaFlexible.length > 0) {
        document.getElementById('vistaPaso1')?.classList.add('d-none');
        document.getElementById('vistaPaso2')?.classList.add('d-none');
        document.getElementById('vistaBusquedaFlexible')?.classList.remove('d-none');
        actualizarIndicadorPasos(2);
        return;
    }

    document.getElementById('vistaBusquedaFlexible')?.classList.add('d-none');
    document.getElementById('vistaPaso2')?.classList.remove('d-none');
    actualizarIndicadorPasos(2);
}
function cambiarMesCalendario(delta) {
    if (anioCalendarioActual === null || mesCalendarioActual === null) {
        const hoyPeru = obtenerHoyPeruDate();
        anioCalendarioActual = hoyPeru.getFullYear();
        mesCalendarioActual = hoyPeru.getMonth();
    }

    const hoyPeru = obtenerHoyPeruDate();
    const destino = new Date(anioCalendarioActual, mesCalendarioActual + delta, 1);
    const mesMinimo = new Date(hoyPeru.getFullYear(), hoyPeru.getMonth(), 1);

    // Evitar retroceder a meses anteriores al mes actual de Perú
    if (destino < mesMinimo) {
        return;
    }

    anioCalendarioActual = destino.getFullYear();
    mesCalendarioActual = destino.getMonth();
    construirCalendarioMes({ autoSaltarMes: false });
}

function actualizarTituloMesCalendario(anio, mesIdx) {
    const lblMes = document.getElementById('lblMesCalendario') || document.getElementById('lblTituloMesCalendario');
    if (lblMes) {
        lblMes.textContent = `${MESES_ES[mesIdx]} ${anio}`;
    }
}

function construirCalendarioMes(opciones = { autoSaltarMes: true }) {
    const grilla = document.getElementById('grillaCalendario');
    if (!grilla) return;
    grilla.innerHTML = '';

    const hoyPeru = obtenerHoyPeruDate();
    const hoyYMD = obtenerFechaActualPeruYMD();

    if (anioCalendarioActual === null || mesCalendarioActual === null) {
        anioCalendarioActual = hoyPeru.getFullYear();
        mesCalendarioActual = hoyPeru.getMonth();
    }

    const horariosVigentes = (horariosDisponiblesGlobal || []).filter(h => esHorarioDisponible(h));

    // Si en el mes actual no hay turnos vigentes para el médico y se solicita auto-alinear,
    // saltar al mes del primer turno vigente disponible
    if (opciones.autoSaltarMes && horariosVigentes.length > 0) {
        const prefijoActual = `${anioCalendarioActual}-${String(mesCalendarioActual + 1).padStart(2, '0')}`;
        const hayEnMesActual = horariosVigentes.some(h => String(h.fecha).split('T')[0].startsWith(prefijoActual));
        if (!hayEnMesActual) {
            const ordenados = [...horariosVigentes].sort((a, b) =>
                String(a.fecha).split('T')[0].localeCompare(String(b.fecha).split('T')[0])
            );
            const primeraFecha = String(ordenados[0].fecha).split('T')[0];
            const [yPrim, mPrim] = primeraFecha.split('-').map(Number);
            if (yPrim && mPrim) {
                anioCalendarioActual = yPrim;
                mesCalendarioActual = mPrim - 1;
            }
        }
    }

    const anio = anioCalendarioActual;
    const mesIdx = mesCalendarioActual;
    const mesStr = String(mesIdx + 1).padStart(2, '0');
    const diasEnMes = new Date(anio, mesIdx + 1, 0).getDate();

    // Lunes = 0 ... Domingo = 6
    const primerDiaJs = new Date(anio, mesIdx, 1).getDay();
    const espaciosVaciosInicio = (primerDiaJs + 6) % 7;

    actualizarTituloMesCalendario(anio, mesIdx);

    const lblMedicoCal = document.getElementById('lblMedicoCalendario');
    const medicoActual = listaMedicosAgrupadosPaso2.find(m => String(m.id) === String(medicoSeleccionadoIdPaso2));
    if (lblMedicoCal) {
        lblMedicoCal.textContent = medicoActual ? medicoActual.nombreCompleto : '';
    }

    for (let i = 0; i < espaciosVaciosInicio; i++) {
        const emptyCol = document.createElement('div');
        emptyCol.className = 'col text-muted py-2';
        grilla.appendChild(emptyCol);
    }

    for (let dia = 1; dia <= diasEnMes; dia++) {
        const diaStr = String(dia).padStart(2, '0');
        const fechaCompleta = `${anio}-${mesStr}-${diaStr}`;
        const esPasado = fechaCompleta < hoyYMD;
        const tieneTurnos = !esPasado && horariosVigentes.some(h => String(h.fecha).split('T')[0] === fechaCompleta);

        const col = document.createElement('div');
        col.className = 'col';
        col.innerHTML = `
            <div class="calendar-day d-flex flex-column align-items-center justify-content-center rounded-2 py-2 ${tieneTurnos ? '' : 'text-muted bg-light opacity-75'}"
                 id="dia-${fechaCompleta}"
                 onclick="${tieneTurnos ? `seleccionarDiaCalendario('${fechaCompleta}')` : ''}"
                 style="cursor: ${tieneTurnos ? 'pointer' : 'not-allowed'}; min-height: 52px; border: 1px solid ${tieneTurnos ? '#bbf7d0' : '#e2e8f0'};">
                <div class="fw-bold" style="font-size: 0.9rem;">${diaStr}</div>
                ${tieneTurnos
                ? '<span class="dot-available mt-1"></span>'
                : '<i class="fa-solid fa-lock mt-1" style="font-size: 0.65rem; color: #94a3b8;"></i>'}
            </div>
        `;
        grilla.appendChild(col);
    }

    const turnosDelMes = horariosVigentes
        .filter(h => String(h.fecha).split('T')[0].startsWith(`${anio}-${mesStr}`))
        .sort((a, b) => String(a.fecha).split('T')[0].localeCompare(String(b.fecha).split('T')[0]));

    if (turnosDelMes.length > 0) {
        const fechaYMD = String(turnosDelMes[0].fecha).split('T')[0];
        seleccionarDiaCalendario(fechaYMD);
    } else {
        document.getElementById('inputHorarioId').value = '';
        document.getElementById('inputFecha').value = '';
        document.getElementById('inputHora').value = '';
        document.getElementById('lblTituloHorariosDisponibles').textContent = 'Horarios disponibles';
        document.getElementById('contenedorHorariosDia').innerHTML =
            `<div class="col-12 text-center text-muted small py-2">No hay turnos habilitados en ${MESES_ES[mesIdx]} ${anio} para este médico y turno.</div>`;
    }
}

// Alias para compatibilidad si alguna llamada externa usa el nombre anterior
function construirCalendarioNoviembre2026() {
    construirCalendarioMes({ autoSaltarMes: true });
}

function convertirHoraASegundos(horaTexto) {
    const limpio = String(horaTexto || '00:00:00').trim();
    const partes = limpio.split(':').map(n => parseInt(n, 10) || 0);
    return ((partes[0] || 0) * 3600) + ((partes[1] || 0) * 60) + (partes[2] || 0);
}

function seleccionarDiaCalendario(fechaYMD) {
    document.querySelectorAll('.calendar-day').forEach(d => {
        d.classList.remove('selected');
        d.style.backgroundColor = '';
        d.style.color = '';
        d.style.borderColor = '';
    });

    const el = document.getElementById(`dia-${fechaYMD}`);
    if (el) {
        el.classList.add('selected');
        el.style.backgroundColor = '#072a47';
        el.style.color = '#ffffff';
        el.style.borderColor = '#072a47';
    }

    document.getElementById('inputFecha').value = fechaYMD;
    document.getElementById('lblTituloHorariosDisponibles').textContent =
        `Horarios disponibles para el ${formatearFechaLegiblePeru(fechaYMD)}`;

    const turnosDelDia = (horariosDisponiblesGlobal || [])
        .filter(h => esHorarioDisponible(h) && String(h.fecha).split('T')[0] === fechaYMD)
        .sort((a, b) => convertirHoraASegundos(a.hora_inicio) - convertirHoraASegundos(b.hora_inicio));

    const contenedor = document.getElementById('contenedorHorariosDia');
    contenedor.innerHTML = '';

    if (turnosDelDia.length === 0) {
        contenedor.innerHTML = '<div class="col-12 text-center text-danger small py-2">No hay turnos disponibles para este día.</div>';
        return;
    }

    turnosDelDia.forEach((h, index) => {
        const div = document.createElement('div');
        div.className = 'col-6 col-sm-4 col-md-3';
        const idHorario = h.horario_id || h.id;
        const esPrimero = index === 0;
        const nombreMed = h.medico_nombre || '';
        const fechaLimpia = String(h.fecha).split('T')[0];

        if (esPrimero) {
            document.getElementById('inputHorarioId').value = idHorario;
            document.getElementById('inputHora').value = `${h.hora_inicio} - ${h.hora_fin}`;
            document.getElementById('inputMedico').value = nombreMed;
        }

        div.innerHTML = `
            <div class="card p-3 hora-card text-center rounded-3 ${esPrimero ? 'selected' : 'bg-white'}"
                 id="horario-${idHorario}"
                 onclick="seleccionarHorarioModal(${idHorario}, '${fechaLimpia}', '${h.hora_inicio}', '${h.hora_fin}', '${nombreMed.replace(/'/g, "\\'")}')"
                 style="cursor: pointer; transition: all 0.2s; background-color: ${esPrimero ? '#0056b3' : '#ffffff'}; color: ${esPrimero ? '#ffffff' : '#0f172a'}; border: 1px solid ${esPrimero ? '#0056b3' : '#cbd5e1'} !important;">
                <div class="fw-bold" style="font-size: 0.95rem;">
                    <i class="fa-regular fa-clock me-1"></i>${h.hora_inicio}
                </div>
                <div class="mt-1 hora-hasta" style="font-size: 0.75rem; opacity: ${esPrimero ? '0.92' : '0.7'};">
                    Hasta ${h.hora_fin}
                </div>
            </div>
        `;
        contenedor.appendChild(div);
    });
}

function seleccionarHorarioModal(horarioId, fecha, horaInicio, horaFin, medicoNombre) {
    const inputId = document.getElementById('inputHorarioId');
    const inputFecha = document.getElementById('inputFecha');
    const inputHora = document.getElementById('inputHora');
    const inputMedico = document.getElementById('inputMedico');

    if (inputId) inputId.value = horarioId;
    if (inputFecha && fecha) inputFecha.value = String(fecha).split('T')[0];
    if (inputHora) inputHora.value = `${horaInicio} - ${horaFin}`;
    if (inputMedico && medicoNombre) inputMedico.value = medicoNombre;

    document.querySelectorAll('.hora-card').forEach(card => {
        const esActiva = card.id === `horario-${horarioId}`;
        card.classList.toggle('selected', esActiva);
        card.classList.toggle('bg-white', !esActiva);

        card.style.backgroundColor = esActiva ? '#0056b3' : '#ffffff';
        card.style.color = esActiva ? '#ffffff' : '#0f172a';
        card.style.setProperty('border', esActiva ? '1px solid #0056b3' : '1px solid #cbd5e1', 'important');

        const subtexto = card.querySelector('.hora-hasta');
        if (subtexto) {
            subtexto.style.opacity = esActiva ? '0.92' : '0.7';
        }
    });
}

async function ejecutarReservaFinal() {
    const establecimiento_id = document.getElementById('selectHospital').value;
    const especialidad_id = document.getElementById('especialidadSeleccionadaId').value;
    const horario_id = document.getElementById('inputHorarioId').value;
    const dniPaciente = localStorage.getItem('pacienteDni');

    if (!dniPaciente) {
        alert('No se encontró la sesión del paciente. Inicie sesión nuevamente.');
        window.location.href = 'index.html';
        return;
    }

    try {
        // 1. Obtenemos el ID real del usuario usando su DNI
        const resUser = await fetch(`${API_URL}/api/usuarios/dni/${dniPaciente}`);
        const dataUser = await resUser.json();

        if (!dataUser.success) {
            alert('Error: No se pudo identificar al usuario en la base de datos.');
            return;
        }

        const usuario_id = dataUser.id;
        const medico_id = window.medicoIdSeleccionado || 1;

        // 2. Enviamos la reserva con el ID correcto y exclusivo del paciente en sesión
        const res = await fetch(`${API_URL}/api/citas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usuario_id: parseInt(usuario_id),
                establecimiento_id: parseInt(establecimiento_id),
                especialidad_id: parseInt(especialidad_id),
                horario_id: parseInt(horario_id),
                medico_id: parseInt(medico_id)
            })
        });

        const data = await res.json();

        if (res.ok && data.success) {
            const fecha = document.getElementById('inputFecha').value;
            const hora = document.getElementById('inputHora').value;
            const horaInicio = hora ? hora.split('-')[0].trim() : '';
            const turnoConfirmado =
                obtenerTurnoPorHora(horaInicio) ||
                (turnoFlexibleActual && turnoFlexibleActual !== 'todos' ? turnoFlexibleActual : null) ||
                (preferenciaTurnoActual && preferenciaTurnoActual !== 'todos' ? preferenciaTurnoActual : null);

            if (turnoConfirmado) {
                guardarPreferenciaTurnoBackend({
                    turno: turnoConfirmado,
                    especialidad_id,
                    establecimiento_id,
                    fecha_preferida: fecha || null,
                    origen_flujo: (turnoFlexibleActual && turnoFlexibleActual !== 'todos') ? 'busqueda_flexible' : 'paso_a_paso',
                    tuvo_disponibilidad: 1,
                    cita_confirmada: 1
                });
            }

            const contenedorPaso3 = document.getElementById('vistaPaso3');
            const hospitalObj = listaHospitalesGlobal.find(h => h.id == establecimiento_id);
            const espObj = listaEspecialidadesActuales.find(e => e.id == especialidad_id);
            const medico = document.getElementById('inputMedico').value;

            contenedorPaso3.innerHTML = `
    <div id="comprobanteCitaImprimir">
        <div class="text-center mb-4">
            <div class="rounded-circle bg-success text-white d-inline-flex align-items-center justify-content-center shadow-sm mb-3" style="width: 60px; height: 60px; font-size: 1.5rem;">
                <i class="fa-solid fa-check"></i>
            </div>
            <span class="text-uppercase text-muted fw-bold d-block" style="font-size: 0.7rem; letter-spacing: 1px;">RESERVA COMPLETADA</span>
            <h2 class="h4 fw-bold text-dark mb-1">Su cita fue confirmada</h2>
            <p class="text-muted small">Hemos reservado su atención médica con éxito. Guarde el código para cualquier consulta en admisión.</p>
        </div>

        <div class="text-center mb-4">
            <div class="d-inline-block border border-warning rounded-3 p-3 bg-light shadow-sm caja-codigo-atencion">
                <span class="text-muted small d-block" style="font-size: 0.7rem;">Código de atención</span>
                <span class="fw-bold text-dark fs-3" style="letter-spacing: 2px;">${data.codigo_atencion}</span>
            </div>
        </div>

        <div class="card border rounded-3 p-4 mb-4 shadow-sm bg-white tarjeta-confirmacion-final">
            <div class="row g-3 mb-3 border-bottom pb-3">
                <div class="col-6">
                    <span class="text-muted small d-block" style="font-size: 0.75rem;">Especialidad</span>
                    <span class="fw-bold text-dark">${espObj ? espObj.nombre : 'Medicina General'}</span>
                </div>
                <div class="col-6">
                    <span class="text-muted small d-block" style="font-size: 0.75rem;">Fecha y hora</span>
                    <span class="fw-bold text-dark">${fecha}, ${hora}</span>
                </div>
            </div>
            <div class="row g-3 mb-3 border-bottom pb-3">
                <div class="col-6">
                    <span class="text-muted small d-block" style="font-size: 0.75rem;">Médico</span>
                    <span class="fw-bold text-dark">${medico}</span>
                </div>
                <div class="col-6">
                    <span class="text-muted small d-block" style="font-size: 0.75rem;">Establecimiento</span>
                    <span class="fw-bold text-dark">${hospitalObj ? hospitalObj.nombre : ''}</span>
                </div>
            </div>
            <div>
                <span class="text-muted small d-block" style="font-size: 0.75rem;">Paciente</span>
                <span class="fw-bold text-dark">${pacienteNombre} (DNI: ${pacienteDni})</span>
            </div>
        </div>

        <div class="alert alert-warning py-2 px-3 small d-flex align-items-center gap-2 mb-0 alerta-llegada-confirmacion" role="alert">
            <i class="fa-solid fa-triangle-exclamation fs-5"></i>
            <span><strong>Aviso importante:</strong> Por favor, acérquese al establecimiento de salud de
                <strong>10 a 15 minutos antes</strong> de su cita programada.</span>
        </div>
    </div>

    <div class="d-flex gap-2 justify-content-center flex-wrap mt-4 acciones-confirmacion-final">
        <button type="button" onclick="descargarComprobanteCita()" class="btn btn-outline-dark fw-semibold px-4 py-2 btn-descargar-comprobante">
            <i class="fa-solid fa-download me-2"></i> Descargar comprobante
        </button>
        <button type="button" onclick="iniciarNuevaReservaDesdeConfirmacion()" class="btn btn-success fw-bold px-4 py-2 shadow-sm" style="background-color: #047857; border: none;">
            <i class="fa-solid fa-plus me-2"></i> Nueva reserva
        </button>
    </div>
`;
        } else {
            alert('Error al reservar: ' + (data.error || 'No se pudo completar la solicitud'));
        }
    } catch (err) {
        console.error("Error de red:", err);
        alert('Error de conexión con el servidor. Verifique que Node.js esté corriendo.');
    }
}
async function verMisCitas() {
    const dniPaciente = localStorage.getItem('pacienteDni');

    if (!dniPaciente) {
        alert("No se encontró la sesión del paciente. Por favor, vuelva a iniciar sesión.");
        window.location.href = 'index.html';
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/pacientes/${dniPaciente}/citas`);
        const citas = await res.json();

        const container = document.getElementById('listaMisCitasContainer');
        if (!citas || citas.length === 0) {
            container.innerHTML = `<p class="text-muted text-center py-4">No tienes citas médicas reservadas actualmente.</p>`;
        } else {
            let html = `<div class="list-group">`;
            citas.forEach(c => {
                html += `
                <div class="list-group-item d-flex justify-content-between align-items-center p-3 mb-2 border rounded-3 shadow-sm bg-light flex-column flex-md-row gap-3">
                    <div class="flex-grow-1">
                        <h6 class="fw-bold text-primary mb-1">${c.especialidad_name}</h6>
                        <p class="mb-1 small text-dark"><strong>Hospital:</strong> ${c.establecimiento_name}</p>
                        <p class="mb-1 small text-muted"><strong>Médico:</strong> ${c.medico_nombre}</p>
                        <p class="mb-0 small text-success"><strong>Fecha y Hora:</strong> ${c.fecha} &nbsp;|&nbsp; <strong>Horario:</strong> ${c.hora_inicio} - ${c.hora_fin}</p>
                    </div>
                    <div>
                        <button onclick="abrirModalCancelacion(${c.cita_id})" class="btn btn-danger btn-sm px-3 shadow-sm text-nowrap">
                            <i class="fa-solid fa-ban me-1"></i> Cancelar
                        </button>
                    </div>
                </div>
                `;
            });
            html += `</div>`;
            container.innerHTML = html;
        }
        document.getElementById('modalMisCitas').style.display = 'block';
    } catch (err) {
        console.error("Error al cargar citas:", err);
        alert('Error al cargar las citas.');
    }
}
function cerrarModalCitas() {
    document.getElementById('modalMisCitas').style.display = 'none';
}

// 1. Mostrar el modal y guardar el ID de la cita que se quiere cancelar
function abrirModalCancelacion(citaId) {
    citaIdParaCancelar = citaId;
    console.log("ID de cita seleccionado para cancelar:", citaIdParaCancelar); // Para verificar en F12

    const modalEl = document.getElementById('modalConfirmacion');
    modalEl.style.display = 'block';
    modalEl.classList.add('show');
    modalEl.style.backgroundColor = 'rgba(0,0,0,0.5)';
    modalEl.style.zIndex = '1060';
}

// 2. Cerrar el modal sin hacer nada (Botón "Conservar cita")
function cerrarModalConfirmacion() {
    const modalEl = document.getElementById('modalConfirmacion');
    modalEl.style.display = 'none';
    modalEl.classList.remove('show');
    citaIdParaCancelar = null;
}

// 3. Ejecutar la cancelación real al hacer clic en "Sí, cancelar"
document.addEventListener('DOMContentLoaded', () => {
    const btnConfirmar = document.getElementById('btnConfirmarAccion');

    if (btnConfirmar) {
        btnConfirmar.onclick = async () => {
            const idACancelar = citaIdParaCancelar;
            cerrarModalConfirmacion(); // Cerramos el modal primero

            if (!idACancelar) {
                console.warn("No hay ID de cita para cancelar.");
                return;
            }

            try {
                // Petición real al servidor para cambiar el estado de la cita a cancelada en MySQL
                const res = await fetch(`${API_URL}/api/citas/${idACancelar}/cancelar`, {
                    method: 'PUT'
                });
                const data = await res.json();

                if (data.success) {
                    verMisCitas(); // Refresca la lista y la cita desaparecerá al instante
                } else {
                    console.warn("El servidor no pudo cancelar la cita.");
                }
            } catch (err) {
                console.error("Error de red al intentar cancelar la cita:", err);
            }
        };
    }
});

function obtenerColegiaturaTarjeta(medico) {
    const cmp = medico.cmp && String(medico.cmp).trim().toUpperCase() !== 'NULL'
        ? String(medico.cmp).trim()
        : '';
    const rne = medico.rne && String(medico.rne).trim().toUpperCase() !== 'NULL'
        ? String(medico.rne).trim()
        : '';

    if (cmp && rne) return `CMP ${cmp} · RNE ${rne}`;
    if (cmp) return `CMP ${cmp}`;
    if (rne) return `RNE ${rne}`;
    return '';
}

function cancelarCitaDesdeModal(citaId) {
    mostrarConfirmacionPersonalizada(
        "¿Está seguro de que desea cancelar esta cita médica? El horario quedará libre nuevamente.",
        async () => {
            try {
                const res = await fetch(`${API_URL}/api/citas/${citaId}/cancelar`, {
                    method: 'PUT'
                });
                const data = await res.json();

                if (data.success) {
                    verMisCitas();
                } else {
                    alert("No se pudo cancelar la cita.");
                }
            } catch (err) {
                console.error("Error al cancelar:", err);
                alert("Error de conexión con el servidor.");
            }
        }
    );
}

function mostrarConfirmacionPersonalizada(mensaje, callbackAccion) {
    document.getElementById('mensajeConfirmacionTexto').innerText = mensaje;

    const modalEl = document.getElementById('modalConfirmacion');
    modalEl.style.display = 'block';
    modalEl.classList.add('show');
    modalEl.style.backgroundColor = 'rgba(0,0,0,0.5)';

    const btnConfirmar = document.getElementById('btnConfirmarAccion');

    const nuevoBtn = btnConfirmar.cloneNode(true);
    btnConfirmar.parentNode.replaceChild(nuevoBtn, btnConfirmar);

    document.getElementById('btnConfirmarAccion').onclick = async () => {
        modalEl.style.display = 'none';
        modalEl.classList.remove('show');

        if (typeof callbackAccion === 'function') {
            await callbackAccion();
        }
    };
}

//FLEXIBILIDAD//
let turnoFlexibleActual = 'todos';
let resultadosBusquedaFlexible = [];
let filtrosDisponiblesCache = {
    especialidades: [],
    establecimientos: [],
    medicos: []
};


async function cargarOpcionesModalFlexible() {
    try {
        const res = await fetch(`${API_URL}/api/citas/filtros-disponibles`);
        const data = await res.json();

        filtrosDisponiblesCache = {
            especialidades: Array.isArray(data.especialidades) ? data.especialidades : [],
            establecimientos: Array.isArray(data.establecimientos) ? data.establecimientos : [],
            medicos: Array.isArray(data.medicos) ? data.medicos : []
        };

        sincronizarSelectsModalFlexible();
        await actualizarContadorFlexible();
    } catch (err) {
        console.error('Error al cargar filtros del modal:', err);
    }
}

function sincronizarSelectsModalFlexible() {
    const selEsp = document.getElementById('flexEspecialidad');
    const selHosp = document.getElementById('flexHospital');
    const selMed = document.getElementById('flexMedico');
    if (!selEsp || !selHosp || !selMed) return;

    const espVal = selEsp.value;
    const hospVal = selHosp.value;
    const medVal = selMed.value;

    // 1. Filtrar médicos según especialidad y/o hospital elegidos
    const medicosFiltrados = filtrosDisponiblesCache.medicos.filter(m => {
        const coincideEsp = !espVal || String(m.especialidad_id) === String(espVal);
        const coincideHosp = !hospVal || String(m.establecimiento_id) === String(hospVal);
        return coincideEsp && coincideHosp;
    });

    // 2. Filtrar hospitales según especialidad elegida (si hay especialidad, mostrar sedes con médicos de esa especialidad)
    const hospitalesFiltrados = filtrosDisponiblesCache.establecimientos.filter(h => {
        if (!espVal) return true;
        return filtrosDisponiblesCache.medicos.some(
            m => String(m.especialidad_id) === String(espVal) && String(m.establecimiento_id) === String(h.id)
        );
    });

    // 3. Filtrar especialidades según hospital elegido (si hay hospital, mostrar especialidades con médicos en esa sede)
    const especialidadesFiltradas = filtrosDisponiblesCache.especialidades.filter(e => {
        if (!hospVal) return true;
        return filtrosDisponiblesCache.medicos.some(
            m => String(m.establecimiento_id) === String(hospVal) && String(m.especialidad_id) === String(e.id)
        );
    });

    // Repoblar Especialidades conservando selección válida
    selEsp.innerHTML = '<option value="">Cualquier especialidad</option>';
    especialidadesFiltradas.forEach(e => {
        selEsp.innerHTML += `<option value="${e.id}">${e.nombre}</option>`;
    });
    if (espVal && especialidadesFiltradas.some(e => String(e.id) === String(espVal))) {
        selEsp.value = espVal;
    }

    // Repoblar Hospitales conservando selección válida
    selHosp.innerHTML = '<option value="">Cualquier establecimiento</option>';
    hospitalesFiltrados.forEach(h => {
        selHosp.innerHTML += `<option value="${h.id}">${h.nombre}</option>`;
    });
    if (hospVal && hospitalesFiltrados.some(h => String(h.id) === String(hospVal))) {
        selHosp.value = hospVal;
    }

    // Repoblar Médicos conservando selección válida (si ya no aplica, vuelve a "Cualquier médico")
    selMed.innerHTML = '<option value="">Cualquier médico disponible</option>';
    medicosFiltrados.forEach(m => {
        selMed.innerHTML += `<option value="${m.id}">Dr(a). ${m.nombre}</option>`;
    });
    if (medVal && medicosFiltrados.some(m => String(m.id) === String(medVal))) {
        selMed.value = medVal;
    }
}

function obtenerParametrosBusquedaFlexible() {
    const params = new URLSearchParams();
    const espId = document.getElementById('flexEspecialidad')?.value;
    const hospId = document.getElementById('flexHospital')?.value;
    const medId = document.getElementById('flexMedico')?.value;
    const fecha = document.getElementById('flexFecha')?.value;

    if (espId) params.set('especialidad_id', espId);
    if (hospId) params.set('establecimiento_id', hospId);
    if (medId) params.set('medico_id', medId);
    if (fecha) params.set('fecha', fecha);
    if (turnoFlexibleActual && turnoFlexibleActual !== 'todos') {
        params.set('turno', turnoFlexibleActual);
    }
    return params;
}

function seleccionarTurnoFlexible(turno) {
    turnoFlexibleActual = turno;
    ['todos', 'manana', 'tarde', 'noche'].forEach(t => {
        const btn = document.getElementById(`flex-turno-${t}`);
        if (btn) btn.classList.toggle('active', t === turno);
    });
    actualizarContadorFlexible();
}

function limpiarFiltrosFlexibles() {
    if (document.getElementById('flexEspecialidad')) document.getElementById('flexEspecialidad').value = '';
    if (document.getElementById('flexHospital')) document.getElementById('flexHospital').value = '';
    if (document.getElementById('flexMedico')) document.getElementById('flexMedico').value = '';
    if (document.getElementById('flexFecha')) document.getElementById('flexFecha').value = '';
    sincronizarSelectsModalFlexible();
    seleccionarTurnoFlexible('todos');
}

function relajarFiltrosFlexibles() {
    if (document.getElementById('flexFecha')) document.getElementById('flexFecha').value = '';
    seleccionarTurnoFlexible('todos');
}

async function actualizarContadorFlexible() {
    sincronizarSelectsModalFlexible();

    const params = obtenerParametrosBusquedaFlexible();
    const textoEl = document.getElementById('flexTextoCoincidencias');
    const subtextoEl = document.getElementById('flexSubtextoCoincidencias');
    const btnBuscar = document.getElementById('btnBuscarFlexible');

    if (btnBuscar) btnBuscar.disabled = false;

    try {
        const res = await fetch(`${API_URL}/api/citas/buscar-flexible?${params.toString()}`);
        const rows = await res.json();
        resultadosBusquedaFlexible = Array.isArray(rows) ? rows : [];

        if (resultadosBusquedaFlexible.length === 0) {
            if (textoEl) {
                textoEl.innerHTML = '<span class="text-danger">Coincidencias encontradas: 0 horarios disponibles</span>';
            }
            if (subtextoEl) {
                subtextoEl.textContent = 'Ajusta tus preferencias o pasa al flujo paso a paso.';
            }
        } else {
            const medicosUnicos = new Set(resultadosBusquedaFlexible.map(r => r.medico_id)).size;
            if (textoEl) {
                textoEl.innerHTML = `<span class="text-success"><i class="fa-solid fa-circle-check me-1"></i> Coincidencias encontradas: ${resultadosBusquedaFlexible.length} horarios disponibles</span>`;
            }
            if (subtextoEl) {
                subtextoEl.textContent = `En ${medicosUnicos} ${medicosUnicos === 1 ? 'médico' : 'médicos'}. Al buscar, solo te pediremos lo que falte.`;
            }
        }
    } catch (err) {
        console.error('Error al consultar coincidencias:', err);
    }
}

function abrirModalBusquedaFlexible() {
    document.getElementById('vistaBusquedaFlexible')?.classList.add('d-none');
    const modal = document.getElementById('modalBusquedaFlexible');
    if (modal) {
        modal.style.display = 'block';
        actualizarContadorFlexible();
    }
}

function cerrarModalBusquedaFlexible() {
    const modal = document.getElementById('modalBusquedaFlexible');
    if (modal) modal.style.display = 'none';
}

function irAFlujoPasoAPaso() {
    window.vinoDesdeBusquedaFlexible = false;
    cerrarModalBusquedaFlexible();
    document.getElementById('vistaBusquedaFlexible')?.classList.add('d-none');
    document.getElementById('vistaPaso2')?.classList.add('d-none');
    document.getElementById('vistaPaso3')?.classList.add('d-none');
    document.getElementById('vistaPaso1')?.classList.remove('d-none');
    actualizarIndicadorPasos(1);
}

async function ejecutarBusquedaFlexible() {
    await actualizarContadorFlexible();
    cerrarModalBusquedaFlexible();

    const espId = document.getElementById('flexEspecialidad')?.value || null;
    const hospId = document.getElementById('flexHospital')?.value || null;
    const fecha = document.getElementById('flexFecha')?.value || null;

    // Solo si NO hay resultados, registramos al hacer clic en Buscar
    if (resultadosBusquedaFlexible.length === 0) {
        if (turnoFlexibleActual && turnoFlexibleActual !== 'todos') {
            guardarPreferenciaTurnoBackend({
                turno: turnoFlexibleActual,
                especialidad_id: espId,
                establecimiento_id: hospId,
                fecha_preferida: fecha,
                origen_flujo: 'busqueda_flexible',
                tuvo_disponibilidad: 0,
                cita_confirmada: 0
            });
        }
        const modalSinRes = document.getElementById('modalSinResultadosFlex');
        if (modalSinRes) modalSinRes.style.display = 'block';
        return;
    }

    // Si SÍ hay resultados, no guardamos aquí: se registrará cuando confirme la cita en el Paso 3
    document.getElementById('vistaPaso1')?.classList.add('d-none');
    document.getElementById('vistaPaso2')?.classList.add('d-none');
    document.getElementById('vistaPaso3')?.classList.add('d-none');
    document.getElementById('vistaBusquedaFlexible')?.classList.remove('d-none');
    actualizarIndicadorPasos(2);

    const medIdElegido = document.getElementById('flexMedico')?.value;
    const espTexto = document.getElementById('flexEspecialidad')?.selectedOptions?.[0]?.text || '';
    const hospTexto = document.getElementById('flexHospital')?.selectedOptions?.[0]?.text || '';
    const fechaTexto = document.getElementById('flexFecha')?.value || '';

    const resumenPartes = [];
    if (document.getElementById('flexEspecialidad')?.value) resumenPartes.push(`Especialidad: ${espTexto}`);
    if (document.getElementById('flexHospital')?.value) resumenPartes.push(`Hospital: ${hospTexto}`);
    if (medIdElegido) resumenPartes.push(`Médico: ${document.getElementById('flexMedico').selectedOptions[0].text}`);
    if (fechaTexto) resumenPartes.push(`Fecha: ${fechaTexto}`);
    if (turnoFlexibleActual !== 'todos') resumenPartes.push(`Turno: ${obtenerEtiquetaTurno(turnoFlexibleActual)}`);

    const resumenEl = document.getElementById('flexResumenFiltros');
    if (resumenEl) {
        resumenEl.textContent =
            resumenPartes.length > 0 ? resumenPartes.join(' · ') : 'Mostrando toda la disponibilidad activa';
    }

    const tituloEl = document.getElementById('flexTituloFaltante');
    if (medIdElegido) {
        if (tituloEl) tituloEl.textContent = 'Elige la fecha y hora de tu cita';
        renderizarHorariosDirectosFlexibles(resultadosBusquedaFlexible);
    } else {
        if (tituloEl) tituloEl.textContent = 'Elige el médico especialista y su horario';
        renderizarMedicosFlexibles(resultadosBusquedaFlexible);
    }
}

function volverAAjustarPreferencias() {
    const modalSinRes = document.getElementById('modalSinResultadosFlex');
    if (modalSinRes) modalSinRes.style.display = 'none';
    abrirModalBusquedaFlexible();
}

function renderizarMedicosFlexibles(horarios) {
    const contenedor = document.getElementById('flexContenedorResultados');
    if (!contenedor) return;

    const mapa = new Map();
    horarios.forEach(h => {
        const key = String(h.medico_id);
        if (!mapa.has(key)) {
            mapa.set(key, {
                medico_id: h.medico_id,
                medico_nombre: h.medico_nombre,
                especialidad_name: h.especialidad_name,
                establecimiento_name: h.establecimiento_name,
                cmp: h.cmp,
                rne: h.rne,
                horarios: []
            });
        }
        mapa.get(key).horarios.push(h);
    });

    contenedor.innerHTML = '';
    Array.from(mapa.values()).forEach(med => {
        const col = document.createElement('div');
        col.className = 'col-12 col-md-6';

        const turnosHtml = med.horarios.slice(0, 6).map(h => `
            <button type="button" class="btn btn-sm btn-outline-primary text-start"
                onclick='confirmarHorarioFlexible(${JSON.stringify(h)})'>
                <strong>${h.fecha}</strong> · ${String(h.hora_inicio).slice(0, 5)} - ${String(h.hora_fin).slice(0, 5)}
            </button>
        `).join('');

        col.innerHTML = `
            <div class="card p-3 h-100 border rounded-3 shadow-sm bg-white">
                <div class="d-flex justify-content-between align-items-start mb-2">
                    <div>
                        <h6 class="fw-bold text-dark mb-0">Dr(a). ${med.medico_nombre}</h6>
                        <small class="text-primary fw-semibold">${med.especialidad_name}</small>
                    </div>
                    <span class="badge bg-success">${med.horarios.length} ${med.horarios.length === 1 ? 'cupo' : 'cupos'}</span>
                </div>
                <p class="small text-muted mb-2">
                    <i class="fa-solid fa-hospital me-1"></i> ${med.establecimiento_name}
                </p>
                <div class="d-flex flex-wrap gap-2 mt-auto">
                    ${turnosHtml}
                </div>
            </div>
        `;
        contenedor.appendChild(col);
    });
}

function renderizarHorariosDirectosFlexibles(horarios) {
    const contenedor = document.getElementById('flexContenedorResultados');
    if (!contenedor) return;

    contenedor.innerHTML = '';
    horarios.forEach(h => {
        const col = document.createElement('div');
        col.className = 'col-12 col-sm-6 col-md-4';
        col.innerHTML = `
            <div class="card p-3 h-100 border rounded-3 shadow-sm bg-white d-flex flex-column justify-content-between">
                <div>
                    <div class="fw-bold text-dark">${h.fecha}</div>
                    <div class="text-primary fw-semibold small mb-1">
                        <i class="fa-regular fa-clock me-1"></i> ${h.hora_inicio} - ${h.hora_fin}
                    </div>
                    <div class="small text-muted">Dr(a). ${h.medico_nombre} (${h.especialidad_name})</div>
                    <div class="small text-muted mb-3">${h.establecimiento_name}</div>
                </div>
                <button type="button" class="btn btn-primary btn-sm fw-semibold w-100"
                    onclick='confirmarHorarioFlexible(${JSON.stringify(h)})'>
                    Seleccionar horario
                </button>
            </div>
        `;
        contenedor.appendChild(col);
    });
}

function confirmarHorarioFlexible(horario) {
    window.vinoDesdeBusquedaFlexible = true;

    document.getElementById('selectHospital').value = horario.establecimiento_id;
    document.getElementById('especialidadSeleccionadaId').value = horario.especialidad_id;
    document.getElementById('inputHorarioId').value = horario.horario_id;
    document.getElementById('inputFecha').value = horario.fecha;
    document.getElementById('inputHora').value = `${horario.hora_inicio} - ${horario.hora_fin}`;
    document.getElementById('inputMedico').value = horario.medico_nombre;
    window.medicoIdSeleccionado = horario.medico_id;

    if (!listaHospitalesGlobal.some(h => h.id == horario.establecimiento_id)) {
        listaHospitalesGlobal.push({ id: horario.establecimiento_id, nombre: horario.establecimiento_name });
    }
    if (!listaEspecialidadesActuales.some(e => e.id == horario.especialidad_id)) {
        listaEspecialidadesActuales.push({ id: horario.especialidad_id, nombre: horario.especialidad_name });
    }

    document.getElementById('resumenPaciente').textContent = pacienteNombre;
    document.getElementById('resumenDni').textContent = pacienteDni;
    document.getElementById('resumenHospital').textContent = horario.establecimiento_name;
    document.getElementById('resumenEspecialidad').textContent = horario.especialidad_name;
    document.getElementById('resumenMedico').textContent = horario.medico_nombre;
    document.getElementById('resumenFecha').textContent = horario.fecha;
    document.getElementById('resumenHora').textContent = `${horario.hora_inicio} - ${horario.hora_fin}`;

    document.getElementById('vistaBusquedaFlexible')?.classList.add('d-none');
    document.getElementById('vistaPaso1')?.classList.add('d-none');
    document.getElementById('vistaPaso2')?.classList.add('d-none');
    document.getElementById('vistaPaso3')?.classList.remove('d-none');
    actualizarIndicadorPasos(3);
}

let leyendoAudioReserva = false;

function actualizarBotonesAudioVisual(activo) {
    ['btnAudio', 'btnAudioModal'].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        if (activo) {
            btn.className = 'btn btn-sm btn-danger rounded-pill px-3 fw-semibold text-white leyendo';
            btn.innerHTML = '<i class="fa-solid fa-stop me-1"></i> Detener audio';
        } else {
            btn.className = 'btn btn-sm btn-light rounded-pill px-3 fw-semibold text-dark';
            btn.innerHTML = '<i class="fa-solid fa-volume-high me-1"></i> Escuchar página';
        }
    });
}

function obtenerTextoParaLeer() {
    const modalFlex = document.getElementById('modalBusquedaFlexible');
    const modalSinRes = document.getElementById('modalSinResultadosFlex');
    const modalCitas = document.getElementById('modalMisCitas');

    // Si está abierto el modal de búsqueda flexible, leer SOLO ese modal
    if (modalFlex && modalFlex.style.display === 'block') {
        const coincidencias = document.getElementById('flexTextoCoincidencias')?.innerText || '';
        const subtexto = document.getElementById('flexSubtextoCoincidencias')?.innerText || '';
        return `¿Cómo deseas buscar tu cita médica? Completa solo los datos que prefieras. El sistema te pedirá únicamente lo que falte. Puedes filtrar por Especialidad, Hospital o Centro de Salud, Médico de preferencia, Fecha preferida y Preferencia de Turno u Horario. ${coincidencias}. ${subtexto}`;
    }

    // Si está abierto el modal de sin resultados, leer SOLO ese modal
    if (modalSinRes && modalSinRes.style.display === 'block') {
        return modalSinRes.innerText;
    }

    // Si está abierto Mis Citas, leer SOLO ese modal
    if (modalCitas && modalCitas.style.display === 'block') {
        return modalCitas.innerText;
    }

    // Caso normal: leer solo el contenido principal (sin repetir modales ocultos)
    return document.querySelector('main')?.innerText || document.body.innerText;
}

window.escucharPagina = function () {
    if (!('speechSynthesis' in window)) {
        alert('Tu navegador no soporta lectura en voz alta.');
        return;
    }

    if (leyendoAudioReserva || window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        leyendoAudioReserva = false;
        actualizarBotonesAudioVisual(false);
        if (typeof enviarEventoAccesibilidadGA === 'function') {
            enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
                accion: 'detener',
                alcance: 'pagina'
            });
        }
        return;
    }

    const texto = obtenerTextoParaLeer();
    const utterance = new SpeechSynthesisUtterance(texto);
    utterance.lang = 'es-PE';
    utterance.rate = 0.95;

    utterance.onstart = () => {
        leyendoAudioReserva = true;
        actualizarBotonesAudioVisual(true);
    };

    utterance.onend = () => {
        leyendoAudioReserva = false;
        actualizarBotonesAudioVisual(false);
    };

    utterance.onerror = () => {
        leyendoAudioReserva = false;
        actualizarBotonesAudioVisual(false);
    };

    if (typeof enviarEventoAccesibilidadGA === 'function') {
        enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
            accion: 'iniciar',
            alcance: 'pagina'
        });
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
};

//GUARDAR HORARIO
async function guardarPreferenciaTurnoBackend({
    turno = 'todos',
    especialidad_id = null,
    establecimiento_id = null,
    fecha_preferida = null,
    origen_flujo = 'paso_a_paso',
    tuvo_disponibilidad = 0,
    cita_confirmada = 0
}) {
    if (!turno || turno === 'todos') return;

    const usuarioGuardado = JSON.parse(localStorage.getItem('usuario') || '{}');
    let usuario_id = usuarioGuardado?.id || null;

    const dniPaciente = localStorage.getItem('pacienteDni');
    if (!usuario_id && dniPaciente) {
        try {
            const resUser = await fetch(`${API_URL}/api/usuarios/dni/${dniPaciente}`);
            const dataUser = await resUser.json();
            if (dataUser && dataUser.id) {
                usuario_id = dataUser.id;
            }
        } catch (_) { }
    }

    try {
        await fetch(`${API_URL}/api/citas/registrar-preferencia-turno`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usuario_id,
                turno_solicitado: turno,
                especialidad_id: especialidad_id || null,
                establecimiento_id: establecimiento_id || null,
                fecha_preferida: fecha_preferida || null,
                origen_flujo,
                tuvo_disponibilidad: tuvo_disponibilidad ? 1 : 0,
                cita_confirmada: cita_confirmada ? 1 : 0
            })
        });
    } catch (err) {
        console.warn('No se pudo registrar la preferencia horaria:', err);
    }
}

//HORARIO RUTA NORMAL
function obtenerTurnoPorHora(horaInicio = '') {
    const horaStr = String(horaInicio).trim();
    if (!horaStr) return null;
    const horaNum = parseInt(horaStr.split(':')[0], 10);
    if (Number.isNaN(horaNum)) return null;

    if (horaNum >= 7 && horaNum < 12) return 'manana';
    if (horaNum >= 12 && horaNum < 18) return 'tarde';
    if (horaNum >= 18 && horaNum <= 21) return 'noche';
    return null;
}

function iniciarNuevaReservaDesdeConfirmacion() {
    ['inputHorarioId', 'inputFecha', 'inputHora', 'inputMedico', 'especialidadSeleccionadaId'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    window.medicoIdSeleccionado = null;

    document.getElementById('vistaPaso2')?.classList.add('d-none');
    document.getElementById('vistaPaso3')?.classList.add('d-none');
    document.getElementById('vistaBusquedaFlexible')?.classList.add('d-none');
    document.getElementById('vistaPaso1')?.classList.remove('d-none');

    actualizarIndicadorPasos(1);

    if (typeof abrirModalBusquedaFlexible === 'function') {
        abrirModalBusquedaFlexible();
    }
}

function descargarComprobanteCita() {
    const headerEl = document.querySelector('header');
    const footerEl = document.querySelector('footer');
    const botonesEl = document.querySelector('.acciones-confirmacion-final');
    const barraPasosEl = document.querySelector('main.container > .d-flex');

    const elementosAOcultar = [headerEl, footerEl, botonesEl, barraPasosEl].filter(Boolean);
    const estilosPrevios = elementosAOcultar.map(el => el.style.display);

    elementosAOcultar.forEach(el => {
        el.style.setProperty('display', 'none', 'important');
    });

    const restaurarVista = () => {
        elementosAOcultar.forEach((el, idx) => {
            if (estilosPrevios[idx]) {
                el.style.display = estilosPrevios[idx];
            } else {
                el.style.removeProperty('display');
            }
        });
        window.removeEventListener('afterprint', restaurarVista);
    };

    window.addEventListener('afterprint', restaurarVista);
    window.print();
    setTimeout(restaurarVista, 1500);
}


function cerrarSesion() {
    localStorage.removeItem('pacienteDni');
    localStorage.removeItem('pacienteNombre');
    window.location.href = 'index.html';
}
