const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = require('../config/db');
const { env } = require('../config/env');
const { app } = require('../server');
const { requireOwnership } = require('../middleware/authMiddleware');

/**
 * Helper to make HTTP requests to the test server.
 */
function request(baseUrl, method, urlPath, { headers = {}, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlPath, baseUrl);
        const finalHeaders = { ...headers };
        let payload = body;

        if (payload !== null && typeof payload === 'object') {
            finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json';
            payload = JSON.stringify(payload);
        }

        const req = http.request(url, { method, headers: finalHeaders }, res => {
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
                    // non-JSON
                }
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });

        req.on('error', reject);
        if (payload !== null) {
            req.write(payload);
        }
        req.end();
    });
}

describe('Phase 2: Authentication, Authorization & Ownership Tests', () => {
    let server;
    let baseUrl;
    let originalExecute;
    let originalWithTransaction;
    let usersTable;
    let settingsTable;
    let nextUserId;

    beforeEach(async () => {
        originalExecute = db.execute;
        originalWithTransaction = db.withTransaction;

        usersTable = [];
        settingsTable = [];
        nextUserId = 1;

        // In-memory MySQL query router for isolated, deterministic tests
        const mockExecutor = {
            async execute(sql, params = []) {
                const normalized = sql.replace(/\s+/g, ' ').trim();

                if (normalized.startsWith('SELECT id FROM users WHERE email = ?')) {
                    const found = usersTable.filter(u => u.email === params[0]).map(u => ({ id: u.id }));
                    return [found];
                }

                if (normalized.startsWith('INSERT INTO users')) {
                    const [username, email, password] = params;
                    if (usersTable.some(u => u.email === email)) {
                        const dupErr = new Error('Duplicate entry');
                        dupErr.code = 'ER_DUP_ENTRY';
                        throw dupErr;
                    }
                    const id = nextUserId++;
                    usersTable.push({
                        id,
                        username,
                        email,
                        password,
                        role: 'user',
                        is_active: 1,
                        last_login_at: null,
                        created_at: new Date().toISOString()
                    });
                    return [{ insertId: id }];
                }

                if (normalized.startsWith('INSERT INTO user_settings')) {
                    settingsTable.push({
                        id: settingsTable.length + 1,
                        user_id: params[0],
                        theme: 'system',
                        accent_color: 'indigo',
                        language: 'en'
                    });
                    return [{ insertId: settingsTable.length }];
                }

                if (normalized.startsWith('SELECT id, username, email, password, role, is_active FROM users WHERE email = ?')) {
                    const found = usersTable.filter(u => u.email === params[0]);
                    return [found];
                }

                if (normalized.startsWith('UPDATE users SET last_login_at')) {
                    const user = usersTable.find(u => u.id === params[0]);
                    if (user) user.last_login_at = new Date().toISOString();
                    return [{ affectedRows: user ? 1 : 0 }];
                }

                if (normalized.startsWith('SELECT id, username, email, role, is_active FROM users WHERE id = ?')) {
                    const found = usersTable.filter(u => u.id === params[0]);
                    return [found];
                }

                if (normalized.startsWith('SELECT id, username, email, role, is_active, last_login_at, created_at FROM users WHERE id = ?')) {
                    const found = usersTable.filter(u => u.id === params[0]);
                    return [found];
                }

                if (normalized.startsWith('SELECT * FROM user_settings WHERE user_id = ?')) {
                    const found = settingsTable.filter(s => s.user_id === params[0]);
                    return [found];
                }

                throw new Error(`Unexpected SQL in test mock: ${normalized}`);
            }
        };

        db.execute = mockExecutor.execute.bind(mockExecutor);
        db.withTransaction = async work => {
            const snapshotUsers = structuredClone(usersTable);
            const snapshotSettings = structuredClone(settingsTable);
            try {
                return await work(mockExecutor);
            } catch (err) {
                usersTable = snapshotUsers;
                settingsTable = snapshotSettings;
                throw err;
            }
        };

        server = await new Promise(resolve => {
            const srv = app.listen(0, () => resolve(srv));
        });
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    afterEach(async () => {
        db.execute = originalExecute;
        db.withTransaction = originalWithTransaction;
        if (server && server.listening) {
            await new Promise(resolve => server.close(resolve));
        }
    });

    it('registers a user using frontend `name` field, hashes password with bcrypt, and creates settings atomically', async () => {
        const res = await request(baseUrl, 'POST', '/api/auth/register', {
            body: {
                name: '  Aarav Sharma  ',
                email: 'AARAV@Example.com',
                password: 'StrongPassword123'
            }
        });

        assert.equal(res.status, 201);
        assert.equal(res.json.success, true);
        assert.ok(res.json.token);
        assert.equal(res.json.user.username, 'Aarav Sharma');
        assert.equal(res.json.user.name, 'Aarav Sharma');
        assert.equal(res.json.user.email, 'aarav@example.com');
        assert.equal(res.json.user.password, undefined);

        assert.equal(usersTable.length, 1);
        assert.equal(settingsTable.length, 1);
        assert.notEqual(usersTable[0].password, 'StrongPassword123');
        assert.equal(await bcrypt.compare('StrongPassword123', usersTable[0].password), true);
    });

    it('registers a user using API `username` field and rejects duplicate emails with 409', async () => {
        const first = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { username: 'Maya', email: 'maya@example.com', password: 'Password123!' }
        });
        assert.equal(first.status, 201);

        const dup = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Maya Two', email: 'MAYA@example.com', password: 'Password123!' }
        });
        assert.equal(dup.status, 409);
        assert.equal(dup.json.success, false);
        assert.equal(usersTable.length, 1);
    });

    it('rejects non-string JSON types, weak passwords, >72-byte passwords, and invalid emails', async () => {
        const nonString = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 12345, email: { bad: true }, password: ['12345678'] }
        });
        assert.equal(nonString.status, 400);

        const shortPass = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Valid Name', email: 'valid@example.com', password: 'short' }
        });
        assert.equal(shortPass.status, 400);

        const longPass = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Valid Name', email: 'valid@example.com', password: 'a'.repeat(73) }
        });
        assert.equal(longPass.status, 400);

        const badEmail = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Valid Name', email: 'not-an-email', password: 'ValidPassword123' }
        });
        assert.equal(badEmail.status, 400);
    });

    it('rolls back user insert if user_settings insert fails inside transaction', async () => {
        const baseExecute = db.execute;
        db.execute = async (sql, params) => {
            if (sql.includes('INSERT INTO user_settings')) {
                throw new Error('Simulated settings insert failure');
            }
            return baseExecute(sql, params);
        };
        const baseTx = db.withTransaction;
        db.withTransaction = async work => {
            const snapshotUsers = structuredClone(usersTable);
            const snapshotSettings = structuredClone(settingsTable);
            try {
                return await work({ execute: db.execute });
            } catch (err) {
                usersTable = snapshotUsers;
                settingsTable = snapshotSettings;
                throw err;
            }
        };

        const res = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Tx Test', email: 'tx@example.com', password: 'Password1234' }
        });

        assert.equal(res.status, 500);
        assert.equal(usersTable.length, 0);
        assert.equal(settingsTable.length, 0);
        db.withTransaction = baseTx;
    });

    it('logs in with valid credentials, supports /api/auth/me, and revokes token on logout', async () => {
        await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Sita Rai', email: 'sita@example.com', password: 'MySecretPassword9' }
        });

        const loginRes = await request(baseUrl, 'POST', '/api/auth/login', {
            body: { email: 'SITA@example.com', password: 'MySecretPassword9', rememberMe: true }
        });
        assert.equal(loginRes.status, 200);
        assert.equal(loginRes.json.success, true);
        assert.ok(loginRes.json.token);
        assert.equal(loginRes.json.user.email, 'sita@example.com');
        assert.equal(loginRes.json.user.password, undefined);

        const meRes = await request(baseUrl, 'GET', '/api/auth/me', {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        });
        assert.equal(meRes.status, 200);
        assert.equal(meRes.json.user.email, 'sita@example.com');

        const logoutRes = await request(baseUrl, 'POST', '/api/auth/logout', {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        });
        assert.equal(logoutRes.status, 200);
        assert.equal(logoutRes.json.success, true);

        // Replaying revoked JWT must be rejected
        const replayRes = await request(baseUrl, 'GET', '/api/auth/me', {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        });
        assert.equal(replayRes.status, 401);
        assert.equal(replayRes.json.error.code, 'TOKEN_REVOKED');
    });

    it('rejects wrong password, unknown email, inactive account, and tampered/expired tokens', async () => {
        await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'Active User', email: 'active@example.com', password: 'Password1234' }
        });

        const wrongPass = await request(baseUrl, 'POST', '/api/auth/login', {
            body: { email: 'active@example.com', password: 'WrongPassword' }
        });
        assert.equal(wrongPass.status, 401);

        const unknownEmail = await request(baseUrl, 'POST', '/api/auth/login', {
            body: { email: 'nobody@example.com', password: 'Password1234' }
        });
        assert.equal(unknownEmail.status, 401);

        usersTable[0].is_active = 0;
        const disabledRes = await request(baseUrl, 'POST', '/api/auth/login', {
            body: { email: 'active@example.com', password: 'Password1234' }
        });
        assert.equal(disabledRes.status, 403);

        const unauthMe = await request(baseUrl, 'GET', '/api/auth/me');
        assert.equal(unauthMe.status, 401);

        const tamperedToken = jwt.sign({ sub: 1, role: 'user' }, 'wrong-secret', { issuer: 'flexabot-api' });
        const tamperedRes = await request(baseUrl, 'GET', '/api/auth/me', {
            headers: { Authorization: `Bearer ${tamperedToken}` }
        });
        assert.equal(tamperedRes.status, 401);

        const expiredToken = jwt.sign({ sub: 1, role: 'user' }, env.auth.jwtSecret, {
            issuer: 'flexabot-api',
            expiresIn: -10
        });
        const expiredRes = await request(baseUrl, 'GET', '/api/auth/me', {
            headers: { Authorization: `Bearer ${expiredToken}` }
        });
        assert.equal(expiredRes.status, 401);
        assert.equal(expiredRes.json.error.code, 'TOKEN_EXPIRED');
    });

    it('enforces user ownership on protected /api/users/:id and /api/users/:id/settings routes', async () => {
        const user1 = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'User One', email: 'one@example.com', password: 'Password1234' }
        });
        const user2 = await request(baseUrl, 'POST', '/api/auth/register', {
            body: { name: 'User Two', email: 'two@example.com', password: 'Password1234' }
        });

        // Owner can access own profile & settings
        const ownProfile = await request(baseUrl, 'GET', `/api/users/${user1.json.user.id}`, {
            headers: { Authorization: `Bearer ${user1.json.token}` }
        });
        assert.equal(ownProfile.status, 200);
        assert.equal(ownProfile.json.user.email, 'one@example.com');

        const ownSettings = await request(baseUrl, 'GET', `/api/users/${user1.json.user.id}/settings`, {
            headers: { Authorization: `Bearer ${user1.json.token}` }
        });
        assert.equal(ownSettings.status, 200);
        assert.equal(ownSettings.json.settings.user_id, user1.json.user.id);

        // Cross-user access must return 403 Forbidden
        const crossProfile = await request(baseUrl, 'GET', `/api/users/${user2.json.user.id}`, {
            headers: { Authorization: `Bearer ${user1.json.token}` }
        });
        assert.equal(crossProfile.status, 403);
        assert.equal(crossProfile.json.error.code, 'FORBIDDEN');

        const crossSettings = await request(baseUrl, 'GET', `/api/users/${user2.json.user.id}/settings`, {
            headers: { Authorization: `Bearer ${user1.json.token}` }
        });
        assert.equal(crossSettings.status, 403);
        assert.equal(crossSettings.json.error.code, 'FORBIDDEN');

        // Unauthenticated access must return 401
        const unauth = await request(baseUrl, 'GET', `/api/users/${user1.json.user.id}`);
        assert.equal(unauth.status, 401);
    });

    it('enforces requireOwnership middleware for conversations (200 owner, 403 other, 404 missing, 400 invalid ID)', async () => {
        const mw = requireOwnership({ table: 'conversations', idParam: 'id', resourceName: 'Conversation' });

        db.execute = async (sql, params) => {
            assert.match(sql, /SELECT id, user_id AS owner_id FROM conversations WHERE id = \? LIMIT 1/);
            if (params[0] === 10) return [[{ id: 10, owner_id: 1 }]];
            return [[]];
        };

        // Owner passes
        let nextErr = null;
        const ownerReq = { user: { id: 1, role: 'user' }, params: { id: '10' } };
        await mw(ownerReq, {}, err => { nextErr = err || null; });
        assert.equal(nextErr, null);
        assert.equal(ownerReq.resourceOwnerId, 1);

        // Non-owner gets 403
        const otherReq = { user: { id: 2, role: 'user' }, params: { id: '10' } };
        await mw(otherReq, {}, err => { nextErr = err; });
        assert.equal(nextErr.statusCode, 403);

        // Missing resource gets 404
        const missingReq = { user: { id: 1, role: 'user' }, params: { id: '999' } };
        await mw(missingReq, {}, err => { nextErr = err; });
        assert.equal(nextErr.statusCode, 404);

        // Invalid ID gets 400
        const badIdReq = { user: { id: 1, role: 'user' }, params: { id: 'abc' } };
        await mw(badIdReq, {}, err => { nextErr = err; });
        assert.equal(nextErr.statusCode, 400);
    });

    it('wires frontend pages to script.js auth APIs and active session guards', () => {
        const repoRoot = path.resolve(__dirname, '..', '..');
        const registerHtml = fs.readFileSync(path.join(repoRoot, 'register.html'), 'utf8');
        const loginHtml = fs.readFileSync(path.join(repoRoot, 'login.html'), 'utf8');
        const chatHtml = fs.readFileSync(path.join(repoRoot, 'chat.html'), 'utf8');
        const settingsHtml = fs.readFileSync(path.join(repoRoot, 'settings.html'), 'utf8');

        assert.match(registerHtml, /<script src="script\.js"><\/script>/);
        assert.match(registerHtml, /FlexaBot\.api\.request\('\/auth\/register'/);

        assert.match(loginHtml, /<script src="script\.js"><\/script>/);
        assert.match(loginHtml, /FlexaBot\.api\.request\('\/auth\/login'/);

        assert.match(chatHtml, /<script src="script\.js"><\/script>/);
        assert.match(chatHtml, /FlexaBot\.auth\.requireLogin\(\)/);
        assert.match(chatHtml, /FlexaBot\.auth\.verifySession\(\)/);
        assert.match(chatHtml, /FlexaBot\.auth\.logout\(\)/);

        assert.match(settingsHtml, /<script src="script\.js"><\/script>/);
        assert.match(settingsHtml, /FlexaBot\.auth\.requireLogin\(\)/);
        assert.match(settingsHtml, /FlexaBot\.auth\.verifySession\(\)/);
        assert.match(settingsHtml, /FlexaBot\.auth\.logout\(\)/);
    });
});
