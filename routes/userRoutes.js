const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'secretkey';

function authenticateToken(req, res, next) {
  const token = req.cookies?.token || req.headers?.authorization?.split(' ')[1];
  if (!token) {
    return res.redirect('/users/login');
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.redirect('/users/login');
    }

    req.user = user;
    next();
  });
}

router.get('/profile', authenticateToken, (req, res) =>{
  res.render('profile');
})

router.get('/register', (req, res) => {
  res.render('register', { error: null, success: null });
});

router.post('/register', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.render('register', {
      error: 'Username and password are required.',
      success: null,
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    await pool.query('INSERT INTO users (username, password) VALUES (?, ?)', [
      username,
      hashedPassword,
    ]);

    res.json({success: true});
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.render('register', { error: 'Username already exists.', success: null });
    }

    console.error('Registration error:', error);
    return res.render('register', {
      error: 'Unable to register. Please try again.',
      success: null,
    });
  }
});

router.get('/login', (req, res) => {
  res.render('login', { error: null });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.render('login', { error: 'Username and password are required.' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);

    if (!rows.length) {
      return res.json({success: false});
    }

    const user = rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.json({success: false});
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
      expiresIn: '2h',
    });

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 2 * 60 * 60 * 1000,
    });

    res.redirect('/users/dashboard');
  } catch (error) {
    console.error('Login error:', error);
    res.render('login', { error: 'Unable to login. Please try again.' });
  }
});

router.get('/dashboard', authenticateToken, (req, res) => {
  res.render('dashboard', { user: req.user });
});

router.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.redirect('/');
});

module.exports = router;