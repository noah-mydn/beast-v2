import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

const userResponse = (user, token) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  publicKey: user.publicKey,
  bio: user.bio,
  token,
});

export const register = async (req, res) => {
  const { username, email, password, publicKey } = req.body;
  try {
    const exists = await User.findOne({ $or: [{ email }, { username }] });
    if (exists) {
      return res.status(400).json({
        message: exists.email === email ? 'Email already in use' : 'Username taken',
      });
    }

    const hashed = await bcrypt.hash(password, 12);
    const user = await User.create({ username, email, password: hashed, publicKey });
    res.status(201).json(userResponse(user, signToken(user._id)));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    res.json(userResponse(user, signToken(user._id)));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Called after login if user doesn't have a public key stored on server yet
export const updatePublicKey = async (req, res) => {
  const { publicKey } = req.body;
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { publicKey },
      { new: true }
    ).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
