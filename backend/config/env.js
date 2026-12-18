const path = require('path');
const dotenv = require('dotenv');

const ENV_FILE_PATH = path.resolve(__dirname, '..', '.env');

const PLACEHOLDER_VALUES = new Set([
    'your_openai_api_key',
    'replace_with_your_openai_api_key',
    'your_long_random_secret',
    'replace_with_a_long_random_secret_string_at_least_32_chars',
    'changeme',
    'secret'
]);

const ALLOWED_NODE_ENVS = new Set(['development', 'test', 'production']);

/**
 * Check whether an environment value is unset or still set to a template placeholder.
 * @param {string | undefined} value
 * @returns {boolean}
 */
function isMissingOrPlaceholder(value) {
    if (typeof value !== 'string') return true;
    const trimmed = value.trim();
    if (!trimmed) return true;
    return PLACEHOLDER_VALUES.has(trimmed.toLowerCase());
}

/**
 * Parse and validate an integer environment variable within bounds.
 * @param {string | undefined} rawValue
 * @param {number} fallback
 * @param {string} name
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function parseInteger(rawValue, fallback, name, min, max) {
    if (rawValue === undefined || String(rawValue).trim() === '') {
        return fallback;
    }

    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        throw new Error(`Invalid environment variable ${name}: expected integer between ${min} and ${max}.`);
    }

    return parsed;
}

/**
 * Parse a boolean-like environment variable.
 * @param {string | undefined} rawValue
 * @param {boolean} fallback
 * @param {string} name
 * @returns {boolean}
 */
function parseBoolean(rawValue, fallback, name) {
    if (rawValue === undefined || String(rawValue).trim() === '') {
        return fallback;
    }

    const normalized = String(rawValue).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;

    throw new Error(`Invalid environment variable ${name}: expected boolean ("true" or "false").`);
}

/**
 * Load and validate backend environment configuration from backend/.env (or process.env).
 * Throws immediately on invalid required settings; warns on placeholders in non-production.
 * @param {{ envPath?: string, logger?: Pick<Console, 'warn'> }} [options]
 */
function loadAndValidateEnv(options = {}) {
    const envPath = options.envPath || ENV_FILE_PATH;
    const logger = options.logger || console;

    const dotenvResult = dotenv.config({ path: envPath, quiet: true });
    if (dotenvResult.error && dotenvResult.error.code !== 'ENOENT') {
        throw new Error(`Failed to load environment file at ${envPath}: ${dotenvResult.error.message}`);
    }

    const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
    if (!ALLOWED_NODE_ENVS.has(nodeEnv)) {
        throw new Error(
            `Invalid NODE_ENV "${nodeEnv}". Expected one of: ${Array.from(ALLOWED_NODE_ENVS).join(', ')}.`
        );
    }

    const isProduction = nodeEnv === 'production';
    const port = parseInteger(process.env.PORT, 5000, 'PORT', 1, 65535);
    const dbHost = (process.env.DB_HOST || '').trim();
    const dbPort = parseInteger(process.env.DB_PORT, 3306, 'DB_PORT', 1, 65535);
    const dbUser = (process.env.DB_USER || '').trim();
    const dbPassword = process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '';
    const dbName = (process.env.DB_NAME || '').trim();
    const dbConnectionLimit = parseInteger(process.env.DB_CONNECTION_LIMIT, 10, 'DB_CONNECTION_LIMIT', 1, 100);
    const dbRequireOnBoot = parseBoolean(process.env.DB_REQUIRE_ON_BOOT, isProduction, 'DB_REQUIRE_ON_BOOT');

    const errors = [];
    const warnings = [];

    if (!dbHost) errors.push('DB_HOST is required.');
    if (!dbUser) errors.push('DB_USER is required.');
    if (!dbName) errors.push('DB_NAME is required.');

    if (isProduction && !dbPassword) {
        errors.push('DB_PASSWORD must not be empty in production.');
    }

    const jwtSecret = (process.env.JWT_SECRET || '').trim();
    const jwtPlaceholder = isMissingOrPlaceholder(jwtSecret);
    if (jwtPlaceholder) {
        const msg = 'JWT_SECRET is missing or using a placeholder value.';
        if (isProduction) errors.push(msg);
        else warnings.push(msg);
    } else if (jwtSecret.length < 32) {
        const msg = 'JWT_SECRET should be at least 32 characters long.';
        if (isProduction) errors.push(msg);
        else warnings.push(msg);
    }

    const openAiApiKey = (process.env.OPENAI_API_KEY || '').trim();
    const openAiPlaceholder = isMissingOrPlaceholder(openAiApiKey);
    if (openAiPlaceholder) {
        const msg = 'OPENAI_API_KEY is missing or using a placeholder value.';
        if (isProduction) errors.push(msg);
        else warnings.push(msg);
    }

    if (errors.length > 0) {
        throw new Error(`Environment validation failed:\n - ${errors.join('\n - ')}`);
    }

    for (const warning of warnings) {
        logger.warn(`[ENV WARNING] ${warning}`);
    }

    const rawCorsOrigins = (process.env.CORS_ORIGIN || '').trim();
    const corsOrigins = rawCorsOrigins
        ? rawCorsOrigins.split(',').map(origin => origin.trim()).filter(Boolean)
        : [
            'http://localhost:5500',
            'http://127.0.0.1:5500',
            'http://localhost:3000',
            'http://localhost:5000',
            'http://127.0.0.1:5000'
        ];

    return Object.freeze({
        nodeEnv,
        isProduction,
        isTest: nodeEnv === 'test',
        port,
        envFilePath: envPath,
        db: Object.freeze({
            host: dbHost,
            port: dbPort,
            user: dbUser,
            password: dbPassword,
            database: dbName,
            connectionLimit: dbConnectionLimit,
            requireOnBoot: dbRequireOnBoot
        }),
        auth: Object.freeze({
            jwtSecret,
            jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '7d').trim(),
            isConfigured: !jwtPlaceholder && jwtSecret.length >= 32
        }),
        openai: Object.freeze({
            apiKey: openAiApiKey,
            model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
            timeoutMs: parseInteger(process.env.OPENAI_TIMEOUT_MS, 60000, 'OPENAI_TIMEOUT_MS', 1000, 300000),
            maxOutputTokens: parseInteger(process.env.OPENAI_MAX_OUTPUT_TOKENS, 2048, 'OPENAI_MAX_OUTPUT_TOKENS', 64, 16384),
            contextLimit: parseInteger(process.env.OPENAI_CONTEXT_LIMIT, 20, 'OPENAI_CONTEXT_LIMIT', 1, 100),
            isConfigured: !openAiPlaceholder
        }),
        cors: Object.freeze({
            origins: Object.freeze(corsOrigins)
        })
    });
}

const env = loadAndValidateEnv();

module.exports = {
    env,
    loadAndValidateEnv,
    isMissingOrPlaceholder,
    ENV_FILE_PATH
};
