const express = require('express');
const db = require('../config/db');
const { authenticate, requireSelfOrAdmin } = require('../middleware/authMiddleware');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// All user routes require a valid authenticated session
router.use(authenticate);

// Protected profile route with strict user ownership check
router.get('/:id', requireSelfOrAdmin('id'), async (req, res, next) => {
    try {
        const userId = Number(req.params.id);
        const [rows] = await db.execute(
            `SELECT id, username, email, role, is_active, last_login_at, created_at
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [userId]
        );

        if (rows.length === 0) {
            throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
        }

        const user = rows[0];
        return res.status(200).json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                name: user.username,
                email: user.email,
                role: user.role,
                lastLoginAt: user.last_login_at,
                createdAt: user.created_at
            }
        });
    } catch (error) {
        return next(error);
    }
});

// Protected user settings read route with strict user ownership check
router.get('/:id/settings', requireSelfOrAdmin('id'), async (req, res, next) => {
    try {
        const userId = Number(req.params.id);
        const [rows] = await db.execute(
            'SELECT * FROM user_settings WHERE user_id = ? LIMIT 1',
            [userId]
        );

        if (rows.length === 0) {
            throw new AppError('User settings not found.', 404, 'SETTINGS_NOT_FOUND');
        }

        return res.status(200).json({
            success: true,
            settings: rows[0]
        });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
