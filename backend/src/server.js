require('dotenv').config();
const mysql = require('mysql2/promise');
const { createApp } = require('./app');

/**
 * Initializes the MySQL pool and starts the SHAMS HTTP server.
 */
async function startServer() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'shams_db',
    waitForConnections: true,
    connectionLimit: 10,
    allowPublicKeyRetrieval: true, // important option, only for local development
  });

  const app = createApp(pool);
  const port = Number(process.env.PORT || 4000);

  app.listen(port, () => {
    console.log(`SHAMS API running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SHAMS server:', err);
  process.exit(1);
});
