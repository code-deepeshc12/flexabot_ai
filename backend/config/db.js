const mysql = require('mysql2');
const { env } = require('./env');

// Create MySQL connection pool using validated environment configuration
const pool = mysql.createPool({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    waitForConnections: true,
    connectionLimit: env.db.connectionLimit,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
});

// Promise-based pool interface (preserves db.execute / db.query / db.getConnection compatibility)
const db = pool.promise();

let isPoolClosed = false;

/**
 * Verify MySQL connectivity using a live connection and lightweight query.
 * @returns {Promise<{ connected: boolean, error?: string, code?: string }>}
 */
async function verifyConnection() {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.query('SELECT 1 AS ok');
        return { connected: true };
    } catch (error) {
        return {
            connected: false,
            error: error.message,
            code: error.code || 'DB_CONNECTION_ERROR'
        };
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

/**
 * Execute an async callback inside a MySQL transaction.
 * Automatically commits on success or rolls back on failure.
 * @template T
 * @param {(connection: import('mysql2/promise').PoolConnection) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withTransaction(work) {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const result = await work(connection);
        await connection.commit();
        return result;
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            console.error('Transaction rollback failed:', rollbackError.message);
        }
        throw error;
    } finally {
        connection.release();
    }
}

/**
 * Gracefully close all pooled MySQL connections (idempotent).
 * @returns {Promise<void>}
 */
async function closePool() {
    if (isPoolClosed) {
        return;
    }
    isPoolClosed = true;
    await db.end();
}

db.verifyConnection = verifyConnection;
db.withTransaction = withTransaction;
db.closePool = closePool;

module.exports = db;
