import bcrypt from 'bcryptjs';
import { User, Birthday, Post, Connection, Conversation, Message, Story } from './models.js';
import { connectToDatabase } from './lib/mongo.js';

const seedUsers = async () => {
  await connectToDatabase();

  const users = [
    {
      email: 'student@msec.edu.in',
      password: 'Student123!',
      name: 'Arjun Kumar',
      role: 'student',
      institution: 'MSEC',
      department: 'CSE',
      batch: '2025',
      section: 'A',
      rollNumber: 'MSEC21CS001',
      phoneNumber: '+91 90000 00001',
      bio: 'Computer Science student | Passionate about AI & Web Development',
      skills: ['React', 'Node.js', 'Python', 'MongoDB'],
      interests: ['Open Source', 'Machine Learning', 'Startups'],
      dateOfBirth: new Date('2003-05-15'),
    },
    {
      email: 'faculty@msec.edu.in',
      password: 'Faculty123!',
      name: 'Dr. Priya Sharma',
      role: 'faculty',
      institution: 'MSEC',
      department: 'CSE',
      batch: '2010',
      employeeId: 'MSEC-FAC-001',
      phoneNumber: '+91 90000 00002',
      bio: 'Associate Professor, Computer Science | Research: AI, NLP, Software Engineering',
      skills: ['Machine Learning', 'Natural Language Processing', 'Software Architecture'],
      interests: ['Research', 'Academia', 'Mentorship'],
      dateOfBirth: new Date('1985-08-22'),
    },
    {
      email: 'alumni@msec.edu.in',
      password: 'Alumni123!',
      name: 'Rohit Mehta',
      role: 'alumni',
      institution: 'MSEC',
      department: 'ECE',
      batch: '2020',
      graduationYear: 2020,
      phoneNumber: '+91 90000 00003',
      bio: 'Software Engineer at Google | MSEC Alumni | Open to mentoring students',
      skills: ['Java', 'Go', 'Cloud Architecture', 'System Design'],
      interests: ['Mentorship', 'Career Guidance', 'Networking'],
      dateOfBirth: new Date('1998-12-10'),
    },
    {
      email: 'admin@msec.edu.in',
      password: 'Admin123!',
      name: 'Campus Admin',
      role: 'admin',
      institution: 'MSEC',
      department: 'Administration',
      batch: '2015',
      phoneNumber: '+91 90000 00004',
      bio: 'Campus Administrator',
      skills: ['Administration', 'Management'],
      interests: ['Campus Life'],
      dateOfBirth: new Date('1990-01-05'),
    },
    {
      email: 'sarah.student@msec.edu.in',
      password: 'Student123!',
      name: 'Sarah Johnson',
      role: 'student',
      institution: 'MSEC',
      department: 'IT',
      batch: '2026',
      section: 'B',
      rollNumber: 'MSEC22IT045',
      phoneNumber: '+91 90000 00005',
      bio: 'IT Student | Cybersecurity enthusiast',
      skills: ['Cybersecurity', 'Networking', 'Linux'],
      interests: ['CTF', 'Security Research'],
      dateOfBirth: new Date('2004-03-20'),
    },
    {
      email: 'meena.alumni@msec.edu.in',
      password: 'Alumni123!',
      name: 'Meena Reddy',
      role: 'alumni',
      institution: 'MSEC',
      department: 'MECH',
      batch: '2019',
      graduationYear: 2019,
      phoneNumber: '+91 90000 00006',
      bio: 'Product Manager at Microsoft | MSEC Alumni',
      skills: ['Product Management', 'Strategy', 'Agile'],
      interests: ['Mentorship', 'Product Leadership'],
      dateOfBirth: new Date('1997-07-14'),
    },
    {
      email: 'kavya.student@msec.edu.in',
      password: 'Student123!',
      name: 'Kavya Nair',
      role: 'student',
      institution: 'MSEC',
      department: 'ECE',
      batch: '2026',
      section: 'A',
      rollNumber: 'MSEC22EC018',
      phoneNumber: '+91 90000 00007',
      bio: 'ECE Undergrad | Robotics, IoT & Embedded Systems',
      skills: ['Embedded C', 'ROS2', 'Arduino', 'PCB Design'],
      interests: ['Robotics', 'Hardware', 'Hackathons'],
      dateOfBirth: new Date(2004, new Date().getMonth(), new Date().getDate()),
    },
    {
      email: 'vikram.alumni@msec.edu.in',
      password: 'Alumni123!',
      name: 'Vikram Sundaram',
      role: 'alumni',
      institution: 'MSEC',
      department: 'CSE',
      batch: '2018',
      graduationYear: 2018,
      profession: 'Staff FinTech Architect',
      company: 'Revolut',
      phoneNumber: '+44 7700 900011',
      bio: 'FinTech Architect in London | MSEC 2018 CSE | Helping students with UK/EU tech careers',
      skills: ['Distributed Systems', 'Kotlin', 'Kubernetes'],
      interests: ['FinTech', 'Mentorship'],
      location: { city: 'London', country: 'UK', lat: 51.5072, lng: -0.1276 },
      dateOfBirth: new Date('1996-09-12'),
    },
    {
      email: 'ananya.alumni@msec.edu.in',
      password: 'Alumni123!',
      name: 'Ananya Krishnan',
      role: 'alumni',
      institution: 'MSEC',
      department: 'IT',
      batch: '2021',
      graduationYear: 2021,
      profession: 'ML Engineer',
      company: 'Grab',
      phoneNumber: '+65 8123 4567',
      bio: 'Applied ML Engineer in Singapore | MSEC 2021 IT | AI & Data Science mentor',
      skills: ['PyTorch', 'MLOps', 'Python'],
      interests: ['AI Research', 'Mentorship'],
      location: { city: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
      dateOfBirth: new Date('1999-11-04'),
    },
  ];

  const salt = await bcrypt.genSalt(10);
  for (const u of users) {
    const existing = await User.findOne({ email: u.email });
    if (existing) continue;
    const hashed = await bcrypt.hash(u.password, salt);
    const user = await User.create({ ...u, password: hashed });
    await Birthday.create({
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      userPhoto: user.profilePhoto || '',
      dateOfBirth: user.dateOfBirth,
      year: new Date().getFullYear(),
      wishesSent: [],
      wishCount: 0,
      isWished: false,
    });
    console.log(`✅ Seeded: ${user.email} (${user.role})`);
  }

  // Backfill realistic global & campus locations for existing demo users
  const demoLocations = {
    'student@msec.edu.in': { city: 'Chennai', country: 'India', lat: 13.0674, lng: 80.2376 },
    'faculty@msec.edu.in': { city: 'MSEC Campus, Chennai', country: 'India', lat: 13.0827, lng: 80.2707 },
    'alumni@msec.edu.in': { city: 'Mountain View, CA', country: 'USA', lat: 37.3861, lng: -122.0839 },
    'admin@msec.edu.in': { city: 'Chennai', country: 'India', lat: 13.05, lng: 80.25 },
    'sarah.student@msec.edu.in': { city: 'Bengaluru', country: 'India', lat: 12.9716, lng: 77.5946 },
    'meena.alumni@msec.edu.in': { city: 'Seattle, WA', country: 'USA', lat: 47.6062, lng: -122.3321 },
    'kavya.student@msec.edu.in': { city: 'Hyderabad', country: 'India', lat: 17.385, lng: 78.4867 },
  };
  for (const [email, loc] of Object.entries(demoLocations)) {
    await User.updateOne({ email, 'location.lat': { $exists: false } }, { $set: { location: loc } });
  }

  // Backfill profession & company for existing demo users
  const demoProfessions = {
    'alumni@msec.edu.in': { profession: 'Senior Software Engineer', company: 'Google' },
    'meena.alumni@msec.edu.in': { profession: 'Product Manager', company: 'Microsoft' },
    'faculty@msec.edu.in': { profession: 'Associate Professor (AI & NLP)', company: 'MSEC' },
    'student@msec.edu.in': { profession: 'B.E. CSE Undergrad', company: 'MSEC' },
    'sarah.student@msec.edu.in': { profession: 'B.Tech IT Undergrad', company: 'MSEC' },
    'kavya.student@msec.edu.in': { profession: 'B.E. ECE Undergrad', company: 'MSEC' },
  };
  for (const [email, prof] of Object.entries(demoProfessions)) {
    await User.updateOne({ email, profession: { $exists: false } }, { $set: prof });
  }

  // Seed demo connections if none exist
  const arjun = await User.findOne({ email: 'student@msec.edu.in' });
  const priya = await User.findOne({ email: 'faculty@msec.edu.in' });
  const rohit = await User.findOne({ email: 'alumni@msec.edu.in' });
  const sarah = await User.findOne({ email: 'sarah.student@msec.edu.in' });
  const meena = await User.findOne({ email: 'meena.alumni@msec.edu.in' });
  const kavya = await User.findOne({ email: 'kavya.student@msec.edu.in' });

  if (arjun && priya && rohit && sarah) {
    const pairs = [
      [arjun._id, priya._id],
      [arjun._id, rohit._id],
      [arjun._id, sarah._id],
    ];
    for (const [a, b] of pairs) {
      const exists = await Connection.findOne({
        $or: [{ requesterId: a, recipientId: b }, { requesterId: b, recipientId: a }],
      });
      if (!exists) {
        await Connection.create({ requesterId: a, recipientId: b, status: 'accepted' });
      }
    }
  }

  // Seed demo posts if feed is empty
  const existingPosts = await Post.countDocuments();
  if (existingPosts === 0 && arjun && priya && rohit && sarah && meena) {
    const now = Date.now();
    await Post.insertMany([
      {
        authorId: arjun._id,
        authorName: arjun.name,
        authorRole: arjun.role,
        content: 'Golden hour at the MSEC campus! Wrapping up our final-year full-stack project sprint with the CSE team. Drop your project ideas below 🚀🎓',
        media: [{ url: '/images/campus.webp', type: 'image' }],
        visibility: 'public',
        likes: [priya._id, rohit._id, sarah._id, meena._id],
        likeCount: 4,
        comments: [
          {
            userId: rohit._id,
            userName: rohit.name,
            userRole: rohit.role,
            text: 'Love seeing the campus energy! Happy to review your architecture if you want feedback.',
            createdAt: new Date(now - 25 * 60 * 1000),
          },
          {
            userId: sarah._id,
            userName: sarah.name,
            userRole: sarah.role,
            text: 'Awesome work team! 🔥',
            createdAt: new Date(now - 10 * 60 * 1000),
          },
        ],
        createdAt: new Date(now - 45 * 60 * 1000),
      },
      {
        authorId: rohit._id,
        authorName: rohit.name,
        authorRole: rohit.role,
        content: 'Hosting a 1:1 mock system design & DSA mentorship hour this Saturday for MSEC 2025 & 2026 batches! Comment or DM me your resume if you are preparing for product-company interviews. 💡',
        media: [],
        visibility: 'public',
        likes: [arjun._id, sarah._id, kavya?._id].filter(Boolean),
        likeCount: kavya ? 3 : 2,
        comments: [
          {
            userId: arjun._id,
            userName: arjun.name,
            userRole: arjun.role,
            text: 'Count me in! Thank you for taking time out for us.',
            createdAt: new Date(now - 2 * 60 * 60 * 1000),
          },
        ],
        createdAt: new Date(now - 3 * 60 * 60 * 1000),
      },
      {
        authorId: priya._id,
        authorName: priya.name,
        authorRole: priya.role,
        content: 'Applications are now open for the MSEC AI & NLP Research Lab (Spring semester). Students interested in LLM evaluation, computer vision, or full-stack ML tooling can submit their mini-project portfolio by Friday.',
        media: [],
        visibility: 'public',
        likes: [arjun._id, rohit._id, meena._id],
        likeCount: 3,
        comments: [],
        createdAt: new Date(now - 6 * 60 * 60 * 1000),
      },
      {
        authorId: meena._id,
        authorName: meena.name,
        authorRole: meena.role,
        content: '5 years since graduating from MSEC! One tip for current students: build 2 real-world projects that solve an actual campus or community problem—recruiters notice impact far more than tutorial clones. 🙌',
        media: [],
        visibility: 'public',
        likes: [arjun._id, priya._id],
        likeCount: 2,
        comments: [],
        createdAt: new Date(now - 12 * 60 * 60 * 1000),
      },
      {
        authorId: sarah._id,
        authorName: sarah.name,
        authorRole: sarah.role,
        content: 'MSEC CyberSec Club CTF practice session starts at 4:30 PM in Lab 3! Beginners welcome — we will cover web exploitation and Linux privilege escalation basics. 🛡️',
        media: [],
        visibility: 'public',
        likes: [arjun._id],
        likeCount: 1,
        comments: [],
        createdAt: new Date(now - 24 * 60 * 60 * 1000),
      },
    ]);
    console.log('✅ Seeded 5 realistic campus posts');
  }

  // Backfill category tags on existing seeded posts
  await Post.updateMany({ content: /mentorship|Research Lab/i, category: { $exists: false } }, { $set: { category: 'opportunity' } });
  await Post.updateMany({ content: /CTF practice session|Hackathon/i, category: { $exists: false } }, { $set: { category: 'event' } });
  await Post.updateMany({ content: /final-year full-stack project/i, category: { $exists: false } }, { $set: { category: 'achievement' } });
  await Post.updateMany({ category: { $exists: false } }, { $set: { category: 'update' } });

  // Seed demo WhatsApp-style conversations if none exist
  const existingConvs = await Conversation.countDocuments();
  if (existingConvs === 0 && arjun && rohit && priya) {
    const now = Date.now();
    const conv1 = await Conversation.create({
      participants: [arjun._id, rohit._id],
      participantNames: [arjun.name, rohit.name],
      isGroup: false,
      lastMessage: 'Sure! Send me your resume before Friday and we can do a 45-min mock.',
      lastMessageAt: new Date(now - 12 * 60 * 1000),
    });
    await Message.insertMany([
      {
        conversationId: conv1._id,
        senderId: arjun._id,
        senderName: arjun.name,
        text: 'Hi Rohit! Saw your post about the Saturday DSA & system design mentorship.',
        createdAt: new Date(now - 20 * 60 * 1000),
      },
      {
        conversationId: conv1._id,
        senderId: rohit._id,
        senderName: rohit.name,
        text: 'Hey Arjun! Glad you reached out. Are you targeting SDE roles for 2025?',
        createdAt: new Date(now - 16 * 60 * 1000),
      },
      {
        conversationId: conv1._id,
        senderId: arjun._id,
        senderName: arjun.name,
        text: 'Yes! Mainly full-stack and backend roles.',
        createdAt: new Date(now - 14 * 60 * 1000),
      },
      {
        conversationId: conv1._id,
        senderId: rohit._id,
        senderName: rohit.name,
        text: 'Sure! Send me your resume before Friday and we can do a 45-min mock.',
        createdAt: new Date(now - 12 * 60 * 1000),
      },
    ]);

    const conv2 = await Conversation.create({
      participants: [arjun._id, priya._id],
      participantNames: [arjun.name, priya.name],
      isGroup: false,
      lastMessage: 'Great, please bring your project architecture slides to Lab 2 tomorrow.',
      lastMessageAt: new Date(now - 2 * 60 * 60 * 1000),
    });
    await Message.insertMany([
      {
        conversationId: conv2._id,
        senderId: arjun._id,
        senderName: arjun.name,
        text: 'Good afternoon Ma’am! I wanted to apply for the Spring AI & NLP Research Lab.',
        createdAt: new Date(now - 3 * 60 * 60 * 1000),
      },
      {
        conversationId: conv2._id,
        senderId: priya._id,
        senderName: priya.name,
        text: 'Great, please bring your project architecture slides to Lab 2 tomorrow.',
        createdAt: new Date(now - 2 * 60 * 60 * 1000),
      },
    ]);
    console.log('✅ Seeded 2 demo conversations');
  }

  // Seed demo 24-hour stories if none active
  const activeStories = await Story.countDocuments({ expiresAt: { $gt: new Date() } });
  if (activeStories === 0 && arjun && rohit && priya && sarah) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await Story.insertMany([
      {
        authorId: arjun._id,
        authorName: arjun.name,
        authorRole: arjun.role,
        mediaUrl: '/images/campus.webp',
        mediaType: 'image',
        caption: 'Evening vibes at MSEC Campus ✨',
        bgGradient: 'from-slate-900 via-blue-900 to-slate-800',
        expiresAt,
      },
      {
        authorId: rohit._id,
        authorName: rohit.name,
        authorRole: rohit.role,
        mediaType: 'text',
        caption: 'Saturday 1:1 DSA & System Design Mentorship — DM me!',
        bgGradient: 'from-amber-500 via-orange-600 to-rose-600',
        expiresAt,
      },
      {
        authorId: priya._id,
        authorName: priya.name,
        authorRole: priya.role,
        mediaType: 'text',
        caption: 'AI & NLP Research Lab applications close Friday 🚀',
        bgGradient: 'from-violet-700 via-purple-700 to-indigo-900',
        expiresAt,
      },
      {
        authorId: sarah._id,
        authorName: sarah.name,
        authorRole: sarah.role,
        mediaType: 'text',
        caption: 'CyberSec CTF Meetup · Lab 3 @ 4:30 PM 🛡️',
        bgGradient: 'from-emerald-600 via-teal-700 to-slate-900',
        expiresAt,
      },
    ]);
    console.log('✅ Seeded 4 campus stories');
  }

  console.log('🎉 Seeding complete!');
  process.exit(0);
};

seedUsers().catch(err => {
  console.error('❌ Seeding failed:', err);
  process.exit(1);
});
