const { env } = require('../config/env');

/**
 * Operational application error with HTTP status code.
 */
class AppError extends Error {
    /**
     * @param {string} message
     * @param {number} [statusCode=500]
     * @param {string} [code='INTERNAL_ERROR']
     */
    constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
        super(message);
        this.name = 'AppError';
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * Handle unmatched routes with a consistent JSON 404 response.
 */
function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        error: {
            code: 'NOT_FOUND',
            message: `Route ${req.method} ${req.originalUrl} not found.`
        }
    });
}

/**
 * Map known infrastructure/parser errors to safe HTTP status codes and messages.
 * @param {any} err
 */
function normalizeError(err) {
    if (err instanceof AppError) {
        return {
            statusCode: err.statusCode,
            code: err.code,
            message: err.message
        };
    }

    // Body-parser malformed JSON
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return {
            statusCode: 400,
            code: 'INVALID_JSON',
            message: 'Malformed JSON in request body.'
        };
    }

    if (err && err.type === 'entity.too.large') {
        return {
            statusCode: 413,
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request payload exceeds the allowed size limit.'
        };
    }

    if (err && err.code === 'CORS_ORIGIN_DENIED') {
        return {
            statusCode: 403,
            code: 'CORS_FORBIDDEN',
            message: 'Origin is not allowed by CORS policy.'
        };
    }

    if (err && err.code === 'ER_DUP_ENTRY') {
        return {
            statusCode: 409,
            code: 'CONFLICT',
            message: 'A record with the provided unique value already exists.'
        };
    }

    if (
        err &&
        ['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ETIMEDOUT', 'ER_ACCESS_DENIED_ERROR'].includes(err.code)
    ) {
        return {
            statusCode: 503,
            code: 'DATABASE_UNAVAILABLE',
            message: 'Database service is temporarily unavailable.'
        };
    }

    const statusCode = Number.isInteger(err && err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;

    return {
        statusCode,
        code: (err && err.code) || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR'),
        message: statusCode >= 500 && env.isProduction
            ? 'An unexpected internal server error occurred.'
            : (err && err.message) || 'An unexpected error occurred.'
    };
}

/**
 * Global Express error-handling middleware.
 */
function globalErrorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    const normalized = normalizeError(err);

    if (normalized.statusCode >= 500) {
        console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
    }

    const payload = {
        success: false,
        error: {
            code: normalized.code,
            message: normalized.message
        }
    };

    if (!env.isProduction && !env.isTest && normalized.statusCode >= 500 && err && err.stack) {
        payload.error.stack = err.stack;
    }

    return res.status(normalized.statusCode).json(payload);
}

module.exports = {
    AppError,
    notFoundHandler,
    globalErrorHandler
};
