// Verifica que el administrador haya iniciado sesión; si no, redirige a index.html
if (localStorage.getItem('adminLogueado') !== 'true') {
    window.location.href = 'index.html';
}
// Variables globales para almacenar hospitales y el turno seleccionado para eliminar
let hospitalesAdmin = [];
let turnoAEliminar = null;
let elementoBtnAEliminar = null;

// Cambia entre secciones del menú lateral y actualiza filtros o enfoca campos según corresponda
function mostrarSeccion(seccionId, elementoMenu) {
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.sidebar .nav-link').forEach(link => link.classList.remove('active'));

    document.getElementById('seccion-' + seccionId).classList.add('active');
    elementoMenu.classList.add('active');

    if (seccionId === 'agendas') {
        actualizarFiltrosAgendas();
    } else if (seccionId === 'usuarios') {
        const primerInput = document.getElementById('adminRegNombres');
        if (primerInput) {
            primerInput.focus();
        }
    }
}

// Carga los hospitales desde la API, llena los selects y dispara la carga inicial de datos
async function cargarDatosIniciales() {
    try {
        const res = await fetch(`${API_URL}/api/establecimientos`);
        hospitalesAdmin = await res.json();

        const selectHospEspecialidades = document.getElementById('selectHospitalAdmin');
        const selectHospAgendas = document.getElementById('filtroHospitalAgendas');

        selectHospEspecialidades.innerHTML = '';
        selectHospAgendas.innerHTML = '';

        hospitalesAdmin.forEach(h => {
            const opt1 = document.createElement('option');
            opt1.value = h.id;
            opt1.textContent = h.nombre;
            selectHospEspecialidades.appendChild(opt1);

            const opt2 = document.createElement('option');
            opt2.value = h.id;
            opt2.textContent = h.nombre;
            selectHospAgendas.appendChild(opt2);
        });

        if (hospitalesAdmin.length > 0) {
            cargarEspecialidadesAdmin();
            actualizarFiltrosAgendas();
        }

        cargarGraficoEspecialidades();
        cargarCitasRecientes();

    } catch (err) {
        console.error("Error al cargar hospitales:", err);
    }
}

// Lista todas las especialidades (habilitadas o deshabilitadas) del hospital elegido en la tabla de administración
async function cargarEspecialidadesAdmin() {
    const hospId = document.getElementById('selectHospitalAdmin').value;
    if (!hospId) return;

    try {
        const res = await fetch(`${API_URL}/api/admin/establecimientos/${hospId}/especialidades`);
        const especialidades = await res.json();
        const tbody = document.getElementById('tablaEspecialidades');
        tbody.innerHTML = '';

        if (especialidades.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">No hay especialidades registradas.</td></tr>';
            return;
        }

        const espUnicas = [];
        const idsVistos = new Set();
        especialidades.forEach(esp => {
            if (!idsVistos.has(esp.id)) {
                idsVistos.add(esp.id);
                espUnicas.push(esp);
            }
        });

        espUnicas.forEach(esp => {
            const tr = document.createElement('tr');

            const esActivo = esp.estado === 'Habilitado' || !esp.estado;
            const badgeClass = esActivo ? 'bg-success' : 'bg-danger';
            const badgeText = esActivo ? 'Habilitado' : 'Deshabilitado';
            const btnClass = esActivo ? 'btn-outline-danger' : 'btn-outline-success';
            const btnText = esActivo ? 'Deshabilitar' : 'Habilitar';

            tr.innerHTML = `
                <td>
                    <span class="fs-5 me-2">${esp.icono || '🩺'}</span> 
                    <span class="fw-bold">${esp.nombre}</span>
                </td>
                <td class="text-muted small">${esp.descripcion || 'Servicio médico'}</td>
                <td class="text-center">
                    <span class="badge ${badgeClass} px-3 py-2 estado-badge">${badgeText}</span>
                </td>
                <td class="text-end">
                    <button class="btn btn-sm ${btnClass} fw-bold px-3 btn-accion" onclick="alternarEstado(this, ${esp.id})">
                        ${btnText}
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error("Error al cargar especialidades:", err);
    }
}

// Actualiza el filtro de especialidades en Agendas según el hospital seleccionado y recarga los médicos
async function actualizarFiltrosAgendas() {
    const hospId = document.getElementById('filtroHospitalAgendas').value;
    const selectEsp = document.getElementById('filtroEspecialidadAgendas');
    selectEsp.innerHTML = '<option value="">Todas las especialidades</option>';

    if (!hospId) return;

    try {
        const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades`);
        const especialidades = await res.json();

        const espUnicas = [];
        const idsVistos = new Set();
        especialidades.forEach(esp => {
            if (!idsVistos.has(esp.id)) {
                idsVistos.add(esp.id);
                espUnicas.push(esp);
            }
        });

        espUnicas.forEach(esp => {
            const opt = document.createElement('option');
            opt.value = esp.id; // ID real de la especialidad
            opt.textContent = esp.nombre;
            selectEsp.appendChild(opt);
        });

        cargarMedicosAgendas(hospId);
    } catch (err) {
        console.error("Error al filtrar agendas:", err);
    }
}

// Filtra la tabla de agendas médicas usando el hospital y la especialidad elegidos
function filtrarAgendasPorEspecialidad() {
    const hospId = document.getElementById('filtroHospitalAgendas').value;
    const espId = document.getElementById('filtroEspecialidadAgendas').value;
    cargarMedicosAgendas(hospId, espId);
}

// Consulta los médicos y sus turnos en un hospital (y especialidad opcional) y arma la tabla de agendas
async function cargarMedicosAgendas(hospId, espId = '') {
    const tbody = document.getElementById('tablaAgendas');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Cargando agendas médicas...</td></tr>';

    try {
        let data = [];

        const resEsp = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades`);
        const especialidades = await resEsp.json();

        const idsAConsultar = espId ? [espId] : [...new Set(especialidades.map(e => e.id))];

        for (let id of idsAConsultar) {
            try {
                const resMed = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades/${id}/medicos-horarios`);
                const medicosData = await resMed.json();
                if (Array.isArray(medicosData)) {
                    const espObj = especialidades.find(e => e.id == id);
                    medicosData.forEach(m => {
                        m.especialidad_id = id;
                        m.especialidad_name = espObj ? espObj.nombre : "Especialidad General";
                    });
                    data = data.concat(medicosData);
                }
            } catch (e) { }
        }

        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">No hay médicos o turnos programados para esta selección.</td></tr>';
            return;
        }

        const medicosAgrupados = {};
        data.forEach(item => {
            const nombreMedico = item.medico_nombre || item.nombre_medico || "Dr(a). Asignado";
            const nombreEsp = item.especialidad_name;
            const espIdReal = item.especialidad_id;
            const medicoIdReal = item.medico_id || item.id; // 👉 Capturamos el ID real del médico
            const cmpText = item.cmp ? `CMP: ${item.cmp}` : 'Personal autorizado MINSA';

            const key = `${nombreMedico}-${espIdReal}`;
            if (!medicosAgrupados[key]) {
                medicosAgrupados[key] = {
                    nombre: nombreMedico,
                    especialidad: nombreEsp,
                    espId: espIdReal,
                    medicoId: medicoIdReal,
                    cmp: cmpText,
                    totalTurnos: 0
                };
            }
            medicosAgrupados[key].totalTurnos++;
        });

        Object.values(medicosAgrupados).forEach(medico => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                        <td>
                            <div class="fw-bold text-dark"><i class="fa-solid fa-user-doctor text-primary me-2"></i>${medico.nombre}</div>
                            <div class="small text-muted">${medico.cmp}</div>
                        </td>
                        <td><span class="badge bg-light text-dark border">${medico.especialidad}</span></td>
                        <td class="text-center">
                            <span class="badge bg-primary rounded-pill px-3 py-2">${medico.totalTurnos} horarios activos</span>
                        </td>
                        <td class="text-end">
                            <button class="btn btn-sm btn-outline-primary me-1 btn-gestionar" 
                                    data-nombre="${medico.nombre}" 
                                    data-hosp="${hospId}" 
                                    data-medicoid="${medico.medicoId}" 
                                    title="Gestionar Horarios">
                                <i class="fa-regular fa-calendar-days"></i> Gestionar
                            </button>
                            <button class="btn btn-sm btn-outline-danger" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                        </td>
                    `;
            tbody.appendChild(tr);
        });

        document.querySelectorAll('.btn-gestionar').forEach(btn => {
            btn.addEventListener('click', function () {
                const nombre = this.getAttribute('data-nombre');
                const hospital = this.getAttribute('data-hosp');
                const medicoIdR = this.getAttribute('data-medicoid'); // 👉 Obtenemos el ID del médico
                abrirGestionHorarios(nombre, hospital, medicoIdR);     // 👉 Pasamos el ID correcto
            });
        });

    } catch (err) {
        console.error("Error cargando tabla de agendas:", err);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger py-4">Error al sincronizar con la base de datos.</td></tr>';
    }
}

// Abre el modal de horarios de un médico y muestra sus turnos con su estado actual
async function abrirGestionHorarios(nombreMedico, hospId, medicoId) {
    document.getElementById('lblNombreMedicoModal').textContent = nombreMedico;
    const tbodyModal = document.getElementById('tablaHorariosModal');
    tbodyModal.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Cargando turnos...</td></tr>';

    const modalEl = bootstrap.Modal.getOrCreateInstance(document.getElementById('modalGestionHorarios'));
    modalEl.show();

    try {
        const res = await fetch(`${API_URL}/api/medicos/${medicoId}/horarios`);
        const turnosMedico = await res.json();

        tbodyModal.innerHTML = '';
        if (!turnosMedico || turnosMedico.length === 0) {
            tbodyModal.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">No hay horarios registrados para este médico.</td></tr>';
            return;
        }

        turnosMedico.forEach(t => {
            const tr = document.createElement('tr');

            let estadoBadge = '';
            if (t.disponible == 1 || t.disponible === true) {
                estadoBadge = '<span class="badge bg-success">Disponible</span>';
            } else {
                if (t.estado_cita === 'NO_ASISTIO') {
                    estadoBadge = '<span class="badge bg-danger">No Asistió</span>';
                } else if (t.estado_cita === 'ATENDIDA') {
                    estadoBadge = '<span class="badge bg-primary">Atendido</span>';
                } else {
                    estadoBadge = '<span class="badge bg-warning text-dark">Reservado</span>';
                }
            }

            tr.innerHTML = `
                <td class="fw-semibold">${t.fecha.split('T')[0]}</td>
                <td>${t.hora_inicio}</td>
                <td>${t.hora_fin}</td>
                <td class="text-center">${estadoBadge}</td>
                <td class="text-end">
                    <button class="btn btn-sm btn-outline-danger" onclick="eliminarTurno(${t.id || t.horario_id}, this)" title="Eliminar">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            `;
            tbodyModal.appendChild(tr);
        });

    } catch (err) {
        console.error("Error al abrir gestión de horarios:", err);
        tbodyModal.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-3">Error al conectar con la base de datos.</td></tr>';
    }
}
// Guarda el turno y el botón elegidos y abre el modal para confirmar su desactivación
function eliminarTurno(id, btnElement) {
    turnoAEliminar = id;
    elementoBtnAEliminar = btnElement;

    document.getElementById('mensajeConfirmacionTexto').textContent = "¿Está seguro de desactivar este turno?";

    const modalConfirm = new bootstrap.Modal(document.getElementById('modalConfirmacion'));
    modalConfirm.show();
}

// Muestra un modal de confirmación personalizado y ejecuta el callback si se acepta
function mostrarConfirmacionPersonalizada(mensaje, callbackAccion) {
    const textoEl = document.getElementById('mensajeConfirmacionTexto');
    if (textoEl) textoEl.innerText = mensaje;

    const modalEl = document.getElementById('modalConfirmacion');
    if (!modalEl) {
        if (confirm(mensaje)) {
            callbackAccion();
        }
        return;
    }

    modalEl.style.display = 'block';
    modalEl.classList.add('show');
    modalEl.style.backgroundColor = 'rgba(0,0,0,0.5)';

    const btnConfirmar = document.getElementById('btnConfirmarAccion');
    if (btnConfirmar) {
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
}

// Cambia el estado de una especialidad entre 'Habilitado' y 'Deshabilitado' en el backend y actualiza la fila
async function alternarEstado(btn, especialidadId) {
    const fila = btn.closest('tr');
    const badge = fila.querySelector('.estado-badge');
    const hospitalId = document.getElementById('selectHospitalAdmin').value;

    const esActivoActual = badge.classList.contains('bg-success');
    const nuevoEstadoTexto = esActivoActual ? 'Deshabilitado' : 'Habilitado';

    try {
        const res = await fetch(`${API_URL}/api/establecimientos/${hospitalId}/especialidades/${especialidadId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: nuevoEstadoTexto })
        });
        const data = await res.json();

        // Verificamos si la respuesta fue exitosa sin importar si viene como true o si el servidor respondió bien
        if (res.ok) {
            if (nuevoEstadoTexto === 'Habilitado') {
                badge.className = 'badge bg-success px-3 py-2 estado-badge';
                badge.textContent = 'Habilitado';
                btn.className = 'btn btn-sm btn-outline-danger fw-bold px-3 btn-accion';
                btn.textContent = 'Deshabilitar';
                mostrarToast("¡Especialidad habilitada con éxito!", "success");
            } else {
                badge.className = 'badge bg-danger px-3 py-2 estado-badge';
                badge.textContent = 'Deshabilitado';
                btn.className = 'btn btn-sm btn-outline-success fw-bold px-3 btn-accion';
                btn.textContent = 'Habilitar';
                mostrarToast("¡Especialidad deshabilitada con éxito!", "success");
            }
        } else {
            mostrarToast(data.error || "No se pudo actualizar el estado.", "danger");
        }
    } catch (err) {
        console.error("Error al conectar:", err);
        mostrarToast("Error al conectar con el servidor.", "danger");
    }
}

// Limpia los campos del modal de nuevo médico, carga los hospitales y muestra el modal
function abrirModalNuevoMedico() {
    const selectHosp = document.getElementById('medHosp');
    selectHosp.innerHTML = '<option value="">Seleccione un hospital...</option>';
    hospitalesAdmin.forEach(h => {
        selectHosp.innerHTML += `<option value="${h.id}">${h.nombre}</option>`;
    });
    document.getElementById('medNombres').value = '';
    document.getElementById('medApellidos').value = '';
    document.getElementById('medEsp').innerHTML = '<option value="">Seleccione primero un hospital...</option>';

    // Limpiar los nuevos campos si existen en el HTML
    const elCmp = document.getElementById('inputCmpMedico');
    const elRne = document.getElementById('inputRneMedico');
    const elExp = document.getElementById('inputExperienciaMedico');
    const elForm = document.getElementById('inputFormacionMedico');
    const elIdiomas = document.getElementById('inputIdiomasMedico');

    if (elCmp) elCmp.value = '';
    if (elRne) elRne.value = '';
    if (elExp) elExp.value = '';
    if (elForm) elForm.value = '';
    if (elIdiomas) elIdiomas.value = 'Español';

    const modal = new bootstrap.Modal(document.getElementById('modalNuevoMedico'));
    modal.show();
}

// Valida y envía los datos de un nuevo médico al backend y refresca la tabla de agendas
async function guardarMedicoUnico() {
    const establecimiento_id = document.getElementById('medHosp').value;
    const especialidad_id = document.getElementById('medEsp').value;
    const nombres = document.getElementById('medNombres').value.trim();
    const apellidos = document.getElementById('medApellidos').value.trim();

    const cmp = document.getElementById('inputCmpMedico')?.value.trim() || null;
    const rne = document.getElementById('inputRneMedico')?.value.trim() || null;
    const expRaw = document.getElementById('inputExperienciaMedico')?.value;
    const anios_experiencia = expRaw !== undefined && expRaw !== '' ? Number(expRaw) : 0;
    const formacion = document.getElementById('inputFormacionMedico')?.value.trim() || null;
    const idiomas = document.getElementById('inputIdiomasMedico')?.value.trim() || 'Español';

    if (!establecimiento_id || !especialidad_id || !nombres || !apellidos) {
        mostrarToast("Por favor, complete todos los campos obligatorios.", "danger");
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/admin/medicos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                nombres,
                apellidos,
                establecimiento_id,
                especialidad_id,
                cmp,
                rne,
                anios_experiencia,
                formacion,
                idiomas
            })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            mostrarToast("¡Médico registrado con éxito!", "success");

            bootstrap.Modal.getInstance(document.getElementById('modalNuevoMedico')).hide();
            const hActual = document.getElementById('filtroHospitalAgendas').value;
            const espActual = document.getElementById('filtroEspecialidadAgendas').value;
            if (hActual) cargarMedicosAgendas(hActual, espActual);
        } else {
            mostrarToast(data.error || "No se pudo registrar el médico.", "danger");
        }
    } catch (err) {
        console.error(err);
        mostrarToast("Error al conectar con el servidor.", "danger");
    }
}

// Prepara y abre el modal para asignar un nuevo turno/horario a un médico
function abrirModalNuevoHorario() {
    const selectHosp = document.getElementById('horHosp');
    selectHosp.innerHTML = '<option value="">Seleccione un hospital...</option>';
    hospitalesAdmin.forEach(h => {
        selectHosp.innerHTML += `<option value="${h.id}">${h.nombre}</option>`;
    });

    document.getElementById('horFecha').value = '';
    document.getElementById('horInicio').value = '';
    document.getElementById('horFin').value = '';
    document.getElementById('horEsp').innerHTML = '<option value="">Seleccione primero un hospital...</option>';
    document.getElementById('horMedicoId').innerHTML = '<option value="">Seleccione primero una especialidad...</option>';

    new bootstrap.Modal(document.getElementById('modalNuevoHorario')).show();
}

// Carga en el select de horarios los médicos disponibles para el hospital y especialidad elegidos
async function cargarMedicosPorEspecialidad(espId) {
    const hospId = document.getElementById('horHosp').value;
    const selectMed = document.getElementById('horMedicoId');
    selectMed.innerHTML = '<option value="">Cargando médicos...</option>';

    if (!espId || !hospId) {
        selectMed.innerHTML = '<option value="">Seleccione primero una especialidad...</option>';
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades/${espId}/medicos-lista`);
        const medicos = await res.json();

        selectMed.innerHTML = '<option value="">Seleccione un médico...</option>';

        if (!medicos || medicos.length === 0) {
            selectMed.innerHTML = '<option value="">No hay médicos registrados en esta especialidad</option>';
            return;
        }

        medicos.forEach(m => {
            selectMed.innerHTML += `<option value="${m.id}">${m.nombre_completo}</option>`;
        });
    } catch (err) {
        console.error("Error al cargar médicos:", err);
        selectMed.innerHTML = '<option value="">Error al cargar médicos</option>';
    }
}

// Envía el nuevo horario del médico al backend y actualiza la tabla de agendas
async function guardarHorarioUnico() {
    const medico_id = document.getElementById('horMedicoId').value;
    const fecha = document.getElementById('horFecha').value;
    const hora_inicio = document.getElementById('horInicio').value;
    const hora_fin = document.getElementById('horFin').value;

    if (!medico_id || !fecha || !hora_inicio || !hora_fin) {
        mostrarToast("Por favor, complete todos los campos del horario.", "danger");
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/admin/horarios`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ medico_id, fecha, hora_inicio, hora_fin })
        });
        const data = await res.json();
        if (data.success) {
            mostrarToast("¡Horario asignado al médico con éxito!", "success");

            bootstrap.Modal.getInstance(document.getElementById('modalNuevoHorario')).hide();
            const hActual = document.getElementById('filtroHospitalAgendas').value;
            const espActual = document.getElementById('filtroEspecialidadAgendas').value;
            if (hActual) cargarMedicosAgendas(hActual, espActual);
        }
    } catch (err) {
        console.error(err);
        mostrarToast("Error al conectar con el servidor.", "danger");
    }
}

// Borra la sesión del administrador y regresa a index.html
function cerrarSesionAdmin() {
    localStorage.removeItem('adminLogueado');
    window.location.href = 'index.html';
}

// Obtiene métricas generales del sistema y actualiza los contadores correspondientes
async function cargarMetricasDashboard() {
    try {
        const res = await fetch(`${API_URL}/api/admin/metricas`);
        const data = await res.json();

        document.getElementById('statCitas').innerText = data.citas_activas ?? 0;
        document.getElementById('statMedicos').innerText = data.total_medicos ?? 0;
        document.getElementById('statPacientes').innerText = data.total_pacientes ?? 0;
        document.getElementById('statHospitales').innerText = data.total_hospitales ?? 0;
    } catch (err) {
        console.error("Error al cargar las métricas:", err);
    }
}

// Carga las últimas citas registradas en la tabla de actividad reciente del dashboard
async function cargarCitasRecientes() {
    try {
        const res = await fetch(`${API_URL}/api/admin/citas-recientes`);
        const citas = await res.json();
        const tbody = document.getElementById('tablaCitasRecientesBody');
        tbody.innerHTML = '';

        if (!citas || citas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">No hay reservas recientes en el sistema.</td></tr>`;
            return;
        }

        citas.forEach(c => {
            tbody.innerHTML += `
                <tr>
                    
                    <td>${c.paciente_nombre}</td>
                    <td>${c.especialidad_name}</td>
                    <td>${c.establecimiento_name}</td>
                    <td><span class="badge bg-success">${c.estado}</span></td>
                </tr>
            `;
        });
    } catch (err) {
        console.error("Error al cargar citas recientes:", err);
    }
}

// Muestra un toast de éxito con el texto indicado durante 3 segundos
function mostrarMensajeBonito(texto) {
    document.getElementById('toastMensaje').textContent = texto;
    const toastEl = document.getElementById('toastExito');
    const toast = new bootstrap.Toast(toastEl, { delay: 3000 }); // Se oculta solo en 3 segundos
    toast.show();
}

// Muestra un toast configurable con mensaje y color según el tipo ('success', 'danger', etc.)
function mostrarToast(mensaje, tipo = 'success') {
    const toastMensaje = document.getElementById('toastMensaje');
    const toastEl = document.getElementById('toastExito');

    toastEl.className = `toast align-items-center text-white bg-${tipo} border-0`;
    toastMensaje.textContent = mensaje;

    const toast = new bootstrap.Toast(toastEl, { delay: 3000 });
    toast.show();
}

// Dibuja el gráfico circular de atenciones por especialidad usando Chart.js
// Dibuja el gráfico circular de especialidad con mayor demanda
async function cargarGraficoEspecialidades() {
    try {
        const res = await fetch(`${API_URL}/api/admin/grafico-especialidades`);
        const resultados = await res.json();

        const ordenados = Array.isArray(resultados)
            ? [...resultados].sort((a, b) => Number(b.total) - Number(a.total))
            : [];

        const labels = ordenados.map(r => r.especialidad_nombre);
        const valores = ordenados.map(r => Number(r.total) || 0);

        const ctxEsp = document.getElementById('graficoEspecialidades')?.getContext('2d');
        if (!ctxEsp) return;

        if (window.miGraficoDoughnut) {
            window.miGraficoDoughnut.destroy();
        }

        window.miGraficoDoughnut = new Chart(ctxEsp, {
            type: 'doughnut',
            data: {
                labels: labels.length > 0 ? labels : ['Sin datos'],
                datasets: [{
                    data: valores.length > 0 ? valores : [0],
                    backgroundColor: ['#004060', '#059669', '#f59e0b', '#dc2626', '#6f42c1']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    } catch (err) {
        console.error("Error al cargar gráfico de especialidades:", err);
    }
}

// Carga las tarjetas analíticas y actualiza barras (hospital con más atención) + dona (especialidad más demandada)
async function cargarDashboardPro() {
    try {
        const res = await fetch(`${API_URL}/api/admin/dashboard-completo`);
        const data = await res.json();

        // 1. Actualizar Tarjetas
        document.getElementById('statProg').innerText = data.tarjetas.programadas;
        document.getElementById('statProgSub').innerText = `${data.tarjetas.activas} cita(s) activa(s) en este momento.`;

        document.getElementById('statAten').innerText = data.tarjetas.atendidas;
        document.getElementById('statAtenSub').innerText = `${data.tarjetas.pctAtendidas}% del total de citas.`;

        document.getElementById('statCanc').innerText = data.tarjetas.canceladas;
        document.getElementById('statCancSub').innerText = `${data.tarjetas.pctCanceladas}% del total de citas.`;

        document.getElementById('statInas').innerText = `${data.tarjetas.tasaInasistencia}%`;
        document.getElementById('statInasSub').innerText = `${data.tarjetas.inasistencias} inasistencia(s) registrada(s).`;

        // 2. Gráfico de Barras: Hospital con más atención
        // 2. Gráfico de Barras: Hospital con más atención
        const hospOrdenados = Array.isArray(data.porHospital)
            ? [...data.porHospital]
                .map(h => ({
                    nombre: h.hospital_nombre || h.nombre || 'Hospital',
                    total: Number(h.total_atenciones ?? h.total) || 0
                }))
                .sort((a, b) => b.total - a.total)
            : [];

        const labelsHosp = hospOrdenados.map(h => h.nombre);
        const valoresHosp = hospOrdenados.map(h => h.total);
        const coloresHosp = valoresHosp.map((_, idx) => idx === 0 ? '#059669' : '#004060');

        const ctxBarras = document.getElementById('graficoCitas')?.getContext('2d');
        if (ctxBarras) {
            if (window.miGraficoBarras) window.miGraficoBarras.destroy();

            window.miGraficoBarras = new Chart(ctxBarras, {
                type: 'bar',
                data: {
                    labels: labelsHosp.length > 0 ? labelsHosp : ['Sin datos'],
                    datasets: [{
                        label: 'Atenciones / Citas',
                        data: valoresHosp.length > 0 ? valoresHosp : [0],
                        backgroundColor: labelsHosp.length > 0 ? coloresHosp : ['#004060'],
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        y: { beginAtZero: true, ticks: { precision: 0 } }
                    }
                }
            });
        }

        // 3. Gráfico Circular: Especialidad con mayor demanda
        const espOrdenadas = Array.isArray(data.porEspecialidad)
            ? [...data.porEspecialidad]
                .map(e => ({
                    nombre: e.especialidad_nombre,
                    total: Number(e.total) || 0
                }))
                .sort((a, b) => b.total - a.total)
            : [];

        const labelsEsp = espOrdenadas.map(e => e.nombre);
        const valoresEsp = espOrdenadas.map(e => e.total);

        const ctxEsp = document.getElementById('graficoEspecialidades')?.getContext('2d');
        if (ctxEsp) {
            if (window.miGraficoDoughnut) window.miGraficoDoughnut.destroy();

            window.miGraficoDoughnut = new Chart(ctxEsp, {
                type: 'doughnut',
                data: {
                    labels: labelsEsp.length > 0 ? labelsEsp : ['Sin datos'],
                    datasets: [{
                        data: valoresEsp.length > 0 ? valoresEsp : [0],
                        backgroundColor: ['#004060', '#059669', '#f59e0b', '#dc2626', '#6f42c1']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            });
        }

    } catch (err) {
        console.error("Error al cargar el dashboard pro:", err);
    }
}

// Registra un nuevo usuario desde el formulario de administración y limpia los campos al terminar
async function registrarUsuarioAdmin(e) {
    e.preventDefault(); // <--- Esto evita que la página se recargue

    const nombres = document.getElementById('adminRegNombres').value.trim();
    const dni = document.getElementById('adminRegDni').value.trim();
    const correo = document.getElementById('adminRegCorreo').value.trim();
    const password = document.getElementById('adminRegPassword').value.trim();

    try {
        const res = await fetch(`${API_URL}/api/auth/registro`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombres, dni, correo, password })
        });

        const data = await res.json();

        if (res.ok && data.success) {
            mostrarAlertaModal("¡Registro Exitoso!", "El usuario ha sido registrado correctamente en el sistema.", false);
            document.getElementById('formAdminRegistro').reset();
        } else {
            mostrarAlertaModal("Error", data.mensaje || "No se pudo registrar el usuario.", true);
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión con el servidor.');
    }
}

// Abre un modal de alerta con título, mensaje e ícono según sea éxito o error
function mostrarAlertaModal(titulo, mensaje, esError = true) {
    document.getElementById('tituloAlertaModal').innerText = titulo;
    document.getElementById('mensajeAlertaModal').innerText = mensaje;

    const icono = document.getElementById('iconoAlertaModal');
    if (esError) {
        icono.className = "mb-3 text-danger";
        icono.innerHTML = '<i class="bi bi-exclamation-triangle-fill display-3"></i>';
    } else {
        icono.className = "mb-3 text-success";
        icono.innerHTML = '<i class="bi bi-check-circle-fill display-3"></i>';
    }

    const modalAlerta = new bootstrap.Modal(document.getElementById('modalAlertaSistema'));
    modalAlerta.show();
}

// Llena el select de especialidades indicado según el hospital seleccionado en los modales
async function cargarEspecialidadesSelect(hospId, selectDestinoId) {
    const selectEsp = document.getElementById(selectDestinoId);
    selectEsp.innerHTML = '<option value="">Cargando especialidades...</option>';

    if (!hospId) {
        selectEsp.innerHTML = '<option value="">Seleccione primero un hospital...</option>';
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/establecimientos/${hospId}/especialidades`);
        const especialidades = await res.json();

        selectEsp.innerHTML = '<option value="">Seleccione una especialidad...</option>';

        if (!especialidades || especialidades.length === 0) {
            selectEsp.innerHTML = '<option value="">No hay especialidades disponibles</option>';
            return;
        }

        const espUnicas = [];
        const idsVistos = new Set();
        especialidades.forEach(esp => {
            if (!idsVistos.has(esp.id)) {
                idsVistos.add(esp.id);
                espUnicas.push(esp);
            }
        });

        espUnicas.forEach(esp => {
            const opt = document.createElement('option');
            opt.value = esp.id;
            opt.textContent = esp.nombre;
            selectEsp.appendChild(opt);
        });

    } catch (err) {
        console.error("Error al cargar especialidades para el select:", err);
        selectEsp.innerHTML = '<option value="">Error al cargar especialidades</option>';
    }
}

// Inicializa el dashboard, el cambio de filtro de hospital y la confirmación para eliminar turnos al cargar el DOM
document.addEventListener('DOMContentLoaded', () => {
    cargarDashboardPro();
    cargarPreferenciasHorariasDashboard();

    const filtroHosp = document.getElementById('filtroHospitalAgendas');
    if (filtroHosp) {
        filtroHosp.addEventListener('change', function () {
            actualizarFiltrosAgendas();
        });
    }

    const btnConfirmar = document.getElementById('btnConfirmarAccion');
    if (btnConfirmar) {
        btnConfirmar.onclick = async function () {
            const modalEl = bootstrap.Modal.getInstance(document.getElementById('modalConfirmacion'));
            if (modalEl) modalEl.hide();

            if (!turnoAEliminar) return;

            try {
                const res = await fetch(`${API_URL}/api/horarios/${turnoAEliminar}`, {
                    method: 'DELETE'
                });
                const data = await res.json();

                if (data.success) {
                    mostrarToast("¡Turno desactivado correctamente!", "success");

                    if (elementoBtnAEliminar) {
                        const tr = elementoBtnAEliminar.closest('tr');
                        tr.remove();
                    }

                    const hActual = document.getElementById('filtroHospitalAgendas').value;
                    const espActual = document.getElementById('filtroEspecialidadAgendas').value;
                    if (hActual) cargarMedicosAgendas(hActual, espActual);
                } else {
                    mostrarToast(data.error || "No se pudo eliminar el turno.", "danger");
                }
            } catch (err) {
                console.error("Error al eliminar el turno:", err);
                mostrarToast("Error al conectar con el servidor.", "danger");
            }
        };
    }
});

const NOMBRES_TURNO_ADMIN = {
    manana: 'Mañana',
    tarde: 'Tarde',
    noche: 'Noche'
};

let cacheDetallePreferenciasAdmin = [];
let filtroTurnoPacienteAdmin = 'TODOS';

function normalizarClaveTurnoAdmin(turno = '') {
    const t = String(turno).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (t.startsWith('man')) return 'manana';
    if (t.startsWith('tard')) return 'tarde';
    if (t.startsWith('noch')) return 'noche';
    return 'manana';
}

function obtenerInicialesPacienteAdmin(nombre = '') {
    const limpio = String(nombre).trim();
    if (!limpio || limpio.toLowerCase() === 'invitado') return 'IN';
    const partes = limpio.split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function obtenerBadgeTurnoAdmin(claveTurno) {
    if (claveTurno === 'manana') {
        return {
            texto: 'Mañana',
            bg: '#fff3cd',
            color: '#996c00',
            icono: '<i class="fa-solid fa-sun me-1"></i>'
        };
    }
    if (claveTurno === 'tarde') {
        return {
            texto: 'Tarde',
            bg: '#cff4fc',
            color: '#055160',
            icono: '<i class="fa-solid fa-cloud-sun me-1"></i>'
        };
    }
    return {
        texto: 'Noche',
        bg: '#e0cffc',
        color: '#431894',
        icono: '<i class="fa-solid fa-moon me-1"></i>'
    };
}

window.filtrarTablaPreferenciasPaciente = function (claveTurno, btnEl) {
    const normalizada = String(claveTurno || 'TODOS').toUpperCase();
    filtroTurnoPacienteAdmin =
        normalizada === 'TODOS' ? 'TODOS' : normalizarClaveTurnoAdmin(claveTurno);

    document.querySelectorAll('#filtrosTurnoPaciente button, [onclick*="filtrarDetallePacienteTurno"], [onclick*="filtrarTablaPreferenciasPaciente"]').forEach(btn => {
        btn.classList.remove('btn-primary', 'active');
        btn.classList.add('btn-outline-primary');
    });

    const botonObjetivo = btnEl || document.querySelector(
        `#filtrosTurnoPaciente button[onclick*="'${claveTurno}'"], #filtrosTurnoPaciente button[onclick*='"${claveTurno}"'], [onclick*="filtrarDetallePacienteTurno('${claveTurno}')"], [onclick*='filtrarDetallePacienteTurno("${claveTurno}")']`
    );

    if (botonObjetivo) {
        botonObjetivo.classList.remove('btn-outline-primary');
        botonObjetivo.classList.add('btn-primary', 'active');
    }

    renderTablaPreferenciasPacienteAdmin();
};

// Alias exacto que llama admin.html en los botones de Todos, Mañana, Tarde y Noche
window.filtrarDetallePacienteTurno = function (turno, btnEl) {
    window.filtrarTablaPreferenciasPaciente(turno, btnEl);
};

function renderTablaPreferenciasPacienteAdmin() {
    const tbodyPac = document.getElementById('tablaPreferenciasPacienteBody');
    if (!tbodyPac) return;

    const listaFiltrada = filtroTurnoPacienteAdmin === 'TODOS'
        ? cacheDetallePreferenciasAdmin
        : cacheDetallePreferenciasAdmin.filter(
            item => normalizarClaveTurnoAdmin(item.turno_solicitado) === filtroTurnoPacienteAdmin
        );

    if (listaFiltrada.length === 0) {
        tbodyPac.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">No hay registros para este turno.</td></tr>';
        return;
    }

    tbodyPac.innerHTML = listaFiltrada.map((item) => {
        const clave = normalizarClaveTurnoAdmin(item.turno_solicitado);
        const badge = obtenerBadgeTurnoAdmin(clave);
        const nombrePac = item.paciente_nombre || (item.usuario_id ? `Usuario #${item.usuario_id}` : 'Invitado');
        const iniciales = obtenerInicialesPacienteAdmin(nombrePac);
        const solicitudes = Number(item.veces_elegido ?? 0);
        const confirmadas = Number(item.atendidos_en_turno ?? 0);

        return `
            <tr>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        <span class="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold text-white flex-shrink-0"
                            style="width: 32px; height: 32px; background-color: #0d6efd; font-size: 0.75rem;">
                            ${iniciales}
                        </span>
                        <span class="fw-semibold text-dark small">${nombrePac}</span>
                    </div>
                </td>
                <td>
                    <span class="badge rounded-pill px-2 py-1 fw-semibold"
                        style="background-color: ${badge.bg}; color: ${badge.color}; font-size: 0.75rem;">
                        ${badge.icono}${badge.texto}
                    </span>
                </td>
                <td class="text-center fw-semibold small">${solicitudes}</td>
                <td class="text-center">
                    <span class="badge rounded-pill px-2 py-1 fw-bold"
                        style="background-color: #d1e7dd; color: #0f5132; font-size: 0.8rem;">
                        ${confirmadas}
                    </span>
                </td>
            </tr>
        `;
    }).join('');
}

async function cargarPreferenciasHorariasDashboard() {
    try {
        const res = await fetch(`${API_URL}/api/dashboard/preferencias-horarias`);
        const data = await res.json();

        const resumen = Array.isArray(data.resumenPorTurno) ? data.resumenPorTurno : [];
        const detalle = Array.isArray(data.detallePorPaciente) ? data.detallePorPaciente : [];

        // 1. Mapear datos para Mañana, Tarde y Noche
        const mapaTurnos = {
            manana: { confirmadas: 0, sinCupo: 0, total: 0 },
            tarde: { confirmadas: 0, sinCupo: 0, total: 0 },
            noche: { confirmadas: 0, sinCupo: 0, total: 0 }
        };

        resumen.forEach((row) => {
            const clave = normalizarClaveTurnoAdmin(row.turno_solicitado);
            if (!mapaTurnos[clave]) return;
            const conf = Number(row.citas_confirmadas) || 0;
            const sinCupo = Number(row.sin_disponibilidad) || 0;
            mapaTurnos[clave].confirmadas = conf;
            mapaTurnos[clave].sinCupo = sinCupo;
            mapaTurnos[clave].total = conf + sinCupo;
        });

        // 2. Actualizar las 3 mini-tarjetas
        const idsMiniTarjetas = {
            manana: { total: 'prefTotalManana', sub: 'prefSubManana' },
            tarde: { total: 'prefTotalTarde', sub: 'prefSubTarde' },
            noche: { total: 'prefTotalNoche', sub: 'prefSubNoche' }
        };

        Object.entries(idsMiniTarjetas).forEach(([clave, ids]) => {
            const elTotal = document.getElementById(ids.total);
            const elSub = document.getElementById(ids.sub);
            const d = mapaTurnos[clave];
            if (elTotal) elTotal.textContent = d.total;
            if (elSub) elSub.textContent = `${d.confirmadas} conf. · ${d.sinCupo} sin cupo`;
        });

        // 3. Badge de rango más solicitado con porcentaje
        const badgeTop = document.getElementById('badgeRangoMasSolicitado');
        if (badgeTop) {
            const totalGeneral = mapaTurnos.manana.total + mapaTurnos.tarde.total + mapaTurnos.noche.total;
            const claveTop = data.rangoMasSolicitado
                ? normalizarClaveTurnoAdmin(data.rangoMasSolicitado)
                : Object.entries(mapaTurnos).sort((a, b) => b[1].total - a[1].total)[0][0];

            if (totalGeneral > 0) {
                const pct = Math.round((mapaTurnos[claveTop].total / totalGeneral) * 100);
                badgeTop.innerHTML = `<i class="fa-solid fa-award text-warning me-1"></i>Turno más solicitado: ${NOMBRES_TURNO_ADMIN[claveTop]} (${pct}%)`;
            } else {
                badgeTop.innerHTML = `<i class="fa-solid fa-award text-warning me-1"></i>Turno más solicitado: Sin datos`;
            }
        }

        // 4. Gráfico con rangos horarios en el eje X
        const ctxPref = document.getElementById('graficoPreferenciasHorarias')?.getContext('2d');
        if (ctxPref) {
            if (window.miGraficoPreferencias) {
                window.miGraficoPreferencias.destroy();
            }

            window.miGraficoPreferencias = new Chart(ctxPref, {
                type: 'bar',
                data: {
                    labels: [
                        'Mañana (07:00 - 12:00)',
                        'Tarde (12:00 - 18:00)',
                        'Noche (18:00 - 21:00)'
                    ],
                    datasets: [
                        {
                            label: 'Citas confirmadas',
                            data: [
                                mapaTurnos.manana.confirmadas,
                                mapaTurnos.tarde.confirmadas,
                                mapaTurnos.noche.confirmadas
                            ],
                            backgroundColor: '#004060',
                            borderRadius: 6
                        },
                        {
                            label: 'Búsquedas sin cupo',
                            data: [
                                mapaTurnos.manana.sinCupo,
                                mapaTurnos.tarde.sinCupo,
                                mapaTurnos.noche.sinCupo
                            ],
                            backgroundColor: '#d49b1a',
                            borderRadius: 6
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'top',
                            align: 'end',
                            labels: { usePointStyle: true, boxWidth: 10 }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: { precision: 0 }
                        },
                        x: {
                            grid: { display: false }
                        }
                    }
                }
            });
        }

        // 5. Guardar detalle y pintar tabla filtrable
        cacheDetallePreferenciasAdmin = detalle;
        renderTablaPreferenciasPacienteAdmin();
    } catch (err) {
        console.error('Error al cargar preferencias horarias en el dashboard:', err);
    }
}