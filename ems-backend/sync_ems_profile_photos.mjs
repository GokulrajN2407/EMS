import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config();

// Load models
import Employee from './models/Employee.js';

// Billing MongoDB Connection
const BILLING_URI = "mongodb://Nithyashree:TSMGPVT%402026@ac-s5pa70q-shard-00-00.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-01.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-02.ofqflmy.mongodb.net:27017/Billingsoftware?ssl=true&replicaSet=atlas-kvot5y-shard-0&authSource=admin&appName=Cluster0";

async function sync() {
  console.log("Connecting to EMS database...");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected to EMS MongoDB!");

  const activeEmployees = await Employee.find({ status: 'Active' }).lean();
  console.log(`Found ${activeEmployees.length} active employees in EMS.`);

  // Connect to Billing DB with a separate connection
  const billingConn = await mongoose.createConnection(BILLING_URI).asPromise();
  console.log("Connected to Billing System MongoDB!");

  const BillingUser = billingConn.collection('users');

  const uploadsDir = '/var/www/billing-backend/uploads';
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  for (const emp of activeEmployees) {
    console.log(`\nProcessing [${emp.employeeId}] ${emp.name}...`);

    let profilePicPath = null;

    if (emp.profilePhoto && emp.profilePhoto.startsWith('data:image')) {
      const matches = emp.profilePhoto.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const filename = `ems-${emp.employeeId}.${ext}`;
        const filePath = path.join(uploadsDir, filename);

        fs.writeFileSync(filePath, buffer);
        profilePicPath = `/uploads/${filename}`;
        console.log(`  -> Saved original EMS profile photo to: ${profilePicPath} (${buffer.length} bytes)`);
      }
    } else if (emp.profilePhoto && emp.profilePhoto.startsWith('http')) {
      profilePicPath = emp.profilePhoto;
    }

    const updateFields = {};
    if (profilePicPath) {
      updateFields.profilePic = profilePicPath;
    }
    if (emp.emergencyContact && emp.emergencyContact !== 'NONE') {
      updateFields.emergencyContact = emp.emergencyContact;
    }
    if (emp.address && emp.address !== 'NONE') {
      updateFields.address = emp.address;
    }

    if (Object.keys(updateFields).length > 0) {
      const res = await BillingUser.updateOne(
        { $or: [{ staffId: emp.employeeId }, { email: emp.email }] },
        { $set: updateFields }
      );
      console.log(`  -> Billing DB update result: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
    } else {
      console.log(`  -> No fields to update for ${emp.employeeId}`);
    }
  }

  console.log("\nSync completed successfully!");
  process.exit(0);
}

sync().catch(err => {
  console.error("Sync error:", err);
  process.exit(1);
});
