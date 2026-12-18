/* ============================================
   FlexaBot - Shared JavaScript Utilities
   ============================================ */

'use strict';

window.FlexaBot = window.FlexaBot || {};


/* ============================================
   1. LOCAL STORAGE MANAGEMENT
   ============================================ */

FlexaBot.storage = {

    get(key, defaultValue = null) {
        try {
            const value = localStorage.getItem(key);

            return value !== null
                ? JSON.parse(value)
                : defaultValue;

        } catch (error) {
            console.error(`Storage read error (${key}):`, error);
            return defaultValue;
        }
    },

    set(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;

        } catch (error) {
            console.error(`Storage save error (${key}):`, error);
            return false;
        }
    },

    remove(key) {
        try {
            localStorage.removeItem(key);
            return true;

        } catch (error) {
            console.error(`Storage removal error (${key}):`, error);
            return false;
        }
    },

    clear() {
        try {
            localStorage.clear();
            return true;

        } catch (error) {
            console.error('Storage clearing error:', error);
            return false;
        }
    }
};


/* ============================================
   2. API & AUTHENTICATION UTILITIES
   ============================================ */

FlexaBot.api = {

    getBaseUrl() {
        if (window.location.protocol === 'http:' && window.location.port === '5000') {
            return `${window.location.origin}/api`;
        }
        return 'http://localhost:5000/api';
    },

    async request(path, options = {}) {
        const headers = {
            ...(options.headers || {})
        };

        const token = FlexaBot.auth.getToken();
        if (token && !headers.Authorization) {
            headers.Authorization = `Bearer ${token}`;
        }

        let body = options.body;
        if (body !== undefined && body !== null && typeof body === 'object' && !(body instanceof FormData)) {
            headers['Content-Type'] = headers['Content-Type'] || 'application/json';
            body = JSON.stringify(body);
        }

        const response = await fetch(`${this.getBaseUrl()}${path}`, {
            method: options.method || 'GET',
            headers,
            body,
            keepalive: Boolean(options.keepalive)
        });

        let data = null;
        try {
            data = await response.json();
        } catch {
            data = null;
        }

        return {
            ok: response.ok,
            status: response.status,
            data
        };
    }
};

FlexaBot.auth = {

    TOKEN_KEY: 'flexabot-token',
    USER_KEY: 'flexabot-user',
    AUTH_FLAG_KEY: 'flexabot-authenticated',

    getToken() {
        return (
            localStorage.getItem(this.TOKEN_KEY) ||
            sessionStorage.getItem(this.TOKEN_KEY) ||
            null
        );
    },

    getUser() {
        const raw =
            localStorage.getItem(this.USER_KEY) ||
            sessionStorage.getItem(this.USER_KEY);

        if (!raw) return null;

        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    },

    setSession(token, user, rememberMe = true) {
        const target = rememberMe ? localStorage : sessionStorage;
        const other = rememberMe ? sessionStorage : localStorage;

        other.removeItem(this.TOKEN_KEY);
        other.removeItem(this.USER_KEY);
        other.removeItem(this.AUTH_FLAG_KEY);

        if (token) {
            target.setItem(this.TOKEN_KEY, token);
            target.setItem(this.AUTH_FLAG_KEY, 'true');
        }

        if (user) {
            target.setItem(this.USER_KEY, JSON.stringify(user));
        }
    },

    clearSession() {
        [localStorage, sessionStorage].forEach(store => {
            store.removeItem(this.TOKEN_KEY);
            store.removeItem(this.USER_KEY);
            store.removeItem(this.AUTH_FLAG_KEY);
        });
    },

    isLoggedIn() {
        return Boolean(this.getToken());
    },

    async verifySession() {
        if (!this.isLoggedIn()) {
            window.location.replace('login.html');
            return null;
        }

        try {
            const { ok, status, data } = await FlexaBot.api.request('/auth/me');

            if (ok && data && data.user) {
                const rememberMe = Boolean(localStorage.getItem(this.TOKEN_KEY));
                this.setSession(this.getToken(), data.user, rememberMe);
                return data.user;
            }

            if (status === 401 || status === 403) {
                this.clearSession();
                window.location.replace('login.html');
                return null;
            }
        } catch (error) {
            console.error('Session verification error:', error);
        }

        return this.getUser();
    },

    async logout() {
        if (this.isLoggedIn()) {
            try {
                await FlexaBot.api.request('/auth/logout', {
                    method: 'POST',
                    keepalive: true
                });
            } catch (error) {
                console.error('Logout request failed:', error);
            }
        }

        this.clearSession();
        window.location.replace('login.html');
    },

    requireLogin() {
        if (!this.isLoggedIn()) {
            window.location.replace('login.html');
            return false;
        }

        return true;
    }
};


/* ============================================
   3. THEME UTILITIES
   ============================================ */

FlexaBot.theme = {

    get() {
        return localStorage.getItem('flexabot-theme') || 'light';
    },

    getPreference() {
        return localStorage.getItem('flexabot-theme-preference') || 'system';
    },

    save(theme) {
        if (!['light', 'dark'].includes(theme)) {
            return false;
        }

        localStorage.setItem('flexabot-theme', theme);
        return true;
    },

    apply(theme) {
        if (!['light', 'dark'].includes(theme)) {
            return;
        }

        document.documentElement.classList.toggle(
            'dark',
            theme === 'dark'
        );

        this.save(theme);
    },

    getSystemTheme() {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
    }
};


/* ============================================
   4. DATE AND TIME UTILITIES
   ============================================ */

FlexaBot.date = {

    format(timestamp) {
        const date = new Date(timestamp);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleString();
    },

    formatDate(timestamp) {
        const date = new Date(timestamp);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleDateString();
    },

    formatTime(timestamp) {
        const date = new Date(timestamp);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });
    },

    getCurrentTime() {
        return new Date().toISOString();
    }
};


/* ============================================
   5. UNIQUE ID GENERATOR
   ============================================ */

FlexaBot.generateId = function () {

    if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};


/* ============================================
   6. NOTIFICATION UTILITIES
   ============================================ */

FlexaBot.notify = function (message, type = 'info') {

    const allowedTypes = ['success', 'error', 'warning', 'info'];

    if (!allowedTypes.includes(type)) {
        type = 'info';
    }

    console.log(`[FlexaBot ${type.toUpperCase()}] ${message}`);

};


/* ============================================
   7. TEXT UTILITIES
   ============================================ */

FlexaBot.text = {

    escapeHTML(value) {
        const element = document.createElement('div');

        element.textContent = String(value ?? '');

        return element.innerHTML;
    },

    truncate(value, limit = 50) {
        const text = String(value ?? '');

        if (text.length <= limit) {
            return text;
        }

        return text.substring(0, limit).trimEnd() + '...';
    }
};


/* ============================================
   8. DEVICE UTILITIES
   ============================================ */

FlexaBot.device = {

    isMobile() {
        return window.matchMedia('(max-width: 768px)').matches;
    },

    isOnline() {
        return navigator.onLine;
    },

    isDarkModeSupported() {
        return window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
};


/* ============================================
   9. SHARED APPLICATION INFORMATION
   ============================================ */

FlexaBot.app = {

    name: 'FlexaBot',

    version: '1.0.0',

    getInfo() {
        return {
            name: this.name,
            version: this.version,
            online: navigator.onLine,
            currentPage: window.location.pathname
        };
    }

};


/* ============================================
   END OF FLEXABOT SHARED JAVASCRIPT
   ============================================ */