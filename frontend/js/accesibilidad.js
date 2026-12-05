// Envía eventos de accesibilidad a GA4 (Alternativa A) y a la API propia (Alternativa B) sin PII (Ley N.° 29733)
function enviarEventoAccesibilidadGA(nombreEvento, parametros = {}) {
    if (typeof window.gtag === 'function') {
        window.gtag('event', nombreEvento, parametros);
    }

    // Alternativa B (Sección 10): envío JSON al endpoint propio POST /api/analitica/frontend
    try {
        const baseUrl = (typeof API_URL !== 'undefined' && API_URL) ? API_URL : '';
        fetch(`${baseUrl}/api/analitica/frontend`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ evento: nombreEvento }),
            keepalive: true
        }).catch(() => { });
    } catch (_) {
        // Nunca interrumpe la interacción de accesibilidad si la red falla
    }
}

function toggleAltoContraste() {
    const activo = document.body.classList.toggle('high-contrast');
    const btn = document.getElementById('btnAltoContraste');
    if (btn) {
        btn.classList.toggle('activo', activo);
        btn.blur();
    }
    enviarEventoAccesibilidadGA('clic_alto_contraste', {
        estado: activo ? 'activado' : 'desactivado'
    });
}

function alternarAltoContraste() {
    document.body.classList.toggle('high-contrast');
    const esContraste = document.body.classList.contains('high-contrast');
    const btn = document.getElementById('btnAltoContraste');
    if (btn) {
        btn.classList.toggle('activo', esContraste);
        if (!esContraste) {
            btn.blur();
        }
    }
    localStorage.setItem('accesibilidadAltoContraste', esContraste ? 'true' : 'false');
    enviarEventoAccesibilidadGA('clic_alto_contraste', {
        estado: esContraste ? 'activado' : 'desactivado'
    });
}

const nivelesTextoGrande = [1, 1.06, 1.12, 1.18, 1.24, 1.3];
let indiceNivelTexto = 0;

function toggleTextoGrande() {
    indiceNivelTexto = (indiceNivelTexto + 1) % nivelesTextoGrande.length;
    const factor = nivelesTextoGrande[indiceNivelTexto];

    document.body.classList.toggle('large-text', factor > 1);

    const elementos = document.querySelectorAll(
        'h1, h2, h3, h4, p, label, span, small, a, button, input, .form-text, .lead'
    );

    elementos.forEach(el => {
        if (factor === 1) {
            el.style.fontSize = '';
            delete el.dataset.sizeOriginal;
            return;
        }

        if (!el.dataset.sizeOriginal) {
            el.dataset.sizeOriginal = parseFloat(window.getComputedStyle(el).fontSize);
        }

        const baseSize = parseFloat(el.dataset.sizeOriginal);

        let factorAjustado = factor;
        if (el.tagName === 'H1' || el.tagName === 'H2') {
            factorAjustado = 1 + ((factor - 1) * 0.55);
        } else if (el.tagName === 'INPUT' || el.tagName === 'BUTTON') {
            factorAjustado = 1 + ((factor - 1) * 0.75);
        }

        el.style.fontSize = (baseSize * factorAjustado) + 'px';
    });

    enviarEventoAccesibilidadGA('clic_aumentar_texto', {
        nivel: indiceNivelTexto,
        escala: factor
    });
}

function aplicarNivelTextoGrande(indice) {
    indiceNivelTexto = ((indice % nivelesTextoGrande.length) + nivelesTextoGrande.length) % nivelesTextoGrande.length;
    const factor = nivelesTextoGrande[indiceNivelTexto];

    document.body.classList.toggle('large-text', factor > 1);

    const elementos = document.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, p, label, span, small, a, button, input, select, .form-label, .form-select, .form-control, .card-reserva'
    );

    elementos.forEach(el => {
        if (factor === 1) {
            el.style.fontSize = '';
            delete el.dataset.sizeOriginal;
            return;
        }

        if (!el.dataset.sizeOriginal) {
            el.dataset.sizeOriginal = parseFloat(window.getComputedStyle(el).fontSize);
        }

        const baseSize = parseFloat(el.dataset.sizeOriginal);
        if (!baseSize || Number.isNaN(baseSize)) return;

        let factorAjustado = factor;
        if (el.tagName === 'H1' || el.tagName === 'H2') {
            factorAjustado = 1 + ((factor - 1) * 0.55);
        } else if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'BUTTON') {
            factorAjustado = 1 + ((factor - 1) * 0.75);
        }

        el.style.fontSize = (baseSize * factorAjustado) + 'px';
    });

    localStorage.setItem('nivelTextoGrandeReserva', String(indiceNivelTexto));
    localStorage.setItem('accesibilidadTextoGrande', factor > 1 ? 'true' : 'false');
}

function alternarTextoGrande() {
    aplicarNivelTextoGrande(indiceNivelTexto + 1);
    enviarEventoAccesibilidadGA('clic_aumentar_texto', {
        nivel: indiceNivelTexto,
        escala: nivelesTextoGrande[indiceNivelTexto]
    });
}

let leyendo = false;

function hablarTexto(texto) {
    if (!('speechSynthesis' in window)) {
        alert('Lo siento, tu navegador no soporta la lectura de voz.');
        return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterThis = new SpeechSynthesisUtterance(texto);
    utterThis.lang = 'es-PE';
    utterThis.rate = 0.95;

    utterThis.onend = () => {
        leyendo = false;
        const btn = document.getElementById('btnAudio');
        if (btn) btn.innerHTML = '<i class="fa-solid fa-volume-high me-1"></i> Escuchar página';
    };

    leyendo = true;
    synth.speak(utterThis);
}

function escucharPagina() {
    const synth = window.speechSynthesis;
    const btn = document.getElementById('btnAudio');

    if (leyendo || synth.speaking) {
        synth.cancel();
        leyendo = false;
        if (btn) {
            btn.classList.remove('leyendo');
            btn.innerHTML = '<i class="fa-solid fa-volume-high me-1"></i> Escuchar página';
        }
        enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
            accion: 'detener',
            alcance: 'pagina'
        });
        return;
    }

    const textosALeer = [];
    document.querySelectorAll('h1, h2, h3, h4, p, label').forEach(el => {
        if (!el.closest('.btn-escuchar-seccion') && el.offsetParent !== null && el.innerText.trim() !== '') {
            textosALeer.push(el.innerText.trim());
        }
    });

    if (btn) {
        btn.classList.add('leyendo');
        btn.innerHTML = '<i class="fa-solid fa-stop me-1"></i> Detener audio';
    }
    enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
        accion: 'iniciar',
        alcance: 'pagina'
    });
    hablarTexto(textosALeer.join('. '));
}

document.addEventListener('keydown', function (event) {
    if (event.key === 'Tab') {
        event.stopPropagation();
    }
});

let botonActivoSeccion = null;

function resetearBotonesSeccion() {
    if (botonActivoSeccion) {
        botonActivoSeccion.classList.remove('leyendo');
        botonActivoSeccion.innerHTML = '<i class="fa-solid fa-volume-high me-1"></i> Escuchar sección';
        botonActivoSeccion = null;
    }
}

function leerSeccion(idSeccion, btnElement) {
    if (!('speechSynthesis' in window)) {
        alert('Tu navegador no soporta lectura por voz.');
        return;
    }

    const synth = window.speechSynthesis;
    const eraElMismoBoton = botonActivoSeccion === btnElement && (synth.speaking || synth.pending);

    synth.cancel();
    resetearBotonesSeccion();

    if (eraElMismoBoton) {
        enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
            accion: 'detener',
            alcance: 'seccion'
        });
        return;
    }

    const seccion = document.getElementById(idSeccion);
    if (!seccion) return;

    const partes = [];
    seccion.querySelectorAll('h1, h2, h3, h4, p, label, .form-text').forEach(el => {
        if (!el.closest('.btn-escuchar-seccion') && el.offsetParent !== null && el.innerText.trim() !== '') {
            partes.push(el.innerText.trim());
        }
    });

    const texto = partes.join('. ');
    if (!texto) return;

    const utterThis = new SpeechSynthesisUtterance(texto);
    utterThis.lang = 'es-PE';
    utterThis.rate = 0.95;

    botonActivoSeccion = btnElement || null;
    if (botonActivoSeccion) {
        botonActivoSeccion.classList.add('leyendo');
        botonActivoSeccion.innerHTML = '<i class="fa-solid fa-square me-1"></i> Detener lectura';
    }

    utterThis.onend = resetearBotonesSeccion;
    utterThis.onerror = resetearBotonesSeccion;

    enviarEventoAccesibilidadGA('clic_escuchar_pagina', {
        accion: 'iniciar',
        alcance: 'seccion'
    });
    synth.speak(utterThis);
}

window.addEventListener('DOMContentLoaded', () => {
    localStorage.removeItem('accesibilidadAltoContraste');
    document.body.classList.remove('high-contrast');

    const btn = document.getElementById('btnAltoContraste');
    if (btn) btn.classList.remove('activo');

    const btnAudio = document.getElementById('btnAudio');
    if (btnAudio) btnAudio.classList.remove('leyendo');

    const nivelGuardado = parseInt(localStorage.getItem('nivelTextoGrandeReserva') || '0', 10);
    if (!Number.isNaN(nivelGuardado) && nivelGuardado > 0) {
        aplicarNivelTextoGrande(nivelGuardado);
    } else if (localStorage.getItem('accesibilidadTextoGrande') === 'true') {
        aplicarNivelTextoGrande(1);
    }
});

