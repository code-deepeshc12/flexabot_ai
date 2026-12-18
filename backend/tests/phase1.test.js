const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const { loadAndValidateEnv, isMissingOrPlaceholder, ENV_FILE_PATH } = require('../config/env');
const db = require('../config/db');
const { AppError, notFoundHandler, globalErrorHandler } = require('../middleware/errorHandler');
const { app, startServer, shutdown } = require('../server');

/**
 * Helper to make an HTTP request to a local test server.
 */
function request(baseUrl, method, urlPath, { headers = {}, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlPath, baseUrl);
        const req = http.request(
            url,
            { method, headers },
            res => {
                let raw = '';
                res.setEncoding('utf8');
                res.on('data', chunk => {
                    raw += chunk;
                });
                res.on('end', () => {
                    let json = null;
                    try {
                        json = JSON.parse(raw);
                    } catch {
                        // non-JSON response
                    }
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        text: raw,
                        json
                    });
                });
            }
        );

        req.on('error', reject);
        if (body !== null) {
            req.write(body);
        }
        req.end();
    });
}

describe('Phase 1: Environment Configuration & Validation', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
        for (const key of Object.keys(process.env)) {
            if (!(key in originalEnv)) {
                delete process.env[key];
            }
        }
        Object.assign(process.env, originalEnv);
    });

    it('resolves dotenv path directly to backend/.env regardless of CWD', () => {
        assert.equal(ENV_FILE_PATH, path.resolve(__dirname, '..', '.env'));
        assert.equal(fs.existsSync(ENV_FILE_PATH), true);
    });

    it('identifies missing or placeholder secrets accurately', () => {
        assert.equal(isMissingOrPlaceholder(undefined), true);
        assert.equal(isMissingOrPlaceholder(''), true);
        assert.equal(isMissingOrPlaceholder('your_openai_api_key'), true);
        assert.equal(isMissingOrPlaceholder('your_long_random_secret'), true);
        assert.equal(isMissingOrPlaceholder('a_real_secret_value_with_32_plus_chars'), false);
    });

    it('loads development env with warnings for placeholder secrets without crashing', () => {
        const warnings = [];
        process.env.NODE_ENV = 'development';
        process.env.PORT = '5050';
        process.env.DB_HOST = 'localhost';
        process.env.DB_USER = 'root';
        process.env.DB_PASSWORD = '';
        process.env.DB_NAME = 'flexabot_db';
        process.env.JWT_SECRET = 'your_long_random_secret';
        process.env.OPENAI_API_KEY = 'your_openai_api_key';

        const cfg = loadAndValidateEnv({
            envPath: path.join(__dirname, 'nonexistent.env'),
            logger: { warn: msg => warnings.push(msg) }
        });

        assert.equal(cfg.port, 5050);
        assert.equal(cfg.db.database, 'flexabot_db');
        assert.equal(cfg.auth.isConfigured, false);
        assert.equal(cfg.openai.isConfigured, false);
        assert.equal(warnings.length, 2);
    });

    it('rejects placeholder secrets and empty DB_PASSWORD in production mode', () => {
        process.env.NODE_ENV = 'production';
        process.env.DB_HOST = 'localhost';
        process.env.DB_USER = 'prod_user';
        process.env.DB_PASSWORD = '';
        process.env.DB_NAME = 'flexabot_db';
        process.env.JWT_SECRET = 'your_long_random_secret';
        process.env.OPENAI_API_KEY = 'your_openai_api_key';

        assert.throws(
            () => loadAndValidateEnv({ envPath: path.join(__dirname, 'nonexistent.env') }),
            /Environment validation failed/
        );
    });

    it('accepts valid complete production configuration', () => {
        process.env.NODE_ENV = 'production';
        process.env.PORT = '8080';
        process.env.DB_HOST = 'db.internal';
        process.env.DB_PORT = '3306';
        process.env.DB_USER = 'flexabot_app';
        process.env.DB_PASSWORD = 'strong-db-password';
        process.env.DB_NAME = 'flexabot_prod';
        process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
        process.env.OPENAI_API_KEY = 'sk-test-valid-key-format';

        const cfg = loadAndValidateEnv({
            envPath: path.join(__dirname, 'nonexistent.env'),
            logger: { warn: () => { throw new Error('Should not warn in valid prod'); } }
        });

        assert.equal(cfg.isProduction, true);
        assert.equal(cfg.port, 8080);
        assert.equal(cfg.auth.isConfigured, true);
        assert.equal(cfg.openai.isConfigured, true);
    });

    it('rejects invalid PORT and invalid NODE_ENV', () => {
        process.env.NODE_ENV = 'staging';
        assert.throws(
            () => loadAndValidateEnv({ envPath: path.join(__dirname, 'nonexistent.env') }),
            /Invalid NODE_ENV/
        );

        process.env.NODE_ENV = 'development';
        process.env.PORT = '99999';
        assert.throws(
            () => loadAndValidateEnv({ envPath: path.join(__dirname, 'nonexistent.env') }),
            /Invalid environment variable PORT/
        );
    });
});

describe('Phase 1: Repo Hygiene, Package Config, and MySQL Schema', () => {
    const repoRoot = path.resolve(__dirname, '..', '..');
    const backendRoot = path.resolve(__dirname, '..');

    it('has proper .gitignore protecting .env files and node_modules', () => {
        const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
        assert.match(gitignore, /^backend\/\.env$/m);
        assert.match(gitignore, /^\.env$/m);
        assert.match(gitignore, /^!backend\/\.env\.example$/m);
        assert.match(gitignore, /^backend\/node_modules\/$/m);
    });

    it('has backend/.env.example without real credentials', () => {
        const example = fs.readFileSync(path.join(backendRoot, '.env.example'), 'utf8');
        assert.match(example, /DB_HOST=/);
        assert.match(example, /JWT_SECRET=/);
        assert.match(example, /OPENAI_API_KEY=/);
        assert.doesNotMatch(example, /sk-[A-Za-z0-9]{20,}/);
    });

    it('configures package.json main entry point and start/dev/db:init/test scripts', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(backendRoot, 'package.json'), 'utf8'));
        assert.equal(pkg.main, 'server.js');
        assert.equal(pkg.scripts.start, 'node server.js');
        assert.equal(pkg.scripts.dev, 'nodemon server.js');
        assert.equal(pkg.scripts['db:init'], 'node database/initDb.js');
    });

    it('defines complete MySQL schema with PKs, FKs, unique constraints, and indexes', () => {
        const schema = fs.readFileSync(path.join(backendRoot, 'database', 'schema.sql'), 'utf8');
        for (const table of ['users', 'user_settings', 'conversations', 'messages']) {
            assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
        }
        assert.match(schema, /CONSTRAINT uq_users_email UNIQUE \(email\)/);
        assert.match(schema, /CONSTRAINT uq_user_settings_user_id UNIQUE \(user_id\)/);
        assert.match(schema, /CONSTRAINT fk_user_settings_user[\s\S]*ON DELETE CASCADE/);
        assert.match(schema, /CONSTRAINT fk_conversations_user[\s\S]*ON DELETE CASCADE/);
        assert.match(schema, /CONSTRAINT fk_messages_conversation[\s\S]*ON DELETE CASCADE/);
        assert.match(schema, /CONSTRAINT fk_messages_user[\s\S]*ON DELETE CASCADE/);
        assert.match(schema, /INDEX idx_conversations_user_updated/);
        assert.match(schema, /INDEX idx_messages_conversation_created/);
    });
});

describe('Phase 1: Database Helpers & Transaction Atomicity', () => {
    it('commits and releases connection on successful transaction', async () => {
        const calls = [];
        const originalGetConnection = db.getConnection.bind(db);
        db.getConnection = async () => ({
            beginTransaction: async () => calls.push('begin'),
            commit: async () => calls.push('commit'),
            rollback: async () => calls.push('rollback'),
            release: () => calls.push('release')
        });

        try {
            const out = await db.withTransaction(async conn => {
                assert.equal(typeof conn.commit, 'function');
                calls.push('work');
                return 42;
            });
            assert.equal(out, 42);
            assert.deepEqual(calls, ['begin', 'work', 'commit', 'release']);
        } finally {
            db.getConnection = originalGetConnection;
        }
    });

    it('rolls back and releases connection when transaction work throws', async () => {
        const calls = [];
        const originalGetConnection = db.getConnection.bind(db);
        db.getConnection = async () => ({
            beginTransaction: async () => calls.push('begin'),
            commit: async () => calls.push('commit'),
            rollback: async () => calls.push('rollback'),
            release: () => calls.push('release')
        });

        try {
            await assert.rejects(
                () => db.withTransaction(async () => {
                    calls.push('work');
                    throw new Error('simulated failure');
                }),
                /simulated failure/
            );
            assert.deepEqual(calls, ['begin', 'work', 'rollback', 'release']);
        } finally {
            db.getConnection = originalGetConnection;
        }
    });
});

describe('Phase 1: Express App, 404, Global Error Handler & Health Endpoint', () => {
    it('serves welcome route, 404 JSON, malformed JSON 400, CORS 403, and DB-aware /api/health', async () => {
        const originalVerify = db.verifyConnection;
        const srv = await new Promise(resolve => {
            const instance = app.listen(0, () => resolve(instance));
        });

        const { port } = srv.address();
        const baseUrl = `http://127.0.0.1:${port}`;

        try {
            // 1. Welcome route & x-powered-by disabled
            const rootRes = await request(baseUrl, 'GET', '/');
            assert.equal(rootRes.status, 200);
            assert.equal(rootRes.json.success, true);
            assert.equal(rootRes.headers['x-powered-by'], undefined);

            // 2. Health route when DB connected (mocked)
            db.verifyConnection = async () => ({ connected: true });
            const healthyRes = await request(baseUrl, 'GET', '/api/health');
            assert.equal(healthyRes.status, 200);
            assert.equal(healthyRes.json.status, 'Online');
            assert.equal(healthyRes.json.database, 'Connected');

            // 3. Health route when DB disconnected (mocked)
            db.verifyConnection = async () => ({ connected: false, code: 'ECONNREFUSED', error: 'refused' });
            const degradedRes = await request(baseUrl, 'GET', '/api/health');
            assert.equal(degradedRes.status, 503);
            assert.equal(degradedRes.json.success, false);
            assert.equal(degradedRes.json.status, 'Degraded');
            assert.equal(degradedRes.json.database, 'Disconnected');

            // 4. 404 JSON handler
            const notFoundRes = await request(baseUrl, 'GET', '/api/unknown-endpoint');
            assert.equal(notFoundRes.status, 404);
            assert.equal(notFoundRes.json.success, false);
            assert.equal(notFoundRes.json.error.code, 'NOT_FOUND');

            // 5. Malformed JSON -> 400 JSON from globalErrorHandler
            const badJsonRes = await request(baseUrl, 'POST', '/api/auth/register', {
                headers: { 'Content-Type': 'application/json' },
                body: '{"broken": '
            });
            assert.equal(badJsonRes.status, 400);
            assert.equal(badJsonRes.json.success, false);
            assert.equal(badJsonRes.json.error.code, 'INVALID_JSON');

            // 6. Disallowed CORS origin -> 403 JSON
            const corsRes = await request(baseUrl, 'GET', '/', {
                headers: { Origin: 'https://malicious.example.com' }
            });
            assert.equal(corsRes.status, 403);
            assert.equal(corsRes.json.success, false);
            assert.equal(corsRes.json.error.code, 'CORS_FORBIDDEN');
        } finally {
            db.verifyConnection = originalVerify;
            await new Promise(resolve => srv.close(resolve));
        }
    });

    it('formats AppError and unknown 500 errors cleanly via middleware unit test', () => {
        const calls = [];
        const mockRes = {
            headersSent: false,
            statusCode: 200,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                calls.push({ status: this.statusCode, payload });
                return this;
            }
        };

        notFoundHandler({ method: 'POST', originalUrl: '/api/missing' }, mockRes);
        assert.equal(calls[0].status, 404);
        assert.equal(calls[0].payload.error.code, 'NOT_FOUND');

        globalErrorHandler(
            new AppError('Invalid input state', 422, 'UNPROCESSABLE'),
            { method: 'POST', originalUrl: '/api/test' },
            mockRes,
            () => {}
        );
        assert.equal(calls[1].status, 422);
        assert.equal(calls[1].payload.error.code, 'UNPROCESSABLE');
        assert.equal(calls[1].payload.error.message, 'Invalid input state');
    });
});

describe('Phase 1: Subprocess Boot from Repo Root & Graceful Shutdown', () => {
    it('starts from repo root CWD, loads backend/.env, and shuts down cleanly on SIGTERM', async () => {
        const repoRoot = path.resolve(__dirname, '..', '..');
        const testPort = '5099';
        const child = spawn(process.execPath, ['backend/server.js'], {
            cwd: repoRoot,
            env: {
                ...process.env,
                PORT: testPort,
                NODE_ENV: 'development',
                DB_REQUIRE_ON_BOOT: 'false'
            },
            stdio: ['ignore', 'pipe', 'pipe']
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', d => { stdout += d.toString(); });
        child.stderr.on('data', d => { stderr += d.toString(); });

        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error(`Server boot timed out.\nSTDOUT: ${stdout}\nSTDERR: ${stderr}`)), 8000);
            child.stdout.on('data', () => {
                if (stdout.includes(`http://localhost:${testPort}`)) {
                    clearTimeout(timeout);
                    resolve();
                }
            });
            child.on('exit', code => {
                clearTimeout(timeout);
                reject(new Error(`Server exited early with code ${code}.\nSTDOUT: ${stdout}\nSTDERR: ${stderr}`));
            });
        });

        // Verify HTTP works on the booted subprocess
        const res = await request(`http://127.0.0.1:${testPort}`, 'GET', '/');
        assert.equal(res.status, 200);
        assert.equal(res.json.success, true);

        // Terminate child cleanly (Note: on Windows SIGTERM terminates; check exit cleanly)
        const exitPromise = new Promise(resolve => child.on('exit', (code, signal) => resolve({ code, signal })));
        child.kill('SIGTERM');
        await exitPromise;
    });

    it('gracefully closes HTTP server and DB pool via shutdown()', async () => {
        const originalVerify = db.verifyConnection;
        const originalClosePool = db.closePool;
        const originalPort = require('../config/env').env;

        let closedPool = false;
        db.verifyConnection = async () => ({ connected: true });
        db.closePool = async () => { closedPool = true; };

        // Start server on an ephemeral port (0) to avoid colliding with any local dev instance
        assert.equal(typeof originalPort.port, 'number');
        const srv = await startServer(0);
        assert.equal(srv.listening, true);

        await shutdown('TEST_SIGNAL', 0);
        assert.equal(srv.listening, false);
        assert.equal(closedPool, true);

        db.verifyConnection = originalVerify;
        db.closePool = originalClosePool;
    });

    it('aborts startup with exit code 1 when DB_REQUIRE_ON_BOOT=true and DB is unreachable', async () => {
        const repoRoot = path.resolve(__dirname, '..', '..');
        const child = spawn(process.execPath, ['backend/server.js'], {
            cwd: repoRoot,
            env: {
                ...process.env,
                PORT: '5098',
                DB_PORT: '39999',
                NODE_ENV: 'development',
                DB_REQUIRE_ON_BOOT: 'true'
            },
            stdio: ['ignore', 'pipe', 'pipe']
        });

        let stderr = '';
        child.stderr.on('data', d => { stderr += d.toString(); });

        const code = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Expected fast failure on unreachable DB')), 8000);
            child.on('exit', exitCode => {
                clearTimeout(timeout);
                resolve(exitCode);
            });
        });

        assert.equal(code, 1);
        assert.match(stderr, /Failed to start FlexaBot server/);
    });
});
