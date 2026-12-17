
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db.js';
import authRoutes from './routes/auth.js';
import coursesRoutes from './routes/courses.js';
import sessionsRoutes from './routes/sessions.js';
import assignmentsRoutes from './routes/assignments.js';
import certificatesRoutes from './routes/certificates.js';
import promosRoutes from './routes/promos.js';
import payoutsRoutes from './routes/payouts.js';
import analyticsRoutes from './routes/analytics.js';
import analyticsV2Routes from './routes/analytics-v2/index.js';
import instructorRoutes from './routes/instructor/index.js';
import adminRoutes from './routes/admin/index.js';
import studentRoutes from './routes/student/index.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'SkillCraft API', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/courses', coursesRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/assignments', assignmentsRoutes);
app.use('/api/certificates', certificatesRoutes);
app.use('/api/promos', promosRoutes);
app.use('/api/payouts', payoutsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/analytics/v2', analyticsV2Routes);
app.use('/api/instructor', instructorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);

app.listen(PORT, () => {
  console.log(`SkillCraft API listening on http://localhost:${PORT}`);
});
