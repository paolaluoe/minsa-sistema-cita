const express = require('express');
const cors = require('cors');
const path = require('path');

const { requestContextMiddleware } = require('./utils/logger');
const authRoutes = require('./routes/auth.routes');
const establecimientosRoutes = require('./routes/establecimientos.routes');
const citasRoutes = require('./routes/citas.routes');
const adminRoutes = require('./routes/admin.routes');
const medicoRoutes = require('./routes/medico.routes');
const analiticaRoutes = require('./routes/analitica.routes');

const app = express();

app.use(cors());
app.use(express.json());
app.use(requestContextMiddleware);

// Servir la carpeta frontend completa
app.use(express.static(path.join(__dirname, '../frontend')));

// Rutas de la API
app.use('/api/auth', authRoutes);
app.use('/api/analitica', analiticaRoutes);
app.use('/api', establecimientosRoutes);
app.use('/api', citasRoutes);
app.use('/api', adminRoutes);
app.use('/api/medico', medicoRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Backend MINSA corriendo en puerto ${PORT}`);
});