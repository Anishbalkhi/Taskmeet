import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Task title is required'],
    trim: true
  },
  description: { type: String, default: '' },
  status: {
    type: String,
    enum: ['Todo', 'InProgress', 'Completed', 'Blocked'],
    default: 'Todo'
  },
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High'],
    default: 'Medium'
  },
  dueDate: { type: Date, default: null },
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Set when the task was created from a meeting's notes
  meeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', default: null, index: true },
  // Last time someone confirmed this open task is still being worked on
  checkedAt: { type: Date, default: null }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'tasks'
});

taskSchema.set('toJSON', { virtuals: true });

export default mongoose.model('Task', taskSchema);
