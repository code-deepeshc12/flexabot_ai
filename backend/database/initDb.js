const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { env } = require('../config/env');

const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');

/**
 * Apply schema.sql against the configured MySQL server.
 * Note: Uses a dedicated connection without pre-selecting `database` so
 * `CREATE DATABASE IF NOT EXISTS` works on a fresh MySQL instance.
 */
async function initializeDatabase() {
    if (!/^[A-Za-z0-9_]+$/.test(env.db.database)) {
        throw new Error(`Unsafe DB_NAME "${env.db.database}". Only alphanumeric characters and underscores are allowed.`);
    }

    const rawSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    // Substitute target database name if DB_NAME differs from default flexabot_db
    const sql = rawSql.replace(/\bflexabot_db\b/g, env.db.database);

    const connection = await mysql.createConnection({
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        multipleStatements: true
    });

    try {
        await connection.query(sql);
        console.log(`Database schema initialized successfully for "${env.db.database}".`);
    } finally {
        await connection.end();
    }
}

if (require.main === module) {
    initializeDatabase()
        .then(() => process.exit(0))
        .catch(error => {
            console.error('Database initialization failed:', error.message);
            process.exit(1);
        });
}

module.exports = {
    initializeDatabase,
    SCHEMA_PATH
};
