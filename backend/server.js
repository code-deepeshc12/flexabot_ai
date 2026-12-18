// Load and validate environment configuration before initializing app modules
const { env } = require('./config/env');

const express = require('express');
const cors = require('cors');
const db = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const conversationRoutes = require('./routes/conversationRoutes');
const { notFoundHandler, globalErrorHandler } = require('./middleware/errorHandler');

const app = express();

// Restrict CORS to configured origins (while allowing non-browser/same-origin requests with no Origin)
const corsOptions = {
    origin(origin, callback) {
        if (!origin) {
            return callback(null, true);
        }

        if (env.cors.origins.includes(origin)) {
            return callback(null, true);
        }

        // Allow local file:// testing only in non-production development mode
        if (!env.isProduction && origin === 'null') {
            return callback(null, true);
        }

        const corsError = new Error(`Origin ${origin} is not permitted by CORS.`);
        corsError.code = 'CORS_ORIGIN_DENIED';
        return callback(corsError);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
};

// Core middleware
app.disable('x-powered-by');
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Welcome API route
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Welcome to FlexaBot API!'
    });
});

// Health check API route (verifies live MySQL connectivity)
app.get('/api/health', async (req, res) => {
    const dbStatus = await db.verifyConnection();

    if (!dbStatus.connected) {
        return res.status(503).json({
            success: false,
            message: 'FlexaBot backend is running, but the database is unavailable.',
            status: 'Degraded',
            database: 'Disconnected'
        });
    }

    return res.status(200).json({
        success: true,
        message: 'FlexaBot backend is running successfully.',
        status: 'Online',
        database: 'Connected'
    });
});

// Authentication, user & conversation routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);

// 404 & global error handlers (must remain registered after all routes)
app.use(notFoundHandler);
app.use(globalErrorHandler);

let serverInstance = null;
let isShuttingDown = false;

/**
 * Gracefully stop the HTTP server and drain the MySQL connection pool.
 * @param {string} signal
 * @param {number} [exitCode=0]
 */
async function shutdown(signal, exitCode = 0) {
    if (isShuttingDown) {
        return;
    }
    isShuttingDown = true;
    console.log(`\nReceived ${signal}. Gracefully shutting down FlexaBot server...`);

    const forceTimer = setTimeout(() => {
        console.error('Forced shutdown after timeout waiting for open connections.');
        process.exit(1);
    }, 10000);
    forceTimer.unref();

    try {
        if (serverInstance && serverInstance.listening) {
            await new Promise((resolve, reject) => {
                serverInstance.close(err => (err ? reject(err) : resolve()));
            });
            console.log('HTTP server closed.');
        }

        await db.closePool();
        console.log('MySQL connection pool closed.');
        clearTimeout(forceTimer);
        if (require.main === module) {
            process.exit(exitCode);
        }
    } catch (error) {
        console.error('Error during graceful shutdown:', error.message);
        clearTimeout(forceTimer);
        if (require.main === module) {
            process.exit(1);
        }
    }
}

/**
 * Validate database connectivity and start the Express HTTP server.
 * @param {number} [port=env.port]
 */
async function startServer(port = env.port) {
    const dbStatus = await db.verifyConnection();

    if (dbStatus.connected) {
        console.log('MySQL database connected successfully.');
    } else {
        console.error(`MySQL database connection failed (${dbStatus.code}): ${dbStatus.error}`);
        if (env.db.requireOnBoot) {
            await db.closePool();
            throw new Error(`Startup aborted: database is required (${dbStatus.error}).`);
        }
    }

    try {
        serverInstance = await new Promise((resolve, reject) => {
            const srv = app.listen(port, err => {
                if (err) {
                    return reject(err);
                }
                const address = srv.address();
                const boundPort = address && typeof address === 'object' ? address.port : port;
                console.log(`FlexaBot server running in ${env.nodeEnv} mode at http://localhost:${boundPort}`);
                return resolve(srv);
            });
            srv.on('error', reject);
        });
    } catch (error) {
        await db.closePool().catch(() => {});
        if (error && error.code === 'EADDRINUSE') {
            throw new Error(
                `Port ${port} is already in use. Stop the other process using port ${port} or set a different PORT in backend/.env.`
            );
        }
        throw error;
    }

    return serverInstance;
}

if (require.main === module) {
    process.on('SIGINT', () => shutdown('SIGINT', 0));
    process.on('SIGTERM', () => shutdown('SIGTERM', 0));
    process.on('unhandledRejection', reason => {
        console.error('Unhandled Promise Rejection:', reason);
        shutdown('unhandledRejection', 1);
    });
    process.on('uncaughtException', error => {
        console.error('Uncaught Exception:', error);
        shutdown('uncaughtException', 1);
    });

    startServer().catch(error => {
        console.error('Failed to start FlexaBot server:', error.message);
        process.exit(1);
    });
}

module.exports = {
    app,
    startServer,
    shutdown
};
