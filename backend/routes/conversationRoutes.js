const express = require('express');
const { authenticate, requireOwnership } = require('../middleware/authMiddleware');
const {
    createConversation,
    listConversations,
    getConversationById,
    renameConversation,
    deleteConversation,
    createMessage
} = require('../controllers/conversationController');

const router = express.Router();

const requireConversationOwnership = requireOwnership({
    table: 'conversations',
    idParam: 'id',
    resourceName: 'Conversation'
});

// All conversation routes require a valid JWT
router.use(authenticate);

router.post('/', createConversation);
router.get('/', listConversations);

router.get('/:id', requireConversationOwnership, getConversationById);
router.patch('/:id', requireConversationOwnership, renameConversation);
router.delete('/:id', requireConversationOwnership, deleteConversation);

router.post('/:id/messages', requireConversationOwnership, createMessage);

module.exports = router;
