const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ContactMessage = require('../models/ContactMessage');
const { requireAdmin } = require('../middleware/auth');

// GET /api/admin/users - list all users from MongoDB
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const { status, q } = req.query;

    let filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { username: regex },
        { branch: regex }
      ];
    }

    const users = await User.find(filter).select('-password').sort({ createdAt: -1 });

    // Count totals
    let counts = { Active: 0, Pending: 0, Suspended: 0 };
    const totalCounts = await User.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    totalCounts.forEach(item => {
      if (counts.hasOwnProperty(item._id)) {
        counts[item._id] = item.count;
      }
    });

    res.json({ users, counts });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Could not retrieve users.' });
  }
});

// PUT /api/admin/users/:id/status - update user status
router.put('/users/:id/status', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['Active', 'Pending', 'Suspended'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ message: 'Status updated.', user });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ error: 'Could not update status.' });
  }
});

// DELETE /api/admin/users/:id - delete user
router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Prevent deleting yourself
    if (user._id.toString() === req.session.user._id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ message: 'User deleted.' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Could not delete user. Database service unavailable.' });
  }
});

// PUT /api/admin/users/:id/role - change user role
router.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    const allowed = ['admin', 'member'];

    if (!allowed.includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ message: 'Role updated.', user });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: 'Could not update role. Database service unavailable.' });
  }
});

// POST /api/admin/users - create user (admin creates)
router.post('/users', requireAdmin, async (req, res) => {
  try {
    const { username, name, email, password, branch, role, status, focus } = req.body;

    if (!username || !name || !email || !password || !branch) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const existingUser = await User.findOne({
      $or: [
        { username: username.toLowerCase().trim() },
        { email: email.toLowerCase().trim() }
      ]
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Username or email already exists.' });
    }

    const count = await User.countDocuments();
    const memberId = role === 'admin'
      ? `CCB-ADM-${String(count + 1).padStart(2, '0')}`
      : `CCB-MEM-${String(count + 1).padStart(3, '0')}`;

    const user = new User({
      username: username.toLowerCase().trim(),
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: role || 'member',
      memberId,
      branch: branch.trim(),
      status: status || 'Active',
      focus: focus || '',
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
    res.status(201).json({ message: 'User created.', user: user.toJSON() });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: 'Could not create user. Database service unavailable.' });
  }
});

// GET /api/admin/messages - retrieve contact messages from MongoDB
router.get('/messages', requireAdmin, async (req, res) => {
  try {
    const { status, q } = req.query;

    let filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { email: regex },
        { topic: regex },
        { message: regex }
      ];
    }

    const messages = await ContactMessage.find(filter).sort({ createdAt: -1 });
    console.log('Messages loaded from MongoDB:', messages.length);

    res.json({ messages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Could not retrieve messages.' });
  }
});

// PUT /api/admin/messages/:id/status - update message status in MongoDB
router.put('/messages/:id/status', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['New', 'Read', 'Replied'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    const message = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!message) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    console.log('Message status updated in MongoDB:', message._id);
    res.json({ message: 'Status updated.', data: message });
  } catch (error) {
    console.error('Update message status error:', error);
    res.status(500).json({ error: 'Could not update message status.' });
  }
});

module.exports = router;
