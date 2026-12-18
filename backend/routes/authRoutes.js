const express = require('express');
const {
    registerUser,
    loginUser,
    logoutUser,
    getCurrentUser
} = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

// Public authentication routes
router.post('/register', registerUser);
router.post('/login', loginUser);

// Protected authentication routes
router.post('/logout', authenticate, logoutUser);
router.get('/me', authenticate, getCurrentUser);

module.exports = router;
