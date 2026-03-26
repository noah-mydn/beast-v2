import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 30,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: { type: String, required: true },
    // RSA-OAEP public key stored as JWK JSON string
    publicKey: { type: String, default: null },
    bio: { type: String, default: '', maxlength: 150 },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
