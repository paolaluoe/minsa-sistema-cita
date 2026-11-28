const authService = require('../services/auth.service');

async function login(req, res) {
    const { dni, correo, password } = req.body;
    const identificador = (correo || dni || '').trim();
    try {
        const usuario = await authService.loginUsuario(identificador, password);
        if (usuario) {
            return res.json({ success: true, usuario });
        }
        return res.status(401).json({ success: false, mensaje: 'Credenciales incorrectas' });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
}

async function registro(req, res) {
    try {
        await authService.registrarPaciente(req.body);
        return res.status(201).json({ success: true, mensaje: 'Usuario registrado con éxito' });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            mensaje: 'El DNI o correo ya se encuentran registrados.'
        });
    }
}


module.exports = {
    login,
    registro
};