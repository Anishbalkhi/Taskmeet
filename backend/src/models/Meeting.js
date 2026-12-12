import mongoose from 'mongoose';

// A meeting whose notes were turned into tasks. Tasks point back at it through Task.meeting.
const meetingSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Meeting title is required'],
    trim: true,
    maxlength: 120
  },
  notes: { type: String, default: '' },
  // Written when the notes were read: what the meeting covered and what was decided
  summary: { type: String, trim: true, maxlength: 1000, default: '' },
  decisions: { type: [String], default: [] },
  // A fuller description, written when someone asks for it: what was discussed, who said what, what is still open
  report: {
    overview: { type: String, default: '' },
    topics: { type: [{ _id: false, title: String, points: [String] }], default: [] },
    people: { type: [{ _id: false, name: String, points: [String] }], default: [] },
    questions: { type: [String], default: [] },
    language: { type: String, default: '' },
    written_at: { type: Date, default: null },
  },
  // When each person was last emailed their tasks from this meeting
  recapSentAt: { type: Date, default: null },
  // Name of the repeating meeting this one belongs to (for example "Weekly sync"). Empty for a one-off.
  series: { type: String, trim: true, maxlength: 120, default: '' },
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'meetings'
});

export default mongoose.model('Meeting', meetingSchema);
