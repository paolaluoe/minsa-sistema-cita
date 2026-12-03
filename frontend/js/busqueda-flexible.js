let pacienteDni = '';
let pacienteNombre = '';
let turnoFlexibleActual = 'todos';
let resultadosBusquedaFlexible = [];
let horarioSeleccionadoFlexible = null;
let filtrosDisponiblesCache = {
    especialidades: [],
    establecimientos: [],
    medicos: []
};

async function inicializarBusquedaFlexible() {
    pacienteDni = localStorage.getItem('pacienteDni');
    pacienteNombre = localStorage.getItem('pacienteNombre');

    if (!pacienteDni) {
        alert('Por favor inicie sesión primero.');
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('lblPacienteNombre').textContent = pacienteNombre || 'Paciente';
    await cargarOpcionesModalFlexible();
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
        console.error('Error al cargar filtros:', err);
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

    const medicosFiltrados = filtrosDisponiblesCache.medicos.filter(m => {
        const coincideEsp = !espVal || String(m.especialidad_id) === String(espVal);
        const coincideHosp = !hospVal || String(m.establecimiento_id) === String(hospVal);
        return coincideEsp && coincideHosp;
    });

    const hospitalesFiltrados = filtrosDisponiblesCache.establecimientos.filter(h => {
        if (!espVal) return true;
        return filtrosDisponiblesCache.medicos.some(
            m => String(m.especialidad_id) === String(espVal) && String(m.establecimiento_id) === String(h.id)
        );
    });

    const especialidadesFiltradas = filtrosDisponiblesCache.especialidades.filter(e => {
        if (!hospVal) return true;
        return filtrosDisponiblesCache.medicos.some(
            m => String(m.establecimiento_id) === String(hospVal) && String(m.especialidad_id) === String(e.id)
        );
    });

    selEsp.innerHTML = '<option value="">Cualquier especialidad</option>';
    especialidadesFiltradas.forEach(e => {
        selEsp.innerHTML += `<option value="${e.id}">${e.nombre}</option>`;
    });
    if (espVal && especialidadesFiltradas.some(e => String(e.id) === String(espVal))) {
        selEsp.value = espVal;
    }

    selHosp.innerHTML = '<option value="">Cualquier establecimiento</option>';
    hospitalesFiltrados.forEach(h => {
        selHosp.innerHTML += `<option value="${h.id}">${h.nombre}</option>`;
    });
    if (hospVal && hospitalesFiltrados.some(h => String(h.id) === String(hospVal))) {
        selHosp.value = hospVal;
    }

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
    document.getElementById('vistaPasoFaltante')?.classList.add('d-none');
    document.getElementById('vistaConfirmacionFlexible')?.classList.add('d-none');
    document.getElementById('vistaPasoFiltros')?.classList.remove('d-none');
    sincronizarSelectsModalFlexible();
    seleccionarTurnoFlexible('todos');
}

async function actualizarContadorFlexible() {
    sincronizarSelectsModalFlexible();

    const params = obtenerParametrosBusquedaFlexible();
    const textoEl = document.getElementById('flexTextoCoincidencias');
    const subtextoEl = document.getElementById('flexSubtextoCoincidencias');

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

async function ejecutarBusquedaFlexible() {
    await actualizarContadorFlexible();

    const espId = document.getElementById('flexEspecialidad')?.value || null;
    const hospId = document.getElementById('flexHospital')?.value || null;
    const fecha = document.getElementById('flexFecha')?.value || null;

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

    document.getElementById('vistaPasoFiltros')?.classList.add('d-none');
    document.getElementById('vistaConfirmacionFlexible')?.classList.add('d-none');
    document.getElementById('vistaPasoFaltante')?.classList.remove('d-none');

    const medIdElegido = document.getElementById('flexMedico')?.value;
    const espTexto = document.getElementById('flexEspecialidad')?.selectedOptions[0]?.text || '';
    const hospTexto = document.getElementById('flexHospital')?.selectedOptions[0]?.text || '';
    const fechaTexto = document.getElementById('flexFecha')?.value || '';

    const resumenPartes = [];
    if (espId) resumenPartes.push(`Especialidad: ${espTexto}`);
    if (hospId) resumenPartes.push(`Hospital: ${hospTexto}`);
    if (medIdElegido) resumenPartes.push(`Médico: ${document.getElementById('flexMedico').selectedOptions[0].text}`);
    if (fechaTexto) resumenPartes.push(`Fecha: ${fechaTexto}`);
    if (turnoFlexibleActual !== 'todos') resumenPartes.push(`Turno: ${obtenerEtiquetaTurno(turnoFlexibleActual)}`);

    document.getElementById('flexResumenFiltros').textContent =
        resumenPartes.length > 0 ? resumenPartes.join(' · ') : 'Mostrando toda la disponibilidad activa';

    if (medIdElegido) {
        document.getElementById('flexTituloFaltante').textContent = 'Elige la fecha y hora de tu cita';
        renderizarHorariosDirectosFlexibles(resultadosBusquedaFlexible);
    } else {
        document.getElementById('flexTituloFaltante').textContent = 'Elige el médico especialista y su horario';
        renderizarMedicosFlexibles(resultadosBusquedaFlexible);
    }
}

function volverAFiltrosFlexibles() {
    document.getElementById('vistaPasoFaltante')?.classList.add('d-none');
    document.getElementById('vistaConfirmacionFlexible')?.classList.add('d-none');
    document.getElementById('vistaPasoFiltros')?.classList.remove('d-none');
}

function volverAAjustarPreferencias() {
    const modalSinRes = document.getElementById('modalSinResultadosFlex');
    if (modalSinRes) modalSinRes.style.display = 'none';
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
    horarioSeleccionadoFlexible = horario;

    document.getElementById('resumenPaciente').textContent = pacienteNombre;
    document.getElementById('resumenDni').textContent = pacienteDni;
    document.getElementById('resumenHospital').textContent = horario.establecimiento_name;
    document.getElementById('resumenEspecialidad').textContent = horario.especialidad_name;
    document.getElementById('resumenMedico').textContent = horario.medico_nombre;
    document.getElementById('resumenFecha').textContent = horario.fecha;
    document.getElementById('resumenHora').textContent = `${horario.hora_inicio} - ${horario.hora_fin}`;

    document.getElementById('vistaPasoFiltros')?.classList.add('d-none');
    document.getElementById('vistaPasoFaltante')?.classList.add('d-none');
    document.getElementById('vistaConfirmacionFlexible')?.classList.remove('d-none');
}

function volverAResultadosFlexibles() {
    document.getElementById('vistaConfirmacionFlexible')?.classList.add('d-none');
    document.getElementById('vistaPasoFiltros')?.classList.add('d-none');
    document.getElementById('vistaPasoFaltante')?.classList.remove('d-none');
}

async function ejecutarConfirmacionFlexible() {
    if (!horarioSeleccionadoFlexible) return;

    const dniPaciente = localStorage.getItem('pacienteDni');
    if (!dniPaciente) {
        alert('No se encontró la sesión del paciente. Inicie sesión nuevamente.');
        window.location.href = 'index.html';
        return;
    }

    try {
        const resUser = await fetch(`${API_URL}/api/usuarios/dni/${dniPaciente}`);
        const dataUser = await resUser.json();
        if (!dataUser.success) {
            alert('Error: No se pudo identificar al usuario en la base de datos.');
            return;
        }

        const h = horarioSeleccionadoFlexible;
        const res = await fetch(`${API_URL}/api/citas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usuario_id: parseInt(dataUser.id, 10),
                establecimiento_id: parseInt(h.establecimiento_id, 10),
                especialidad_id: parseInt(h.especialidad_id, 10),
                horario_id: parseInt(h.horario_id, 10),
                medico_id: parseInt(h.medico_id, 10)
            })
        });

        const data = await res.json();

        if (res.ok && data.success) {
            const turnoConfirmado =
                obtenerTurnoPorHora(h.hora_inicio) ||
                (turnoFlexibleActual && turnoFlexibleActual !== 'todos' ? turnoFlexibleActual : null);

            if (turnoConfirmado) {
                guardarPreferenciaTurnoBackend({
                    turno: turnoConfirmado,
                    especialidad_id: h.especialidad_id,
                    establecimiento_id: h.establecimiento_id,
                    fecha_preferida: h.fecha || null,
                    origen_flujo: 'busqueda_flexible',
                    tuvo_disponibilidad: 1,
                    cita_confirmada: 1
                });
            }

            document.getElementById('vistaConfirmacionFlexible').innerHTML = `
                <div class="text-center mb-4">
                    <div class="rounded-circle bg-success text-white d-inline-flex align-items-center justify-content-center shadow-sm mb-3" style="width: 60px; height: 60px; font-size: 1.5rem;">
                        <i class="fa-solid fa-check"></i>
                    </div>
                    <span class="text-uppercase text-muted fw-bold d-block" style="font-size: 0.7rem; letter-spacing: 1px;">RESERVA COMPLETADA</span>
                    <h2 class="h4 fw-bold text-dark mb-1">Su cita fue confirmada</h2>
                    <p class="text-muted small">Hemos reservado su atención médica con éxito.</p>
                </div>

                <div class="text-center mb-4">
                    <div class="d-inline-block border border-warning rounded-3 p-3 bg-light shadow-sm">
                        <span class="text-muted small d-block" style="font-size: 0.7rem;">Código de atención</span>
                        <span class="fw-bold text-dark fs-3" style="letter-spacing: 2px;">${data.codigo_atencion}</span>
                    </div>
                </div>

                <div class="card border rounded-3 p-4 mb-4 shadow-sm bg-white">
                    <div class="row g-3 mb-3 border-bottom pb-3">
                        <div class="col-6">
                            <span class="text-muted small d-block" style="font-size: 0.75rem;">Especialidad</span>
                            <span class="fw-bold text-dark">${h.especialidad_name}</span>
                        </div>
                        <div class="col-6">
                            <span class="text-muted small d-block" style="font-size: 0.75rem;">Fecha y hora</span>
                            <span class="fw-bold text-dark">${h.fecha}, ${h.hora_inicio} - ${h.hora_fin}</span>
                        </div>
                    </div>
                    <div class="row g-3 mb-3 border-bottom pb-3">
                        <div class="col-6">
                            <span class="text-muted small d-block" style="font-size: 0.75rem;">Médico</span>
                            <span class="fw-bold text-dark">${h.medico_nombre}</span>
                        </div>
                        <div class="col-6">
                            <span class="text-muted small d-block" style="font-size: 0.75rem;">Establecimiento</span>
                            <span class="fw-bold text-dark">${h.establecimiento_name}</span>
                        </div>
                    </div>
                    <div>
                        <span class="text-muted small d-block" style="font-size: 0.75rem;">Paciente</span>
                        <span class="fw-bold text-dark">${pacienteNombre} (DNI: ${pacienteDni})</span>
                    </div>
                </div>

                <div class="d-flex gap-2 justify-content-center">
                    <button type="button" onclick="window.print()" class="btn btn-outline-dark fw-semibold px-4 py-2">
                        <i class="fa-solid fa-download me-2"></i> Descargar comprobante
                    </button>
                    <a href="busqueda-flexible.html" class="btn btn-success fw-bold px-4 py-2 shadow-sm" style="background-color: #047857; border: none;">
                        <i class="fa-solid fa-magnifying-glass me-2"></i> Nueva búsqueda
                    </a>
                </div>
            `;
        } else {
            alert('Error al reservar: ' + (data.error || 'No se pudo completar la solicitud'));
        }
    } catch (err) {
        console.error('Error al confirmar cita flexible:', err);
        alert('Error de conexión con el servidor.');
    }
}

async function guardarPreferenciaTurnoBackend({
    turno = 'todos',
    especialidad_id = null,
    establecimiento_id = null,
    fecha_preferida = null,
    origen_flujo = 'busqueda_flexible',
    tuvo_disponibilidad = 0,
    cita_confirmada = 0
}) {
    if (!turno || turno === 'todos') return;

    const usuarioGuardado = JSON.parse(localStorage.getItem('usuario') || '{}');
    let usuario_id = usuarioGuardado?.id || null;

    if (!usuario_id && pacienteDni) {
        try {
            const resUser = await fetch(`${API_URL}/api/usuarios/dni/${pacienteDni}`);
            const dataUser = await resUser.json();
            if (dataUser && dataUser.id) usuario_id = dataUser.id;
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

async function verMisCitas() {
    if (!pacienteDni) return;
    try {
        const res = await fetch(`${API_URL}/api/pacientes/${pacienteDni}/citas`);
        const citas = await res.json();
        const container = document.getElementById('listaMisCitasContainer');

        if (!citas || citas.length === 0) {
            container.innerHTML = '<p class="text-muted text-center py-4">No tienes citas médicas reservadas actualmente.</p>';
        } else {
            container.innerHTML = `<div class="list-group">${citas.map(c => `
                <div class="list-group-item p-3 mb-2 border rounded-3 shadow-sm bg-light">
                    <h6 class="fw-bold text-primary mb-1">${c.especialidad_name}</h6>
                    <p class="mb-1 small text-dark"><strong>Hospital:</strong> ${c.establecimiento_name}</p>
                    <p class="mb-1 small text-muted"><strong>Médico:</strong> ${c.medico_nombre}</p>
                    <p class="mb-0 small text-success"><strong>Fecha y Hora:</strong> ${c.fecha} | ${c.hora_inicio} - ${c.hora_fin}</p>
                </div>
            `).join('')}</div>`;
        }
        document.getElementById('modalMisCitas').style.display = 'block';
    } catch (err) {
        console.error('Error al cargar citas:', err);
    }
}

function cerrarModalCitas() {
    document.getElementById('modalMisCitas').style.display = 'none';
}

window.escucharPagina = function () {
    if (!('speechSynthesis' in window)) return;
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        if (typeof enviarEventoAccesibilidadGA === 'function') {
            enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
                accion: 'detener',
                alcance: 'pagina'
            });
        }
        return;
    }
    const texto = document.querySelector('main')?.innerText || '';
    const utt = new SpeechSynthesisUtterance(texto);
    utt.lang = 'es-PE';
    utt.rate = 0.95;
    if (typeof enviarEventoAccesibilidadGA === 'function') {
        enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
            accion: 'iniciar',
            alcance: 'pagina'
        });
    }
    window.speechSynthesis.speak(utt);
};

function cerrarSesion() {
    localStorage.removeItem('pacienteDni');
    localStorage.removeItem('pacienteNombre');
    window.location.href = 'index.html';
}