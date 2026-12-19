import mongoose from 'mongoose';

const dailySiteSnapshotSchema = new mongoose.Schema(
  {
    date: {
      type: String, // YYYY-MM-DD (IST)
      required: true,
      unique: true,
      index: true
    },
    attendance: {
      activeStaff: { type: Number, default: 0 },
      present: { type: Number, default: 0 },
      absent: { type: Number, default: 0 },
      lateAfter10: { type: Number, default: 0 },
      onApprovedLeave: { type: Number, default: 0 }
    },
    leads: {
      total: { type: Number, default: 0 },
      createdToday: { type: Number, default: 0 },
      directVisits: { type: Number, default: 0 },
      overdueFollowups: { type: Number, default: 0 },
      pendingForwards: { type: Number, default: 0 },
      convertedTotal: { type: Number, default: 0 },
      statusBreakdown: { type: Map, of: Number, default: {} }
    },
    coiLeads: {
      total: { type: Number, default: 0 },
      createdToday: { type: Number, default: 0 },
      qualified: { type: Number, default: 0 },
      overdueFollowups: { type: Number, default: 0 }
    },
    billing: {
      invoicesToday: { type: Number, default: 0 },
      revenueToday: { type: Number, default: 0 },
      invoicesMonth: { type: Number, default: 0 },
      revenueMonth: { type: Number, default: 0 },
      collectedMonth: { type: Number, default: 0 },
      pendingDuesTotal: { type: Number, default: 0 },
      quotationsMonth: { type: Number, default: 0 }
    },
    inventory: {
      totalSkus: { type: Number, default: 0 },
      lowStockCount: { type: Number, default: 0 },
      outOfStockCount: { type: Number, default: 0 },
      totalFlipkartDemand: { type: Number, default: 0 },
      totalAmazonDemand: { type: Number, default: 0 }
    },
    requests: {
      pendingLeaves: { type: Number, default: 0 },
      pendingExpenses: { type: Number, default: 0 },
      pendingExpensesAmount: { type: Number, default: 0 },
      pendingAttReg: { type: Number, default: 0 },
      openComplaints: { type: Number, default: 0 }
    },
    callingNumbersLogged: {
      type: Number,
      default: 0
    },
    trainedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

export default mongoose.models.DailySiteSnapshot ||
  mongoose.model('DailySiteSnapshot', dailySiteSnapshotSchema);
