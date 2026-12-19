import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import NpcDocument from '../models/NpcDocument.js';
import Employee from '../models/Employee.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const NPC_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'npc_documents');
if (!fs.existsSync(NPC_UPLOAD_DIR)) {
  fs.mkdirSync(NPC_UPLOAD_DIR, { recursive: true });
}

/**
 * Upload or Replace NPC (Non Pending Certificate) Document
 * Route: POST /api/npc-documents/upload
 * Access: Protected (Employee or Admin)
 */
export const uploadNpcDocument = async (req, res) => {
  try {
    let targetEmployeeId = req.user.employeeId;
    
    // If admin is uploading on behalf of a specific employee
    if (req.user.role === 'admin' && req.body.employeeId) {
      targetEmployeeId = req.body.employeeId;
    }

    if (!targetEmployeeId) {
      return res.status(400).json({ message: 'Employee ID is required for upload.' });
    }

    const employee = await Employee.findOne({ employeeId: targetEmployeeId });
    if (!employee) {
      return res.status(404).json({ message: `Employee with ID ${targetEmployeeId} not found.` });
    }

    let fileUrl = '';
    let fileName = '';
    let originalFilename = '';
    let fileSize = 0;
    let fileType = 'application/pdf';

    // 1. From Multer upload
    if (req.file) {
      fileName = req.file.filename;
      originalFilename = req.file.originalname;
      fileSize = req.file.size;
      fileType = req.file.mimetype || 'application/pdf';
      fileUrl = `/api/npc-documents/file/${fileName}`;
    } 
    // 2. Base64 fallback (if sent as JSON payload)
    else if (req.body.fileBase64 && req.body.originalFilename) {
      originalFilename = req.body.originalFilename;
      fileType = req.body.fileType || 'application/pdf';
      const ext = path.extname(originalFilename).toLowerCase() || '.pdf';
      const cleanBase = path.basename(originalFilename, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
      fileName = `NPC_${targetEmployeeId}_${Date.now()}_${cleanBase}${ext}`;
      const filePath = path.join(NPC_UPLOAD_DIR, fileName);

      const base64Data = req.body.fileBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      fs.writeFileSync(filePath, buffer);
      fileSize = buffer.length;
      fileUrl = `/api/npc-documents/file/${fileName}`;
    } else {
      return res.status(400).json({ message: 'No certificate file uploaded. Please select a PDF or image file.' });
    }

    const notes = req.body.notes || '';
    const certificateNumber = req.body.certificateNumber || '';

    // Check if an NPC document already exists for this employee
    let npcDoc = await NpcDocument.findOne({ employeeId: targetEmployeeId });

    if (npcDoc) {
      // If previous file exists on disk and is different, remove it cleanly
      if (npcDoc.fileName && npcDoc.fileName !== fileName) {
        const oldFilePath = path.join(NPC_UPLOAD_DIR, npcDoc.fileName);
        if (fs.existsSync(oldFilePath)) {
          try { fs.unlinkSync(oldFilePath); } catch (e) {}
        }
      }

      npcDoc.fileUrl = fileUrl;
      npcDoc.fileName = fileName;
      npcDoc.originalFilename = originalFilename;
      npcDoc.fileSize = fileSize;
      npcDoc.fileType = fileType;
      npcDoc.certificateNumber = certificateNumber || npcDoc.certificateNumber;
      npcDoc.notes = notes;
      npcDoc.status = 'Pending Review';
      npcDoc.adminRemarks = '';
      npcDoc.reviewedBy = null;
      npcDoc.reviewedAt = null;
      npcDoc.uploadedAt = new Date();
      await npcDoc.save();
    } else {
      npcDoc = await NpcDocument.create({
        employee: employee._id,
        employeeId: employee.employeeId,
        employeeName: employee.name,
        department: employee.department,
        designation: employee.designation,
        fileUrl,
        fileName,
        originalFilename,
        fileSize,
        fileType,
        certificateNumber,
        notes,
        status: 'Pending Review',
        uploadedAt: new Date()
      });
    }

    // Update Employee record
    employee.npcDocument = npcDoc._id;
    employee.npcStatus = 'Pending Review';
    await employee.save();

    res.status(200).json({
      success: true,
      message: 'NPC (Non Pending Certificate) document successfully uploaded.',
      document: npcDoc
    });
  } catch (error) {
    console.error('Error uploading NPC document:', error);
    res.status(500).json({ message: 'Failed to upload NPC document.', error: error.message });
  }
};

/**
 * Get current employee's NPC document
 * Route: GET /api/npc-documents/my
 * Access: Protected (Employee)
 */
export const getMyNpcDocument = async (req, res) => {
  try {
    const employeeId = req.user.employeeId;
    if (!employeeId) {
      return res.status(400).json({ message: 'Employee ID not found in session.' });
    }

    const document = await NpcDocument.findOne({ employeeId });
    res.json({
      success: true,
      document: document || null,
      status: document ? document.status : 'Not Uploaded'
    });
  } catch (error) {
    console.error('Error fetching my NPC document:', error);
    res.status(500).json({ message: 'Failed to load NPC document.', error: error.message });
  }
};

/**
 * Get all NPC documents with filters & employee roster status
 * Route: GET /api/npc-documents
 * Access: Protected (Admin only)
 */
export const getAllNpcDocuments = async (req, res) => {
  try {
    const { status, department, search } = req.query;

    // Fetch all active employees
    const employees = await Employee.find({ status: 'Active' })
      .select('name employeeId email department designation profilePhoto npcStatus npcDocument')
      .sort({ name: 1 })
      .lean();

    // Fetch all NPC documents
    const npcDocs = await NpcDocument.find().lean();
    const docMap = new Map();
    npcDocs.forEach(doc => {
      docMap.set(doc.employeeId.toUpperCase(), doc);
    });

    // Merge employees with their NPC documents
    let merged = employees.map(emp => {
      const doc = docMap.get((emp.employeeId || '').toUpperCase()) || null;
      const currentStatus = doc ? doc.status : 'Not Uploaded';
      return {
        employee: {
          _id: emp._id,
          name: emp.name,
          employeeId: emp.employeeId,
          email: emp.email,
          department: emp.department,
          designation: emp.designation,
          profilePhoto: emp.profilePhoto
        },
        document: doc,
        status: currentStatus,
        uploadedAt: doc ? doc.uploadedAt : null
      };
    });

    // Apply status filter
    if (status && status !== 'All') {
      merged = merged.filter(item => item.status.toLowerCase() === status.toLowerCase());
    }

    // Apply department filter
    if (department && department !== 'All') {
      merged = merged.filter(item => 
        (item.employee.department || '').toLowerCase() === department.toLowerCase()
      );
    }

    // Apply search filter
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      merged = merged.filter(item => 
        item.employee.name.toLowerCase().includes(q) ||
        item.employee.employeeId.toLowerCase().includes(q) ||
        (item.employee.department || '').toLowerCase().includes(q)
      );
    }

    res.json({
      success: true,
      count: merged.length,
      documents: merged
    });
  } catch (error) {
    console.error('Error fetching all NPC documents:', error);
    res.status(500).json({ message: 'Failed to fetch NPC documents.', error: error.message });
  }
};

/**
 * Get summary stats for NPC documents
 * Route: GET /api/npc-documents/stats
 * Access: Protected (Admin only)
 */
export const getNpcStats = async (req, res) => {
  try {
    const totalStaff = await Employee.countDocuments({ status: 'Active' });
    const docs = await NpcDocument.find().select('status').lean();

    let uploaded = docs.length;
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    docs.forEach(d => {
      if (d.status === 'Approved') approved++;
      else if (d.status === 'Rejected') rejected++;
      else pending++;
    });

    const notUploaded = Math.max(0, totalStaff - uploaded);

    res.json({
      success: true,
      stats: {
        totalStaff,
        uploaded,
        pending,
        approved,
        rejected,
        notUploaded
      }
    });
  } catch (error) {
    console.error('Error fetching NPC stats:', error);
    res.status(500).json({ message: 'Failed to fetch NPC stats.', error: error.message });
  }
};

/**
 * Admin update NPC document verification status
 * Route: PATCH /api/npc-documents/:id/status
 * Access: Protected (Admin only)
 */
export const updateNpcStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminRemarks } = req.body;

    if (!['Approved', 'Rejected', 'Pending Review'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status value.' });
    }

    const doc = await NpcDocument.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'NPC document not found.' });
    }

    doc.status = status;
    if (adminRemarks !== undefined) doc.adminRemarks = adminRemarks;
    doc.reviewedBy = req.user.name || 'Admin';
    doc.reviewedAt = new Date();
    await doc.save();

    // Update corresponding employee
    await Employee.findOneAndUpdate(
      { employeeId: doc.employeeId },
      { npcStatus: status }
    );

    res.json({
      success: true,
      message: `NPC document status marked as ${status}.`,
      document: doc
    });
  } catch (error) {
    console.error('Error updating NPC status:', error);
    res.status(500).json({ message: 'Failed to update status.', error: error.message });
  }
};

/**
 * Stream/serve uploaded NPC document file safely
 * Route: GET /api/npc-documents/file/:filename
 * Access: Protected
 */
export const serveNpcFile = async (req, res) => {
  try {
    const { filename } = req.params;
    // Prevent directory traversal
    const safeFilename = path.basename(filename);
    const filePath = path.join(NPC_UPLOAD_DIR, safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Requested certificate file does not exist on disk.' });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    const contentTypeMap = {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.heic': 'image/heic'
    };

    const contentType = contentTypeMap[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (error) {
    console.error('Error serving NPC file:', error);
    res.status(500).json({ message: 'Failed to serve document file.' });
  }
};

/**
 * Delete an NPC document
 * Route: DELETE /api/npc-documents/:id
 * Access: Protected
 */
export const deleteNpcDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await NpcDocument.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'NPC document not found.' });
    }

    // Permission check: only admin or the document owner can delete
    if (req.user.role !== 'admin' && req.user.employeeId !== doc.employeeId) {
      return res.status(403).json({ message: 'Not authorized to delete this document.' });
    }

    // Delete file from disk if present
    if (doc.fileName) {
      const filePath = path.join(NPC_UPLOAD_DIR, doc.fileName);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) {}
      }
    }

    // Reset employee's NPC status
    await Employee.findOneAndUpdate(
      { employeeId: doc.employeeId },
      { npcStatus: 'Not Uploaded', npcDocument: null }
    );

    await doc.deleteOne();

    res.json({
      success: true,
      message: 'NPC document deleted successfully.'
    });
  } catch (error) {
    console.error('Error deleting NPC document:', error);
    res.status(500).json({ message: 'Failed to delete NPC document.', error: error.message });
  }
};
