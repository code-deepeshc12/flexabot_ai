# 🤖 FlexaBot AI

\<h1 align="center">   \<img src="assets/flexabot-logo.png" alt="FlexaBot AI" width="320"> \</h1>

\<p align="center">   \<img src="[https://img.shields.io/badge/Status-Under%20Development-orange?style=flat-square](https://img.shields.io/badge/Status-Under%20Development-orange?style=flat-square)" alt="Development Status">   \<img src="[https://img.shields.io/badge/Frontend-HTML5%20%7C%20Tailwind%20CSS-blue?style=flat-square](https://img.shields.io/badge/Frontend-HTML5%20%7C%20Tailwind%20CSS-blue?style=flat-square)" alt="Frontend">   \<img src="[https://img.shields.io/badge/Backend-Node.js%20%7C%20Express-green?style=flat-square](https://img.shields.io/badge/Backend-Node.js%20%7C%20Express-green?style=flat-square)" alt="Backend">   \<img src="[https://img.shields.io/badge/Database-MySQL-blue?style=flat-square](https://img.shields.io/badge/Database-MySQL-blue?style=flat-square)" alt="Database">   \<img src="[https://img.shields.io/badge/AI-Powered-8B5CF6?style=flat-square](https://img.shields.io/badge/AI-Powered-8B5CF6?style=flat-square)" alt="AI Powered"> \</p>

\<p align="center">   \<strong>Beyond Conversations. Into Possibilities.\</strong> \</p>

\<p align="center">   Your intelligent AI companion for learning, creating, exploring, and discovering new possibilities. \</p>

---

FlexaBot AI is a web-based artificial intelligence chatbot designed to make intelligent assistance accessible through a simple, modern, and interactive conversational interface.

Built with a focus on usability, personalization, and extensibility, FlexaBot brings AI-powered conversations into one unified platform.

Ask questions, explore ideas, learn programming, understand complex topics, and interact with artificial intelligence through a streamlined chat experience.

**One platform. Endless questions. Smarter possibilities.**

## Preview

\<p align="center">   \<img src="assets/flexabot-preview\.png" alt="FlexaBot AI Application Preview" width="850"> \</p>

\<p align="center">   \<i>A modern conversational experience designed around simplicity and intelligence.\</i> \</p>

## Why FlexaBot?

Artificial intelligence is transforming the way people learn, work, create, and solve problems. However, accessing intelligent assistance should not require complicated tools or technical knowledge.

FlexaBot aims to bridge that gap.

- **Ask Anything:** Interact with AI using natural language.
- **Learn Without Limits:** Explore programming, technology, science, and general knowledge.
- **Think Creatively:** Brainstorm ideas, develop concepts, and explore possibilities.
- **Stay Organized:** Access a dedicated environment for conversational interactions.
- **Personalize Your Experience:** Manage your account and application preferences.

## Features

### 🧠 AI-Powered Conversations

- Interactive AI chatbot interface.
- Natural language communication.
- AI-generated responses.
- Support for educational and technical discussions.
- Foundation for contextual conversations.

### 🔐 Authentication & Accounts

- User registration.
- Secure login.
- Password hashing.
- JWT-based authentication.
- Protected backend routes.

### 💬 Chat Experience

- Dedicated conversational interface.
- User-friendly message interaction.
- Organized chat environment.
- Foundation for persistent conversation history.

### 🎨 Modern User Interface

- Clean and minimal design.
- Violet-inspired visual identity.
- Responsive layouts.
- Interactive navigation.
- Tailwind CSS styling.

### ⚙️ Application Settings

- Dedicated settings interface.
- User preferences.
- Theme customization foundation.
- Personalized application experience.

## Getting Started

Follow these instructions to run FlexaBot on your local machine.

### Requirements

Before installation, ensure that you have:

| Requirement | Purpose                 |
| ----------- | ----------------------- |
| Node.js     | Backend runtime         |
| npm         | Package management      |
| MySQL       | Database management     |
| Git         | Version control         |
| VS Code     | Recommended code editor |

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/YOUR-USERNAME/FlexaBot.git
```

```bash
cd FlexaBot
```

**2. Install backend dependencies**

```bash
cd backend
npm install
```

**3. Configure environment variables**

Create a `.env` file inside the `backend` directory.

Use `.env.example` as your configuration reference.

Example configuration:

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=flexabot

JWT_SECRET=your_secure_secret

OPENAI_API_KEY=your_api_key
```

Use the exact environment variable names required by the project's configuration.

**4. Set up the database**

Open MySQL or phpMyAdmin and create the database:

```sql
CREATE DATABASE flexabot;
```

Run the database initialization scripts provided in the repository.

**5. Start the backend server**

```bash
npm run dev
```

Alternatively:

```bash
node server.js
```

**6. Launch the frontend**

Open the frontend using VS Code Live Server or another local development server.

Visit the application's landing page in your browser.

You're ready to explore FlexaBot!

## How It Works

FlexaBot follows a client-server architecture that connects the frontend, backend, database, and AI service.

```mermaid
flowchart TD
    A["👤 User"] --> B["🌐 Frontend Interface"]
    B --> C["⚡ Express.js Backend"]
    C --> D["🔐 Authentication"]
    C --> E["🗄️ MySQL Database"]
    C --> F["🧠 AI Model API"]
    F --> C
    C --> B
    B --> A
```

### Conversation Workflow

1. A user enters a message in the chat interface.
2. The frontend sends the request to the backend.
3. The backend validates the request and user session.
4. The backend communicates with the configured AI service.
5. The AI generates a response.
6. The backend returns the response to the frontend.
7. FlexaBot displays the response in the conversation interface.

## Technology Stack

\<p align="center">   \<img src="[https://skillicons.dev/icons?i=html,tailwind,js,nodejs,express,mysql,git,github,vscode](https://skillicons.dev/icons?i=html,tailwind,js,nodejs,express,mysql,git,github,vscode)" alt="Technology Stack"> \</p>

| Technology   | Application               |
| ------------ | ------------------------- |
| HTML5        | Frontend structure        |
| Tailwind CSS | Interface styling         |
| JavaScript   | Frontend functionality    |
| Node.js      | Server-side runtime       |
| Express.js   | Backend framework         |
| MySQL        | Relational database       |
| JWT          | Authentication            |
| bcryptjs     | Password hashing          |
| dotenv       | Environment configuration |

## Project Structure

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
│   ├── flexabot-preview.png
│   └── screenshots/
│
├── .gitignore
└── README.md
```

*This is a representative structure. Refer to the actual repository for the current implementation.*

## API

FlexaBot uses RESTful API architecture for communication between the frontend and backend.

**Local API Base URL**

```text
http://localhost:5000
```

| Method | Endpoint      | Description   |
| ------ | ------------- | ------------- |
| GET    | `/`           | Server status |
| GET    | `/api/health` | Health check  |

Authentication, chat, conversation, and settings endpoints depend on the implemented backend routes.

## Security

Security is an important part of FlexaBot's architecture.

Current security technologies and practices include:

- Password hashing using bcryptjs.
- JWT-based authentication.
- Protected API routes.
- Environment variables for sensitive configuration.
- Backend-side request validation.
- Controlled communication with external AI services.

Never commit `.env` files, API keys, database passwords, or JWT secrets to GitHub.

## Development Roadmap

FlexaBot is an evolving project, with several opportunities for future improvements.

- [ ] Complete AI service integration.
- [ ] Persistent conversation storage.
- [ ] Conversation history management.
- [ ] Context-aware AI memory.
- [ ] Message regeneration.
- [ ] Conversation search.
- [ ] Markdown response rendering.
- [ ] Code syntax highlighting.
- [ ] File and document analysis.
- [ ] Web-assisted AI research.
- [ ] AI personalization.
- [ ] Improved mobile experience.
- [ ] Production deployment.

## Contributing

Contributions, suggestions, and improvements are welcome.

If you're interested in AI, web development, or conversational systems, you're welcome to explore the project.

1. Fork the repository.
2. Create a new feature branch.
3. Make your changes.
4. Commit your improvements.
5. Submit a Pull Request.

## About the Developer

**Deepesh Chaudhary**

IT Student | Web Developer | AI Enthusiast

Purbanchal University, Nepal

Interested in artificial intelligence, software engineering, emerging technologies, and building practical digital solutions.

---

\<p align="center">   \<img src="assets/flexabot-logo.png" alt="FlexaBot AI" width="180"> \</p>

\<h2 align="center">🤖 FlexaBot AI\</h2>

\<p align="center">   \<strong>Beyond Conversations. Into Possibilities.\</strong> \</p>

\<p align="center">   Explore ideas. Discover knowledge. Think beyond limits. \</p>

\<p align="center">
&#x20; Built with curiosity, creativity, and code. 🚀
\</p>
