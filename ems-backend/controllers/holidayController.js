import Holiday from '../models/Holiday.js';
import ActivityLog from '../models/ActivityLog.js';

/**
 * @desc    Get all holidays (optionally filtered by year or date range)
 * @route   GET /api/holidays
 * @access  Private (Admin & Employee)
 */
export const getHolidays = async (req, res) => {
  try {
    const { year, month, startDate, endDate } = req.query;
    const query = {};

    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    } else if (year && month !== undefined) {
      const mStr = String(Number(month) + 1).padStart(2, '0');
      query.date = { $regex: `^${year}-${mStr}` };
    } else if (year) {
      query.date = { $regex: `^${year}` };
    }

    const holidays = await Holiday.find(query).sort({ date: 1 }).lean();
    res.json(holidays);
  } catch (error) {
    console.error('Fetch Holidays Error:', error);
    res.status(500).json({ message: 'Server error fetching holidays: ' + error.message });
  }
};

/**
 * @desc    Create a new holiday
 * @route   POST /api/holidays
 * @access  Private (Admin Only)
 */
export const createHoliday = async (req, res) => {
  try {
    const { name, date, type = 'Company Holiday', description = '' } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Holiday name is required.' });
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      return res.status(400).json({ message: 'Valid date in YYYY-MM-DD format is required.' });
    }

    const cleanDate = date.trim();
    const cleanName = name.trim();

    // Check if a holiday already exists on this date
    const existing = await Holiday.findOne({ date: cleanDate });
    if (existing) {
      return res.status(400).json({
        message: `A holiday is already scheduled on ${cleanDate}: "${existing.name}". Please edit the existing entry or choose another date.`
      });
    }

    const adminName = req.user?.name || req.user?.email || 'Admin';

    const holiday = await Holiday.create({
      name: cleanName,
      date: cleanDate,
      type: type || 'Company Holiday',
      description: (description || '').trim(),
      createdBy: adminName
    });

    // Activity Log
    try {
      await ActivityLog.create({
        action: 'ADD_HOLIDAY',
        performedBy: `Admin: ${adminName}`,
        description: `Added holiday "${cleanName}" on ${cleanDate} (${type}). Employees are excused from absence on this day.`
      });
    } catch (logErr) {
      console.warn('ActivityLog error on createHoliday:', logErr.message);
    }

    res.status(201).json(holiday);
  } catch (error) {
    console.error('Create Holiday Error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'A holiday on this date already exists.' });
    }
    res.status(500).json({ message: 'Server error creating holiday: ' + error.message });
  }
};

/**
 * @desc    Update an existing holiday
 * @route   PUT /api/holidays/:id
 * @access  Private (Admin Only)
 */
export const updateHoliday = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, date, type, description } = req.body;

    const holiday = await Holiday.findById(id);
    if (!holiday) {
      return res.status(404).json({ message: 'Holiday not found.' });
    }

    if (date && date.trim() !== holiday.date) {
      const cleanDate = date.trim();
      const existing = await Holiday.findOne({ date: cleanDate, _id: { $ne: id } });
      if (existing) {
        return res.status(400).json({
          message: `Another holiday already exists on ${cleanDate}: "${existing.name}".`
        });
      }
      holiday.date = cleanDate;
    }

    if (name && name.trim()) {
      holiday.name = name.trim();
    }
    if (type) {
      holiday.type = type;
    }
    if (description !== undefined) {
      holiday.description = (description || '').trim();
    }

    await holiday.save();

    const adminName = req.user?.name || req.user?.email || 'Admin';
    try {
      await ActivityLog.create({
        action: 'UPDATE_HOLIDAY',
        performedBy: `Admin: ${adminName}`,
        description: `Updated holiday "${holiday.name}" on ${holiday.date}.`
      });
    } catch (logErr) {
      console.warn('ActivityLog error on updateHoliday:', logErr.message);
    }

    res.json(holiday);
  } catch (error) {
    console.error('Update Holiday Error:', error);
    res.status(500).json({ message: 'Server error updating holiday: ' + error.message });
  }
};

/**
 * @desc    Delete a holiday
 * @route   DELETE /api/holidays/:id
 * @access  Private (Admin Only)
 */
export const deleteHoliday = async (req, res) => {
  try {
    const { id } = req.params;
    const holiday = await Holiday.findById(id);

    if (!holiday) {
      return res.status(404).json({ message: 'Holiday not found.' });
    }

    const { name, date } = holiday;
    await Holiday.findByIdAndDelete(id);

    const adminName = req.user?.name || req.user?.email || 'Admin';
    try {
      await ActivityLog.create({
        action: 'DELETE_HOLIDAY',
        performedBy: `Admin: ${adminName}`,
        description: `Deleted holiday "${name}" previously set on ${date}.`
      });
    } catch (logErr) {
      console.warn('ActivityLog error on deleteHoliday:', logErr.message);
    }

    res.json({ message: `Holiday "${name}" on ${date} removed successfully.` });
  } catch (error) {
    console.error('Delete Holiday Error:', error);
    res.status(500).json({ message: 'Server error deleting holiday: ' + error.message });
  }
};
