const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'streamflix',
  password: process.env.DB_PASSWORD || 'streamflix',
  database: process.env.DB_NAME || 'streamflix',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
  connectTimeout: 4000
});

async function checkDatabase() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return rows[0] && rows[0].ok === 1;
}

async function waitForDatabase({ attempts = 30, delayMs = 2000 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await checkDatabase();
      return true;
    } catch (error) {
      if (attempt === attempts) {
        throw error;
      }
      console.log(`[db] esperando conexion (${attempt}/${attempts}): ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return false;
}

module.exports = { pool, checkDatabase, waitForDatabase };
