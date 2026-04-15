const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { requireLogin } = require('../middleware/auth');

// POST /api/auth/login - authenticate user with MongoDB
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Enter both your username and password.' });
    }

    const trimmedUsername = username.toLowerCase().trim();
    
    // Find user in MongoDB
    const user = await User.findOne({ username: trimmedUsername });
    
    if (!user) {
      return res.status(401).json({ error: 'Sorry, those credentials were not recognized.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Sorry, those credentials were not recognized.' });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();
    
    req.session.user = user.toJSON();
    res.json({
      message: 'Login successful',
      user: user.toJSON()
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login service error. Please try again later.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  try {
    req.session.destroy(err => {
      if (err) {
        return res.status(500).json({ error: 'Could not log out.' });
      }
      res.clearCookie('connect.sid');
      res.json({ message: 'Logged out successfully.' });
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed.' });
  }
});

// GET /api/auth/me - get current user
router.get('/me', requireLogin, (req, res) => {
  try {
    res.json({ user: req.session.user });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Could not retrieve user information.' });
  }
});

// POST /api/auth/register - register new member in MongoDB
router.post('/register', async (req, res) => {
  try {
    const { username, name, email, password, branch } = req.body;

    if (!username || !name || !email || !password || !branch) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const trimmedUsername = username.toLowerCase().trim();
    const trimmedEmail = email.toLowerCase().trim();

    // Check if user exists
    const existingUser = await User.findOne({
      $or: [
        { username: trimmedUsername },
        { email: trimmedEmail }
      ]
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Username or email already exists.' });
    }

    // Generate member ID
    const count = await User.countDocuments();
    const memberId = `CCB-MEM-${String(count + 1).padStart(3, '0')}`;

    // Create new user
    const user = new User({
      username: trimmedUsername,
      name: name.trim(),
      email: trimmedEmail,
      password,
      role: 'member',
      memberId,
      branch: branch.trim(),
      status: 'Pending',
      focus: '',
      portfolio: {
        stats: [
          { label: 'Savings balance', value: 'LKR 0.00', trend: 'New account' },
          { label: 'Outstanding loans', value: 'LKR 0.00', trend: 'No data' },
          { label: 'Projected dividends', value: 'LKR 0.00', trend: 'No data' }
        ],
        activities: [],
        tasks: [],
        documents: []
      }
    });

    await user.save();
    console.log('User registered in MongoDB:', trimmedUsername);

    res.status(201).json({
      message: 'Registration successful. Your account is pending approval.',
      memberId: user.memberId
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration service error. Please try again later.' });
  }
});

module.exports = router;
