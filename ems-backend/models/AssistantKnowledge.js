import mongoose from 'mongoose';

const assistantKnowledgeSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'primary'
    },
    employees: [
      {
        _id: { type: mongoose.Schema.Types.ObjectId, required: true },
        name: { type: String, required: true },
        employeeId: { type: String, required: true },
        department: { type: String, default: '' },
        designation: { type: String, default: '' },
        status: { type: String, default: 'Active' },
        tokens: [{ type: String }]
      }
    ],
    departments: [
      {
        name: { type: String, required: true },
        head: { type: String, default: '' },
        staffCount: { type: Number, default: 0 }
      }
    ],
    leadStatuses: [{ type: String }],
    coiStatuses: [{ type: String }],
    stoves: [
      {
        _id: { type: mongoose.Schema.Types.ObjectId, required: true },
        productId: { type: String, default: '' },
        name: { type: String, default: '' },
        shortName: { type: String, default: '' },
        modelCode: { type: String, default: '' },
        category: { type: String, default: '' },
        rawCategory: { type: String, default: '' },
        price: { type: Number, default: 0 },
        tokens: [{ type: String }]
      }
    ],
    products: [
      {
        _id: { type: mongoose.Schema.Types.ObjectId, required: true },
        name: { type: String, required: true },
        barcode: { type: String, default: '' },
        modelCode: { type: String, default: '' },
        price: { type: Number, default: 0 },
        stock: { type: Number, default: 0 },
        warehouseStock: { type: Number, default: 0 },
        tokens: [{ type: String }]
      }
    ],
    companies: [
      {
        name: { type: String, default: '' },
        gst: { type: String, default: '' },
        phone: { type: String, default: '' },
        email: { type: String, default: '' },
        address: { type: String, default: '' },
        isDefault: { type: Boolean, default: false }
      }
    ],
    unmatchedQueries: [
      {
        text: { type: String, required: true },
        count: { type: Number, default: 1 },
        lastAskedAt: { type: Date, default: Date.now }
      }
    ],
    trainingMeta: {
      lastTrainedAt: { type: Date, default: null },
      lastTrainedDateStr: { type: String, default: '' },
      durationMs: { type: Number, default: 0 },
      triggeredBy: { type: String, default: 'startup' },
      totalTrainingRuns: { type: Number, default: 0 },
      counts: {
        employees: { type: Number, default: 0 },
        departments: { type: Number, default: 0 },
        stoves: { type: Number, default: 0 },
        products: { type: Number, default: 0 },
        leads: { type: Number, default: 0 },
        coiLeads: { type: Number, default: 0 },
        invoices: { type: Number, default: 0 },
        snapshots: { type: Number, default: 0 }
      }
    }
  },
  { timestamps: true }
);

export default mongoose.models.AssistantKnowledge ||
  mongoose.model('AssistantKnowledge', assistantKnowledgeSchema);
