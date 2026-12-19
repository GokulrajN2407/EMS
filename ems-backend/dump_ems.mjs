import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import Employee from './models/Employee.js';

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const emps = await Employee.find({ status: 'Active' }).lean();
  console.log(`=== EMS ACTIVE EMPLOYEES (Total: ${emps.length}) ===`);
  emps.forEach(e => {
    console.log(JSON.stringify({
      employeeId: e.employeeId,
      name: e.name,
      status: e.status,
      phone: e.phone,
      emergencyContact: e.emergencyContact || 'NONE',
      address: e.address || 'NONE',
      hasProfilePhoto: !!e.profilePhoto,
      profilePhoto: e.profilePhoto ? (e.profilePhoto.startsWith('data:') ? 'BASE64_DATA' : e.profilePhoto) : 'NONE'
    }, null, 2));
  });
  process.exit(0);
}

run().catch(err => {
  console.error("Error querying EMS database:", err);
  process.exit(1);
});
