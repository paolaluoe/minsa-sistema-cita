// Dashboard mínimo accesible de observabilidad de 4 fuentes (Práctica de Campo N.º 15 — Sección 16)
const graficosActivos = [];

const METADATA_FUENTES = {
    frontend: {
        titulo: '1. Frontend — Eventos de Accesibilidad',
        kpiId: 'kpiFrontend',
        color: '#d97706',
        descripcionVacia: 'Aún no hay eventos en frontend.jsonl. Pulsa Alto contraste, Texto grande o Escuchar página y actualiza.'
    },
    server: {
        titulo: '2. Servidor Web — Solicitudes y Estados HTTP',
        kpiId: 'kpiServer',
        color: '#475569',
        descripcionVacia: 'Aún no hay registros HTTP en server.jsonl.'
    },
    backend: {
        titulo: '3. Backend — Eventos Reales de Negocio',
        kpiId: 'kpiBackend',
        color: '#0284c7',
        descripcionVacia: 'Aún no hay eventos en backend.jsonl. Realiza un inicio de sesión o reserva para generar registros.'
    },
    database: {
        titulo: '4. SGBD (MySQL) — Consultas Lentas / Eventos Registrados',
        kpiId: 'kpiDatabase',
        color: '#059669',
        descripcionVacia: 'Sin registros importados en database.jsonl (importar salida del LOG nativo de MySQL con consolidar_logs.py).'
    }
};

function limpiarGraficos() {
    while (graficosActivos.length > 0) {
        const g = graficosActivos.pop();
        if (g && typeof g.destroy === 'function') g.destroy();
    }
}

async function cargarObservabilidad() {
    const estadoEl = document.getElementById('estadoCargaObs');
    const panel = document.getElementById('panelObservabilidad');
    if (estadoEl) estadoEl.textContent = 'Actualizando estadísticas agregadas...';

    try {
        const res = await fetch(`${API_URL}/api/analitica/resumen`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const datos = await res.json();

        limpiarGraficos();
        panel.innerHTML = '';

        let totalGlobal = 0;

        for (const fuente of ['frontend', 'server', 'backend', 'database']) {
            const meta = METADATA_FUENTES[fuente];
            const eventos = datos[fuente] || {};
            const entradas = Object.entries(eventos).sort((a, b) => b[1] - a[1]);
            const totalFuente = entradas.reduce((acc, [, v]) => acc + Number(v || 0), 0);
            totalGlobal += totalFuente;

            const kpiEl = document.getElementById(meta.kpiId);
            if (kpiEl) kpiEl.textContent = String(totalFuente);

            const col = document.createElement('div');
            col.className = 'col-12 col-lg-6';

            const card = document.createElement('article');
            card.className = 'card shadow-sm p-4 chart-card bg-white h-100 d-flex flex-column';

            const encabezado = document.createElement('div');
            encabezado.className = 'd-flex justify-content-between align-items-center mb-3 gap-2';
            encabezado.innerHTML = `
                <h2 class="h6 fw-bold text-dark mb-0">${meta.titulo}</h2>
                <span class="badge rounded-pill text-white px-3 py-2" style="background-color: ${meta.color};">
                    Total: ${totalFuente}
                </span>
            `;
            card.appendChild(encabezado);

            const canvasWrap = document.createElement('div');
            canvasWrap.style.height = '240px';
            canvasWrap.className = 'mb-3';

            const canvas = document.createElement('canvas');
            canvas.setAttribute('role', 'img');

            const textoResumen = entradas.length > 0
                ? entradas.map(([k, v]) => `${k}: ${v}`).join('; ')
                : meta.descripcionVacia;

            canvas.setAttribute('aria-label', `${meta.titulo}. Total: ${totalFuente}. ${textoResumen}`);
            canvasWrap.appendChild(canvas);
            card.appendChild(canvasWrap);

            // Alternativa textual accesible (Sección 16 / WCAG 1.1.1)
            const altP = document.createElement('p');
            altP.className = 'alt-textual mb-0 mt-auto';
            altP.innerHTML = `<strong>Resumen textual accesible:</strong> ${textoResumen}`;
            card.appendChild(altP);

            col.appendChild(card);
            panel.appendChild(col);

            const labels = entradas.length > 0 ? entradas.map(([k]) => k) : ['Sin registros'];
            const values = entradas.length > 0 ? entradas.map(([, v]) => v) : [0];

            const chart = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Registros',
                        data: values,
                        backgroundColor: meta.color,
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: { precision: 0 }
                        }
                    }
                }
            });
            graficosActivos.push(chart);
        }

        if (estadoEl) {
            estadoEl.textContent = `Datos agregados actualizados (${totalGlobal} registros totales en las 4 fuentes).`;
        }
    } catch (err) {
        console.error('Error al cargar observabilidad:', err);
        if (estadoEl) {
            estadoEl.textContent = 'No se pudo cargar /api/analitica/resumen. Verifica que el backend esté activo.';
        }
    }
}

document.addEventListener('DOMContentLoaded', cargarObservabilidad);
