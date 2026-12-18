const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { env } = require('../config/env');
const { AppError } = require('./errorHandler');

/**
 * In-memory store of revoked JWT IDs (jti -> expiration unix timestamp in seconds).
 * Automatically prunes expired entries so memory remains bounded.
 */
const revokedTokens = new Map();

function pruneRevokedTokens() {
    const nowSeconds = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of revokedTokens.entries()) {
        if (typeof exp === 'number' && exp <= nowSeconds) {
            revokedTokens.delete(jti);
        }
    }
}

/**
 * Mark a JWT ID as revoked until its natural expiration.
 * @param {string} jti
 * @param {number | undefined} exp
 */
function revokeToken(jti, exp) {
    if (!jti) return;
    pruneRevokedTokens();
    revokedTokens.set(jti, exp || Math.floor(Date.now() / 1000) + 86400);
}

/**
 * Check whether a JWT ID has been revoked.
 * @param {string} jti
 * @returns {boolean}
 */
function isTokenRevoked(jti) {
    if (!jti) return false;
    pruneRevokedTokens();
    return revokedTokens.has(jti);
}

/**
 * Sign a JWT for an authenticated user.
 * @param {{ id: number, role?: string }} user
 * @param {{ expiresIn?: string }} [options]
 * @returns {{ token: string, jti: string }}
 */
function signAuthToken(user, options = {}) {
    const jti = crypto.randomUUID();
    const token = jwt.sign(
        {
            sub: user.id,
            role: user.role || 'user'
        },
        env.auth.jwtSecret,
        {
            expiresIn: options.expiresIn || env.auth.jwtExpiresIn,
            issuer: 'flexabot-api',
            jwtid: jti
        }
    );

    return { token, jti };
}

/**
 * Extract Bearer token from Authorization header.
 * @param {import('express').Request} req
 * @returns {string | null}
 */
function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string') return null;
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
}

/**
 * Authenticate requests using Bearer JWT, verify revocation status,
 * and load the active user record from MySQL.
 */
async function authenticate(req, res, next) {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            throw new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
        }

        let payload;
        try {
            payload = jwt.verify(token, env.auth.jwtSecret, {
                issuer: 'flexabot-api'
            });
        } catch (err) {
            if (err && err.name === 'TokenExpiredError') {
                throw new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED');
            }
            throw new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
        }

        if (payload.jti && isTokenRevoked(payload.jti)) {
            throw new AppError('Session has been logged out. Please log in again.', 401, 'TOKEN_REVOKED');
        }

        const userId = Number(payload.sub);
        if (!Number.isInteger(userId) || userId <= 0) {
            throw new AppError('Invalid authentication token subject.', 401, 'INVALID_TOKEN');
        }

        const [rows] = await db.execute(
            'SELECT id, username, email, role, is_active FROM users WHERE id = ? LIMIT 1',
            [userId]
        );

        if (rows.length === 0) {
            throw new AppError('User account no longer exists.', 401, 'USER_NOT_FOUND');
        }

        const user = rows[0];
        if (!user.is_active) {
            throw new AppError('Your account has been deactivated.', 403, 'ACCOUNT_DISABLED');
        }

        req.user = {
            id: user.id,
            username: user.username,
            name: user.username,
            email: user.email,
            role: user.role
        };
        req.auth = {
            jti: payload.jti || null,
            exp: payload.exp || null
        };

        return next();
    } catch (error) {
        return next(error);
    }
}

/**
 * Ensure authenticated user matches the target route user ID parameter (or has admin role).
 * @param {string} [paramName='id']
 */
function requireSelfOrAdmin(paramName = 'id') {
    return (req, res, next) => {
        if (!req.user) {
            return next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
        }

        const targetId = Number(req.params[paramName]);
        if (!Number.isInteger(targetId) || targetId <= 0) {
            return next(new AppError(`Invalid ${paramName} parameter.`, 400, 'INVALID_PARAMETER'));
        }

        if (req.user.id !== targetId && req.user.role !== 'admin') {
            return next(new AppError('You do not have permission to access this resource.', 403, 'FORBIDDEN'));
        }

        return next();
    };
}

const ALLOWED_OWNERSHIP_TABLES = Object.freeze({
    conversations: 'user_id',
    messages: 'user_id',
    user_settings: 'user_id'
});

/**
 * Verify that the authenticated user owns the requested database resource.
 * Uses a strict table/column allowlist to prevent SQL injection.
 * @param {{ table: 'conversations' | 'messages' | 'user_settings', idParam?: string, resourceName?: string }} options
 */
function requireOwnership({ table, idParam = 'id', resourceName = 'Resource' }) {
    const ownerColumn = ALLOWED_OWNERSHIP_TABLES[table];
    if (!ownerColumn) {
        throw new Error(`Unsupported ownership table: ${table}`);
    }

    return async (req, res, next) => {
        try {
            if (!req.user) {
                throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
            }

            const resourceId = Number(req.params[idParam]);
            if (!Number.isInteger(resourceId) || resourceId <= 0) {
                throw new AppError(`Invalid ${resourceName.toLowerCase()} ID.`, 400, 'INVALID_ID');
            }

            const [rows] = await db.execute(
                `SELECT id, ${ownerColumn} AS owner_id FROM ${table} WHERE id = ? LIMIT 1`,
                [resourceId]
            );

            if (rows.length === 0) {
                throw new AppError(`${resourceName} not found.`, 404, 'RESOURCE_NOT_FOUND');
            }

            if (rows[0].owner_id !== req.user.id && req.user.role !== 'admin') {
                throw new AppError(`You do not have permission to access this ${resourceName.toLowerCase()}.`, 403, 'FORBIDDEN');
            }

            req.resourceOwnerId = rows[0].owner_id;
            return next();
        } catch (error) {
            return next(error);
        }
    };
}

module.exports = {
    authenticate,
    requireSelfOrAdmin,
    requireOwnership,
    signAuthToken,
    revokeToken,
    isTokenRevoked
};
