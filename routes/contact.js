const express = require('express');
const router = express.Router();
const ContactMessage = require('../models/ContactMessage');

// POST /api/contact/messages - save contact message to MongoDB
router.post('/messages', async (req, res) => {
  try {
    const { email, topic, message } = req.body;

    if (!email || !topic || !message) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    if (message.length < 10) {
      return res.status(400).json({ error: 'Message must be at least 10 characters.' });
    }

    // Save to MongoDB
    const newMessage = new ContactMessage({
      email: email.toLowerCase().trim(),
      topic: topic.trim(),
      message: message.trim(),
      status: 'New'
    });

    await newMessage.save();
    console.log('Message saved to MongoDB:', newMessage._id);

    res.status(201).json({
      message: 'Message sent successfully. Thank you for contacting us!',
      messageId: newMessage._id
    });
  } catch (error) {
    console.error('Contact message error:', error);
    res.status(500).json({ error: 'Failed to send message. Please try again later.' });
  }
});

module.exports = router;
