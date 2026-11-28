let chartPreferenciasHorarias = null;

const ETIQUETAS_TURNO = {
    manana: 'Mañana',
    tarde: 'Tarde',
    noche: 'Noche'
};

document.addEventListener('DOMContentLoaded', () => {
    cargarEstadisticasPreferenciasHorarias();
});

function normalizarEstadisticasTurnos(payload) {
    const base = {
        manana: { confirmadas: 0, sinCupo: 0, total: 0 },
        tarde: { confirmadas: 0, sinCupo: 0, total: 0 },
        noche: { confirmadas: 0, sinCupo: 0, total: 0 }
    };

    const filas = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.turnos)
                ? payload.turnos
                : [];

    if (filas.length > 0) {
        filas.forEach((fila) => {
            const clave = String(fila.turno_solicitado || fila.turno || '').toLowerCase().trim();
            if (!base[clave]) return;

            const confirmadas = Number(fila.citas_confirmadas ?? fila.confirmadas ?? 0) || 0;
            const sinCupo = Number(fila.busquedas_sin_cupo ?? fila.sin_cupo ?? 0) || 0;
            const totalFila = Number(fila.total ?? (confirmadas + sinCupo)) || (confirmadas + sinCupo);

            base[clave].confirmadas += confirmadas;
            base[clave].sinCupo += sinCupo;
            base[clave].total += totalFila;
        });
        return base;
    }

    // Respaldo por si el endpoint devuelve un objeto por clave (ej: { manana: {...}, tarde: {...}, noche: {...} })
    if (payload && typeof payload === 'object') {
        ['manana', 'tarde', 'noche'].forEach((clave) => {
            const item = payload[clave];
            if (!item) return;
            base[clave].confirmadas = Number(item.citas_confirmadas ?? item.confirmadas ?? 0) || 0;
            base[clave].sinCupo = Number(item.busquedas_sin_cupo ?? item.sin_cupo ?? 0) || 0;
            base[clave].total = Number(item.total ?? (base[clave].confirmadas + base[clave].sinCupo)) || 0;
        });
    }

    return base;
}

function renderizarTarjetasTurnos(stats) {
    let turnoGanador = null;
    let maxTotal = -1;

    ['manana', 'tarde', 'noche'].forEach((turno) => {
        const { confirmadas, sinCupo, total } = stats[turno];

        const elTotal = document.getElementById(`total-${turno}`);
        const elSub = document.getElementById(`sub-${turno}`);

        if (elTotal) elTotal.textContent = total;
        if (elSub) elSub.textContent = `Confirmadas: ${confirmadas} · Sin cupo: ${sinCupo}`;

        if (total > maxTotal) {
            maxTotal = total;
            turnoGanador = turno;
        }
    });

    const badgeTop = document.getElementById('badgeTurnoTop');
    if (badgeTop) {
        if (turnoGanador && maxTotal > 0) {
            badgeTop.textContent = `Turno más demandado: ${ETIQUETAS_TURNO[turnoGanador]} (${maxTotal})`;
        } else {
            badgeTop.textContent = 'Sin registros aún';
        }
    }
}

function renderizarGraficoTurnos(stats) {
    const canvas = document.getElementById('graficoPreferenciasHorarias');
    if (!canvas || typeof Chart === 'undefined') return;

    const labels = ['Mañana', 'Tarde', 'Noche'];
    const datosConfirmadas = [stats.manana.confirmadas, stats.tarde.confirmadas, stats.noche.confirmadas];
    const datosSinCupo = [stats.manana.sinCupo, stats.tarde.sinCupo, stats.noche.sinCupo];

    if (chartPreferenciasHorarias) {
        chartPreferenciasHorarias.destroy();
    }

    chartPreferenciasHorarias = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'Citas confirmadas',
                    data: datosConfirmadas,
                    backgroundColor: '#0A3C67',
                    borderRadius: 6
                },
                {
                    label: 'Búsquedas sin cupo',
                    data: datosSinCupo,
                    backgroundColor: '#F59E0B',
                    borderRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top'
                }
            },
            scales: {
                x: {
                    grid: { display: false }
                },
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 }
                }
            }
        }
    });
}

async function cargarEstadisticasPreferenciasHorarias() {
    try {
        const res = await fetch(`${API_URL}/api/dashboard/preferencias-horarias`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        const stats = normalizarEstadisticasTurnos(data);

        renderizarTarjetasTurnos(stats);
        renderizarGraficoTurnos(stats);
    } catch (error) {
        console.error('Error al cargar preferencias horarias:', error);
        const badgeTop = document.getElementById('badgeTurnoTop');
        if (badgeTop) badgeTop.textContent = 'Error al cargar datos';
    }
}