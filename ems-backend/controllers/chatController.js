import mongoose from 'mongoose';
import ChatMessage from '../models/ChatMessage.js';
import Employee from '../models/Employee.js';
import Admin from '../models/Admin.js';

const normDept = (val = '') => String(val || '').trim().toLowerCase();

const buildRoomKey = (user, roomType, target) => {
  const isAdmin = user.role === 'admin' || user.role === 'superadmin';
  const myId = String(user._id);

  if (roomType === 'team') {
    const deptName = isAdmin && target ? String(target).trim() : String(user.department || '').trim();
    if (!deptName) return { error: 'No department assigned for Team Chat.' };
    if (!isAdmin && target && normDept(target) !== normDept(user.department)) {
      return { error: 'You can only access your own team chat.' };
    }
    return { roomType: 'team', roomKey: `team:${normDept(deptName)}`, label: deptName };
  }

  if (roomType === 'direct') {
    const targetId = String(target || '').trim();
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return { error: 'Valid recipient ID is required for direct chat.' };
    }
    if (targetId === myId) {
      return { error: 'Cannot start a direct chat with yourself.' };
    }
    const pair = [myId, targetId].sort().join(':');
    return { roomType: 'direct', roomKey: `dm:${pair}`, recipientId: targetId };
  }

  return { roomType: 'global', roomKey: 'global' };
};

// GET /api/chat/contacts
export const getContacts = async (req, res) => {
  try {
    const myId = String(req.user._id);
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';

    const [employees, admins] = await Promise.all([
      Employee.find({ status: { $ne: 'Inactive' } })
        .select('_id name employeeId department designation role')
        .sort({ name: 1 })
        .lean(),
      Admin.find({})
        .select('_id name email role')
        .sort({ name: 1 })
        .lean()
    ]);

    const people = [];
    const seen = new Set();

    for (const a of admins) {
      const id = String(a._id);
      if (id === myId || seen.has(id)) continue;
      seen.add(id);
      people.push({
        _id: a._id,
        name: a.name || 'Admin',
        employeeId: 'ADMIN',
        department: 'Admin',
        designation: 'Administrator',
        role: 'admin'
      });
    }

    const deptSet = new Set();
    for (const e of employees) {
      if (e.department && String(e.department).trim()) {
        deptSet.add(String(e.department).trim());
      }
      const id = String(e._id);
      if (id === myId || seen.has(id)) continue;
      seen.add(id);
      people.push({
        _id: e._id,
        name: e.name,
        employeeId: e.employeeId || '',
        department: e.department || '',
        designation: e.designation || '',
        role: e.role || 'employee'
      });
    }

    const teams = isAdmin
      ? Array.from(deptSet).sort((a, b) => a.localeCompare(b))
      : req.user.department
      ? [String(req.user.department).trim()]
      : [];

    res.json({ teams, people });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load chat contacts', error: err.message });
  }
};

// GET /api/chat?roomType=global|team|direct&target=...&after=<isoDate>
export const getMessages = async (req, res) => {
  try {
    const { roomType = 'global', target = '', after, limit } = req.query;
    const resolved = buildRoomKey(req.user, roomType, target);
    if (resolved.error) {
      return res.status(403).json({ message: resolved.error });
    }

    // Legacy global messages created before roomKey existed match roomType global
    const baseFilter =
      resolved.roomType === 'global'
        ? { $or: [{ roomKey: 'global' }, { roomKey: { $exists: false } }] }
        : { roomKey: resolved.roomKey };

    const maxLimit = Math.min(200, Math.max(20, parseInt(limit, 10) || 150));

    if (after) {
      const afterDate = new Date(after);
      if (!Number.isNaN(afterDate.getTime())) {
        const newer = await ChatMessage.find({ ...baseFilter, createdAt: { $gt: afterDate } })
          .sort({ createdAt: 1 })
          .limit(100)
          .lean();
        return res.json({ messages: newer });
      }
    }

    const latest = await ChatMessage.find(baseFilter)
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
    const roomType = String(req.body?.roomType || 'global').trim();
    const target = String(req.body?.target || '').trim();

    if (!text) {
      return res.status(400).json({ message: 'Message cannot be empty.' });
    }
    if (text.length > 2000) {
      return res.status(400).json({ message: 'Message is too long (max 2000 characters).' });
    }

    const resolved = buildRoomKey(req.user, roomType, target);
    if (resolved.error) {
      return res.status(403).json({ message: resolved.error });
    }

    let recipientName = '';
    if (resolved.roomType === 'direct' && resolved.recipientId) {
      const emp = await Employee.findById(resolved.recipientId).select('name').lean();
      if (emp) recipientName = emp.name;
      else {
        const adm = await Admin.findById(resolved.recipientId).select('name').lean();
        if (adm) recipientName = adm.name;
      }
    }

    const msg = await ChatMessage.create({
      roomType: resolved.roomType,
      roomKey: resolved.roomKey,
      senderId: req.user._id,
      senderName: req.user.name || req.user.email || 'Staff',
      senderRole: req.user.role || 'employee',
      senderEmployeeId: req.user.employeeId || '',
      senderDepartment: req.user.department || (req.user.role === 'admin' ? 'Admin' : ''),
      recipientId: resolved.recipientId || null,
      recipientName,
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
