import dotenv from 'dotenv';
import { connectDB } from './config/db.js';
import Attendance from './models/Attendance.js';
import Employee from './models/Employee.js';
import { google } from 'googleapis';

dotenv.config();

const getDriveClient = () => {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN;

  if (clientId && clientSecret && refreshToken) {
    const oAuth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      'https://developers.google.com/oauthplayground'
    );
    oAuth2Client.setCredentials({ refresh_token: refreshToken });
    return google.drive({ version: 'v3', auth: oAuth2Client });
  }
  return null;
};

async function auditAttendancePhotos() {
  console.log('====================================================');
  console.log('🔍 ATTENDANCE & GOOGLE DRIVE PHOTO AUDIT');
  console.log('====================================================\n');

  await connectDB();

  // 1. Fetch all attendance records
  const records = await Attendance.find({}).sort({ date: -1, checkIn: -1 }).populate('employee', 'name employeeId department');
  console.log(`📊 Total Attendance Records in DB: ${records.length}\n`);

  if (records.length === 0) {
    console.log('⚠️ No attendance records found in database yet.');
  }

  let withDriveId = 0;
  let withLocalOnly = 0;
  let withoutPhoto = 0;

  records.forEach((rec, idx) => {
    const empName = rec.employee ? `${rec.employee.employeeId} - ${rec.employee.name}` : rec.employeeId;
    const photo = rec.checkInPhoto;
    console.log(`[${idx + 1}] Date: ${rec.date} | Time: ${rec.checkIn ? new Date(rec.checkIn).toLocaleTimeString() : 'N/A'} | Status: ${rec.status}`);
    console.log(`     Staff: ${empName} (${rec.department || 'N/A'})`);

    if (photo && photo.fileId && !photo.fileId.startsWith('LOCAL_')) {
      withDriveId++;
      console.log(`     📸 Drive File ID: ${photo.fileId}`);
      console.log(`     🌐 Drive URL: ${photo.driveUrl || 'N/A'}`);
      console.log(`     📁 File Name: ${photo.fileName || 'N/A'}`);
    } else if (photo && (photo.localPath || (photo.fileId && photo.fileId.startsWith('LOCAL_')))) {
      withLocalOnly++;
      console.log(`     💾 Local File Path: ${photo.localPath || 'N/A'}`);
      console.log(`     ⚠️ Note: Stored locally (Not synced to Google Drive yet)`);
    } else {
      withoutPhoto++;
      console.log(`     ❌ No photo recorded for this entry`);
    }
    console.log('');
  });

  console.log('----------------------------------------------------');
  console.log(`📈 Summary:`);
  console.log(`   - Uploaded to Google Drive: ${withDriveId}`);
  console.log(`   - Stored on Local Server:   ${withLocalOnly}`);
  console.log(`   - Without Photo:            ${withoutPhoto}`);
  console.log('----------------------------------------------------\n');

  // 2. Check Google Drive Root Folder
  console.log('🔍 Checking Google Drive Connection & Folder Structure...');
  const drive = getDriveClient();
  if (!drive) {
    console.log('❌ Google Drive credentials missing in .env!');
    process.exit(0);
  }

  try {
    const res = await drive.files.list({
      q: "mimeType = 'application/vnd.google-apps.folder' and trashed = false and (name = 'THE SM GROUPS Attendance' or name = 'THE SM GROUPS ID Cards')",
      fields: 'files(id, name)'
    });

    if (res.data.files && res.data.files.length > 0) {
      console.log('✅ Google Drive Root Folders Found:');
      for (const folder of res.data.files) {
        console.log(`   📂 "${folder.name}" (ID: ${folder.id})`);
        
        // List subfolders
        const subRes = await drive.files.list({
          q: `'${folder.id}' in parents and trashed = false`,
          fields: 'files(id, name, mimeType)'
        });
        if (subRes.data.files && subRes.data.files.length > 0) {
          subRes.data.files.forEach(sf => {
            const isDir = sf.mimeType === 'application/vnd.google-apps.folder';
            console.log(`      ${isDir ? '📁' : '📄'} ${sf.name}`);
          });
        }
      }
    } else {
      console.log('ℹ️ Root folders not created yet. They will be automatically created on the first check-in photo upload.');
    }
  } catch (err) {
    console.error('❌ Google Drive API Error:', err.message);
  }

  process.exit(0);
}

auditAttendancePhotos();
