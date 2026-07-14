# SkillSphere – Peer-to-Peer Learning Platform 🎓🤝

SkillSphere is a **full-stack peer-to-peer learning platform** designed to help students learn collaboratively within a campus.  
The platform encourages a **give-and-take learning model**, where students earn credits by teaching others and spend credits to learn new skills.

This project is built as part of academic learning and demonstrates **frontend + backend integration**, database design, and REST API development.

---

##  Key Features

### 👨‍🎓 Learner Features
- Student registration and login
- Browse available learning sessions
- Join sessions using learning credits
- Participate in real-time session chat
- Submit feedback and ratings
- Earn badges and certificates
- Track learning credits and participation

### 🧑‍🏫 Mentor / Organizer Features
- Create and manage peer-learning sessions
- Mark attendance for sessions
- Earn credits for teaching
- View feedback from learners
- Automatically issue certificates to participants

---

## 🛠 Tech Stack

### Frontend
- HTML5
- CSS3
- JavaScript (Vanilla JS)
- Font Awesome Icons

### Backend
- Node.js
- Express.js
- MongoDB
- Nodemailer (email notifications)
- bcrypt (password hashing)
- dotenv (environment variables)

---

## 📂 Project Structure

```
SkillSphere-Peer-to-Peer/
│
├── GRP_P2P.html                # Frontend (UI & client-side logic)
│
├── skillssphere-backend/
│   ├── server.js               # Express backend server
│   ├── package.json
│   ├── package-lock.json
│   ├── .env                    # Environment variables (not committed)
│   └── node_modules/           # Dependencies (ignored in GitHub)
│
├── .gitignore
└── README.md
```

---

## ⚙️ Backend Setup Instructions

### 1️⃣ Install Dependencies
```bash
cd skillssphere-backend
npm install
```

### 2️⃣ Create `.env` File
Create a file named `.env` inside `skillssphere-backend` and add:

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=skillsphere

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_email_app_password
```

---

### 3️⃣ Start Backend Server
```bash
node server.js
```

Backend will run on:
```
http://localhost:5000
```

---

## 🌐 Frontend Setup

### Recommended Method
```bash
python -m http.server 8000
```

Then open in browser:
```
http://localhost:8000/GRP_P2P.html
```

This method avoids CORS issues and ensures smooth API communication.

---

## 🔑 Default Login Details

- **Default password for all newly registered users:**
```
password123
```

(Used only for prototype/demo purposes.)

---

## 📡 Major API Endpoints

| Method | Endpoint | Description |
|------|--------|------------|
| POST | `/api/register` | Register a new user |
| POST | `/api/login` | Login user |
| GET | `/api/me` | Fetch current user |
| GET | `/api/sessions` | List all sessions |
| POST | `/api/sessions` | Create a session |
| POST | `/api/enroll` | Join a session |
| GET | `/api/my-sessions` | User’s sessions |
| POST | `/api/attendance` | Mark attendance |
| POST | `/api/feedback` | Submit feedback |
| GET | `/api/my-badges` | View certificates |
| GET/POST | `/api/chat` | Session-based chat |

---

## 🧠 Core Concept

> **“To keep learning, you must also contribute.”**

SkillSphere promotes:
- Active student participation  
- Fair credit-based learning  
- Skill sharing within the campus  

---

## 📌 Project Status

✅ Fully functional prototype  
✅ Frontend + Backend integrated  
✅ Database connected  
🚧 Advanced authentication & deployment planned  

---

## 👩‍💻 Author

**Sakshi Singh**   
Interested in Web Development, AI & Software Engineering  

---

## 📜 License

This project is created for **academic and educational purposes only**.
