# FlexaBot AI

\<p align="center">   \<img src="assets/flexabot-logo.png" alt="FlexaBot AI Logo" width="180"> \</p>

\<h3 align="center">Your Ideas. Your Questions. One Intelligent Assistant.\</h3>

\<p align="center">   A modern AI-powered chatbot built to make learning, exploring, and problem-solving easier. \</p>

\<p align="center">
&#x20; \<img src="[https://img.shields.io/badge/Status-Under%20Development-orange?style=flat-square](https://img.shields.io/badge/Status-Under%20Development-orange?style=flat-square)" alt="Status">
&#x20; \<img src="[https://img.shields.io/badge/Frontend-HTML%20%7C%20Tailwind%20CSS-blue?style=flat-square](https://img.shields.io/badge/Frontend-HTML%20%7C%20Tailwind%20CSS-blue?style=flat-square)" alt="Frontend">
&#x20; \<img src="[https://img.shields.io/badge/Backend-Node.js%20%7C%20Express-green?style=flat-square](https://img.shields.io/badge/Backend-Node.js%20%7C%20Express-green?style=flat-square)" alt="Backend">
&#x20; \<img src="[https://img.shields.io/badge/Database-MySQL-blue?style=flat-square](https://img.shields.io/badge/Database-MySQL-blue?style=flat-square)" alt="Database">
\</p>

---

## ✨ About FlexaBot

**FlexaBot AI** is a web-based conversational platform that connects users with artificial intelligence through a simple and intuitive interface.

Whether you're learning something new, exploring technology, writing code, or developing ideas, FlexaBot provides a dedicated space to interact with AI.

The goal is simple: make intelligent assistance easier to access, easier to understand, and more useful in everyday life.

## 🚀 Key Features

| Feature                | Description                                           |
| ---------------------- | ----------------------------------------------------- |
| 🧠 AI Chat             | Interact with an AI assistant using natural language. |
| 🔐 User Authentication | Register and securely access your account.            |
| 💬 Chat Interface      | Enjoy a dedicated conversational workspace.           |
| ⚙️ Personal Settings   | Manage application preferences.                       |
| 🎨 Modern Design       | Clean interface with a distinctive violet theme.      |
| 📱 Responsive Layout   | Designed to adapt to different screen sizes.          |

## 🖥️ Application Preview

\<p align="center">
&#x20; \<img src="assets/flexabot-preview\.png" alt="FlexaBot Application Preview" width="850">
\</p>

\<p align="center">
&#x20; \<i>A simple, focused interface for intelligent conversations.\</i>
\</p>

## 🛠️ Built With

FlexaBot uses a lightweight web stack with a separate backend and database.

| Technology   | Purpose                |
| ------------ | ---------------------- |
| HTML5        | Page structure         |
| Tailwind CSS | Responsive styling     |
| JavaScript   | Frontend functionality |
| Node.js      | Backend runtime        |
| Express.js   | REST API               |
| MySQL        | Data storage           |
| JWT          | Authentication         |
| bcryptjs     | Password hashing       |

## 🏗️ System Architecture

The application follows a client-server architecture.

```mermaid
flowchart TD
    A["User"] --> B["FlexaBot Web Interface"]
    B --> C["Node.js / Express API"]
    C --> D["Authentication"]
    C --> E["MySQL Database"]
    C --> F["AI Service"]
    F --> C
    C --> B
```

**How it works:**

1. The user interacts with the web interface.
2. The frontend sends requests to the backend.
3. The backend validates requests and handles application logic.
4. Database operations are performed when required.
5. AI requests are processed through the configured AI service.
6. The response is returned to the frontend.

## 📂 Project Structure

```text
FlexaBot/
│
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── chat.html
│   ├── settings.html
│   └── script.js
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── .env.example
│   ├── package.json
│   └── server.js
│
├── assets/
│   ├── flexabot-logo.png
│   └── flexabot-preview.png
│
├── .gitignore
└── README.md
```

*The structure is illustrative; use the actual repository structure if files have been reorganized.*

## ⚡ Getting Started

Follow these steps to run the project locally.

### Prerequisites

- [Node.js](https://nodejs.org/)
- [MySQL](https://www.mysql.com/)
- [Git](https://git-scm.com/)
- Visual Studio Code (recommended)

### 1. Clone the repository

```bash
git clone https://github.com/YOUR-USERNAME/FlexaBot.git
cd FlexaBot
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Configure environment variables

Create a `.env` file inside the `backend` directory.

Use `.env.example` as your reference and provide the required configuration values.

**Important:** Use the exact variable names defined in the project's environment configuration.

### 4. Set up MySQL

Create the project database using MySQL or phpMyAdmin.

```sql
CREATE DATABASE flexabot;
```

Run the database initialization scripts included in the project, if provided.

### 5. Start the backend

Use the development command configured in `backend/package.json`.

For example:

```bash
npm run dev
```

### 6. Open the frontend

Launch the frontend using VS Code Live Server or your configured local development server.

Open the landing page in your browser.

You're ready to explore FlexaBot!

## 🔌 API

The backend provides REST API endpoints for communication with the frontend.

**Local development address:**

```text
http://localhost:5000
```

| Method | Endpoint      | Purpose         |
| ------ | ------------- | --------------- |
| GET    | `/`           | Server response |
| GET    | `/api/health` | Health check    |

*Refer to the backend routes for the complete list of implemented endpoints.*

## 🔒 Security

FlexaBot follows security practices designed to protect user accounts and application data.

- Password hashing with bcryptjs.
- JWT-based authentication.
- Protected backend routes.
- Environment-based configuration.
- Server-side request validation.
- Sensitive credentials kept outside source control.

Never upload your `.env` file, API keys, or database credentials to GitHub.

## 🔮 What's Next?

FlexaBot is an evolving project. Future improvements may include:

- [ ] Persistent chat history.
- [ ] Context-aware AI memory.
- [ ] Conversation search and management.
- [ ] Message regeneration.
- [ ] Markdown and code formatting.
- [ ] Document and file analysis.
- [ ] Web-assisted research.
- [ ] Improved AI personalization.
- [ ] Production deployment.

## 🤝 Contributing

Ideas, feedback, and improvements are welcome!

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Commit and push your work.
5. Open a Pull Request.

## 👨‍💻 Developer

**Deepesh Chaudhary**

IT Student · Web Developer · AI Enthusiast

Purbanchal University, Nepal

Interested in artificial intelligence, software engineering, and building practical technology solutions.

---

\<p align="center">
&#x20; \<img src="assets/flexabot-logo.png" alt="FlexaBot" width="100">
\</p>

\<h3 align="center">FlexaBot AI\</h3>

\<p align="center">
&#x20; \<strong>Think. Explore. Discover.\</strong>
&#x20; \<br>
&#x20; Built with curiosity and code. 🚀
\</p>
