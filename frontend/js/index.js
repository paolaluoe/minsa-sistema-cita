async function validarLoginAdmin() {
    const correo = document.getElementById('txtAdminUser').value.trim();
    const pass = document.getElementById('txtAdminPass').value.trim();

    const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo, password: pass })
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
        return alert(data.mensaje || 'Credenciales incorrectas.');
    }

    const u = data.usuario;
    if (u.rol === 'administrador') {
        localStorage.setItem('adminLogueado', 'true');
        window.location.href = 'admin.html';
    } else if (u.rol === 'medico') {
        localStorage.setItem('medicoLogueado', 'true');
        localStorage.setItem('medicoId', u.medico_id || '');
        localStorage.setItem('medicoNombre', `${u.nombres} ${u.apellidos}`);
        window.location.href = 'medico.html';
    } else {
        alert('Acceso solo para personal médico o administrador.');
    }
}

function cambiarTab(tipo) {
    const tabLogin = document.getElementById('tabLogin');
    const tabRegistro = document.getElementById('tabRegistro');
    const formLogin = document.getElementById('formLogin');
    const formRegistro = document.getElementById('formRegistro');

    if (tipo === 'login') {
        tabLogin.className = 'tab-custom active';
        tabRegistro.className = 'tab-custom text-muted';
        formLogin.classList.remove('d-none');
        formRegistro.classList.add('d-none');
    } else {
        tabRegistro.className = 'tab-custom active';
        tabLogin.className = 'tab-custom text-muted';
        formRegistro.classList.remove('d-none');
        formLogin.classList.add('d-none');
    }
}

async function iniciarSesionBD(e) {
    e.preventDefault();
    const dni = document.getElementById('loginDni').value.trim();
    const password = document.getElementById('loginPassword').value.trim();

    try {
        const res = await fetch(`${API_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dni, password })
        });

        const data = await res.json();

        if (res.ok && data.success) {
            localStorage.setItem('pacienteNombre', `${data.usuario.nombres} ${data.usuario.apellidos}`);
            localStorage.setItem('pacienteDni', data.usuario.dni);
            window.location.href = 'reserva.html';
        } else {
            mostrarAlertaModal("Acceso Denegado", data.mensaje || "DNI o contraseña incorrectos.", true);
        }
    } catch (err) {
        console.error(err);
        alert('Error al conectar con el servidor backend.');
    }
}

async function registrarUsuarioBD(e) {
    e.preventDefault();
    const nombres = document.getElementById('regNombres').value.trim();
    const dni = document.getElementById('regDni').value.trim();
    const correo = document.getElementById('regCorreo').value.trim();
    const password = document.getElementById('regPassword').value.trim();

    try {
        const res = await fetch(`${API_URL}/api/auth/registro`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombres, dni, correo, password })
        });

        const data = await res.json();

        if (res.ok && data.success) {
            const myModal = new bootstrap.Modal(document.getElementById('modalRegistroExitoso'));
            myModal.show();

            document.getElementById('btnIrLogin').onclick = () => {
                cambiarTab('login');
            };
        } else {
            alert(data.mensaje || 'Error al registrar usuario');
        }
    } catch (err) {
        console.error(err);
        alert('Error de conexión con el servidor.');
    }
}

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