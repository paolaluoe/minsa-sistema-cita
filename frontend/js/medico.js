document.addEventListener('DOMContentLoaded', () => {
    const medicoId = localStorage.getItem('medicoId');
    const medicoNombre = localStorage.getItem('medicoNombre');

    if (!localStorage.getItem('medicoLogueado') || !medicoId) {
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('lblMedicoNombre').textContent = medicoNombre ? `Dr(a). ${medicoNombre}` : '';
    document.getElementById('btnCerrarSesionMedico').addEventListener('click', () => {
        localStorage.removeItem('medicoLogueado');
        localStorage.removeItem('medicoId');
        localStorage.removeItem('medicoNombre');
        window.location.href = 'index.html';
    });

    cargarCitasMedico(medicoId);
});

async function cargarCitasMedico(medicoId) {
    const tbody = document.getElementById('tbodyCitasMedico');
    const res = await fetch(`${API_URL}/api/medico/${medicoId}/citas`);
    const citas = await res.json();

    if (!citas.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">No tienes citas asignadas.</td></tr>';
        return;
    }

    tbody.innerHTML = citas.map(c => {
        const fechaTexto = c.fecha ? String(c.fecha).slice(0, 10) : '-';
        const horaTexto = c.hora_inicio ? String(c.hora_inicio).slice(0, 5) : '-';
        const puedeMarcar = c.estado === 'RESERVADA' || c.estado === 'REPROGRAMADA';

        return `
            <tr>
                <td>${fechaTexto}</td>
                <td>${horaTexto}</td>
                <td>${c.paciente}</td>
                <td>${c.dni}</td>
                <td><span class="badge bg-secondary">${c.estado}</span></td>
                <td>
                    ${puedeMarcar ? `
                        <button class="btn btn-sm btn-success me-1" onclick="marcarEstadoCita(${c.id}, 'ATENDIDA')">Atendida</button>
                        <button class="btn btn-sm btn-outline-danger" onclick="marcarEstadoCita(${c.id}, 'NO_ASISTIO')">No asistió</button>
                    ` : '<span class="text-muted small">Cerrada</span>'}
                </td>
            </tr>
        `;
    }).join('');
}

async function marcarEstadoCita(citaId, estado) {
    const medicoId = localStorage.getItem('medicoId');
    const res = await fetch(`${API_URL}/api/medico/citas/${citaId}/estado`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado })
    });
    const data = await res.json();

    if (res.ok && data.success) {
        cargarCitasMedico(medicoId);
    } else {
        alert(data.error || 'No se pudo actualizar el estado.');
    }
}