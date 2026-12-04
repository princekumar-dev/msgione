import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { generateToken, verifyToken } from '../lib/auth.js';
import { sanitizeUserMedia, toAvatarUrl, toCoverUrl } from './mediaHelper.js';

export default async function authHandler(req, res) {
  if (req.method === 'POST' && req.path.endsWith('/login')) return handleLogin(req, res);
  if (req.method === 'POST' && req.path.endsWith('/signup')) return handleSignup(req, res);
  if (req.method === 'GET' && req.path.endsWith('/verify')) return handleVerify(req, res);
  if (req.method === 'POST' && req.path.endsWith('/logout')) return handleLogout(req, res);
  return res.status(404).json({ success: false, error: 'Auth endpoint not found' });
}

async function handleLogin(req, res) {
  try {
    const { email, password, role } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required' });
    }

    const [user] = await User.aggregate([
      { $match: { email: email.toLowerCase() } },
      { $limit: 1 },
      {
        $addFields: {
          hasProfilePhoto: { $ne: [{ $ifNull: ['$profilePhoto', ''] }, ''] },
          hasCoverPhoto: { $ne: [{ $ifNull: ['$coverPhoto', ''] }, ''] },
        },
      },
      { $project: { profilePhoto: 0, coverPhoto: 0 } },
    ]);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, error: 'Account is deactivated' });
    }

    if (role && user.role !== role) {
      return res.status(403).json({
        success: false,
        error: `Role mismatch: this account is registered as "${user.role}". Please select "${user.role}" to sign in.`,
      });
    }

    const token = generateToken(user);

    return res.json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        email: user.email,
        personalEmail: user.personalEmail || '',
        name: user.name,
        role: user.role,
        institution: user.institution,
        department: user.department,
        batch: user.batch,
        section: user.section,
        rollNumber: user.rollNumber,
        employeeId: user.employeeId,
        graduationYear: user.graduationYear,
        phoneNumber: user.phoneNumber,
        profilePhoto: toAvatarUrl(user._id, user.hasProfilePhoto ? '1' : '', user.updatedAt),
        coverPhoto: toCoverUrl(user._id, user.hasCoverPhoto ? '1' : '', user.updatedAt),
        bio: user.bio,
        skills: user.skills,
        interests: user.interests,
        dateOfBirth: user.dateOfBirth,
        isActive: user.isActive,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'Login failed' });
  }
}

async function handleSignup(req, res) {
  try {
    const {
      email, personalEmail, password, name, role, institution, department,
      batch, section, rollNumber, employeeId, graduationYear,
      phoneNumber, bio, dateOfBirth,
    } = req.body || {};

    if (!email || !password || !name || !role) {
      return res.status(400).json({ success: false, error: 'Email, password, name and role are required' });
    }

    if (!['student', 'faculty', 'alumni'].includes(role)) {
      return res.status(400).json({ success: false, error: 'Invalid role' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (role === 'student' && !normalizedEmail.endsWith('@msec.edu.in')) {
      return res.status(400).json({
        success: false,
        error: 'Students must sign up using an @msec.edu.in email address',
      });
    }
    if ((role === 'alumni' || role === 'student') && !String(rollNumber || '').trim()) {
      return res.status(400).json({ success: false, error: `College register number is required for ${role}` });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ success: false, error: 'Email already registered' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      email: email.toLowerCase(),
      personalEmail: typeof personalEmail === 'string' ? personalEmail.trim().toLowerCase() : '',
      password: hashedPassword,
      name: name.trim(),
      role,
      institution: institution || 'MSEC',
      department: department || '',
      batch: batch || '',
      section: section || '',
      rollNumber: rollNumber || '',
      employeeId: employeeId || '',
      graduationYear: graduationYear ? Number(graduationYear) : undefined,
      phoneNumber: phoneNumber || '',
      bio: bio || '',
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
    });

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        email: user.email,
        personalEmail: user.personalEmail || '',
        name: user.name,
        role: user.role,
        institution: user.institution,
        department: user.department,
        batch: user.batch,
        section: user.section,
        rollNumber: user.rollNumber,
        employeeId: user.employeeId,
        graduationYear: user.graduationYear,
        phoneNumber: user.phoneNumber,
        profilePhoto: toAvatarUrl(user._id, user.hasProfilePhoto ? '1' : '', user.updatedAt),
        coverPhoto: toCoverUrl(user._id, user.hasCoverPhoto ? '1' : '', user.updatedAt),
        bio: user.bio,
        skills: user.skills,
        interests: user.interests,
        dateOfBirth: user.dateOfBirth,
        isActive: user.isActive,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ success: false, error: 'Signup failed' });
  }
}

async function handleVerify(req, res) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    const mongoose = (await import('mongoose')).default;
    const matchId = mongoose.Types.ObjectId.isValid(decoded.id)
      ? new mongoose.Types.ObjectId(decoded.id)
      : decoded.id;
    const [user] = await User.aggregate([
      { $match: { _id: matchId } },
      { $limit: 1 },
      {
        $addFields: {
          hasProfilePhoto: { $ne: [{ $ifNull: ['$profilePhoto', ''] }, ''] },
          hasCoverPhoto: { $ne: [{ $ifNull: ['$coverPhoto', ''] }, ''] },
        },
      },
      { $project: { password: 0, profilePhoto: 0, coverPhoto: 0 } },
    ]);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'User not found or deactivated' });
    }
    const normalized = {
      ...user,
      profilePhoto: user.hasProfilePhoto ? '1' : '',
      coverPhoto: user.hasCoverPhoto ? '1' : '',
    };
    return res.json({ success: true, user: sanitizeUserMedia(normalized) });
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }
}

async function handleLogout(req, res) {
  return res.json({ success: true, message: 'Logged out successfully' });
}
