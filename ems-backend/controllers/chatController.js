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
        .select('_id name employeeId department designation role profilePhoto')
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
        role: 'admin',
        profilePhoto: ''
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
        role: e.role || 'employee',
        profilePhoto: e.profilePhoto || ''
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
        const [newer, myReceipts] = await Promise.all([
          ChatMessage.find({ ...baseFilter, createdAt: { $gt: afterDate } })
            .sort({ createdAt: 1 })
            .limit(100)
            .lean(),
          ChatMessage.find({ ...baseFilter, senderId: req.user._id })
            .sort({ createdAt: -1 })
            .limit(60)
            .select('_id readBy')
            .lean()
        ]);
        return res.json({ messages: newer, readReceipts: myReceipts });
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
      text,
      readBy: [req.user._id]
    });

    res.status(201).json({ success: true, message: msg });
  } catch (err) {
    res.status(500).json({ message: 'Failed to send message', error: err.message });
  }
};

// GET /api/chat/summary — last message & unread badge count per accessible room
export const getSummary = async (req, res) => {
  try {
    const myId = String(req.user._id);
    const myObjId = new mongoose.Types.ObjectId(myId);
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';

    const accessibleOr = [
      { roomKey: 'global' },
      { roomKey: { $exists: false } },
      { roomType: 'direct', senderId: myObjId },
      { roomType: 'direct', recipientId: myObjId }
    ];

    if (isAdmin) {
      accessibleOr.push({ roomType: 'team' });
    } else if (req.user.department && String(req.user.department).trim()) {
      accessibleOr.push({ roomKey: `team:${normDept(req.user.department)}` });
    }

    const matchStage = { $or: accessibleOr };

    const [lastMsgs, unreadAgg] = await Promise.all([
      ChatMessage.aggregate([
        { $match: matchStage },
        {
          $addFields: {
            effectiveRoomKey: { $ifNull: ['$roomKey', 'global'] }
          }
        },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$effectiveRoomKey',
            lastMessage: {
              $first: {
                _id: '$_id',
                text: '$text',
                senderId: '$senderId',
                senderName: '$senderName',
                createdAt: '$createdAt',
                roomType: '$roomType'
              }
            }
          }
        }
      ]),
      ChatMessage.aggregate([
        {
          $match: {
            $and: [
              matchStage,
              { senderId: { $ne: myObjId } },
              { readBy: { $ne: myObjId } }
            ]
          }
        },
        {
          $addFields: {
            effectiveRoomKey: { $ifNull: ['$roomKey', 'global'] }
          }
        },
        {
          $group: {
            _id: '$effectiveRoomKey',
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const rooms = {};
    for (const item of lastMsgs) {
      rooms[item._id] = {
        lastMessage: item.lastMessage,
        unreadCount: 0
      };
    }

    let totalUnread = 0;
    for (const item of unreadAgg) {
      if (!rooms[item._id]) {
        rooms[item._id] = { lastMessage: null, unreadCount: 0 };
      }
      rooms[item._id].unreadCount = item.count;
      totalUnread += item.count;
    }

    res.json({ rooms, totalUnread });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load chat summary', error: err.message });
  }
};

// PATCH /api/chat/read
export const markRoomRead = async (req, res) => {
  try {
    const roomType = String(req.body?.roomType || 'global').trim();
    const target = String(req.body?.target || '').trim();
    const resolved = buildRoomKey(req.user, roomType, target);
    if (resolved.error) {
      return res.status(403).json({ message: resolved.error });
    }

    const baseFilter =
      resolved.roomType === 'global'
        ? { $or: [{ roomKey: 'global' }, { roomKey: { $exists: false } }] }
        : { roomKey: resolved.roomKey };

    const result = await ChatMessage.updateMany(
      {
        ...baseFilter,
        senderId: { $ne: req.user._id },
        readBy: { $ne: req.user._id }
      },
      {
        $addToSet: { readBy: req.user._id }
      }
    );

    res.json({ success: true, modifiedCount: result.modifiedCount || 0 });
  } catch (err) {
    res.status(500).json({ message: 'Failed to mark messages read', error: err.message });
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
