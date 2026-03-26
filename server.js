import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { fileURLToPath } from 'url';

import connectDB from './mongodb/connect.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import messageRoutes from './routes/messages.js';
import groupRoutes from './routes/groups.js';
import protect from './middlewares/authMiddleware.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5174', credentials: true }));
app.use(express.json({ limit: '10mb' }));

app.use('/api/auth',     authRoutes);
app.use('/api/users',    userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/groups',   groupRoutes);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

app.post('/api/upload', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file provided' });

    const isImage = req.file.mimetype.startsWith('image/');
    const resourceType = isImage ? 'image' : 'raw';

    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { resource_type: resourceType, folder: 'beast-v2' },
        (err, result) => (err ? reject(err) : resolve(result))
      );
      stream.end(req.file.buffer);
    });

    res.json({
      url:  result.secure_url,
      name: req.file.originalname,
      type: isImage ? 'image' : 'file',
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'client/dist')));
  app.get('*', (_req, res) =>
    res.sendFile(path.join(__dirname, 'client/dist/index.html'))
  );
}

const onlineUsers = new Map();

io.on('connection', (socket) => {
  socket.on('user:online', (userId) => {
    onlineUsers.set(userId, socket.id);
    io.emit('users:online', Array.from(onlineUsers.keys()));
  });

  socket.on('group:join',  (groupId) => socket.join(`group:${groupId}`));
  socket.on('group:leave', (groupId) => socket.leave(`group:${groupId}`));

  socket.on('message:send:dm', ({ toUserId, message }) => {
    const recipientSocket = onlineUsers.get(toUserId);
    if (recipientSocket) io.to(recipientSocket).emit('message:receive', message);
  });

  socket.on('message:send:group', ({ groupId, message }) => {
    socket.to(`group:${groupId}`).emit('message:receive', message);
  });

  socket.on('message:reaction', ({ toUserId, toGroupId, payload }) => {
    if (toUserId) {
      const s = onlineUsers.get(toUserId);
      if (s) io.to(s).emit('message:reaction:update', payload);
    }
    if (toGroupId) socket.to(`group:${toGroupId}`).emit('message:reaction:update', payload);
    socket.emit('message:reaction:update', payload);
  });

  socket.on('typing:start', ({ toUserId, toGroupId, from }) => {
    if (toUserId) {
      const s = onlineUsers.get(toUserId);
      if (s) io.to(s).emit('typing:start', { from });
    }
    if (toGroupId) socket.to(`group:${toGroupId}`).emit('typing:start', { from });
  });

  socket.on('typing:stop', ({ toUserId, toGroupId, from }) => {
    if (toUserId) {
      const s = onlineUsers.get(toUserId);
      if (s) io.to(s).emit('typing:stop', { from });
    }
    if (toGroupId) socket.to(`group:${toGroupId}`).emit('typing:stop', { from });
  });

  socket.on('group:deleted', ({ groupId, memberIds }) => {
    memberIds.forEach((uid) => {
      const s = onlineUsers.get(uid);
      if (s) io.to(s).emit('group:deleted', { groupId });
    });
  });

  socket.on('group:member_left', ({ groupId, memberId }) => {
    io.to(`group:${groupId}`).emit('group:member_left', { groupId, memberId });
  });

  socket.on('group:updated', (group) => {
    io.to(`group:${group._id}`).emit('group:updated', group);
  });

  socket.on('group:cleared', ({ groupId }) => {
    io.to(`group:${groupId}`).emit('group:cleared', { groupId });
  });

  socket.on('disconnect', () => {
    for (const [uid, sid] of onlineUsers.entries()) {
      if (sid === socket.id) { onlineUsers.delete(uid); break; }
    }
    io.emit('users:online', Array.from(onlineUsers.keys()));
  });
});

connectDB().then(() => {
  const PORT = process.env.PORT || 8080;
  server.listen(PORT, () => console.log(`🔥 Beast v2 running on port ${PORT}`));
});
