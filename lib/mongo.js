import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';

dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.MONGODB_URL;

if (!MONGODB_URI || MONGODB_URI.includes('undefined')) {
  throw new Error('No MongoDB URI configured. Set MONGODB_URI, MONGO_URI, or MONGODB_URL in the environment.');
}

console.log('🔗 MongoDB URI: configured');

let cached = global.mongoose;
if (!cached) {
  cached = global.mongoose = { conn: null, promise: null, indexesPromise: null };
}

export async function connectToDatabase() {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 20,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
      family: 4,
      retryWrites: true,
      retryReads: true,
    };

    console.log('🔄 Attempting to connect to MongoDB...');
    cached.promise = mongoose.connect(MONGODB_URI, opts).then((mongoose) => {
      console.log('✅ Successfully connected to MongoDB');
      return mongoose;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}
