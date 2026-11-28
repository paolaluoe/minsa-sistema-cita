const db = require('../config/db');

async function loginUsuario(identificador, password) {
    // Permite iniciar sesión tanto por DNI (pacientes) como por correo (médicos/admin)
    const [rows] = await db.query(
        'SELECT * FROM usuarios WHERE (dni = ? OR correo = ?) AND password = ?',
        [identificador, identificador, password]
    );

    const usuario = rows[0] || null;
    if (!usuario) return null;

    if (usuario.rol === 'medico') {
        const [medicos] = await db.query(
            'SELECT id, establecimiento_id, especialidad_id, cmp, rne FROM medicos WHERE usuario_id = ? LIMIT 1',
            [usuario.id]
        );
        if (medicos.length > 0) {
            usuario.medico_id = medicos[0].id;
            usuario.establecimiento_id = medicos[0].establecimiento_id;
            usuario.especialidad_id = medicos[0].especialidad_id;
            usuario.cmp = medicos[0].cmp;
            usuario.rne = medicos[0].rne;
        }
    }

    return usuario;
}

async function registrarPaciente({ nombres, dni, correo, password }) {
    const partes = (nombres || '').trim().split(' ');
    const primerNombre = partes[0] || '';
    const apellidos = partes.slice(1).join(' ') || 'Sin Apellidos';

    await db.query(
        `INSERT INTO usuarios (dni, nombres, apellidos, correo, password, rol) VALUES (?, ?, ?, ?, ?, 'paciente')`,
        [dni, primerNombre, apellidos, correo, password]
    );
}

module.exports = {
    loginUsuario,
    registrarPaciente
};