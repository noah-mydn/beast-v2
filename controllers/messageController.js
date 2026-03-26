import Message from '../models/Message.js';

export const getDMMessages = async (req, res) => {
  const { userId } = req.params;
  try {
    const messages = await Message.find({
      group: null,
      $or: [
        { sender: req.user._id, recipient: userId },
        { sender: userId, recipient: req.user._id },
      ],
    })
      .populate('sender', 'username')
      .populate('recipient', 'username')
      .sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const sendDMMessage = async (req, res) => {
  const { recipientId, content, senderContent, isEncrypted, attachments } = req.body;
  try {
    const message = await Message.create({
      sender: req.user._id,
      recipient: recipientId,
      content,
      senderContent: senderContent || null,
      isEncrypted: isEncrypted ?? true,
      attachments: attachments || [],
    });
    const populated = await message.populate('sender', 'username');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addReaction = async (req, res) => {
  const { messageId } = req.params;
  const { emoji } = req.body;
  const userId = req.user._id;

  try {
    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: 'Message not found' });

    const existing = message.reactions.find((r) => r.emoji === emoji);
    if (existing) {
      const idx = existing.users.findIndex((u) => u.toString() === userId.toString());
      if (idx === -1) {
        existing.users.push(userId);
      } else {
        existing.users.splice(idx, 1);
        if (existing.users.length === 0) {
          message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
        }
      }
    } else {
      message.reactions.push({ emoji, users: [userId] });
    }

    await message.save();
    const populated = await message.populate('sender', 'username');
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
