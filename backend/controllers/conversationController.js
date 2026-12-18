const db = require('../config/db');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_TITLE = 'New conversation';
const MAX_TITLE_LENGTH = 150;
const AUTO_TITLE_MAX_LENGTH = 50;
const MAX_MESSAGE_LENGTH = 32000;
const ALLOWED_ROLES = new Set(['user', 'assistant']);

/**
 * Generate a concise, readable conversation title from the first user message.
 * @param {string} content
 * @returns {string}
 */
function generateConversationTitle(content) {
    const normalized = String(content || '').replace(/\s+/g, ' ').trim();
    if (!normalized) {
        return DEFAULT_TITLE;
    }

    if (normalized.length <= AUTO_TITLE_MAX_LENGTH) {
        return normalized;
    }

    const slice = normalized.slice(0, AUTO_TITLE_MAX_LENGTH - 3);
    const lastSpace = slice.lastIndexOf(' ');
    const base = lastSpace >= 20 ? slice.slice(0, lastSpace) : slice;
    return `${base.trimEnd()}...`;
}

function toConversationDto(row) {
    return {
        id: row.id,
        userId: row.user_id,
        title: row.title,
        isArchived: Boolean(row.is_archived),
        lastMessageAt: row.last_message_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function toMessageDto(row) {
    return {
        id: row.id,
        conversationId: row.conversation_id,
        role: row.role,
        content: row.content,
        model: row.model || null,
        createdAt: row.created_at
    };
}

/**
 * POST /api/conversations
 * Create a new conversation owned by the authenticated user.
 */
const createConversation = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        let title = DEFAULT_TITLE;

        if (body.title !== undefined) {
            if (typeof body.title !== 'string') {
                throw new AppError('Conversation title must be a string.', 400, 'INVALID_TITLE');
            }
            const trimmed = body.title.replace(/\s+/g, ' ').trim();
            if (trimmed.length > MAX_TITLE_LENGTH) {
                throw new AppError(`Conversation title must not exceed ${MAX_TITLE_LENGTH} characters.`, 400, 'INVALID_TITLE');
            }
            if (trimmed.length > 0) {
                title = trimmed;
            }
        }

        const [result] = await db.execute(
            'INSERT INTO conversations (user_id, title) VALUES (?, ?)',
            [req.user.id, title]
        );

        const [rows] = await db.execute(
            `SELECT id, user_id, title, is_archived, last_message_at, created_at, updated_at
             FROM conversations
             WHERE id = ? AND user_id = ?
             LIMIT 1`,
            [result.insertId, req.user.id]
        );

        return res.status(201).json({
            success: true,
            conversation: toConversationDto(rows[0])
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/conversations
 * List the authenticated user's conversations with pagination.
 */
const listConversations = async (req, res, next) => {
    try {
        const rawPage = req.query.page;
        const rawLimit = req.query.limit;

        const page = rawPage === undefined ? 1 : Number(rawPage);
        const limit = rawLimit === undefined ? 20 : Number(rawLimit);

        if (!Number.isInteger(page) || page < 1) {
            throw new AppError('Query parameter "page" must be a positive integer.', 400, 'INVALID_PAGINATION');
        }

        if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
            throw new AppError('Query parameter "limit" must be an integer between 1 and 100.', 400, 'INVALID_PAGINATION');
        }

        const offset = (page - 1) * limit;

        const [countRows] = await db.execute(
            'SELECT COUNT(*) AS total FROM conversations WHERE user_id = ? AND is_archived = 0',
            [req.user.id]
        );
        const total = Number(countRows[0].total || 0);

        const [rows] = await db.query(
            `SELECT id, user_id, title, is_archived, last_message_at, created_at, updated_at
             FROM conversations
             WHERE user_id = ? AND is_archived = 0
             ORDER BY COALESCE(last_message_at, updated_at, created_at) DESC, id DESC
             LIMIT ? OFFSET ?`,
            [req.user.id, limit, offset]
        );

        const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

        return res.status(200).json({
            success: true,
            conversations: rows.map(toConversationDto),
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/conversations/:id
 * Retrieve a single owned conversation and its ordered messages.
 */
const getConversationById = async (req, res, next) => {
    try {
        const conversationId = Number(req.params.id);

        const [convRows] = await db.execute(
            `SELECT id, user_id, title, is_archived, last_message_at, created_at, updated_at
             FROM conversations
             WHERE id = ? AND user_id = ?
             LIMIT 1`,
            [conversationId, req.user.id]
        );

        if (convRows.length === 0) {
            throw new AppError('Conversation not found.', 404, 'RESOURCE_NOT_FOUND');
        }

        const [messageRows] = await db.execute(
            `SELECT id, conversation_id, role, content, model, created_at
             FROM messages
             WHERE conversation_id = ? AND user_id = ?
             ORDER BY created_at ASC, id ASC`,
            [conversationId, req.user.id]
        );

        return res.status(200).json({
            success: true,
            conversation: toConversationDto(convRows[0]),
            messages: messageRows.map(toMessageDto)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/conversations/:id
 * Rename an owned conversation.
 */
const renameConversation = async (req, res, next) => {
    try {
        const conversationId = Number(req.params.id);
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        if (typeof body.title !== 'string') {
            throw new AppError('Conversation title is required and must be text.', 400, 'INVALID_TITLE');
        }

        const cleanTitle = body.title.replace(/\s+/g, ' ').trim();
        if (!cleanTitle || cleanTitle.length > MAX_TITLE_LENGTH) {
            throw new AppError(
                `Conversation title must be between 1 and ${MAX_TITLE_LENGTH} characters.`,
                400,
                'INVALID_TITLE'
            );
        }

        await db.execute(
            'UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?',
            [cleanTitle, conversationId, req.user.id]
        );

        const [rows] = await db.execute(
            `SELECT id, user_id, title, is_archived, last_message_at, created_at, updated_at
             FROM conversations
             WHERE id = ? AND user_id = ?
             LIMIT 1`,
            [conversationId, req.user.id]
        );

        if (rows.length === 0) {
            throw new AppError('Conversation not found.', 404, 'RESOURCE_NOT_FOUND');
        }

        return res.status(200).json({
            success: true,
            conversation: toConversationDto(rows[0])
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/conversations/:id
 * Atomically delete an owned conversation and all of its messages.
 */
const deleteConversation = async (req, res, next) => {
    try {
        const conversationId = Number(req.params.id);

        const deleted = await db.withTransaction(async connection => {
            await connection.execute(
                'DELETE FROM messages WHERE conversation_id = ? AND user_id = ?',
                [conversationId, req.user.id]
            );

            const [result] = await connection.execute(
                'DELETE FROM conversations WHERE id = ? AND user_id = ?',
                [conversationId, req.user.id]
            );

            return result.affectedRows > 0;
        });

        if (!deleted) {
            throw new AppError('Conversation not found.', 404, 'RESOURCE_NOT_FOUND');
        }

        return res.status(200).json({
            success: true,
            message: 'Conversation deleted successfully.'
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/conversations/:id/messages
 * Persist a user or assistant message in an owned conversation inside a transaction,
 * auto-titling the conversation on the first user message.
 */
const createMessage = async (req, res, next) => {
    try {
        const conversationId = Number(req.params.id);
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const role = body.role === undefined ? 'user' : body.role;
        const { content, model } = body;

        if (typeof role !== 'string' || !ALLOWED_ROLES.has(role)) {
            throw new AppError('Message role must be "user" or "assistant".', 400, 'INVALID_MESSAGE_ROLE');
        }

        if (typeof content !== 'string') {
            throw new AppError('Message content is required and must be text.', 400, 'INVALID_MESSAGE_CONTENT');
        }

        const trimmedContent = content.trim();
        if (!trimmedContent) {
            throw new AppError('Message content cannot be empty.', 400, 'INVALID_MESSAGE_CONTENT');
        }

        if (trimmedContent.length > MAX_MESSAGE_LENGTH) {
            throw new AppError(
                `Message content must not exceed ${MAX_MESSAGE_LENGTH} characters.`,
                400,
                'INVALID_MESSAGE_CONTENT'
            );
        }

        let cleanModel = null;
        if (model !== undefined && model !== null) {
            if (typeof model !== 'string' || model.trim().length > 100) {
                throw new AppError('Model name must be a string up to 100 characters.', 400, 'INVALID_MODEL');
            }
            cleanModel = model.trim() || null;
        }

        const result = await db.withTransaction(async connection => {
            const [convRows] = await connection.execute(
                `SELECT id, user_id, title, last_message_at
                 FROM conversations
                 WHERE id = ? AND user_id = ?
                 LIMIT 1`,
                [conversationId, req.user.id]
            );

            if (convRows.length === 0) {
                throw new AppError('Conversation not found.', 404, 'RESOURCE_NOT_FOUND');
            }

            const conversation = convRows[0];

            const [insertResult] = await connection.execute(
                `INSERT INTO messages (conversation_id, user_id, role, content, model)
                 VALUES (?, ?, ?, ?, ?)`,
                [conversationId, req.user.id, role, trimmedContent, cleanModel]
            );

            let nextTitle = conversation.title;
            if (role === 'user' && conversation.title === DEFAULT_TITLE) {
                const [userMsgCountRows] = await connection.execute(
                    `SELECT COUNT(*) AS count
                     FROM messages
                     WHERE conversation_id = ? AND user_id = ? AND role = 'user'`,
                    [conversationId, req.user.id]
                );

                if (Number(userMsgCountRows[0].count) === 1) {
                    nextTitle = generateConversationTitle(trimmedContent);
                }
            }

            await connection.execute(
                `UPDATE conversations
                 SET title = ?, last_message_at = CURRENT_TIMESTAMP
                 WHERE id = ? AND user_id = ?`,
                [nextTitle, conversationId, req.user.id]
            );

            const [msgRows] = await connection.execute(
                `SELECT id, conversation_id, role, content, model, created_at
                 FROM messages
                 WHERE id = ? AND user_id = ?
                 LIMIT 1`,
                [insertResult.insertId, req.user.id]
            );

            const [updatedConvRows] = await connection.execute(
                `SELECT id, user_id, title, is_archived, last_message_at, created_at, updated_at
                 FROM conversations
                 WHERE id = ? AND user_id = ?
                 LIMIT 1`,
                [conversationId, req.user.id]
            );

            return {
                message: toMessageDto(msgRows[0]),
                conversation: toConversationDto(updatedConvRows[0])
            };
        });

        return res.status(201).json({
            success: true,
            message: result.message,
            conversation: result.conversation
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createConversation,
    listConversations,
    getConversationById,
    renameConversation,
    deleteConversation,
    createMessage,
    generateConversationTitle
};
