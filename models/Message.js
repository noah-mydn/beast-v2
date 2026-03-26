import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true },
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    url:  { type: String, required: true },
    name: { type: String, default: '' },
    type: { type: String, default: 'file' },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    sender:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    content:   { type: String, required: true },
    senderContent: { type: String, default: null },
    group:     { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
    isEncrypted: { type: Boolean, default: false },
    reactions:   [reactionSchema],
    attachments: [attachmentSchema],
  },
  { timestamps: true }
);

export default mongoose.model('Message', messageSchema);
