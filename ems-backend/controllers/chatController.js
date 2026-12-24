import ChatMessage from '../models/ChatMessage.js';

// GET /api/chat?after=<isoDate>
export const getMessages = async (req, res) => {
  try {
    const { after, limit } = req.query;
    const maxLimit = Math.min(200, Math.max(20, parseInt(limit, 10) || 150));

    if (after) {
      const afterDate = new Date(after);
      if (!Number.isNaN(afterDate.getTime())) {
        const newer = await ChatMessage.find({ createdAt: { $gt: afterDate } })
          .sort({ createdAt: 1 })
          .limit(100)
          .lean();
        return res.json({ messages: newer });
      }
    }

    const latest = await ChatMessage.find({})
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();

    res.json({ messages: latest.reverse() });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load chat messages', error: err.message });
  }
};

// POST /api/chat
export const sendMessage = async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ message: 'Message cannot be empty.' });
    }
    if (text.length > 2000) {
      return res.status(400).json({ message: 'Message is too long (max 2000 characters).' });
    }

    const msg = await ChatMessage.create({
      senderId: req.user._id,
      senderName: req.user.name || req.user.email || 'Staff',
      senderRole: req.user.role || 'employee',
      senderEmployeeId: req.user.employeeId || '',
      senderDepartment: req.user.department || (req.user.role === 'admin' ? 'Admin' : ''),
      text
    });

    res.status(201).json({ success: true, message: msg });
  } catch (err) {
    res.status(500).json({ message: 'Failed to send message', error: err.message });
  }
};

// DELETE /api/chat/:id
export const deleteMessage = async (req, res) => {
  try {
    const msg = await ChatMessage.findById(req.params.id);
    if (!msg) return res.status(404).json({ message: 'Message not found.' });

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isOwner = String(msg.senderId) === String(req.user._id);
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'You can only delete your own messages.' });
    }

    await ChatMessage.findByIdAndDelete(req.params.id);
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete message', error: err.message });
  }
};
