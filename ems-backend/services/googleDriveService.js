import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

const ROOT_FOLDER_NAME = 'THE SM GROUPS Attendance';
const ID_CARDS_ROOT_FOLDER = 'THE SM GROUPS ID Cards';

/**
 * Initialize Google Drive Client dynamically at runtime
 */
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

/**
 * Search or create a folder in Google Drive by name under a parent folder
 */
const getOrCreateDriveFolder = async (drive, folderName, parentId = null) => {
  if (!drive) return null;

  try {
    let query = `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    if (parentId) {
      query += ` and '${parentId}' in parents`;
    }

    const res = await drive.files.list({
      q: query,
      fields: 'files(id, name)',
      spaces: 'drive'
    });

    if (res.data.files && res.data.files.length > 0) {
      return res.data.files[0].id;
    }

    // Create new folder
    const fileMetadata = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId && { parents: [parentId] })
    };

    const folder = await drive.files.create({
      requestBody: fileMetadata,
      fields: 'id'
    });

    return folder.data.id;
  } catch (err) {
    console.error(`Google Drive Folder Error [${folderName}]:`, err.message);
    return null;
  }
};

/**
 * Upload Check-In Photo to Google Drive & Save Local Copy
 * Folder Hierarchy:
 * THE SM GROUPS Attendance / [Department] / [Staff ID - Name] / [YYYY-MM-DD] / [FILE.jpg]
 */
export const uploadCheckInPhoto = async ({
  fileBuffer,
  fileName,
  mimeType,
  department = 'General',
  employeeId,
  employeeName,
  dateStr
}) => {
  const sanitizedEmployeeFolder = `${employeeId} - ${employeeName.replace(/[/\\?%*:|"<>]/g, '')}`;
  const sanitizedDept = (department || 'General').replace(/[/\\?%*:|"<>]/g, '').trim();

  let driveFileId = null;
  let driveWebUrl = null;
  let deduplicated = false;
  let driveStatus = 'uploaded';

  // Upload to Google Drive Only (with filename deduplication check)
  const drive = getDriveClient();
  if (drive) {
    try {
      // Step A: Root Folder ("THE SM GROUPS Attendance")
      const rootId = await getOrCreateDriveFolder(drive, ROOT_FOLDER_NAME);

      // Step B: Department Folder (e.g. "Software")
      const deptId = await getOrCreateDriveFolder(drive, sanitizedDept, rootId);

      // Step C: Staff ID - Name Folder (e.g. "TSMC006 - DHANUSH K")
      const empFolderId = await getOrCreateDriveFolder(drive, sanitizedEmployeeFolder, deptId);

      // Step D: Date Folder (e.g. "2026-10-01")
      const dateFolderId = await getOrCreateDriveFolder(drive, dateStr, empFolderId);

      // Target parent folder for file
      const parentTarget = dateFolderId || empFolderId || deptId || rootId;

      // Deduplication Guard: check if fileName already exists in target folder
      if (parentTarget && fileName) {
        const safeFileName = fileName.replace(/'/g, "\\'");
        const existingCheck = await drive.files.list({
          q: `name = '${safeFileName}' and '${parentTarget}' in parents and trashed = false`,
          fields: 'files(id, name)',
          spaces: 'drive',
          pageSize: 1
        });
        if (existingCheck.data.files && existingCheck.data.files.length > 0) {
          driveFileId = existingCheck.data.files[0].id;
          driveWebUrl = `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1024`;
          deduplicated = true;
          driveStatus = 'deduplicated';
          console.log(`✓ Deduplicated Drive photo reused: [${fileName}] (ID: ${driveFileId})`);
        }
      }

      if (!driveFileId) {
        const fileMetadata = {
          name: fileName,
          ...(parentTarget && { parents: [parentTarget] })
        };

        const { Readable } = await import('stream');
        const media = {
          mimeType: mimeType || 'image/jpeg',
          body: Readable.from(fileBuffer)
        };

        const uploadedFile = await drive.files.create({
          requestBody: fileMetadata,
          media: media,
          fields: 'id, webViewLink, webContentLink'
        });

        driveFileId = uploadedFile.data.id;

        // Make photo viewable
        try {
          await drive.permissions.create({
            fileId: driveFileId,
            requestBody: { role: 'reader', type: 'anyone' }
          });
        } catch (pErr) {
          console.warn('Drive permission warning:', pErr.message);
        }

        driveWebUrl = `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1024`;
        console.log(`✓ Attendance photo saved to Google Drive: [${sanitizedDept} -> ${sanitizedEmployeeFolder} -> ${dateStr} -> ${fileName}] (ID: ${driveFileId})`);
      }

    } catch (err) {
      console.error('❌ Google Drive Photo Upload Error:', err.message);
      throw new Error('Failed to upload attendance photo to Google Drive: ' + err.message);
    }
  } else {
    throw new Error('Google Drive client is not configured.');
  }

  return {
    fileId: driveFileId,
    fileName: fileName,
    driveUrl: driveWebUrl,
    localPath: null,
    deduplicated,
    driveStatus
  };
};

/**
 * Find folder in Google Drive by exact name or search criteria
 */
const findDriveFolder = async (drive, folderName, parentId = null) => {
  if (!drive) return null;
  try {
    let query = `mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    if (folderName) {
      query += ` and name = '${folderName.replace(/'/g, "\\'")}'`;
    }
    if (parentId) {
      query += ` and '${parentId}' in parents`;
    }
    const res = await drive.files.list({
      q: query,
      fields: 'files(id, name)',
      spaces: 'drive'
    });
    if (res.data.files && res.data.files.length > 0) {
      return res.data.files[0].id;
    }
    return null;
  } catch (err) {
    return null;
  }
};

/**
 * Find employee folder by employeeId prefix
 */
const findEmployeeFolder = async (drive, employeeId, parentId = null) => {
  if (!drive || !employeeId) return null;
  try {
    let query = `mimeType = 'application/vnd.google-apps.folder' and name contains '${employeeId.replace(/'/g, "\\'")}' and trashed = false`;
    if (parentId) {
      query += ` and '${parentId}' in parents`;
    }
    const res = await drive.files.list({
      q: query,
      fields: 'files(id, name)',
      spaces: 'drive'
    });
    if (res.data.files && res.data.files.length > 0) {
      return res.data.files[0].id;
    }
    return null;
  } catch (err) {
    return null;
  }
};

/**
 * Get Google Drive File Stream for viewing photo (Strictly Google Drive + Auto-Detect)
 */
export const getPhotoStream = async (attendanceRecord) => {
  // Local disk fallback if saved locally in uploads/attendance
  const localPath = attendanceRecord.checkInPhoto?.localPath;
  if (localPath && fs.existsSync(localPath) && !attendanceRecord.checkInPhoto?.fileId) {
    return { stream: fs.createReadStream(localPath), contentType: 'image/jpeg' };
  }

  const drive = getDriveClient();
  if (!drive) {
    if (localPath && fs.existsSync(localPath)) {
      return { stream: fs.createReadStream(localPath), contentType: 'image/jpeg' };
    }
    throw new Error('Google Drive client is not configured.');
  }

  let fileId = attendanceRecord.checkInPhoto?.fileId;
  let validFile = false;

  // 1. If we have a fileId that is not LOCAL_, test if it exists and is not trashed
  if (fileId && !fileId.startsWith('LOCAL_')) {
    try {
      const meta = await drive.files.get({
        fileId,
        fields: 'id, trashed, thumbnailLink'
      });
      if (meta.data && !meta.data.trashed) {
        validFile = true;
      }
    } catch (err) {
      validFile = false;
    }
  }

  // 2. If not valid/found, automatically look inside the Drive folder for this Date!
  if (!validFile) {
    try {
      const rootId = await findDriveFolder(drive, ROOT_FOLDER_NAME);
      if (rootId) {
        const sanitizedDept = (attendanceRecord.department || 'General').replace(/[/\\?%*:|"<>]/g, '').trim();
        const deptId = await findDriveFolder(drive, sanitizedDept, rootId);
        
        const empId = attendanceRecord.employeeId || '';
        let empFolderId = deptId ? await findEmployeeFolder(drive, empId, deptId) : null;
        if (!empFolderId) {
          empFolderId = await findEmployeeFolder(drive, empId, null);
        }

        if (empFolderId) {
          const dateFolderId = await findDriveFolder(drive, attendanceRecord.date, empFolderId);
          const targetFolderId = dateFolderId || empFolderId;

          // Search for any image file in this date folder
          const filesRes = await drive.files.list({
            q: `'${targetFolderId}' in parents and mimeType contains 'image/' and trashed = false`,
            fields: 'files(id, name, mimeType, thumbnailLink, createdTime)',
            orderBy: 'createdTime desc',
            pageSize: 1
          });

          if (filesRes.data.files && filesRes.data.files.length > 0) {
            const foundFile = filesRes.data.files[0];
            fileId = foundFile.id;
            validFile = true;
            console.log(`✓ Auto-detected photo in Google Drive folder: [${foundFile.name}] (ID: ${fileId})`);

            // Update MongoDB record so future queries know the latest fileId
            try {
              const Attendance = (await import('../models/Attendance.js')).default;
              await Attendance.findByIdAndUpdate(attendanceRecord._id, {
                'checkInPhoto.fileId': fileId,
                'checkInPhoto.fileName': foundFile.name,
                'checkInPhoto.driveUrl': `https://drive.google.com/thumbnail?id=${fileId}&sz=w1024`
              });
            } catch (dbErr) {
              console.warn('DB update note for auto-detected photo:', dbErr.message);
            }
          }
        }
      }
    } catch (searchErr) {
      console.error('Drive folder auto-search error:', searchErr.message);
    }
  }

  if (!validFile || !fileId) {
    if (localPath && fs.existsSync(localPath)) {
      return { stream: fs.createReadStream(localPath), contentType: 'image/jpeg' };
    }
    throw new Error('Attendance photo was not found in Google Drive.');
  }

  // Step 1: High-Speed Web Thumbnail from Drive
  try {
    const meta = await drive.files.get({
      fileId,
      fields: 'id, thumbnailLink'
    });

    if (meta.data.thumbnailLink) {
      const highResUrl = meta.data.thumbnailLink.replace(/=s\d+/, '=s1200');
      const token = (await drive.context._options.auth.getAccessToken()).token;
      const thumbRes = await fetch(highResUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (thumbRes.ok && thumbRes.body) {
        const { Readable } = await import('stream');
        const nodeStream = Readable.fromWeb(thumbRes.body);
        return { stream: nodeStream, contentType: 'image/jpeg' };
      }
    }
  } catch (thumbErr) {
    console.warn('Fast thumbnail fetch fallback:', thumbErr.message);
  }

  // Step 2: Full file stream from Google Drive
  const response = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );
  return { stream: response.data, contentType: 'image/jpeg' };
};

/**
 * Upload ID Card Image to Google Drive
 * Folder Structure:
 * THE SM GROUPS ID Cards / [Department] / [EMP001 - John Doe].png
 */
export const uploadIDCardToDrive = async ({
  base64Data,
  employeeId,
  employeeName,
  department
}) => {
  const drive = getDriveClient();
  if (!drive) {
    console.warn('Google Drive not configured — skipping ID card Drive upload');
    return null;
  }

  try {
    // Convert base64 to Buffer
    const matches = base64Data.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
    if (!matches) throw new Error('Invalid base64 image data');
    const mimeType = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    const fileName = `${employeeId} - ${employeeName.replace(/[/\\?%*:|"<>]/g, '')}.${ext}`;

    // Get or create root ID Cards folder
    const rootId = await getOrCreateDriveFolder(drive, ID_CARDS_ROOT_FOLDER);
    // Get or create Department subfolder
    const deptId = await getOrCreateDriveFolder(drive, department || 'General', rootId);

    // Check if file already exists (to update it)
    const existing = await drive.files.list({
      q: `name = '${fileName.replace(/'/g, "\\'")}'  and '${deptId}' in parents and trashed = false`,
      fields: 'files(id)'
    });

    const { Readable } = await import('stream');
    const bodyStream = Readable.from(buffer);

    let uploadedFile;
    if (existing.data.files?.length > 0) {
      // Update existing file
      uploadedFile = await drive.files.update({
        fileId: existing.data.files[0].id,
        media: { mimeType, body: bodyStream },
        fields: 'id, webViewLink, webContentLink'
      });
    } else {
      // Create new file
      uploadedFile = await drive.files.create({
        requestBody: { name: fileName, parents: [deptId] },
        media: { mimeType, body: bodyStream },
        fields: 'id, webViewLink, webContentLink'
      });
    }

    // Make the file publicly viewable
    await drive.permissions.create({
      fileId: uploadedFile.data.id,
      requestBody: { role: 'reader', type: 'anyone' }
    });

    // Return embeddable thumbnail URL (works reliably in <img> tags)
    const fileId = uploadedFile.data.id;
    const driveUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1024`;
    console.log(`✓ ID Card uploaded to Google Drive [${fileName}]: ${driveUrl}`);
    return driveUrl;

  } catch (err) {
    console.error('Google Drive ID Card Upload Error:', err.message);
    return null;
  }
};

