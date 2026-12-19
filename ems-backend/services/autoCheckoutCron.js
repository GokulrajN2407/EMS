import Attendance from '../models/Attendance.js';

/**
 * Calculate working hours string (e.g. "8h 53m")
 */
const calculateWorkingHours = (checkIn, checkOut) => {
  const diffMs = new Date(checkOut) - new Date(checkIn);
  if (diffMs <= 0) return '0h 0m';
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
};

/**
 * Get 8:00 PM Date object for a given YYYY-MM-DD in the local/configured timezone (+05:30 / Asia/Kolkata by default)
 */
const get8PMDate = (dateStr) => {
  try {
    const targetISO = `${dateStr}T20:00:00+05:30`;
    const dateObj = new Date(targetISO);
    if (!isNaN(dateObj.getTime())) {
      return dateObj;
    }
  } catch (e) {
    console.error('Date parsing error:', e);
  }
  return new Date();
};

/**
 * Perform auto-checkout for open attendance records
 */
export const performAutoCheckOut = async () => {
  try {
    const now = new Date();
    console.log(`[Auto-Checkout] Running auto-checkout process at ${now.toISOString()}...`);

    // Find all attendance records where checkOut is null and status is 'Present'
    const openAttendances = await Attendance.find({
      checkOut: null,
      status: 'Present'
    });

    if (!openAttendances || openAttendances.length === 0) {
      console.log('[Auto-Checkout] No open attendance records found.');
      return { success: true, count: 0, message: 'No open records to check out.' };
    }

    let checkedOutCount = 0;

    for (const record of openAttendances) {
      // Calculate 8:00 PM of that attendance record date
      let checkoutTimestamp = get8PMDate(record.date);

      // If check-in happened after 8:00 PM, fall back to current time or checkIn + 1 min
      if (new Date(record.checkIn).getTime() >= checkoutTimestamp.getTime()) {
        checkoutTimestamp = now.getTime() > new Date(record.checkIn).getTime() ? now : new Date(record.checkIn.getTime() + 60000);
      }

      record.checkOut = checkoutTimestamp;
      record.workingHours = calculateWorkingHours(record.checkIn, checkoutTimestamp);
      record.status = 'Checked Out';
      record.isAutoCheckOut = true;
      
      if (!record.checkOutLocation || !record.checkOutLocation.address) {
        record.checkOutLocation = {
          address: 'Auto Checked Out at 8:00 PM'
        };
      }

      await record.save();
      checkedOutCount++;
    }

    console.log(`[Auto-Checkout] Successfully auto checked out ${checkedOutCount} employee(s).`);
    return {
      success: true,
      count: checkedOutCount,
      message: `Successfully auto checked out ${checkedOutCount} employee(s).`
    };
  } catch (error) {
    console.error('[Auto-Checkout] Error running auto checkout:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Start the scheduled Cron Job to run every day at 8:00 PM (20:00)
 */
export const startAutoCheckOutCron = async () => {
  const timezone = process.env.TIMEZONE || 'Asia/Kolkata';

  try {
    // Dynamic import to prevent crash if node-cron package was not yet installed
    const cronModule = await import('node-cron');
    const cron = cronModule.default || cronModule;

    cron.schedule('0 20 * * *', async () => {
      console.log(`[Cron Schedule] 8:00 PM triggered (${timezone}). Running auto check-out...`);
      await performAutoCheckOut();
    }, {
      timezone: timezone
    });

    console.log(`[Auto-Checkout Service] Scheduled daily 8:00 PM auto check-out job (Timezone: ${timezone}).`);
  } catch (err) {
    console.warn('[Auto-Checkout Service] node-cron not found or failed to load. Using fallback interval:', err.message);
    // Fallback interval check every 5 minutes
    setInterval(async () => {
      try {
        const nowHour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hour12: false }).format(new Date()), 10);
        const nowMin = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, minute: '2-digit' }).format(new Date()), 10);
        if (nowHour === 20 && nowMin < 5) {
          await performAutoCheckOut();
        }
      } catch (e) {}
    }, 5 * 60 * 1000);
  }

  // Run a startup sweep after 5 seconds to close any leftover open records from previous days
  setTimeout(async () => {
    try {
      const nowISTStr = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
      const nowISTHour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hour12: false }).format(new Date()), 10);

      // Query past dates or today if it's already >= 20:00
      const query = {
        checkOut: null,
        status: 'Present',
        $or: [
          { date: { $lt: nowISTStr } },
          ...(nowISTHour >= 20 ? [{ date: nowISTStr }] : [])
        ]
      };

      const pendingPast = await Attendance.find(query);
      if (pendingPast.length > 0) {
        console.log(`[Auto-Checkout] Found ${pendingPast.length} unclosed past/pending record(s) on startup. Processing auto check-out...`);
        for (const record of pendingPast) {
          let checkoutTimestamp = get8PMDate(record.date);
          if (new Date(record.checkIn).getTime() >= checkoutTimestamp.getTime()) {
            checkoutTimestamp = new Date(record.checkIn.getTime() + 60000);
          }
          record.checkOut = checkoutTimestamp;
          record.workingHours = calculateWorkingHours(record.checkIn, checkoutTimestamp);
          record.status = 'Checked Out';
          record.isAutoCheckOut = true;
          if (!record.checkOutLocation || !record.checkOutLocation.address) {
            record.checkOutLocation = { address: 'Auto Checked Out at 8:00 PM' };
          }
          await record.save();
        }
        console.log(`[Auto-Checkout] Closed ${pendingPast.length} unclosed attendance record(s).`);
      }
    } catch (e) {
      console.error('[Auto-Checkout] Startup check error:', e.message);
    }
  }, 5000);
};
