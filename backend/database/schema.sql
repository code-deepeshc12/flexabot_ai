-- FlexaBot MySQL / MariaDB Database Schema
-- Charset: utf8mb4 for full Unicode & multilingual support (including emojis and Devanagari/Maithili)

CREATE DATABASE IF NOT EXISTS flexabot_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE flexabot_db;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uq_users_email UNIQUE (email),
    INDEX idx_users_active_created (is_active, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. User Settings Table (1:1 with users)
CREATE TABLE IF NOT EXISTS user_settings (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    theme ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'system',
    accent_color ENUM('indigo', 'blue', 'purple', 'emerald', 'rose') NOT NULL DEFAULT 'indigo',
    enter_to_send TINYINT(1) NOT NULL DEFAULT 0,
    show_timestamps TINYINT(1) NOT NULL DEFAULT 1,
    auto_scroll TINYINT(1) NOT NULL DEFAULT 1,
    confirm_new_chat TINYINT(1) NOT NULL DEFAULT 0,
    email_notifications TINYINT(1) NOT NULL DEFAULT 1,
    product_updates TINYINT(1) NOT NULL DEFAULT 0,
    announcements TINYINT(1) NOT NULL DEFAULT 1,
    save_history TINYINT(1) NOT NULL DEFAULT 1,
    response_length ENUM('concise', 'balanced', 'detailed') NOT NULL DEFAULT 'balanced',
    response_style ENUM('friendly', 'professional', 'casual', 'academic') NOT NULL DEFAULT 'friendly',
    custom_instructions VARCHAR(1000) NULL DEFAULT NULL,
    font_size ENUM('small', 'medium', 'large') NOT NULL DEFAULT 'medium',
    reduce_animations TINYINT(1) NOT NULL DEFAULT 0,
    high_contrast TINYINT(1) NOT NULL DEFAULT 0,
    language VARCHAR(10) NOT NULL DEFAULT 'en',
    region VARCHAR(10) NOT NULL DEFAULT 'NP',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uq_user_settings_user_id UNIQUE (user_id),
    CONSTRAINT fk_user_settings_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Conversations Table (1:N with users)
CREATE TABLE IF NOT EXISTS conversations (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL DEFAULT 'New conversation',
    is_archived TINYINT(1) NOT NULL DEFAULT 0,
    last_message_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_conversations_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    INDEX idx_conversations_user_updated (user_id, updated_at),
    INDEX idx_conversations_user_archived_last (user_id, is_archived, last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Messages Table (1:N with conversations and users)
CREATE TABLE IF NOT EXISTS messages (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    conversation_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    role ENUM('system', 'user', 'assistant') NOT NULL,
    content MEDIUMTEXT NOT NULL,
    model VARCHAR(100) NULL DEFAULT NULL,
    prompt_tokens INT UNSIGNED NULL DEFAULT NULL,
    completion_tokens INT UNSIGNED NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_messages_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_messages_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    INDEX idx_messages_conversation_created (conversation_id, created_at, id),
    INDEX idx_messages_user_created (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
