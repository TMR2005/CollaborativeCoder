const mongoose = require('mongoose');

const RoomFileSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    content: { type: String, default: '' },
    originalContent: { type: String, default: '' },
    language: { type: String, default: 'plaintext' },
    patch: { type: String, default: '' },
    status: { type: String, default: 'modified' },
  },
  { _id: false }
);

const ReviewCommentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    filePath: { type: String, required: true },
    line: { type: Number, default: 1 },
    author: { type: String, required: true },
    body: { type: String, required: true },
    resolved: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const RoomSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  code: { type: String, default: '' },
  language: { type: String, default: 'python' },
  activeFile: { type: String, default: 'main.py' },
  files: { type: [RoomFileSchema], default: [] },
  githubContext: {
    owner: String,
    repo: String,
    branch: String,
    prNumber: Number,
    prTitle: String,
    prUrl: String,
    importedAt: Date,
  },
  reviewComments: { type: [ReviewCommentSchema], default: [] },
});

module.exports = mongoose.model('Room', RoomSchema);
