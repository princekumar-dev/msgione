import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import {
  AidPledge,
  AidRequest,
  AlumniAvailability,
  Birthday,
  Connection,
  Conversation,
  DemoDataBatch,
  EndorsementRequest,
  EventRSVP,
  FacultyOpening,
  Message,
  MentorshipRequest,
  Notification,
  OpeningInterest,
  OpportunityApplication,
  Post,
  SkillEndorsement,
  Story,
  User,
} from '../models.js';
import { connectToDatabase } from '../lib/mongo.js';
import {
  assertDemoProductionTarget,
  cleanupExpiredDemoBatches,
  ensureDemoExpiryIndexes,
} from '../lib/demoDataLifecycle.js';

const BATCH_KEY = 'msgione-presentation-demo';
const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date();
const expiresAt = new Date(now.getTime() + DAY_MS);
const demoPassword = `MsecDemo-${randomBytes(18).toString('base64url')}!A7`;
const dryRun = process.argv.includes('--dry-run');

const profiles = [
  {
    key: 'student01',
    email: 'demo.student01@example.invalid',
    name: 'DEMO · Aadhya Raman',
    role: 'student',
    department: 'CSE',
    batch: '2027',
    section: 'A',
    rollNumber: 'DEMO-CSE-01',
    bio: 'Fictional demo student building accessible campus tools and exploring applied AI.',
    skills: ['React', 'Python', 'UI/UX', 'Figma'],
    interests: ['Product design', 'Campus innovation', 'Hackathons'],
    city: 'Chennai',
    lat: 13.0674,
    lng: 80.2376,
    birthdayOffset: 0,
  },
  {
    key: 'student02',
    email: 'demo.student02@example.invalid',
    name: 'DEMO · Vihaan Iyer',
    role: 'student',
    department: 'CSE',
    batch: '2026',
    section: 'B',
    rollNumber: 'DEMO-CSE-02',
    bio: 'Fictional demo student interested in machine learning, cloud systems, and peer mentoring.',
    skills: ['Python', 'Machine Learning', 'Node.js', 'MongoDB'],
    interests: ['AI', 'Open source', 'Career preparation'],
    city: 'Chennai',
    lat: 13.0827,
    lng: 80.2707,
    birthdayOffset: 42,
  },
  {
    key: 'student03',
    email: 'demo.student03@example.invalid',
    name: 'DEMO · Anika Das',
    role: 'student',
    department: 'ECE',
    batch: '2027',
    section: 'A',
    rollNumber: 'DEMO-ECE-01',
    bio: 'Fictional demo student prototyping low-cost robotics and connected devices.',
    skills: ['Arduino', 'Embedded C', 'IoT', 'PCB Design'],
    interests: ['Robotics', 'Hardware', 'Social impact'],
    city: 'Chennai',
    lat: 13.0569,
    lng: 80.2425,
    birthdayOffset: 1,
  },
  {
    key: 'student04',
    email: 'demo.student04@example.invalid',
    name: 'DEMO · Kabir Menon',
    role: 'student',
    department: 'IT',
    batch: '2026',
    section: 'A',
    rollNumber: 'DEMO-IT-01',
    bio: 'Fictional demo student learning platform engineering and building reliable services.',
    skills: ['Java', 'Docker', 'AWS', 'PostgreSQL'],
    interests: ['Cloud computing', 'Backend systems', 'Startups'],
    city: 'Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    birthdayOffset: 81,
  },
  {
    key: 'student05',
    email: 'demo.student05@example.invalid',
    name: 'DEMO · Sahana Kapoor',
    role: 'student',
    department: 'EEE',
    batch: '2027',
    section: 'B',
    rollNumber: 'DEMO-EEE-01',
    bio: 'Fictional demo student combining sustainable energy research with embedded design.',
    skills: ['MATLAB', 'Circuit Design', 'Solar PV', 'C'],
    interests: ['Clean energy', 'Electronics', 'Research'],
    city: 'Chennai',
    lat: 13.0108,
    lng: 80.2354,
    birthdayOffset: 115,
  },
  {
    key: 'student06',
    email: 'demo.student06@example.invalid',
    name: 'DEMO · Reyansh Nair',
    role: 'student',
    department: 'CSE',
    batch: '2026',
    section: 'C',
    rollNumber: 'DEMO-CSE-03',
    bio: 'Fictional demo student focused on full-stack engineering and peer-led learning.',
    skills: ['TypeScript', 'React', 'Git', 'Express'],
    interests: ['Developer tools', 'Mentorship', 'Design systems'],
    city: 'Hyderabad',
    lat: 17.385,
    lng: 78.4867,
    birthdayOffset: 155,
  },
  {
    key: 'faculty01',
    email: 'demo.faculty01@example.invalid',
    name: 'DEMO · Dr. Meera Krishnan',
    role: 'faculty',
    department: 'CSE',
    batch: '2012',
    employeeId: 'DEMO-FAC-CSE-01',
    profession: 'Associate Professor · Computer Science',
    company: 'MSEC Demo Faculty',
    bio: 'Fictional demo faculty profile supporting responsible AI, student research, and capstone teams.',
    skills: ['Machine Learning', 'Research Methods', 'Python', 'Mentorship'],
    interests: ['Applied AI', 'Student projects', 'Academic collaboration'],
    city: 'Chennai',
    lat: 13.0674,
    lng: 80.2376,
    birthdayOffset: 205,
  },
  {
    key: 'faculty02',
    email: 'demo.faculty02@example.invalid',
    name: 'DEMO · Dr. Nikhil Bose',
    role: 'faculty',
    department: 'ECE',
    batch: '2014',
    employeeId: 'DEMO-FAC-ECE-01',
    profession: 'Assistant Professor · Electronics',
    company: 'MSEC Demo Faculty',
    bio: 'Fictional demo faculty profile guiding robotics, embedded systems, and hardware capstones.',
    skills: ['Embedded Systems', 'Robotics', 'IoT', 'PCB Design'],
    interests: ['Assistive technology', 'Hardware labs', 'Student innovation'],
    city: 'Chennai',
    lat: 13.0674,
    lng: 80.2376,
    birthdayOffset: 238,
  },
  {
    key: 'faculty03',
    email: 'demo.faculty03@example.invalid',
    name: 'DEMO · Prof. Kavita Rao',
    role: 'faculty',
    department: 'IT',
    batch: '2011',
    employeeId: 'DEMO-FAC-IT-01',
    profession: 'Associate Professor · Information Technology',
    company: 'MSEC Demo Faculty',
    bio: 'Fictional demo faculty profile focused on secure software and industry-ready student projects.',
    skills: ['Java', 'Cloud Architecture', 'Software Testing', 'Security'],
    interests: ['Cloud systems', 'Capstone mentoring', 'Career readiness'],
    city: 'Chennai',
    lat: 13.0674,
    lng: 80.2376,
    birthdayOffset: 270,
  },
  {
    key: 'alumni01',
    email: 'demo.alumni01@example.invalid',
    name: 'DEMO · Leena Varghese',
    role: 'alumni',
    department: 'CSE',
    batch: '2021',
    graduationYear: 2021,
    profession: 'Senior Product Engineer',
    company: 'Northstar Labs · Demo',
    bio: 'Fictional MSEC alumna offering portfolio reviews, mock interviews, and early-career guidance.',
    skills: ['TypeScript', 'System Design', 'Product Engineering', 'Mentorship'],
    interests: ['Career access', 'Inclusive products', 'Alumni networking'],
    city: 'Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    birthdayOffset: 0,
  },
  {
    key: 'alumni02',
    email: 'demo.alumni02@example.invalid',
    name: 'DEMO · Dev Malhotra',
    role: 'alumni',
    department: 'IT',
    batch: '2020',
    graduationYear: 2020,
    profession: 'Cloud Platform Architect',
    company: 'Meridian Systems · Demo',
    bio: 'Fictional MSEC alumnus sharing practical cloud, infrastructure, and interview advice.',
    skills: ['AWS', 'Kubernetes', 'Java', 'Platform Engineering'],
    interests: ['Cloud infrastructure', 'Mentoring', 'Global careers'],
    city: 'Singapore',
    country: 'Singapore',
    lat: 1.3521,
    lng: 103.8198,
    birthdayOffset: 306,
  },
  {
    key: 'alumni03',
    email: 'demo.alumni03@example.invalid',
    name: 'DEMO · Farah Ahmed',
    role: 'alumni',
    department: 'ECE',
    batch: '2022',
    graduationYear: 2022,
    profession: 'Robotics Engineer',
    company: 'CircuitWorks · Demo',
    bio: 'Fictional MSEC alumna supporting robotics portfolios, hardware reviews, and referrals.',
    skills: ['Robotics', 'C++', 'Embedded Systems', 'Computer Vision'],
    interests: ['Assistive devices', 'Hardware startups', 'Student projects'],
    city: 'Chennai',
    lat: 13.0827,
    lng: 80.2707,
    birthdayOffset: 340,
  },
];

const palette = [
  ['#1D4ED8', '#14B8A6'],
  ['#7C3AED', '#EC4899'],
  ['#0F766E', '#84CC16'],
  ['#C2410C', '#F59E0B'],
  ['#4338CA', '#38BDF8'],
  ['#BE185D', '#FB7185'],
  ['#155E75', '#22D3EE'],
  ['#6D28D9', '#A78BFA'],
  ['#166534', '#4ADE80'],
  ['#9D174D', '#F472B6'],
  ['#1E40AF', '#818CF8'],
  ['#9A3412', '#FDBA74'],
];
const skinTones = ['#E8B894', '#9B6548', '#F0C9A6', '#C4855D', '#DBA17D', '#8F5A43'];
const hairColors = ['#1F2937', '#3F2B24', '#172554', '#2D1B14', '#3B2F2F', '#1C1917'];

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]);
}

function toSvgDataUrl(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function avatarImage(profile, index) {
  const [start, end] = palette[index % palette.length];
  const skin = skinTones[index % skinTones.length];
  const hair = hairColors[index % hairColors.length];
  return toSvgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>
    <rect width="512" height="512" rx="120" fill="url(#g)"/>
    <circle cx="410" cy="96" r="95" fill="#fff" opacity=".12"/>
    <circle cx="90" cy="430" r="135" fill="#fff" opacity=".1"/>
    <path d="M82 512c12-104 78-158 174-158s162 54 174 158" fill="${end}"/>
    <path d="M218 326h76v92h-76z" fill="${skin}"/>
    <ellipse cx="256" cy="224" rx="118" ry="144" fill="${skin}"/>
    <path d="M138 222c-10-118 38-172 122-172 90 0 133 63 116 171-15-13-28-32-37-59-41 24-105 34-171 31-6 13-16 23-30 29z" fill="${hair}"/>
    <path d="M171 230c18-12 38-12 56 0M285 230c18-12 38-12 56 0" fill="none" stroke="#483129" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="202" cy="258" rx="9" ry="12" fill="#1F2937"/>
    <ellipse cx="310" cy="258" rx="9" ry="12" fill="#1F2937"/>
    <path d="M222 308c20 18 48 18 68 0" fill="none" stroke="#8A4F47" stroke-width="9" stroke-linecap="round"/>
    <rect x="174" y="447" width="164" height="50" rx="25" fill="#0F172A" opacity=".65"/>
    <text x="256" y="481" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="25" font-weight="700" letter-spacing="5">DEMO</text>
  </svg>`);
}

function coverImage(index) {
  const [start, end] = palette[index % palette.length];
  return toSvgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500" viewBox="0 0 1600 500">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>
    <rect width="1600" height="500" fill="url(#g)"/>
    <path d="M0 390 Q300 250 610 390 T1220 360 T1800 340 V500 H0Z" fill="#fff" opacity=".12"/>
    <circle cx="1320" cy="100" r="210" fill="#fff" opacity=".1"/>
    <text x="80" y="145" fill="#fff" opacity=".85" font-family="Arial,sans-serif" font-size="42" font-weight="700" letter-spacing="10">MSGI ONE · DEMO PROFILE</text>
  </svg>`);
}

function campusPulseImage() {
  const campusPhoto = readFileSync(new URL('../public/images/campus.webp', import.meta.url));
  return `data:image/webp;base64,${campusPhoto.toString('base64')}`;
}

function posterImage(event, index) {
  const [start, end] = palette[(index + 6) % palette.length];
  return toSvgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>
    <rect width="1080" height="1350" fill="#0F172A"/>
    <rect x="34" y="34" width="1012" height="1282" rx="42" fill="url(#g)"/>
    <circle cx="900" cy="270" r="190" fill="#fff" opacity=".1"/>
    <path d="M34 900 Q300 770 540 910 T1046 880 V1316 H34Z" fill="#0F172A" opacity=".3"/>
    <text x="86" y="125" fill="#fff" opacity=".9" font-family="Arial,sans-serif" font-size="32" font-weight="700" letter-spacing="8">MSGI ONE · DEMO EVENT</text>
    <text x="86" y="330" fill="#fff" font-family="Arial,sans-serif" font-size="66" font-weight="700">${escapeXml(event.title)}</text>
    <text x="86" y="510" fill="#fff" font-family="Arial,sans-serif" font-size="38" font-weight="600">${escapeXml(event.dateLabel)}</text>
    <text x="86" y="575" fill="#fff" font-family="Arial,sans-serif" font-size="34">${escapeXml(event.time)}</text>
    <text x="86" y="690" fill="#fff" font-family="Arial,sans-serif" font-size="30">${escapeXml(event.venue)}</text>
    <rect x="86" y="1050" width="410" height="84" rx="42" fill="#fff"/>
    <text x="291" y="1105" text-anchor="middle" fill="#0F172A" font-family="Arial,sans-serif" font-size="28" font-weight="700">RSVP OPEN</text>
    <text x="86" y="1235" fill="#fff" opacity=".8" font-family="Arial,sans-serif" font-size="26">Fictional event details for presentation only</text>
  </svg>`);
}

function dateOffset(days) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function birthdayOffset(days) {
  const date = new Date(now);
  date.setUTCFullYear(now.getUTCFullYear() - (days === 0 ? 21 : 20));
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(12, 0, 0, 0);
  return date;
}

function hoursAgo(hours) {
  return new Date(now.getTime() - hours * 60 * 60 * 1000);
}

function minutesAgo(minutes) {
  return new Date(now.getTime() - minutes * 60 * 1000);
}

function formatEventDate(date) {
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const events = [
  {
    key: 'designJam',
    title: 'Campus Design Jam',
    date: dateOffset(8),
    time: '10:00 AM–4:00 PM IST',
    venue: 'Innovation Studio · MSEC',
    description: 'A friendly, cross-department sprint to prototype tools that make campus life easier.',
    host: 'faculty01',
  },
  {
    key: 'researchForum',
    title: 'Applied AI & Robotics Forum',
    date: dateOffset(15),
    time: '2:30–5:00 PM IST',
    venue: 'Seminar Hall B · MSEC',
    description: 'Faculty and alumni share practical research demos, lab pathways, and project ideas.',
    host: 'faculty02',
  },
];
events.forEach((event) => {
  event.dateLabel = formatEventDate(event.date);
});

const userIds = Object.fromEntries(profiles.map((profile) => [profile.key, new Types.ObjectId()]));
const postIds = {
  campusPulse: new Types.ObjectId(),
  designJam: new Types.ObjectId(),
  researchForum: new Types.ObjectId(),
  alumniRole: new Types.ObjectId(),
  projectShowcase: new Types.ObjectId(),
  cloudRole: new Types.ObjectId(),
};
const aidRequestIds = {
  competition: new Types.ObjectId(),
  hardware: new Types.ObjectId(),
};
const openingIds = {
  aiLab: new Types.ObjectId(),
  robotics: new Types.ObjectId(),
};
const conversationIds = {
  aidGroup: new Types.ObjectId(),
  applicationOne: new Types.ObjectId(),
  mentorshipOne: new Types.ObjectId(),
  facultyReview: new Types.ObjectId(),
  applicationTwo: new Types.ObjectId(),
  endorsementReview: new Types.ObjectId(),
};

const profileByKey = new Map(profiles.map((profile) => [profile.key, profile]));
const userId = (key) => userIds[key];
const photoFor = (key) => {
  const index = profiles.findIndex((profile) => profile.key === key);
  return avatarImage(profileByKey.get(key), index);
};

const userPassword = await bcrypt.hash(demoPassword, 10);
const userDocs = profiles.map((profile, index) => ({
  _id: userId(profile.key),
  email: profile.email,
  password: userPassword,
  role: profile.role,
  name: profile.name,
  institution: 'MSEC',
  department: profile.department,
  batch: profile.batch,
  section: profile.section,
  rollNumber: profile.rollNumber,
  employeeId: profile.employeeId,
  graduationYear: profile.graduationYear,
  profession: profile.profession || (profile.role === 'student' ? 'Student Researcher' : undefined),
  company: profile.company || (profile.role === 'student' ? 'MSEC Demo Cohort' : undefined),
  profilePhoto: avatarImage(profile, index),
  coverPhoto: coverImage(index),
  bio: `DEMO PROFILE · Fictional presentation account. ${profile.bio}`,
  skills: profile.skills,
  interests: profile.interests,
  dateOfBirth: birthdayOffset(profile.birthdayOffset),
  location: { city: profile.city, country: profile.country || 'India', lat: profile.lat, lng: profile.lng },
  isActive: true,
  emailVerified: true,
  demoExpiresAt: expiresAt,
}));

const postSpecs = [
  {
    key: 'campusPulse',
    author: 'student01',
    category: 'update',
    content: '[DEMO] Our cross-department team just finished the first prototype for a campus accessibility map. We are testing the flow with students this week—feedback welcome!',
    image: campusPulseImage(),
    likes: ['student02', 'faculty01', 'alumni01'],
    comments: [
      { user: 'faculty01', text: '[DEMO] Great user-research approach. Please share the prototype with the design lab.' },
      { user: 'alumni01', text: '[DEMO] Happy to review the product flow and accessibility checklist.' },
    ],
    ageHours: 2,
  },
  {
    key: 'designJam',
    author: 'faculty01',
    category: 'event',
    content: `[DEMO EVENT] Campus Design Jam · ${events[0].dateLabel} · ${events[0].time} · ${events[0].venue}. ${events[0].description} RSVP to help the faculty team plan capacity.`,
    image: posterImage(events[0], 0),
    likes: ['student01', 'student02', 'student06', 'alumni01'],
    comments: [{ user: 'student02', text: '[DEMO] RSVP is in—bringing our accessibility-map prototype.' }],
    ageHours: 5,
  },
  {
    key: 'researchForum',
    author: 'faculty02',
    category: 'event',
    content: `[DEMO EVENT] Applied AI & Robotics Forum · ${events[1].dateLabel} · ${events[1].time} · ${events[1].venue}. ${events[1].description} Students may bring a project poster or prototype.`,
    image: posterImage(events[1], 1),
    likes: ['student03', 'student05', 'alumni03'],
    comments: [{ user: 'student03', text: '[DEMO] Looking forward to sharing our low-cost sensor prototype.' }],
    ageHours: 9,
  },
  {
    key: 'alumniRole',
    author: 'alumni01',
    category: 'opportunity',
    content: '[DEMO OPPORTUNITY] Junior Product Engineer · Northstar Labs (Demo) · Hybrid, Bengaluru. We are looking for a curious early-career builder with React/TypeScript fundamentals, strong communication, and a portfolio project. Students can apply with a profile card in chat.',
    likes: ['student01', 'student02', 'student06'],
    comments: [{ user: 'student02', text: '[DEMO] I have applied with my project profile card—thank you for sharing.' }],
    ageHours: 7,
  },
  {
    key: 'projectShowcase',
    author: 'student03',
    category: 'achievement',
    content: '[DEMO] Our ECE team built a low-cost indoor air-quality monitor with a dashboard for the robotics lab. Faculty review is complete, and we are preparing a poster for the applied research forum.',
    image: posterImage({ title: 'Student Prototype Showcase', dateLabel: formatEventDate(dateOffset(3)), time: 'Demo build · 2026', venue: 'ECE Maker Lab · MSEC' }, 2),
    likes: ['faculty02', 'student05', 'alumni03'],
    comments: [{ user: 'faculty02', text: '[DEMO] Strong integration work. Your sensor-calibration notes are clear.' }],
    ageHours: 12,
  },
  {
    key: 'cloudRole',
    author: 'alumni02',
    category: 'opportunity',
    content: '[DEMO OPPORTUNITY] Cloud Platform Intern · Meridian Systems (Demo) · Remote-friendly. Build deployment automation and observability dashboards with a mentor. Open to 2026–2027 batches; Java, Docker, or AWS project experience is useful.',
    likes: ['student04', 'student06', 'faculty03'],
    comments: [{ user: 'student04', text: '[DEMO] This matches my platform project. I would love to learn more.' }],
    ageHours: 18,
  },
];

const postIdByKey = Object.fromEntries(postSpecs.map((post) => [post.key, postIds[post.key]]));
const postDocs = postSpecs.map((spec) => {
  const author = profileByKey.get(spec.author);
  return {
    _id: postIdByKey[spec.key],
    authorId: userId(spec.author),
    authorName: author.name,
    authorRole: author.role,
    authorPhoto: photoFor(spec.author),
    content: spec.content,
    media: spec.image ? [{ url: spec.image, type: 'image' }] : [],
    visibility: 'public',
    category: spec.category,
    likes: spec.likes.map(userId),
    likeCount: spec.likes.length,
    comments: spec.comments.map((comment, index) => {
      const commenter = profileByKey.get(comment.user);
      return {
        userId: userId(comment.user),
        userName: commenter.name,
        userRole: commenter.role,
        userPhoto: photoFor(comment.user),
        text: comment.text,
        createdAt: minutesAgo(index + 1),
      };
    }),
    createdAt: hoursAgo(spec.ageHours),
    demoExpiresAt: expiresAt,
  };
});

const connectionPairs = [
  ['student01', 'student02'], ['student01', 'faculty01'], ['student01', 'alumni01'],
  ['student02', 'faculty01'], ['student02', 'alumni01'], ['student02', 'alumni02'],
  ['student03', 'faculty02'], ['student03', 'alumni03'], ['student04', 'faculty03'],
  ['student04', 'alumni02'], ['student05', 'faculty02'], ['student05', 'alumni03'],
  ['student06', 'faculty01'], ['student06', 'alumni01'], ['student06', 'alumni02'],
  ['faculty01', 'alumni01'], ['faculty02', 'alumni03'], ['faculty03', 'alumni02'],
];
const connectionDocs = connectionPairs.map(([requester, recipient], index) => ({
  _id: new Types.ObjectId(),
  requesterId: userId(requester),
  recipientId: userId(recipient),
  status: 'accepted',
  message: '[DEMO] Presentation cohort connection.',
  createdAt: hoursAgo(index + 2),
  demoExpiresAt: expiresAt,
}));

const storySpecs = [
  { author: 'student01', mediaUrl: campusPulseImage(), mediaType: 'image', caption: '[DEMO] Prototype day with the campus team ✨', bgGradient: 'from-teal-700 via-cyan-700 to-blue-900' },
  { author: 'faculty01', mediaUrl: '', mediaType: 'text', caption: '[DEMO] Campus Design Jam RSVP is open—bring a problem worth solving.', bgGradient: 'from-indigo-800 via-violet-800 to-fuchsia-900' },
  { author: 'alumni01', mediaUrl: '', mediaType: 'text', caption: '[DEMO] Portfolio review office hours are open for MSEC students this week.', bgGradient: 'from-rose-700 via-pink-700 to-orange-700' },
  { author: 'student03', mediaUrl: posterImage({ title: 'Robotics Lab Notes', dateLabel: 'Demo build', time: 'Open lab', venue: 'ECE Maker Lab' }, 3), mediaType: 'image', caption: '[DEMO] Sensor calibration in progress.', bgGradient: 'from-emerald-800 via-teal-700 to-slate-900' },
];
const storyDocs = storySpecs.map((story) => {
  const author = profileByKey.get(story.author);
  return {
    _id: new Types.ObjectId(),
    authorId: userId(story.author),
    authorName: author.name,
    authorRole: author.role,
    authorPhoto: photoFor(story.author),
    mediaUrl: story.mediaUrl,
    mediaType: story.mediaType,
    caption: story.caption,
    bgGradient: story.bgGradient,
    expiresAt,
    demoExpiresAt: expiresAt,
  };
});

const birthdayDocs = profiles.map((profile, index) => ({
  _id: new Types.ObjectId(),
  userId: userId(profile.key),
  userName: profile.name,
  userRole: profile.role,
  userPhoto: photoFor(profile.key),
  dateOfBirth: userDocs[index].dateOfBirth,
  year: now.getUTCFullYear(),
  wishesSent: profile.key === 'student01' ? [userId('student02')] : [],
  wishCount: profile.key === 'student01' ? 1 : 0,
  isWished: profile.key === 'student01',
  demoExpiresAt: expiresAt,
}));

const aidRequestDocs = [
  {
    _id: aidRequestIds.competition,
    studentId: userId('student01'),
    department: 'CSE',
    batch: '2027',
    category: 'competition',
    title: 'Global Student Innovation Challenge registration',
    purpose: 'Registration and essential travel costs for the student accessibility-map team.',
    description: 'DEMO REQUEST · The team has been selected for the final round. Faculty reviewed the project summary and confirms the students are active MSEC participants.',
    amountNeeded: 24000,
    committedAmount: 15000,
    status: 'verified',
    verifiedBy: userId('faculty01'),
    verificationNote: 'DEMO VERIFIED · Project and student status checked by the CSE faculty mentor.',
    verifiedAt: hoursAgo(10),
    demoExpiresAt: expiresAt,
  },
  {
    _id: aidRequestIds.hardware,
    studentId: userId('student03'),
    department: 'ECE',
    batch: '2027',
    category: 'hardware',
    title: 'Low-cost air-quality monitor sensor kit',
    purpose: 'Purchase sensors and a microcontroller for the ECE capstone prototype.',
    description: 'DEMO REQUEST · The prototype is planned for the Applied AI & Robotics Forum. The request is awaiting department faculty verification.',
    amountNeeded: 9800,
    committedAmount: 0,
    status: 'pending',
    demoExpiresAt: expiresAt,
  },
];

const aidPledgeDocs = [{
  _id: new Types.ObjectId(),
  aidRequestId: aidRequestIds.competition,
  sponsorId: userId('alumni01'),
  kind: 'cash',
  amount: 15000,
  message: 'DEMO PLEDGE · I can cover the registration portion. The student and faculty mentor are included in the coordination chat.',
  conversationId: conversationIds.aidGroup,
  demoExpiresAt: expiresAt,
}];

const openingDocs = [
  {
    _id: openingIds.aiLab,
    facultyId: userId('faculty01'),
    title: 'Applied AI Lab · Student Research Assistants',
    openingType: 'research-lab',
    description: 'DEMO OPENING · Build evaluation dashboards and test accessible campus search. Shortlisted students will pair with a faculty mentor and present their work at the end of term.',
    department: 'CSE',
    targetBatches: ['2026', '2027'],
    requiredSkills: ['Python', 'React', 'Machine Learning'],
    status: 'open',
    demoExpiresAt: expiresAt,
  },
  {
    _id: openingIds.robotics,
    facultyId: userId('faculty02'),
    title: 'Robotics Capstone · Assistive Indoor Navigation',
    openingType: 'capstone',
    description: 'DEMO OPENING · Prototype a sensor-assisted navigation aid. Students will work across embedded firmware, calibration, and user testing.',
    department: 'ECE',
    targetBatches: ['2026', '2027'],
    requiredSkills: ['Arduino', 'Embedded C', 'IoT'],
    status: 'open',
    demoExpiresAt: expiresAt,
  },
];

const openingInterestSpecs = [
  { opening: 'aiLab', student: 'student02', status: 'shortlisted' },
  { opening: 'aiLab', student: 'student06', status: 'interested' },
  { opening: 'robotics', student: 'student03', status: 'shortlisted' },
  { opening: 'robotics', student: 'student05', status: 'interested' },
];
const openingInterestDocs = openingInterestSpecs.map((interest) => ({
  _id: new Types.ObjectId(),
  openingId: openingIds[interest.opening],
  studentId: userId(interest.student),
  status: interest.status,
  demoExpiresAt: expiresAt,
}));

const eventRsvpSpecs = [
  ['designJam', 'student01'], ['designJam', 'student02'], ['designJam', 'student06'],
  ['designJam', 'alumni01'], ['researchForum', 'student03'], ['researchForum', 'student05'],
];
const eventRsvpDocs = eventRsvpSpecs.map(([eventKey, attendee]) => ({
  _id: new Types.ObjectId(),
  postId: postIdByKey[eventKey],
  userId: userId(attendee),
  demoExpiresAt: expiresAt,
}));

const skillEndorsementSpecs = [
  ['student01', 'faculty01', 'React', 'DEMO · Clear component structure and thoughtful accessibility checks.'],
  ['student02', 'faculty01', 'Python', 'DEMO · Consistent, reproducible analysis in the lab project.'],
  ['student03', 'faculty02', 'Arduino', 'DEMO · Strong sensor integration and careful calibration notes.'],
  ['student04', 'faculty03', 'Java', 'DEMO · Reliable API implementation and well-tested service boundaries.'],
  ['student06', 'faculty01', 'TypeScript', 'DEMO · Strong type-safe UI contributions to the campus prototype.'],
];
const skillEndorsementDocs = skillEndorsementSpecs.map(([student, faculty, skill, note]) => ({
  _id: new Types.ObjectId(),
  studentId: userId(student),
  facultyId: userId(faculty),
  skill,
  note,
  demoExpiresAt: expiresAt,
}));

const availabilityDocs = ['alumni01', 'alumni02', 'alumni03'].map((alumni, index) => ({
  _id: new Types.ObjectId(),
  alumniId: userId(alumni),
  isOpen: true,
  weeklyLimit: index === 0 ? 4 : 3,
  topics: index === 1
    ? ['Cloud career review', 'Portfolio feedback', 'Mock interview']
    : index === 2
      ? ['Robotics portfolio', 'Hardware review', 'Internship preparation']
      : ['Resume review', 'System design', 'Mock interview'],
  demoExpiresAt: expiresAt,
}));

function weekStartUtc(date) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

const mentorshipDocs = [
  {
    _id: new Types.ObjectId(),
    alumniId: userId('alumni01'),
    studentId: userId('student03'),
    topic: 'Robotics portfolio review',
    message: 'DEMO · Please review my prototype story and suggest a strong internship portfolio structure.',
    weekStart: weekStartUtc(now),
    conversationId: conversationIds.mentorshipOne,
    status: 'completed',
    demoExpiresAt: expiresAt,
  },
  {
    _id: new Types.ObjectId(),
    alumniId: userId('alumni02'),
    studentId: userId('student04'),
    topic: 'Cloud platform mock interview',
    message: 'DEMO · I would like to practice explaining my deployment and monitoring project.',
    weekStart: weekStartUtc(now),
    conversationId: conversationIds.applicationTwo,
    status: 'requested',
    demoExpiresAt: expiresAt,
  },
];

const applicationDocs = [
  {
    _id: new Types.ObjectId(),
    postId: postIdByKey.alumniRole,
    studentId: userId('student02'),
    alumniId: userId('alumni01'),
    conversationId: conversationIds.applicationOne,
    status: 'referred',
    demoExpiresAt: expiresAt,
  },
  {
    _id: new Types.ObjectId(),
    postId: postIdByKey.cloudRole,
    studentId: userId('student04'),
    alumniId: userId('alumni02'),
    conversationId: conversationIds.applicationTwo,
    status: 'sent',
    demoExpiresAt: expiresAt,
  },
];

const endorsementDocs = [
  {
    _id: new Types.ObjectId(),
    studentId: userId('student01'),
    mentorId: userId('faculty01'),
    mentorRole: 'faculty',
    postId: postIdByKey.projectShowcase,
    category: 'competition',
    title: 'Faculty endorsement · Global Student Innovation Challenge',
    description: 'DEMO REQUEST · Confirm the accessibility-map team’s preparation and project ownership for the final-round competition.',
    status: 'endorsed',
    conversationId: conversationIds.facultyReview,
    guidanceNote: 'DEMO ENDORSEMENT · The student has demonstrated consistent project ownership and a clear, user-centered validation plan.',
    endorsedAt: hoursAgo(4),
    feedbackSignals: ['verified-project', 'consistent-contributor'],
    feedbackNote: 'DEMO FEEDBACK · The review helped us prepare a stronger presentation.',
    feedbackSubmittedAt: hoursAgo(2),
    demoExpiresAt: expiresAt,
  },
  {
    _id: new Types.ObjectId(),
    studentId: userId('student02'),
    mentorId: userId('alumni01'),
    mentorRole: 'alumni',
    postId: postIdByKey.alumniRole,
    category: 'other',
    title: 'Portfolio review · Junior Product Engineer',
    description: 'DEMO REQUEST · Please review my portfolio and advise whether the campus accessibility project is ready to share with a hiring team.',
    status: 'pending',
    demoExpiresAt: expiresAt,
  },
  {
    _id: new Types.ObjectId(),
    studentId: userId('student03'),
    mentorId: userId('faculty02'),
    mentorRole: 'faculty',
    postId: postIdByKey.projectShowcase,
    category: 'research',
    title: 'Capstone contribution review · Air-quality monitor',
    description: 'DEMO REQUEST · Please review my sensor calibration and embedded firmware contributions for the ECE capstone.',
    status: 'in_review',
    conversationId: conversationIds.endorsementReview,
    demoExpiresAt: expiresAt,
  },
];

const threadSpecs = [
  {
    key: 'aidGroup',
    participants: ['student01', 'faculty01', 'alumni01'],
    groupName: 'DEMO · Competition Aid Coordination',
    aidRequestId: aidRequestIds.competition,
    messages: [
      { from: 'student01', text: '[DEMO] I submitted the registration request for our accessibility-map team.', minutes: 58 },
      { from: 'faculty01', text: '[DEMO] Department verification is complete; the project summary and eligibility have been checked.', minutes: 44 },
      { from: 'alumni01', text: '[DEMO] I pledged ₹15,000 toward the verified registration costs. Please share the official payment steps here.', minutes: 31 },
      { from: 'student01', text: '[DEMO] Thank you both. I will coordinate the receipt and remaining amount in this thread.', minutes: 18 },
    ],
  },
  {
    key: 'applicationOne',
    participants: ['student02', 'alumni01'],
    messages: [
      { from: 'student02', text: '[DEMO] Hi Leena, I am applying for the Junior Product Engineer opportunity.', minutes: 125 },
      { from: 'student02', text: '[DEMO PROFILE CARD] Vihaan Iyer · CSE · Batch 2026 · Python, Machine Learning, Node.js, MongoDB · Built a campus accessibility-map prototype.', minutes: 121 },
      { from: 'alumni01', text: '[DEMO] Thanks, Vihaan. I reviewed your project card and shared your profile with the product team for a first-round conversation.', minutes: 113 },
    ],
  },
  {
    key: 'mentorshipOne',
    participants: ['student03', 'alumni01'],
    messages: [
      { from: 'student03', text: '[DEMO] Could you review my robotics portfolio and the sensor-calibration write-up?', minutes: 205 },
      { from: 'alumni01', text: '[DEMO] Absolutely. We completed the review; lead with the user problem, then show your calibration evidence and iteration.', minutes: 194 },
    ],
  },
  {
    key: 'facultyReview',
    participants: ['student01', 'faculty01'],
    messages: [
      { from: 'student01', text: '[DEMO] I have added the user-testing notes to the competition endorsement request.', minutes: 272 },
      { from: 'faculty01', text: '[DEMO] Endorsed. Your team has a clear validation story and has incorporated the feedback responsibly.', minutes: 258 },
    ],
  },
  {
    key: 'applicationTwo',
    participants: ['student04', 'alumni02'],
    messages: [
      { from: 'student04', text: '[DEMO] I am interested in the Cloud Platform Intern role. My project includes Docker deployment and service monitoring.', minutes: 350 },
      { from: 'student04', text: '[DEMO PROFILE CARD] Kabir Menon · IT · Batch 2026 · Java, Docker, AWS, PostgreSQL · Built a monitored deployment pipeline.', minutes: 345 },
      { from: 'alumni02', text: '[DEMO] Great, I have your application. Let us use the office-hour slot to practice the system-design walkthrough.', minutes: 337 },
    ],
  },
  {
    key: 'endorsementReview',
    participants: ['student03', 'faculty02'],
    messages: [
      { from: 'student03', text: '[DEMO] I sent the capstone review request with the latest sensor-calibration notes.', minutes: 490 },
      { from: 'faculty02', text: '[DEMO] I am reviewing the measurements and will add feedback before the forum.', minutes: 478 },
    ],
  },
];

const messageDocs = [];
const conversationDocs = threadSpecs.map((thread) => {
  const conversationId = conversationIds[thread.key];
  const participants = thread.participants.map(userId);
  const last = thread.messages[thread.messages.length - 1];
  for (const message of thread.messages) {
    const sender = profileByKey.get(message.from);
    messageDocs.push({
      _id: new Types.ObjectId(),
      conversationId,
      senderId: userId(message.from),
      senderName: sender.name,
      senderPhoto: photoFor(message.from),
      text: message.text,
      readBy: [userId(message.from)],
      createdAt: minutesAgo(message.minutes),
      demoExpiresAt: expiresAt,
    });
  }
  return {
    _id: conversationId,
    participants,
    participantNames: thread.participants.map((key) => profileByKey.get(key).name),
    isGroup: thread.participants.length > 2,
    groupName: thread.groupName,
    aidRequestId: thread.aidRequestId,
    lastMessage: last.text,
    lastMessageAt: minutesAgo(last.minutes),
    createdAt: minutesAgo(thread.messages[0].minutes + 10),
    demoExpiresAt: expiresAt,
  };
});

const notificationSpecs = [
  { to: 'student01', from: 'faculty01', title: 'DEMO · Student aid request verified', message: 'Your department faculty verified the competition request. It is now visible to alumni.', url: '/launchpad', type: 'system' },
  { to: 'student01', from: 'alumni01', title: 'DEMO · Alumni sponsorship offered', message: 'An alumnus pledged support and opened a three-person coordination chat.', url: `/messages/${conversationIds.aidGroup}`, type: 'message' },
  { to: 'faculty01', from: 'student02', title: 'DEMO · Student shortlisted', message: 'A student is shortlisted for the Applied AI Lab opening.', url: '/launchpad', type: 'system' },
  { to: 'student02', from: 'faculty01', title: 'DEMO · Project opening shortlist', message: 'You were shortlisted for the Applied AI Lab research assistant opening.', url: '/launchpad', type: 'system' },
  { to: 'alumni01', from: 'student02', title: 'DEMO · New opportunity application', message: 'A student shared a profile card and applied to your product engineering opportunity.', url: `/messages/${conversationIds.applicationOne}`, type: 'message' },
  { to: 'alumni02', from: 'student04', title: 'DEMO · Office-hour request', message: 'A student requested a cloud platform mock interview.', url: `/messages/${conversationIds.applicationTwo}`, type: 'message' },
  { to: 'student01', from: 'student02', title: 'DEMO · Birthday wish', message: 'Happy birthday! Wishing you a bright year of building and learning.', url: '/birthdays', type: 'birthday' },
  { to: 'student01', from: 'faculty01', title: 'DEMO · Faculty skill endorsement', message: 'Faculty endorsed your React skill with a project-based note.', url: `/profile/${userId('student01')}`, type: 'system' },
  { to: 'faculty02', from: 'student03', title: 'DEMO · Event RSVP', message: 'Students have RSVP’d to the Applied AI & Robotics Forum.', url: '/launchpad', type: 'system' },
  { to: 'student03', from: 'alumni01', title: 'DEMO · Mentorship completed', message: 'Your robotics portfolio office-hour review is marked complete.', url: `/messages/${conversationIds.mentorshipOne}`, type: 'message' },
];
const notificationDocs = notificationSpecs.map((notification, index) => ({
  _id: new Types.ObjectId(),
  userId: userId(notification.to),
  userEmail: profileByKey.get(notification.to).email,
  title: notification.title,
  message: notification.message,
  url: notification.url,
  type: notification.type,
  senderId: userId(notification.from),
  actionStatus: notification.type === 'birthday' ? 'pending' : 'none',
  read: false,
  createdAt: minutesAgo(index * 7 + 4),
  demoExpiresAt: expiresAt,
}));

const documents = [
  ['users', User, userDocs],
  ['posts', Post, postDocs],
  ['connections', Connection, connectionDocs],
  ['conversations', Conversation, conversationDocs],
  ['messages', Message, messageDocs],
  ['notifications', Notification, notificationDocs],
  ['birthdays', Birthday, birthdayDocs],
  ['stories', Story, storyDocs],
  ['aidRequests', AidRequest, aidRequestDocs],
  ['aidPledges', AidPledge, aidPledgeDocs],
  ['facultyOpenings', FacultyOpening, openingDocs],
  ['openingInterests', OpeningInterest, openingInterestDocs],
  ['eventRSVPs', EventRSVP, eventRsvpDocs],
  ['skillEndorsements', SkillEndorsement, skillEndorsementDocs],
  ['alumniAvailabilities', AlumniAvailability, availabilityDocs],
  ['mentorshipRequests', MentorshipRequest, mentorshipDocs],
  ['opportunityApplications', OpportunityApplication, applicationDocs],
  ['endorsementRequests', EndorsementRequest, endorsementDocs],
];

async function validateDocuments() {
  for (const [, Model, docs] of documents) {
    for (const doc of docs) {
      await new Model(doc).validate();
    }
  }
}

async function run() {
  if (!dryRun) assertDemoProductionTarget();
  await validateDocuments();
  if (dryRun) {
    console.log(`Validated ${documents.reduce((sum, [, , docs]) => sum + docs.length, 0)} synthetic demo records across ${documents.length} collections.`);
    return;
  }

  await connectToDatabase();
  await ensureDemoExpiryIndexes();
  await cleanupExpiredDemoBatches();

  const existingBatch = await DemoDataBatch.findOne({ key: BATCH_KEY }).lean();
  if (existingBatch) {
    throw new Error(`Demo batch already exists and expires at ${existingBatch.expiresAt.toISOString()}. Run npm run cleanup:demo before reseeding.`);
  }

  const emails = profiles.map((profile) => profile.email);
  if (await User.exists({ email: { $in: emails } })) {
    throw new Error('A synthetic demo email already exists without its demo batch registry; refusing to overwrite user data.');
  }

  const documentIds = Object.fromEntries(documents.map(([key, , docs]) => [key, docs.map((doc) => doc._id)]));
  await DemoDataBatch.create({ key: BATCH_KEY, expiresAt, documentIds });

  try {
    for (const [, Model, docs] of documents) {
      await Model.insertMany(docs, { ordered: true });
    }
  } catch (error) {
    await cleanupDemoBatchByKey(BATCH_KEY);
    throw error;
  }

  console.log(JSON.stringify({
    batchKey: BATCH_KEY,
    expiresAt: expiresAt.toISOString(),
    accountCount: profiles.length,
    demoAccounts: profiles.map(({ email, role }) => ({ email, role })),
    sharedTemporaryPassword: demoPassword,
    records: Object.fromEntries(documents.map(([key, , docs]) => [key, docs.length])),
  }, null, 2));
}

try {
  await run();
} catch (error) {
  console.error('Presentation demo seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
