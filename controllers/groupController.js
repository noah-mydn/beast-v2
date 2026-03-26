import Group from '../models/Group.js';
import Message from '../models/Message.js';

export const createGroup = async (req, res) => {
  const { name, description, memberIds } = req.body;
  try {
    const members = [...new Set([req.user._id.toString(), ...(memberIds || [])])];
    const group = await Group.create({
      name,
      description: description || '',
      admin: req.user._id,
      members,
    });
    const populated = await group.populate('members', 'username email publicKey');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getMyGroups = async (req, res) => {
  try {
    const groups = await Group.find({ members: req.user._id })
      .populate('admin', 'username')
      .populate('members', 'username email publicKey')
      .sort({ updatedAt: -1 });
    res.json(groups);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getGroupById = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate('admin', 'username')
      .populate('members', 'username email publicKey');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    const isMember = group.members.some((m) => m._id.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Not a member of this group' });
    res.json(group);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getGroupMessages = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    const isMember = group.members.some((m) => m.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Not a member' });

    const messages = await Message.find({ group: req.params.id })
      .populate('sender', 'username')
      .sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const sendGroupMessage = async (req, res) => {
  const { groupId, content, isEncrypted, attachments } = req.body;
  try {
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    const isMember = group.members.some((m) => m.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Not a member' });

    const message = await Message.create({
      sender: req.user._id,
      group: groupId,
      content,
      isEncrypted: isEncrypted ?? false,
      attachments: attachments || [],
    });
    const populated = await message.populate('sender', 'username');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addMembers = async (req, res) => {
  const { memberIds } = req.body;
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.admin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can add members' });
    }
    const newMembers = memberIds.filter((id) => !group.members.map(String).includes(id));
    group.members.push(...newMembers);
    await group.save();
    const populated = await group.populate([
      { path: 'admin', select: 'username' },
      { path: 'members', select: 'username email publicKey' },
    ]);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const leaveGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const userId = req.user._id.toString();
    const isAdmin = group.admin.toString() === userId;

    // If admin leaves — delete the group entirely
    if (isAdmin) {
      await Message.deleteMany({ group: group._id });
      await group.deleteOne();
      return res.json({ deleted: true, groupId: req.params.id });
    }

    group.members = group.members.filter((m) => m.toString() !== userId);
    await group.save();
    res.json({ left: true, groupId: req.params.id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const deleteGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.admin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can delete the group' });
    }
    const memberIds = group.members.map(String);
    await Message.deleteMany({ group: group._id });
    await group.deleteOne();
    res.json({ deleted: true, groupId: req.params.id, memberIds });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const clearGroupMessages = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.admin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can clear messages' });
    }
    await Message.deleteMany({ group: group._id });
    res.json({ cleared: true, groupId: req.params.id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addGroupReaction = async (req, res) => {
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
