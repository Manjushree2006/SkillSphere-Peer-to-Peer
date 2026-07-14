require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer'); // NEW

const app = express();

// CORS: same origin as your HTML server (python -m http.server 8000)
app.use(cors({
  origin: 'http://localhost:8000',
  credentials: true
}));
app.use(express.json());

// MySQL pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// Simple in‑memory “current user” for now (replace with real auth later)
let currentUserId = null;
let currentUserRole = null;

// --- Email setup (NEW) ---
const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendEmail(to, subject, html) {
  try {
    await mailer.sendMail({
      from: `"SkillSphere" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
  } catch (err) {
    console.error('Email send error', err);
  }
}

// ---- DB INIT (run once) ----
async function initTables() {
  const conn = await pool.getConnection();
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        student_id VARCHAR(50),
        email VARCHAR(150) UNIQUE,
        phone VARCHAR(50),
        branch VARCHAR(100),
        year VARCHAR(20),
        bio TEXT,
        role ENUM('Learner','Organizer','Both') DEFAULT 'Learner',
        credits INT DEFAULT 0,
        attended_count INT DEFAULT 0,
        contributed_count INT DEFAULT 0,
        password_hash VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        mentor_id INT NOT NULL,
        topic VARCHAR(255) NOT NULL,
        category VARCHAR(100),
        datetime DATETIME,
        type ENUM('online','physical') DEFAULT 'online',
        venue VARCHAR(255),
        cost INT DEFAULT 0,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (mentor_id) REFERENCES users(id)
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS enrollments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        session_id INT NOT NULL,
        user_id INT NOT NULL,
        present TINYINT(1) DEFAULT 0,
        badge VARCHAR(100),
        certificate_template_url VARCHAR(255),
        certificate_edit_url VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_enroll (session_id, user_id),
        FOREIGN KEY (session_id) REFERENCES sessions(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS feedback (
        id INT AUTO_INCREMENT PRIMARY KEY,
        session_id INT NOT NULL,
        user_id INT NOT NULL,
        rating INT NOT NULL,
        comment TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
    // UPDATED: chat_messages now includes session_id
    await conn.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        session_id INT NOT NULL,
        sender_id INT NOT NULL,
        sender_role ENUM('Learner','Organizer','Both') DEFAULT 'Learner',
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id),
        FOREIGN KEY (sender_id) REFERENCES users(id)
      )
    `);
  } finally {
    conn.release();
  }
}

// ---- API ROUTES ----

// Register user
app.post('/api/register', async (req, res) => {
  console.log('Incoming /api/register body:', req.body);
  const { name, student_id, email, phone, branch, year, bio, role } = req.body;

  try {
    const passwordPlain = 'password123';
    const passwordHash = await bcrypt.hash(passwordPlain, 10);

    const [result] = await pool.query(
      `INSERT INTO users (name, student_id, email, phone, branch, year, role, credits, bio, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, 120, ?, ?)`,
      [name, student_id, email, phone, branch, year, role || 'Learner', bio || '', passwordHash]
    );

    currentUserId = result.insertId;
    currentUserRole = role || 'Learner';
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [currentUserId]);
    res.json(rows[0]);
  } catch (err) {
    console.error('Error registering user >>>', err);
    res.status(500).send('Error registering user');
  }
});

// Login user (email + password)
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    if (!rows.length) {
      return res.status(400).send('Invalid email or password');
    }
    const user = rows[0];

    if (password !== 'password123') {
      return res.status(400).send('Invalid email or password');
    }

    currentUserId = user.id;
    currentUserRole = user.role;
    res.json({
      id: user.id,
      name: user.name,
      student_id: user.student_id,
      email: user.email,
      role: user.role,
      credits: user.credits,
      attended_count: user.attended_count,
      contributed_count: user.contributed_count
    });
  } catch (err) {
    console.error('Error logging in', err);
    res.status(500).send('Error logging in');
  }
});

// Current user
app.get('/api/me', async (req, res) => {
  try {
    if (!currentUserId) {
      return res.status(404).send('User not found');
    }
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [currentUserId]);
    if (!rows.length) return res.status(404).send('User not found');
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching user', err);
    res.status(500).send('Error fetching user');
  }
});

// List sessions (optional category filter)
app.get('/api/sessions', async (req, res) => {
  const { category } = req.query;
  try {
    let sql = `
      SELECT s.*, u.name AS mentor_name
      FROM sessions s
      JOIN users u ON s.mentor_id = u.id
    `;
    const params = [];
    if (category && category !== 'All Topics') {
      sql += ' WHERE s.category = ?';
      params.push(category);
    }
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching sessions', err);
    res.status(500).send('Error fetching sessions');
  }
});

// Create session
app.post('/api/sessions', async (req, res) => {
  const { topic, datetime, cost, category, type, venue, description } = req.body;
  try {
    const [result] = await pool.query(
      `INSERT INTO sessions (mentor_id, topic, datetime, cost, category, type, venue, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [currentUserId, topic, datetime, cost, category, type, venue, description || '']
    );
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS mentor_name
       FROM sessions s JOIN users u ON s.mentor_id = u.id
       WHERE s.id = ?`,
      [result.insertId]
    );
    res.json(rows[0]);
  } catch (err) {
    console.error('Error creating session', err);
    res.status(500).send('Error creating session');
  }
});

// Enroll (join session)
app.post('/api/enroll', async (req, res) => {
  const { session_id } = req.body;
  if (!currentUserId) {
    return res.status(400).send('No current user');
  }

  try {
    const [sessRows] = await pool.query(
      'SELECT cost, topic, datetime, venue FROM sessions WHERE id = ?',
      [session_id]
    );
    if (!sessRows.length) {
      return res.status(404).send('Session not found');
    }
    const session = sessRows[0];
    const cost = Number(session.cost || 0);

    const [userRows] = await pool.query(
      'SELECT name, email, credits FROM users WHERE id = ?',
      [currentUserId]
    );
    if (!userRows.length) {
      return res.status(404).send('User not found');
    }
    const user = userRows[0];
    const currentCredits = Number(user.credits || 0);

    if (currentCredits < cost) {
      return res.status(400).send('Not enough credits to join this session');
    }

    await pool.query(
      `INSERT IGNORE INTO enrollments (session_id, user_id) VALUES (?, ?)`,
      [session_id, currentUserId]
    );

    await pool.query(
      'UPDATE users SET credits = credits - ? WHERE id = ?',
      [cost, currentUserId]
    );

    res.sendStatus(200);

    // NEW: email confirmation for joining
    sendEmail(
      user.email,
      `You joined: ${session.topic}`,
      `<p>Hi ${user.name || 'Participant'},</p>
       <p>You have successfully joined the session <strong>${session.topic}</strong>.</p>
       <p>Date & time: ${session.datetime}<br>
          Venue: ${session.venue}</p>`
    );
  } catch (err) {
    console.error('Error enrolling', err);
    res.status(500).send('Error enrolling');
  }
});

// My sessions (joined and mentoring)
app.get('/api/my-sessions', async (req, res) => {
  if (!currentUserId) {
    return res.json([]);
  }
  try {
    const [rows] = await pool.query(
      `
      SELECT
        s.*,
        u.name AS mentor_name,
        CASE WHEN s.mentor_id = ? THEN 1 ELSE 0 END AS is_mentor,
        e.present AS attended,
        e.badge,
        e.certificate_template_url,
        e.certificate_edit_url
      FROM sessions s
      JOIN users u ON s.mentor_id = u.id
      LEFT JOIN enrollments e ON e.session_id = s.id AND e.user_id = ?
      WHERE s.mentor_id = ? OR e.user_id = ?
      `,
      [currentUserId, currentUserId, currentUserId, currentUserId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching my sessions', err);
    res.status(500).send('Error fetching my sessions');
  }
});

// Participants for attendance
app.get('/api/session-participants', async (req, res) => {
  const { session_id } = req.query;
  try {
    const [rows] = await pool.query(
      `
      SELECT u.id, u.name, u.student_id, e.present
      FROM enrollments e
      JOIN users u ON e.user_id = u.id
      WHERE e.session_id = ?
      `,
      [session_id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching participants', err);
    res.status(500).send('Error fetching participants');
  }
});

// Mark attendance
app.post('/api/attendance', async (req, res) => {
  const { session_id, student_id, present } = req.body;
  try {
    if (!currentUserId) {
      return res.status(401).send('Not logged in');
    }
    const [sessRows] = await pool.query(
      'SELECT mentor_id, topic, datetime FROM sessions WHERE id = ?',
      [session_id]
    );
    if (!sessRows.length) {
      return res.status(404).send('Session not found');
    }
    const session = sessRows[0];
    if (session.mentor_id !== currentUserId) {
      return res.status(403).send('Only the mentor can manage attendance');
    }

    const [uRows] = await pool.query(
      'SELECT id, name, email FROM users WHERE student_id = ?',
      [student_id]
    );
    if (!uRows.length) {
      return res.status(404).send('Student not found');
    }
    const learner = uRows[0];
    const userId = learner.id;

    const [enrRows] = await pool.query(
      'SELECT id FROM enrollments WHERE session_id = ? AND user_id = ?',
      [session_id, userId]
    );
    if (!enrRows.length) {
      return res.status(400).send('Learner is not enrolled in this session');
    }

    await pool.query(
      'UPDATE enrollments SET present = ? WHERE session_id = ? AND user_id = ?',
      [present ? 1 : 0, session_id, userId]
    );

    if (present) {
      const templateUrl = 'https://www.kapwing.com/explore/classic-blue-and-gold-award-certificate-template';
      const editUrl = 'https://www.kapwing.com/studio/editor/templates';

      await pool.query(
        `UPDATE enrollments 
         SET badge = 'Active Participant',
             certificate_template_url = ?,
             certificate_edit_url = ?
         WHERE session_id = ? AND user_id = ?`,
        [templateUrl, editUrl, session_id, userId]
      );

      // NEW: email when certificate is granted
      sendEmail(
        learner.email,
        `Congratulations! New certificate for ${session.topic}`,
        `<p>Hi ${learner.name || 'Learner'},</p>
         <p>Congratulations! You have received a new certificate for <strong>${session.topic}</strong>.</p>
         <p>You can view and download it from the Badges & Certificates section in SkillSphere.</p>`
      );
    } else {
      await pool.query(
        `UPDATE enrollments 
         SET badge = NULL,
             certificate_template_url = NULL,
             certificate_edit_url = NULL
         WHERE session_id = ? AND user_id = ?`,
        [session_id, userId]
      );
    }

    const [attRows] = await pool.query(
      'SELECT COUNT(*) AS attended_count FROM enrollments WHERE user_id = ? AND present = 1',
      [userId]
    );
    const attendedCount = attRows[0].attended_count || 0;

    const [contribRows] = await pool.query(
      `SELECT COUNT(DISTINCT s.id) AS contributed_count
       FROM sessions s
       JOIN enrollments e ON e.session_id = s.id
       WHERE s.mentor_id = ? AND e.present = 1`,
      [userId]
    );
    const contributedCount = contribRows[0].contributed_count || 0;

    await pool.query(
      'UPDATE users SET attended_count = ?, contributed_count = ? WHERE id = ?',
      [attendedCount, contributedCount, userId]
    );

    res.sendStatus(200);
  } catch (err) {
    console.error('Error marking attendance', err);
    res.status(500).send('Error marking attendance');
  }
});

// Badges & certificates for current user
app.get('/api/my-badges', async (req, res) => {
  if (!currentUserId) return res.status(401).send('Not logged in');
  try {
    const [rows] = await pool.query(
      `SELECT s.topic,
              s.datetime,
              s.venue,
              e.badge,
              e.certificate_template_url,
              e.certificate_edit_url
       FROM enrollments e
       JOIN sessions s ON e.session_id = s.id
       WHERE e.user_id = ? AND e.present = 1 AND e.badge IS NOT NULL`,
      [currentUserId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching badges', err);
    res.status(500).send('Error fetching badges');
  }
});

// Feedback POST
app.post('/api/feedback', async (req, res) => {
  const { session_id, rating, comments } = req.body;
  if (!currentUserId) {
    return res.status(400).send('No current user');
  }
  try {
    await pool.query(
      `INSERT INTO feedback (session_id, user_id, rating, comment)
       VALUES (?, ?, ?, ?)`,
      [session_id, currentUserId, rating, comments]
    );
    res.sendStatus(200);
  } catch (err) {
    console.error('Error submitting feedback', err);
    res.status(500).send('Error submitting feedback');
  }
});

// GET: mentor view feedback for a session
app.get('/api/feedback', async (req, res) => {
  const sessionId = req.query.session_id;
  if (!currentUserId) {
    return res.status(400).send('No current user');
  }
  try {
    const [rows] = await pool.query(
      `SELECT u.name AS learner_name, f.rating, f.comment AS comments
       FROM feedback f
       JOIN users u ON f.user_id = u.id
       WHERE f.session_id = ?`,
      [sessionId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error loading feedback', err);
    res.status(500).send('Error loading feedback');
  }
});

// Chat: send message (per session)
app.post('/api/chat', async (req, res) => {
  if (!currentUserId) return res.status(401).send('Not logged in');
  const { message, session_id } = req.body;
  if (!message || !message.trim()) return res.status(400).send('Empty message');
  if (!session_id) return res.status(400).send('Missing session_id');
  try {
    await pool.query(
      `INSERT INTO chat_messages (session_id, sender_id, sender_role, message)
       VALUES (?, ?, ?, ?)`,
      [session_id, currentUserId, currentUserRole || 'Learner', message.trim()]
    );
    res.sendStatus(200);
  } catch (err) {
    console.error('Error saving chat', err);
    res.status(500).send('Error saving chat');
  }
});

// Chat: list messages (per session)
app.get('/api/chat', async (req, res) => {
  if (!currentUserId) return res.status(401).send('Not logged in');
  const { session_id } = req.query;
  if (!session_id) return res.status(400).send('Missing session_id');
  try {
    const [rows] = await pool.query(
      `SELECT cm.message,
              cm.sender_role,
              u.name AS sender_name,
              cm.created_at
       FROM chat_messages cm
       JOIN users u ON cm.sender_id = u.id
       WHERE cm.session_id = ?
       ORDER BY cm.created_at ASC
       LIMIT 200`,
      [session_id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error loading chat', err);
    res.status(500).send('Error loading chat');
  }
});

// Logout
app.post('/api/logout', (req, res) => {
  currentUserId = null;
  currentUserRole = null;
  res.sendStatus(200);
});

const port = process.env.PORT || 5000;
initTables().then(() => {
  app.listen(port, () => console.log('Backend running on port', port));
});
