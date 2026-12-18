const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { signAuthToken, revokeToken } = require('../middleware/authMiddleware');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 12;

/**
 * Format safe public user fields (never includes password hash).
 * @param {any} row
 */
function toPublicUser(row) {
    return {
        id: row.id,
        username: row.username,
        name: row.username,
        email: row.email,
        role: row.role || 'user'
    };
}

/**
 * Register a new FlexaBot user inside an atomic database transaction.
 * Accepts either `name` (frontend) or `username` (API) to keep both aligned.
 */
const registerUser = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const rawName = typeof body.name === 'string' ? body.name : body.username;
        const { email, password } = body;

        if (typeof rawName !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'All fields are required and must be valid text.'
            });
        }

        const cleanUsername = rawName.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanUsername.length < 2 || cleanUsername.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Full name must be between 2 and 100 characters.'
            });
        }

        if (!cleanEmail || cleanEmail.length > 255 || !EMAIL_PATTERN.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters.'
            });
        }

        if (Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({
                success: false,
                message: 'Password must not exceed 72 characters.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

        const createdUser = await db.withTransaction(async connection => {
            const [existingUsers] = await connection.execute(
                'SELECT id FROM users WHERE email = ? LIMIT 1',
                [cleanEmail]
            );

            if (existingUsers.length > 0) {
                throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
            }

            const [result] = await connection.execute(
                `INSERT INTO users (username, email, password)
                 VALUES (?, ?, ?)`,
                [cleanUsername, cleanEmail, hashedPassword]
            );

            await connection.execute(
                'INSERT INTO user_settings (user_id) VALUES (?)',
                [result.insertId]
            );

            return {
                id: result.insertId,
                username: cleanUsername,
                email: cleanEmail,
                role: 'user'
            };
        });

        const { token } = signAuthToken(createdUser);

        return res.status(201).json({
            success: true,
            message: 'Your FlexaBot account has been created successfully.',
            token,
            user: toPublicUser(createdUser)
        });
    } catch (error) {
        if (error instanceof AppError) {
            return next(error);
        }

        if (error && error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'An account with this email already exists.'
            });
        }

        console.error('Registration error:', error);
        return res.status(500).json({
            success: false,
            message: 'Something went wrong during registration.'
        });
    }
};

/**
 * Authenticate an existing user by email and password, returning a signed JWT.
 */
const loginUser = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const { email, password, rememberMe } = body;

        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required.'
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your email and password.'
            });
        }

        const [rows] = await db.execute(
            'SELECT id, username, email, password, role, is_active FROM users WHERE email = ? LIMIT 1',
            [cleanEmail]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        const user = rows[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                message: 'Your account has been deactivated.'
            });
        }

        await db.execute(
            'UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?',
            [user.id]
        );

        const { token } = signAuthToken(user, {
            expiresIn: rememberMe === true ? '30d' : undefined
        });

        return res.status(200).json({
            success: true,
            message: 'Login successful.',
            token,
            user: toPublicUser(user)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * Revoke the active JWT session on logout.
 */
const logoutUser = (req, res) => {
    if (req.auth && req.auth.jti) {
        revokeToken(req.auth.jti, req.auth.exp);
    }

    return res.status(200).json({
        success: true,
        message: 'Logged out successfully.'
    });
};

/**
 * Return the currently authenticated user's profile.
 */
const getCurrentUser = async (req, res, next) => {
    try {
        const [rows] = await db.execute(
            `SELECT id, username, email, role, is_active, last_login_at, created_at
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [req.user.id]
        );

        if (rows.length === 0 || !rows[0].is_active) {
            return res.status(401).json({
                success: false,
                message: 'User account not found or inactive.'
            });
        }

        const user = rows[0];
        return res.status(200).json({
            success: true,
            user: {
                ...toPublicUser(user),
                lastLoginAt: user.last_login_at,
                createdAt: user.created_at
            }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    registerUser,
    loginUser,
    logoutUser,
    getCurrentUser
};
