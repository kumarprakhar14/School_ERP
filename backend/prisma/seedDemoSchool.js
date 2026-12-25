import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import prisma from '../src/utils/db.js';

// -----------------------------------------------------------------------------
// CONFIGURATION & CLI FLAGS
// -----------------------------------------------------------------------------

const SCHOOL_CODE = '808';
const SCHOOL_NAME = 'VidyaVihar Public School';
const SCHOOL_THEME_COLOR = '#1d4ed8';
const SCHOOL_DESCRIPTION =
  'VidyaVihar Public School is a CBSE-affiliated co-educational institution nurturing curious minds, strong values, and academic excellence since 1998.';
const SCHOOL_CONTACT_INFO =
  'Plot 42, Civil Lines, Gomti Nagar, Lucknow - 226010 | +91 522 230 4488 | office@vidyavihar.edu.in';
const SCHOOL_MERCHANT_NAME = 'VidyaVihar Public School';
const SCHOOL_UPI_ID = 'vidyavihar.fees@icici';
const DEFAULT_DEMO_PASSWORD = 'Demo@1234';

// Reference date matching current demo session (Sunday, 2026-12-20)
const ACADEMIC_YEAR_NAME = '2026-27';
const ACADEMIC_YEAR_START = '2026-04-01';
const ACADEMIC_YEAR_END = '2027-03-31';
const ATTENDANCE_END_DATE = '2026-12-19'; // Last working day (Saturday) before Sunday 2026-12-20
const DEMO_TODAY_STR = '2026-12-20';
const VALID_UNTIL = new Date('2027-12-31T23:59:59.000Z');

const args = process.argv.slice(2);
const SHOULD_RESET = args.includes('--reset');
const logoArg = args.find((a) => a.startsWith('--logo-url='));
const DEFAULT_LOGO_URL =
  'https://res.cloudinary.com/dkjxsipsx/image/upload/v1797758107/school_erp/vidyavihar_public_school_logo.jpg';
const LOGO_URL = logoArg ? logoArg.slice('--logo-url='.length).trim() : DEFAULT_LOGO_URL;

// -----------------------------------------------------------------------------
// DETERMINISTIC PRNG (Mulberry32)
// -----------------------------------------------------------------------------

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = createRng(8082026);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// -----------------------------------------------------------------------------
// DATE HELPERS (UTC Midnight Normalized)
// -----------------------------------------------------------------------------

const utcDate = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const toDateStr = (d) => d.toISOString().slice(0, 10);

const utcDateTime = (dateStr, hour = 10, minute = 0) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hour, minute, 0, 0));
};

function getWorkingDays(startStr, endStr, overrides) {
  const result = [];
  const cursor = utcDate(startStr);
  const end = utcDate(endStr);
  while (cursor <= end) {
    const isSunday = cursor.getUTCDay() === 0;
    let status = isSunday ? 'HOLIDAY' : 'WORKING';
    const match = overrides.find(
      (o) => cursor >= utcDate(o.startDate) && cursor <= utcDate(o.endDate)
    );
    if (match) {
      status = match.status;
    }
    if (status === 'WORKING') {
      result.push(new Date(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

// -----------------------------------------------------------------------------
// MASTER DATA
// -----------------------------------------------------------------------------

const FIRST_NAMES_MALE = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Ayaan', 'Krishna',
  'Ishaan', 'Shaurya', 'Atharva', 'Advait', 'Pranav', 'Dhruv', 'Kabir', 'Ritvik',
  'Darsh', 'Raghav', 'Siddharth', 'Rohan', 'Yash', 'Kunal', 'Manav', 'Nikhil',
  'Devansh', 'Lakshya', 'Harsh', 'Rudra', 'Ansh', 'Om', 'Karthik', 'Samarth',
  'Tejas', 'Vedant', 'Shubham', 'Gaurav', 'Tushar', 'Abhinav', 'Mayank', 'Utkarsh',
  'Saurabh', 'Rishi', 'Arnav', 'Parth', 'Naman', 'Akshat', 'Chirag', 'Piyush',
  'Varun', 'Tanmay',
];

const FIRST_NAMES_FEMALE = [
  'Ananya', 'Aadhya', 'Saanvi', 'Diya', 'Pari', 'Myra', 'Sara', 'Ira',
  'Aarohi', 'Navya', 'Kiara', 'Riya', 'Ishita', 'Meera', 'Kavya', 'Shruti',
  'Priya', 'Neha', 'Pooja', 'Tanvi', 'Simran', 'Aditi', 'Nandini', 'Kriti',
  'Sneha', 'Ritika', 'Aishwarya', 'Manya', 'Avni', 'Khushi', 'Palak', 'Jiya',
  'Mahira', 'Radhika', 'Vanya', 'Pragya', 'Suhani', 'Bhavna', 'Divya', 'Akanksha',
  'Zoya', 'Mehak', 'Kajal', 'Srishti', 'Vidhi', 'Niharika', 'Trisha', 'Stuti',
  'Garima', 'Shreya',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Gupta', 'Singh', 'Patel', 'Mishra', 'Tiwari', 'Pandey',
  'Yadav', 'Chauhan', 'Nair', 'Iyer', 'Menon', 'Kulkarni', 'Joshi', 'Deshmukh',
  'Chatterjee', 'Banerjee', 'Mukherjee', 'Bose', 'Sen', 'Rao', 'Reddy', 'Kapoor',
  'Malhotra', 'Khanna', 'Bhatia', 'Sethi', 'Agarwal', 'Bansal', 'Garg', 'Jain',
  'Saxena', 'Srivastava', 'Dubey', 'Shukla', 'Tripathi', 'Dwivedi', 'Mehta', 'Shah',
  'Kaur', 'Gill', 'Sodhi', 'Bhatt', 'Pawar', 'Thakur', 'Choudhary', 'Sinha',
  'Kumar', 'Rajput',
];

function generateUniqueStudentNames(count) {
  const names = [];
  const used = new Set();
  for (let i = 0; i < count; i++) {
    const isFemale = i % 2 === 1;
    const pool = isFemale ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE;
    let first = pool[(Math.floor(i / 2) + i) % pool.length];
    let last = LAST_NAMES[(i * 7 + Math.floor(i / 10)) % LAST_NAMES.length];
    let full = `${first} ${last}`;
    let attempt = 1;
    while (used.has(full)) {
      last = LAST_NAMES[(i * 7 + attempt * 3) % LAST_NAMES.length];
      full = `${first} ${last}`;
      attempt++;
    }
    used.add(full);
    names.push(full);
  }
  return names;
}

const ADMINS = [
  {
    erpId: `${SCHOOL_CODE}001`,
    name: 'Dr. Rajeshwar Prasad',
    contactDetails: '9839011201',
    isPrimary: true,
  },
  {
    erpId: `${SCHOOL_CODE}002`,
    name: 'Mrs. Sunita Verma',
    contactDetails: '9839011202',
    isPrimary: false,
  },
];

const ACCOUNTS_STAFF = [
  {
    erpId: `${SCHOOL_CODE}003`,
    name: 'Mr. Arvind Kulkarni',
    contactDetails: '9839011203',
  },
];

const TEACHERS = [
  { erpId: `${SCHOOL_CODE}004`, name: 'Mr. Vikramaditya Sharma', designation: 'Senior Mathematics Teacher', contactDetails: '9839011301', subjectCode: 'MATH', classTeacherOf: '10' },
  { erpId: `${SCHOOL_CODE}005`, name: 'Ms. Ananya Chatterjee', designation: 'Head of Science Department', contactDetails: '9839011302', subjectCode: 'SCI', classTeacherOf: '9' },
  { erpId: `${SCHOOL_CODE}006`, name: 'Mrs. Meenakshi Iyer', designation: 'Senior English Teacher', contactDetails: '9839011303', subjectCode: 'ENG', classTeacherOf: '8' },
  { erpId: `${SCHOOL_CODE}007`, name: 'Mr. Santosh Tiwari', designation: 'Hindi Sahitya Teacher', contactDetails: '9839011304', subjectCode: 'HIN', classTeacherOf: '7' },
  { erpId: `${SCHOOL_CODE}008`, name: 'Dr. Kavita Deshmukh', designation: 'Social Studies Faculty', contactDetails: '9839011305', subjectCode: 'SST', classTeacherOf: '6' },
  { erpId: `${SCHOOL_CODE}009`, name: 'Mr. Rohan Malhotra', designation: 'Computer Science & IT Coordinator', contactDetails: '9839011306', subjectCode: 'CS', classTeacherOf: '5' },
  { erpId: `${SCHOOL_CODE}010`, name: 'Mrs. Gayatri Joshi', designation: 'Sanskrit & Moral Science Teacher', contactDetails: '9839011307', subjectCode: 'SKT', classTeacherOf: '4' },
  { erpId: `${SCHOOL_CODE}011`, name: 'Mr. Harpreet Singh', designation: 'Physical Education Coach', contactDetails: '9839011308', subjectCode: 'PE', classTeacherOf: '3' },
  { erpId: `${SCHOOL_CODE}012`, name: 'Ms. Nandini Nair', designation: 'Art, Craft & Cultural Coordinator', contactDetails: '9839011309', subjectCode: 'ART', classTeacherOf: '2' },
];

const SUBJECTS = [
  { name: 'Mathematics', code: 'MATH' },
  { name: 'Science', code: 'SCI' },
  { name: 'English', code: 'ENG' },
  { name: 'Hindi', code: 'HIN' },
  { name: 'Social Studies', code: 'SST' },
  { name: 'Computer Science', code: 'CS' },
  { name: 'Sanskrit', code: 'SKT' },
  { name: 'Physical Education', code: 'PE' },
  { name: 'Art & Craft', code: 'ART' },
];

const PERIODS = [
  { name: 'Period 1', startTime: '08:00', endTime: '08:45', teachable: true },
  { name: 'Period 2', startTime: '08:45', endTime: '09:30', teachable: true },
  { name: 'Period 3', startTime: '09:30', endTime: '10:15', teachable: true },
  { name: 'Lunch Break', startTime: '10:15', endTime: '10:45', teachable: false },
  { name: 'Period 4', startTime: '10:45', endTime: '11:30', teachable: true },
  { name: 'Period 5', startTime: '11:30', endTime: '12:15', teachable: true },
  { name: 'Period 6', startTime: '12:15', endTime: '13:00', teachable: true },
];

const DAYS_OF_WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

const CALENDAR_OVERRIDES = [
  { startDate: '2026-04-14', endDate: '2026-04-14', status: 'HOLIDAY', reason: 'Dr. Ambedkar Jayanti' },
  { startDate: '2026-05-18', endDate: '2026-06-15', status: 'VACATION', reason: 'Summer Vacation' },
  { startDate: '2026-08-15', endDate: '2026-08-15', status: 'HOLIDAY', reason: 'Independence Day' },
  { startDate: '2026-08-28', endDate: '2026-08-28', status: 'HOLIDAY', reason: 'Raksha Bandhan' },
  { startDate: '2026-09-04', endDate: '2026-09-04', status: 'HOLIDAY', reason: 'Janmashtami' },
  { startDate: '2026-10-02', endDate: '2026-10-02', status: 'HOLIDAY', reason: 'Gandhi Jayanti' },
  { startDate: '2026-10-19', endDate: '2026-10-21', status: 'VACATION', reason: 'Dussehra Break' },
  { startDate: '2026-11-08', endDate: '2026-11-12', status: 'VACATION', reason: 'Diwali Break' },
  { startDate: '2026-11-24', endDate: '2026-11-24', status: 'HOLIDAY', reason: 'Guru Nanak Jayanti' },
  { startDate: '2026-12-25', endDate: '2026-12-31', status: 'VACATION', reason: 'Winter Vacation' },
  { startDate: '2027-01-26', endDate: '2027-01-26', status: 'HOLIDAY', reason: 'Republic Day' },
  { startDate: '2027-03-23', endDate: '2027-03-23', status: 'HOLIDAY', reason: 'Holi' },
];

// All fee amounts stored in PAISE (1 INR = 100 paise)
const FEE_STRUCTURES = [
  {
    name: 'Primary Wing Fee Structure (Classes 1–5)',
    classRange: [1, 2, 3, 4, 5],
    monthlyTotal: 250000, // ₹2,500
    items: [
      { name: 'Tuition Fee', amount: 180000 },
      { name: 'Smart Class & Activity Lab', amount: 30000 },
      { name: 'Sports & Activities', amount: 20000 },
      { name: 'Library Fee', amount: 20000 },
    ],
  },
  {
    name: 'Middle Wing Fee Structure (Classes 6–8)',
    classRange: [6, 7, 8],
    monthlyTotal: 320000, // ₹3,200
    items: [
      { name: 'Tuition Fee', amount: 220000 },
      { name: 'Computer & Science Lab', amount: 50000 },
      { name: 'Sports & Activities', amount: 30000 },
      { name: 'Library Fee', amount: 20000 },
    ],
  },
  {
    name: 'High School Fee Structure (Classes 9–10)',
    classRange: [9, 10],
    monthlyTotal: 400000, // ₹4,000
    items: [
      { name: 'Tuition Fee', amount: 280000 },
      { name: 'Science & IT Lab', amount: 60000 },
      { name: 'Board Exam Preparation', amount: 40000 },
      { name: 'Library Fee', amount: 20000 },
    ],
  },
];

const BILLING_MONTHS = [
  { year: 2026, month: 4, label: 'April 2026', dueDate: '2026-04-10', createdDate: '2026-04-01' },
  { year: 2026, month: 5, label: 'May 2026', dueDate: '2026-05-10', createdDate: '2026-05-01' },
  { year: 2026, month: 6, label: 'June 2026', dueDate: '2026-06-10', createdDate: '2026-06-01' },
  { year: 2026, month: 7, label: 'July 2026', dueDate: '2026-07-10', createdDate: '2026-07-01' },
  { year: 2026, month: 8, label: 'August 2026', dueDate: '2026-08-10', createdDate: '2026-08-01' },
  { year: 2026, month: 9, label: 'September 2026', dueDate: '2026-09-10', createdDate: '2026-09-01' },
  { year: 2026, month: 10, label: 'October 2026', dueDate: '2026-10-10', createdDate: '2026-10-01' },
  { year: 2026, month: 11, label: 'November 2026', dueDate: '2026-11-10', createdDate: '2026-11-01' },
  { year: 2026, month: 12, label: 'December 2026', dueDate: '2026-12-28', createdDate: '2026-12-01' },
];

// 16 notices (Note: Backend RBAC in notice.routes.js permits only ADMIN/TEACHER to publish notices.
// Student Council / Club announcements are published by their faculty coordinators.)
const NOTICES = [
  {
    title: 'Winter Vacation Schedule (Dec 25 – Dec 31, 2026)',
    content: 'The school will remain closed for Winter Vacation from Friday, December 25 to Thursday, December 31, 2026. Regular classes will resume on Friday, January 1, 2027 at 08:00 AM sharp. Wishing all students and families a joyful holiday season!',
    targetRoles: [],
    authorKey: '808001',
    createdAt: '2026-12-19T09:30:00Z',
  },
  {
    title: 'Pre-Board Examination Datesheet for Class 10',
    content: 'Pre-Board examinations for Class 10 begin on January 11, 2027. Students are advised to collect their hall tickets from the class teacher by January 6, 2027 and clear all pending library dues.',
    targetRoles: ['STUDENT', 'TEACHER'],
    authorKey: '808002',
    createdAt: '2026-12-17T11:00:00Z',
  },
  {
    title: 'December Fee Reminder & UPI Verification Timeline',
    content: 'Kindly clear December 2026 tuition fees on or before December 28, 2026. Parents paying via UPI (vidyavihar.fees@icici) must upload the 12-digit UTR number in the portal; verification completes within 1 working day.',
    targetRoles: ['STUDENT', 'ACCOUNTS'],
    authorKey: '808001',
    createdAt: '2026-12-15T10:15:00Z',
  },
  {
    title: 'Student Council: Annual Winter Charity Drive',
    content: 'Posted on behalf of the Student Council (via Cultural Coordinator): We are collecting warm woollens, notebooks, and stationery in Room 104 from Dec 16–23 to donate to local community shelters.',
    targetRoles: ['STUDENT'],
    authorKey: '808012',
    createdAt: '2026-12-14T08:45:00Z',
  },
  {
    title: 'Staff Meeting: Term-II Assessment Moderation',
    content: 'All teaching staff are requested to attend the Term-II rubric moderation meeting on Monday, December 21 at 01:30 PM in the Principal Conference Room with updated marks registers.',
    targetRoles: ['TEACHER'],
    authorKey: '808001',
    createdAt: '2026-12-12T13:00:00Z',
  },
  {
    title: 'Parent-Teacher Meeting (PTM) — Classes 1 to 10',
    content: 'The Term-II PTM will be held on Saturday, December 26? No — rescheduled to Saturday, January 2, 2027 from 09:00 AM to 12:30 PM due to Winter Vacation. Report cards for Unit Test II will be shared.',
    targetRoles: ['STUDENT', 'TEACHER'],
    authorKey: '808002',
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    title: 'Science Club: Inter-House Robotics Workshop',
    content: 'On behalf of the Student Science Club: Students of Classes 6–10 interested in Arduino basics and line-follower bots may register with Ms. Ananya Chatterjee by December 22. Limited to 40 seats.',
    targetRoles: ['STUDENT'],
    authorKey: '808005',
    createdAt: '2026-12-07T10:30:00Z',
  },
  {
    title: 'Accounts Audit & Pending Cheque Reconciliation',
    content: 'All pending cheque receipts from November and early December must be reconciled before December 24, 2026 for the Q3 internal audit closure.',
    targetRoles: ['ACCOUNTS'],
    authorKey: '808001',
    createdAt: '2026-12-04T14:20:00Z',
  },
  {
    title: 'Annual Sports Day Practice Schedule',
    content: 'March-past and track-event rehearsals for Annual Sports Day (January 23, 2027) will run daily during Period 6 starting December 14. Students must wear house uniforms and sports shoes.',
    targetRoles: ['STUDENT', 'TEACHER'],
    authorKey: '808011',
    createdAt: '2026-12-01T09:15:00Z',
  },
  {
    title: 'Eco Club: Campus Cleanliness & Sapling Drive',
    content: 'On behalf of the Student Eco Club: Volunteers from Classes 5–9 will participate in the campus plantation drive this Saturday from 08:30 AM to 10:00 AM near the Basketball Court.',
    targetRoles: ['STUDENT'],
    authorKey: '808008',
    createdAt: '2026-11-27T08:00:00Z',
  },
  {
    title: 'Guru Nanak Jayanti Holiday Notice',
    content: 'The school will remain closed on Tuesday, November 24, 2026 on account of Guru Nanak Jayanti. Regular classes resume on Wednesday, November 25.',
    targetRoles: [],
    authorKey: '808001',
    createdAt: '2026-11-20T12:00:00Z',
  },
  {
    title: 'Literary Society: Inter-School Debate Selection',
    content: 'On behalf of the Student Literary Society: Auditions for the Lucknow Inter-School English Debate will take place in the Auditorium on November 26 during lunch recess.',
    targetRoles: ['STUDENT'],
    authorKey: '808006',
    createdAt: '2026-11-18T11:30:00Z',
  },
  {
    title: 'Coding Club: Winter Scratch & Python Challenge',
    content: 'On behalf of the Student Coding Club: Submit your mini-project abstract to Mr. Rohan Malhotra before November 30. Best projects will be showcased during the Annual Tech Fair.',
    targetRoles: ['STUDENT'],
    authorKey: '808009',
    createdAt: '2026-11-14T10:00:00Z',
  },
  {
    title: 'Attendance Register Locking Policy Update',
    content: 'Teachers are reminded to save and lock daily section attendance by 09:30 AM each working day. Any retrospective edit requests must be approved by the Vice Principal.',
    targetRoles: ['TEACHER'],
    authorKey: '808002',
    createdAt: '2026-11-05T09:00:00Z',
  },
  {
    title: 'Diwali Break Holiday Announcement',
    content: 'School will remain closed for Diwali Break from November 8 to November 12, 2026. We wish all students, parents, and staff a safe and prosperous Diwali!',
    targetRoles: [],
    authorKey: '808001',
    createdAt: '2026-11-02T15:00:00Z',
  },
  {
    title: 'Art Exhibition Entries Open (Classes 1–10)',
    content: 'On behalf of the Student Fine Arts Guild: Submit watercolor, poster, or eco-craft entries for the Annual Art Exhibition to Ms. Nandini Nair by December 18.',
    targetRoles: ['STUDENT'],
    authorKey: '808012',
    createdAt: '2026-10-28T10:45:00Z',
  },
];

// Clean up minor typo in Notice #6 content
NOTICES[5].content =
  'The Term-II Parent-Teacher Meeting will be held on Saturday, January 2, 2027 from 09:00 AM to 12:30 PM. Report cards for Unit Test II will be distributed and discussed with parents.';

// 18 assignments across all classes (12 past-due + 6 upcoming active)
const ASSIGNMENTS_SPEC = [
  // Past-due (12)
  { className: '10', teacherErp: '808004', title: 'Quadratic Equations Practice Set', description: 'Solve exercises 4.1 and 4.2 (all word problems) and upload scanned notebook pages in PDF format.', dueDate: '2026-11-18T17:00:00Z', createdAt: '2026-11-06T09:00:00Z', submitRate: 0.92 },
  { className: '10', teacherErp: '808005', title: 'Chemical Reactions Lab Report', description: 'Document observations for the displacement reaction experiment including balanced chemical equations.', dueDate: '2026-12-04T17:00:00Z', createdAt: '2026-11-22T10:00:00Z', submitRate: 0.88 },
  { className: '9', teacherErp: '808005', title: 'Laws of Motion Numericals', description: 'Attempt numerical questions 1–15 from Chapter 9 with free-body diagrams.', dueDate: '2026-11-25T17:00:00Z', createdAt: '2026-11-13T11:00:00Z', submitRate: 0.84 },
  { className: '9', teacherErp: '808004', title: 'Linear Equations in Two Variables', description: 'Plot graphs for all 6 equations on graph paper and label intercepts clearly.', dueDate: '2026-12-10T17:00:00Z', createdAt: '2026-11-28T09:30:00Z', submitRate: 0.80 },
  { className: '8', teacherErp: '808006', title: 'Book Review: The Jungle Book', description: 'Write a 400-word analytical review focusing on character growth and themes.', dueDate: '2026-11-28T17:00:00Z', createdAt: '2026-11-15T10:15:00Z', submitRate: 0.84 },
  { className: '8', teacherErp: '808008', title: 'Indian Freedom Struggle Timeline', description: 'Create an illustrated timeline from 1857 to 1947 highlighting key movements.', dueDate: '2026-12-12T17:00:00Z', createdAt: '2026-12-01T08:45:00Z', submitRate: 0.76 },
  { className: '7', teacherErp: '808007', title: 'Hindi Essay: Swachh Bharat Abhiyan', description: 'Write a neat 250-word essay in Hindi covering causes, actions, and civic responsibility.', dueDate: '2026-11-30T17:00:00Z', createdAt: '2026-11-19T12:00:00Z', submitRate: 0.88 },
  { className: '6', teacherErp: '808008', title: 'Map Work: Major Rivers of India', description: 'Mark and label 10 major Himalayan and Peninsular rivers on a political map of India.', dueDate: '2026-12-05T17:00:00Z', createdAt: '2026-11-23T11:30:00Z', submitRate: 0.80 },
  { className: '5', teacherErp: '808009', title: 'Scratch Animation Mini-Project', description: 'Build a short 2-sprite interactive quiz story in Scratch and upload a screenshot PDF.', dueDate: '2026-12-08T17:00:00Z', createdAt: '2026-11-26T09:00:00Z', submitRate: 0.72 },
  { className: '4', teacherErp: '808010', title: 'Sanskrit Shloka Recitation Sheet', description: 'Write meanings of any 3 Subhashitani shlokas neatly in your notebook.', dueDate: '2026-12-02T17:00:00Z', createdAt: '2026-11-21T10:00:00Z', submitRate: 0.84 },
  { className: '3', teacherErp: '808011', title: 'Healthy Daily Routine Chart', description: 'Prepare a 7-day sleep, water intake, and outdoor play tracker signed by parents.', dueDate: '2026-12-11T17:00:00Z', createdAt: '2026-12-02T09:00:00Z', submitRate: 0.76 },
  { className: '2', teacherErp: '808012', title: 'Autumn Leaf Greeting Card', description: 'Craft a greeting card using fallen leaves and upload a clear photo of your work.', dueDate: '2026-12-14T17:00:00Z', createdAt: '2026-12-03T10:00:00Z', submitRate: 0.80 },

  // Upcoming active (6) — ensures students have pending assignments on dashboard!
  { className: '10', teacherErp: '808006', title: 'Formal Letter Writing Assignment', description: 'Write a letter to the Municipal Commissioner on rainwater harvesting awareness (150–180 words).', dueDate: '2026-12-24T17:00:00Z', createdAt: '2026-12-14T09:00:00Z', submitRate: 0.36 },
  { className: '10', teacherErp: '808009', title: 'SQL Queries Practice Worksheet', description: 'Write and test SELECT, GROUP BY, and JOIN queries on the sample student table.', dueDate: '2026-12-29T17:00:00Z', createdAt: '2026-12-16T10:30:00Z', submitRate: 0.24 },
  { className: '9', teacherErp: '808008', title: 'Disaster Management Project', description: 'Submit a 4-page report on earthquake preparedness measures for schools.', dueDate: '2026-12-28T17:00:00Z', createdAt: '2026-12-15T11:00:00Z', submitRate: 0.28 },
  { className: '8', teacherErp: '808004', title: 'Algebraic Identities Worksheet', description: 'Solve the 20 identity-based simplification problems distributed in class.', dueDate: '2026-12-26T17:00:00Z', createdAt: '2026-12-14T12:00:00Z', submitRate: 0.32 },
  { className: '7', teacherErp: '808005', title: 'Soil Profile Model Diagram', description: 'Draw and label all horizons of a soil profile with short descriptions of each layer.', dueDate: '2026-12-27T17:00:00Z', createdAt: '2026-12-16T09:15:00Z', submitRate: 0.28 },
  { className: '1', teacherErp: '808006', title: 'Picture Story: My Winter Holiday', description: 'Draw 3 pictures of your favorite winter activity and write one sentence under each.', dueDate: '2027-01-04T17:00:00Z', createdAt: '2026-12-18T10:00:00Z', submitRate: 0.20 },
];

// -----------------------------------------------------------------------------
// CLEANUP ONLY SCHOOL 808 (NEVER TOUCH OTHER SCHOOLS, PLANS, OR SUPER_ADMINs)
// -----------------------------------------------------------------------------

async function deleteExistingDemoSchool(schoolId) {
  console.log(`Removing existing demo school (${SCHOOL_CODE}) records...`);
  await prisma.$transaction([
    prisma.assignmentSubmission.deleteMany({ where: { assignment: { schoolId } } }),
    prisma.attendance.deleteMany({ where: { section: { class: { schoolId } } } }),
    prisma.payment.deleteMany({ where: { schoolId } }),
    prisma.feeInvoice.deleteMany({ where: { schoolId } }),
    prisma.feeStructureItems.deleteMany({ where: { feeStructure: { schoolId } } }),
    prisma.feeStructure.deleteMany({ where: { schoolId } }),
    prisma.bugReport.deleteMany({ where: { reportedBy: { schoolId } } }),
    prisma.timeTableEntry.deleteMany({ where: { class: { schoolId } } }),
    prisma.teacherAssignment.deleteMany({ where: { academicYear: { schoolId } } }),
    prisma.academicYear.deleteMany({ where: { schoolId } }),
    prisma.assignment.deleteMany({ where: { schoolId } }),
    prisma.notice.deleteMany({ where: { schoolId } }),
    prisma.studentProfile.deleteMany({ where: { user: { schoolId } } }),
    prisma.teacherProfile.deleteMany({ where: { user: { schoolId } } }),
    prisma.period.deleteMany({ where: { schoolId } }),
    prisma.subject.deleteMany({ where: { schoolId } }),
    prisma.section.deleteMany({ where: { class: { schoolId } } }),
    prisma.class.deleteMany({ where: { schoolId } }),
    prisma.userNotification.deleteMany({
      where: { OR: [{ user: { schoolId } }, { notificationLog: { schoolId } }] },
    }),
    prisma.notificationLog.deleteMany({ where: { schoolId } }),
    prisma.pushSubscription.deleteMany({
      where: { OR: [{ schoolId }, { user: { schoolId } }] },
    }),
    prisma.importJob.deleteMany({ where: { schoolId } }),
    prisma.searchLog.deleteMany({ where: { schoolId } }),
    prisma.paymentTransaction.deleteMany({ where: { paymentOrder: { schoolId } } }),
    prisma.paymentOrder.deleteMany({ where: { schoolId } }),
    prisma.schoolFeatureOverride.deleteMany({ where: { schoolId } }),
    prisma.schoolSubscription.deleteMany({ where: { schoolId } }),
    prisma.academicCalendarOverride.deleteMany({ where: { schoolId } }),
    prisma.user.deleteMany({ where: { schoolId } }),
    prisma.schoolSettings.deleteMany({ where: { schoolId } }),
    prisma.school.delete({ where: { id: schoolId } }),
  ]);
  console.log('Previous demo school removed cleanly.');
}

// -----------------------------------------------------------------------------
// MAIN SEEDER
// -----------------------------------------------------------------------------

async function main() {
  console.log(`=== Seeding Demo School: ${SCHOOL_NAME} (Code: ${SCHOOL_CODE}) ===`);

  const existing = await prisma.school.findUnique({ where: { code: SCHOOL_CODE } });
  if (existing) {
    if (!SHOULD_RESET) {
      console.log(`School ${SCHOOL_CODE} (${existing.name}) already exists. Pass --reset to recreate it.`);
      return;
    }
    await deleteExistingDemoSchool(existing.id);
  }

  const passwordHash = await bcrypt.hash(DEFAULT_DEMO_PASSWORD, 10);

  // 1. SCHOOL & SETTINGS
  const school = await prisma.school.create({
    data: {
      code: SCHOOL_CODE,
      name: SCHOOL_NAME,
      status: 'ACTIVE',
      validUntil: VALID_UNTIL,
      settings: {
        create: {
          logoUrl: LOGO_URL || null,
          themeColor: SCHOOL_THEME_COLOR,
          description: SCHOOL_DESCRIPTION,
          contactInfo: SCHOOL_CONTACT_INFO,
          merchantName: SCHOOL_MERCHANT_NAME,
          upiId: SCHOOL_UPI_ID,
        },
      },
    },
    include: { settings: true },
  });
  console.log(`1. School & settings created: ${school.id}`);

  // 2. SUBSCRIPTION & SAAS BILLING ORDER (Links to existing Growth plan if present)
  const growthPlan = await prisma.subscriptionPlan.findFirst({
    where: { name: 'Growth', isActive: true },
    include: { pricing: { where: { interval: 'YEARLY', isActive: true } } },
  });
  const superAdmin = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
    orderBy: { erpId: 'asc' },
  });

  if (growthPlan) {
    const yearlyPricing = growthPlan.pricing[0] || null;
    const subscription = await prisma.schoolSubscription.create({
      data: {
        schoolId: school.id,
        planId: growthPlan.id,
        planPricingId: yearlyPricing?.id || null,
        status: 'ACTIVE',
        startsAt: utcDate(ACADEMIC_YEAR_START),
        expiresAt: utcDate(ACADEMIC_YEAR_END),
        renewalDate: utcDate(ACADEMIC_YEAR_END),
        activatedById: superAdmin?.id || null,
        notes: 'Annual Growth Plan subscription for VidyaVihar Public School demo.',
      },
    });

    if (yearlyPricing) {
      await prisma.paymentOrder.create({
        data: {
          schoolId: school.id,
          planPricingId: yearlyPricing.id,
          purpose: 'SUBSCRIPTION_PURCHASE',
          amount: yearlyPricing.price,
          currency: yearlyPricing.currency,
          provider: 'RAZORPAY',
          providerOrderId: 'order_VV2026GROWTH01',
          status: 'PAID',
          metadata: { note: 'Annual SaaS demo billing record' },
          expiresAt: utcDateTime('2026-04-02', 23, 59),
          transactions: {
            create: {
              activatedSubscriptionId: subscription.id,
              provider: 'RAZORPAY',
              providerPaymentId: 'pay_VV2026GROWTH01',
              providerReference: 'RZP-VV-808-2026',
              amount: yearlyPricing.price,
              currency: yearlyPricing.currency,
              status: 'SUCCESS',
              paidAt: utcDateTime('2026-04-01', 11, 20),
            },
          },
        },
      });
    }
    console.log(`2. Active Growth subscription + billing record created.`);
  } else {
    console.log('2. Skipped subscription (no active Growth plan found).');
  }

  // 3. ACADEMIC YEAR, CLASSES (1–10), SECTIONS (A), SUBJECTS, PERIODS
  const academicYear = await prisma.academicYear.create({
    data: {
      schoolId: school.id,
      name: ACADEMIC_YEAR_NAME,
      startDate: utcDate(ACADEMIC_YEAR_START),
      endDate: new Date('2027-03-31T23:59:59.000Z'),
      isCurrent: true,
    },
  });

  const classesByName = {};
  const sectionsByClassName = {};
  for (let c = 1; c <= 10; c++) {
    const className = String(c);
    const cls = await prisma.class.create({
      data: {
        schoolId: school.id,
        name: className,
        sections: { create: { name: 'A' } },
      },
      include: { sections: true },
    });
    classesByName[className] = cls;
    sectionsByClassName[className] = cls.sections[0];
  }

  const subjectsByCode = {};
  for (const s of SUBJECTS) {
    subjectsByCode[s.code] = await prisma.subject.create({
      data: { schoolId: school.id, name: s.name, code: s.code },
    });
  }

  const periodsByName = {};
  const teachablePeriods = [];
  for (const p of PERIODS) {
    const created = await prisma.period.create({
      data: { schoolId: school.id, name: p.name, startTime: p.startTime, endTime: p.endTime },
    });
    periodsByName[p.name] = created;
    if (p.teachable) teachablePeriods.push(created);
  }
  console.log(`3. Academic year (${ACADEMIC_YEAR_NAME}), 10 classes/sections, 9 subjects, 7 periods created.`);

  // 4. USERS: 2 ADMINS, 1 ACCOUNTS, 9 TEACHERS, 250 STUDENTS
  const adminUsers = [];
  for (const a of ADMINS) {
    adminUsers.push(
      await prisma.user.create({
        data: {
          schoolId: school.id,
          erpId: a.erpId,
          passwordHash,
          role: 'ADMIN',
          name: a.name,
          contactDetails: a.contactDetails,
          isPrimary: a.isPrimary,
          isActive: true,
        },
      })
    );
  }

  const accountsUser = await prisma.user.create({
    data: {
      schoolId: school.id,
      erpId: ACCOUNTS_STAFF[0].erpId,
      passwordHash,
      role: 'ACCOUNTS',
      name: ACCOUNTS_STAFF[0].name,
      contactDetails: ACCOUNTS_STAFF[0].contactDetails,
      isActive: true,
    },
  });

  const teacherUsersByErp = {};
  const teacherProfiles = []; // ordered 0..8
  const classTeacherByClassName = {};
  for (const t of TEACHERS) {
    const user = await prisma.user.create({
      data: {
        schoolId: school.id,
        erpId: t.erpId,
        passwordHash,
        role: 'TEACHER',
        name: t.name,
        contactDetails: t.contactDetails,
        isActive: true,
        teacherProfile: {
          create: { designation: t.designation },
        },
      },
      include: { teacherProfile: true },
    });
    teacherUsersByErp[t.erpId] = user;
    const rec = { ...t, user, profile: user.teacherProfile, subject: subjectsByCode[t.subjectCode] };
    teacherProfiles.push(rec);
    classTeacherByClassName[t.classTeacherOf] = rec;
  }
  // Class 1-A co-managed by Mrs. Meenakshi Iyer (English)
  classTeacherByClassName['1'] = teacherProfiles[2];

  // 250 Students (25 per class across Classes 1–10)
  const studentNames = generateUniqueStudentNames(250);
  const students = []; // ordered array of 250 objects

  // Fee cohort assignment by global index (0..249) for guaranteed balanced distribution
  // 0..149   (150): PAID (Apr–Dec fully paid)
  // 150..164 (15):  PENDING (New Dec 2026 admissions, only Dec invoice due 2026-12-28, ₹0 paid)
  // 165..194 (30):  PARTIALLY_PAID (Apr–Nov paid; Dec half unpaid / half 50% paid)
  // 195..209 (15):  UPI_PENDING_VERIFICATION (Apr–Nov paid; Dec has PENDING_VERIFICATION UPI payment)
  // 210..219 (10):  NEWLY_OVERDUE (Nov unpaid due 2026-11-10 + Dec pending)
  // 220..234 (15):  MODERATE_DEFAULTER (Oct, Nov, Dec unpaid)
  // 235..244 (10):  SEVERE_DEFAULTER (Jul–Dec unpaid; first 5 have small partial on Jul)
  // 245..249 (5):   ZERO_PAID_DEFAULTER (Nov + Dec invoices, ₹0 paid — new Q3 defaulters)
  function getFeeCohort(idx) {
    if (idx < 150) return 'PAID';
    if (idx < 165) return 'PENDING';
    if (idx < 195) return 'PARTIALLY_PAID';
    if (idx < 210) return 'UPI_PENDING_VERIFICATION';
    if (idx < 220) return 'NEWLY_OVERDUE';
    if (idx < 235) return 'MODERATE_DEFAULTER';
    if (idx < 245) return 'SEVERE_DEFAULTER';
    return 'ZERO_PAID_DEFAULTER';
  }

  // Spread cohorts evenly across classes 1..10 using deterministic permutation
  const studentRowsToCreate = [];
  const profileRowsToCreate = [];

  // Map student global index to cohort (so every class has a mix of PAID, PENDING, OVERDUE, etc.)
  const cohortOrder = [];
  for (let i = 0; i < 250; i++) cohortOrder.push(getFeeCohort(i));
  // Deterministic stride permutation (coprime to 250: 37)
  const studentCohort = (idx) => cohortOrder[(idx * 37) % 250];

  for (let i = 0; i < 250; i++) {
    const classNum = Math.floor(i / 25) + 1;
    const className = String(classNum);
    const section = sectionsByClassName[className];
    const erpId = `${SCHOOL_CODE}${String(13 + i).padStart(3, '0')}`;
    const cohort = studentCohort(i);
    const isDecAdmission = cohort === 'PENDING';
    const isQ3Admission = cohort === 'ZERO_PAID_DEFAULTER';
    const admissionYear = isDecAdmission || isQ3Admission ? 2026 : Math.max(2020, 2027 - classNum);
    const admissionDate = isDecAdmission
      ? utcDate('2026-12-01')
      : isQ3Admission
        ? utcDate('2026-11-01')
        : utcDate(`${admissionYear}-04-01`);

    // Attendance profile:
    // ~25 low attendance (52–73%), ~40 average (76–88%), ~185 regular (90–98%)
    const attBucket = (i * 17) % 250;
    const attendanceTier = attBucket < 25 ? 'LOW' : attBucket < 65 ? 'AVERAGE' : 'HIGH';

    const userId = crypto.randomUUID();
    const profileId = crypto.randomUUID();
    const contact = `9${String(700000000 + i * 13791).slice(0, 9)}`;
    const feeStructure = FEE_STRUCTURES.find((fs) => fs.classRange.includes(classNum));

    studentRowsToCreate.push({
      id: userId,
      schoolId: school.id,
      erpId,
      passwordHash,
      role: 'STUDENT',
      name: studentNames[i],
      contactDetails: contact,
      isActive: true,
      isArchived: false,
      createdAt: admissionDate,
    });

    profileRowsToCreate.push({
      id: profileId,
      userId,
      sectionId: section.id,
      admissionDate,
    });

    students.push({
      idx: i,
      userId,
      profileId,
      erpId,
      name: studentNames[i],
      classNum,
      className,
      sectionId: section.id,
      admissionDate,
      cohort,
      attendanceTier,
      monthlyFeePaise: feeStructure.monthlyTotal,
    });
  }

  await prisma.user.createMany({ data: studentRowsToCreate });
  await prisma.studentProfile.createMany({ data: profileRowsToCreate });
  console.log(`4. Users created: 2 admins, 1 accounts, 9 teachers, 250 students (total 262).`);

  // 5. TIMETABLE (Conflict-free Mon–Sat, Periods 1–6, 9 teachers × 10 sections)
  // For each (dayIndex, periodIndex), teacher t teaches section ((t + dayIndex + periodIndex) % 10).
  // Since 9 teachers are distinct per slot and map to 9 distinct sections out of 10,
  // 0 teacher conflicts and 0 section conflicts are mathematically guaranteed!
  const timetableEntries = [];
  const teacherSectionSubjectPairs = new Set();
  const teacherAssignmentsData = [];

  for (let dIdx = 0; dIdx < DAYS_OF_WEEK.length; dIdx++) {
    const dayOfWeek = DAYS_OF_WEEK[dIdx];
    for (let pIdx = 0; pIdx < teachablePeriods.length; pIdx++) {
      const period = teachablePeriods[pIdx];
      for (let tIdx = 0; tIdx < teacherProfiles.length; tIdx++) {
        const teacher = teacherProfiles[tIdx];
        const classNum = ((tIdx + dIdx * 2 + pIdx * 3) % 10) + 1;
        const className = String(classNum);
        const cls = classesByName[className];
        const section = sectionsByClassName[className];

        timetableEntries.push({
          classId: cls.id,
          sectionId: section.id,
          subjectId: teacher.subject.id,
          teacherId: teacher.profile.id,
          periodId: period.id,
          dayOfWeek,
        });

        const key = `${teacher.profile.id}|${section.id}|${teacher.subject.id}`;
        if (!teacherSectionSubjectPairs.has(key)) {
          teacherSectionSubjectPairs.add(key);
          teacherAssignmentsData.push({
            teacherId: teacher.profile.id,
            sectionId: section.id,
            subjectId: teacher.subject.id,
            academicYearId: academicYear.id,
          });
        }
      }
    }
  }

  await prisma.timeTableEntry.createMany({ data: timetableEntries });
  await prisma.teacherAssignment.createMany({ data: teacherAssignmentsData, skipDuplicates: true });
  console.log(`5. Timetable (${timetableEntries.length} slots) & TeacherAssignments (${teacherAssignmentsData.length} mappings) created.`);

  // 6. ACADEMIC CALENDAR OVERRIDES
  await prisma.academicCalendarOverride.createMany({
    data: CALENDAR_OVERRIDES.map((o) => ({
      schoolId: school.id,
      startDate: utcDate(o.startDate),
      endDate: utcDate(o.endDate),
      status: o.status,
      reason: o.reason,
      createdBy: adminUsers[0].id,
    })),
  });
  const workingDays = getWorkingDays(ACADEMIC_YEAR_START, ATTENDANCE_END_DATE, CALENDAR_OVERRIDES);
  console.log(`6. Academic calendar overrides (${CALENDAR_OVERRIDES.length}) created. Working days Apr 1–Dec 19: ${workingDays.length}.`);

  // 7. ATTENDANCE (Each working day for all 250 students since admissionDate)
  const attendanceBatch = [];
  const BATCH_SIZE = 4000;
  let totalAttendance = 0;

  const leaveRemarks = ['Medical leave', 'Family function', 'Fever', 'Dental appointment', 'Out of town'];
  const absentRemarks = ['Uninformed absence', 'Sick', 'Transport delay', null, null];

  for (let dIdx = 0; dIdx < workingDays.length; dIdx++) {
    const day = workingDays[dIdx];
    const dayStr = toDateStr(day);
    const isLatestDay = dayStr === ATTENDANCE_END_DATE;
    const lockedAt = isLatestDay ? null : new Date(day.getTime() + 10 * 60 * 60 * 1000);

    for (const s of students) {
      if (day < s.admissionDate) continue;

      const r = rng();
      let status = 'PRESENT';
      let remarks = null;

      if (s.attendanceTier === 'HIGH') {
        if (r < 0.03) {
          status = 'LEAVE';
          remarks = pick(leaveRemarks);
        } else if (r < 0.065) {
          status = 'ABSENT';
        }
      } else if (s.attendanceTier === 'AVERAGE') {
        if (r < 0.05) {
          status = 'LEAVE';
          remarks = pick(leaveRemarks);
        } else if (r < 0.18) {
          status = 'ABSENT';
          remarks = r < 0.12 ? pick(absentRemarks) : null;
        }
      } else {
        // LOW attendance tier (~55–72%)
        if (r < 0.06) {
          status = 'LEAVE';
          remarks = pick(leaveRemarks);
        } else if (r < 0.40) {
          status = 'ABSENT';
          remarks = pick(absentRemarks);
        }
      }

      const ct = classTeacherByClassName[s.className];
      attendanceBatch.push({
        sectionId: s.sectionId,
        studentId: s.userId,
        studentProfileId: s.profileId,
        date: day,
        status,
        isSaved: true,
        isLocked: !isLatestDay,
        lockedAt,
        remarks,
        createdBy: ct.user.id,
      });

      if (attendanceBatch.length >= BATCH_SIZE) {
        await prisma.attendance.createMany({ data: attendanceBatch, skipDuplicates: true });
        totalAttendance += attendanceBatch.length;
        attendanceBatch.length = 0;
      }
    }
  }
  if (attendanceBatch.length > 0) {
    await prisma.attendance.createMany({ data: attendanceBatch, skipDuplicates: true });
    totalAttendance += attendanceBatch.length;
  }
  console.log(`7. Attendance created: ${totalAttendance} records across ${workingDays.length} working days.`);

  // 8. FEE STRUCTURES & ITEMS
  for (const fs of FEE_STRUCTURES) {
    await prisma.feeStructure.create({
      data: {
        schoolId: school.id,
        name: fs.name,
        isActive: true,
        createdAt: utcDateTime('2026-04-01', 9, 0),
        items: {
          create: fs.items.map((item) => ({ name: item.name, amount: item.amount })),
        },
      },
    });
  }
  console.log(`8. Fee structures (${FEE_STRUCTURES.length}) & items created.`);

  // 9. FEE INVOICES & PAYMENTS (Rich demo mix)
  const paymentModes = ['UPI', 'UPI', 'UPI', 'UPI', 'ONLINE', 'ONLINE', 'CASH', 'CASH', 'CHEQUE'];
  const invoiceRows = [];
  const paymentRows = [];
  let utrSeq = 610000000001n;
  let refSeq = 1001;
  let todayPaymentCount = 0;

  const nextUtr = () => {
    const val = String(utrSeq);
    utrSeq += 1n;
    return val;
  };

  for (const s of students) {
    const studentNum = String(s.idx + 1).padStart(3, '0');
    const monthsForStudent =
      s.cohort === 'PENDING'
        ? BILLING_MONTHS.filter((bm) => bm.month === 12)
        : s.cohort === 'ZERO_PAID_DEFAULTER'
          ? BILLING_MONTHS.filter((bm) => bm.month >= 11)
          : BILLING_MONTHS;

    for (const bm of monthsForStudent) {
      const invId = crypto.randomUUID();
      const invoiceNumber = `VV-${bm.year}-${String(bm.month).padStart(2, '0')}-${studentNum}`;
      const dueDate = utcDate(bm.dueDate);
      const createdAt = utcDateTime(bm.createdDate, 8, 30);

      invoiceRows.push({
        id: invId,
        invoiceNumber,
        schoolId: school.id,
        studentId: s.userId,
        month: bm.month,
        year: bm.year,
        totalAmount: s.monthlyFeePaise,
        dueDate,
        remarks: `${bm.label} Monthly Tuition & Activity Fee`,
        createdBy: accountsUser.id,
        createdAt,
      });

      const makePaidDate = (monthObj, allowToday = false) => {
        if (allowToday && monthObj.month === 12 && todayPaymentCount < 3) {
          todayPaymentCount++;
          return utcDateTime(DEMO_TODAY_STR, 9 + todayPaymentCount, 15);
        }
        const maxDay = monthObj.month === 12 ? 19 : 14;
        const dayNum = Math.min(maxDay, 2 + Math.floor(rng() * (maxDay - 1)));
        const dStr = `${monthObj.year}-${String(monthObj.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        return utcDateTime(dStr, 9 + Math.floor(rng() * 7), Math.floor(rng() * 59));
      };

      const pushSuccessPayment = (amount, remarks, allowToday = false, forceMode = null) => {
        const mode = forceMode || pick(paymentModes);
        const isUpi = mode === 'UPI';
        const paidAt = makePaidDate(bm, allowToday);
        const refNo =
          mode === 'CHEQUE'
            ? `CHQ-${400000 + refSeq++}`
            : mode === 'CASH'
              ? `CASH-${refSeq++}`
              : mode === 'ONLINE'
                ? `NEFT${bm.year}${String(bm.month).padStart(2, '0')}${refSeq++}`
                : `UPI${refSeq++}`;
        paymentRows.push({
          schoolId: school.id,
          invoiceId: invId,
          amount,
          paymentMode: mode,
          referenceNo: refNo,
          utr: isUpi ? nextUtr() : null,
          remarks,
          status: 'SUCCESS',
          paidAt,
          receivedBy: accountsUser.id,
          createdAt: paidAt,
        });
      };

      // Cohort payment logic
      if (s.cohort === 'PAID') {
        // Add a realistic rejected UPI retry on ~8 students in Nov so REJECTED status shows up in history
        if (bm.month === 11 && s.idx % 19 === 0) {
          const failAt = utcDateTime('2026-11-05', 14, 10);
          paymentRows.push({
            schoolId: school.id,
            invoiceId: invId,
            amount: s.monthlyFeePaise,
            paymentMode: 'UPI',
            referenceNo: null,
            utr: nextUtr(),
            remarks: 'Rejected: UTR mismatch with bank statement. Student asked to resubmit.',
            status: 'REJECTED',
            paidAt: failAt,
            receivedBy: null,
            createdAt: failAt,
          });
        }
        pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, true);
      } else if (s.cohort === 'PENDING') {
        // Unpaid Dec 2026 invoice (due 2026-12-28) -> totalPaid = 0 -> PENDING in FeeSummaryRepository
      } else if (s.cohort === 'PARTIALLY_PAID') {
        if (bm.month < 12) {
          pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, false);
        } else if (s.idx % 2 === 0) {
          const half = Math.round(s.monthlyFeePaise / 2);
          pushSuccessPayment(half, `First installment (50%) for ${bm.label}`, false);
        }
      } else if (s.cohort === 'UPI_PENDING_VERIFICATION') {
        if (bm.month < 12) {
          pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, false);
        } else {
          const submitDay = 15 + (s.idx % 5); // Dec 15–19
          const paidAt = utcDateTime(`2026-12-${String(submitDay).padStart(2, '0')}`, 11 + (s.idx % 5), 25);
          paymentRows.push({
            schoolId: school.id,
            invoiceId: invId,
            amount: s.monthlyFeePaise,
            paymentMode: 'UPI',
            referenceNo: null,
            utr: nextUtr(),
            remarks: 'UPI payment submitted by student — awaiting accounts verification',
            status: 'PENDING_VERIFICATION',
            paidAt,
            receivedBy: null, // Must be null so Accounts can verify without self-verification error
            createdAt: paidAt,
          });
        }
      } else if (s.cohort === 'NEWLY_OVERDUE') {
        if (bm.month <= 10) {
          pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, false);
        }
        // Nov overdue (due Nov 10) + Dec pending (due Dec 28)
      } else if (s.cohort === 'MODERATE_DEFAULTER') {
        if (bm.month <= 9) {
          pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, false);
        }
        // Oct, Nov overdue + Dec pending
      } else if (s.cohort === 'SEVERE_DEFAULTER') {
        if (bm.month <= 6) {
          pushSuccessPayment(s.monthlyFeePaise, `Full fee received for ${bm.label}`, false);
        } else if (bm.month === 7 && s.idx % 2 === 0) {
          const partial = Math.round(s.monthlyFeePaise * 0.25);
          pushSuccessPayment(partial, `Partial payment towards ${bm.label} arrears`, false, 'CASH');
        }
        // Jul–Dec largely unpaid
      } else if (s.cohort === 'ZERO_PAID_DEFAULTER') {
        // Nov + Dec unpaid -> ₹0 paid, overdue
      }
    }
  }

  // Batch insert invoices & payments
  for (let i = 0; i < invoiceRows.length; i += 500) {
    await prisma.feeInvoice.createMany({ data: invoiceRows.slice(i, i + 500) });
  }
  for (let i = 0; i < paymentRows.length; i += 500) {
    await prisma.payment.createMany({ data: paymentRows.slice(i, i + 500) });
  }
  const successCount = paymentRows.filter((p) => p.status === 'SUCCESS').length;
  const pendingVerCount = paymentRows.filter((p) => p.status === 'PENDING_VERIFICATION').length;
  const rejectedCount = paymentRows.filter((p) => p.status === 'REJECTED').length;
  console.log(
    `9. Invoices (${invoiceRows.length}) & Payments (${paymentRows.length}: ${successCount} SUCCESS, ${pendingVerCount} PENDING_VERIFICATION, ${rejectedCount} REJECTED) created.`
  );

  // 10. NOTICES (16 notices)
  const createdNotices = [];
  for (const n of NOTICES) {
    const author =
      adminUsers.find((a) => a.erpId === n.authorKey) ||
      teacherUsersByErp[n.authorKey] ||
      adminUsers[0];
    createdNotices.push(
      await prisma.notice.create({
        data: {
          schoolId: school.id,
          title: n.title,
          content: n.content,
          targetRoles: n.targetRoles,
          createdBy: author.id,
          createdAt: new Date(n.createdAt),
          updatedAt: new Date(n.createdAt),
        },
      })
    );
  }
  console.log(`10. Notices created: ${createdNotices.length}.`);

  // 11. ASSIGNMENTS (18) & SUBMISSIONS
  const submissionUrls = [
    'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    'https://pdfobject.com/pdf/sample.pdf',
  ];
  const createdAssignments = [];
  const submissionRows = [];

  for (const a of ASSIGNMENTS_SPEC) {
    const section = sectionsByClassName[a.className];
    const teacher = teacherUsersByErp[a.teacherErp];
    const createdAt = new Date(a.createdAt);
    const dueDate = new Date(a.dueDate);

    const assignment = await prisma.assignment.create({
      data: {
        schoolId: school.id,
        sectionId: section.id,
        title: a.title,
        description: a.description,
        dueDate,
        createdBy: teacher.id,
        createdAt,
        updatedAt: createdAt,
      },
    });
    createdAssignments.push(assignment);

    const sectionStudents = students.filter((s) => s.className === a.className);
    for (const s of sectionStudents) {
      if (rng() > a.submitRate) continue;
      // Compute submission timestamp between createdAt and dueDate (or slightly late on 10% past-due)
      const isPastDue = dueDate < new Date(`${DEMO_TODAY_STR}T23:59:59Z`);
      const spanMs = Math.max(24 * 60 * 60 * 1000, dueDate.getTime() - createdAt.getTime());
      let submittedAt;
      if (isPastDue && rng() < 0.1) {
        submittedAt = new Date(dueDate.getTime() + (2 + Math.floor(rng() * 36)) * 3600 * 1000);
      } else {
        const capMs = Math.min(dueDate.getTime(), utcDateTime('2026-12-19', 18, 0).getTime());
        const effectiveSpan = Math.max(3600 * 1000, capMs - createdAt.getTime());
        submittedAt = new Date(createdAt.getTime() + Math.floor(rng() * effectiveSpan));
      }

      submissionRows.push({
        assignmentId: assignment.id,
        studentId: s.userId,
        fileUrl: pick(submissionUrls),
        submittedAt,
      });
    }
  }
  await prisma.assignmentSubmission.createMany({ data: submissionRows, skipDuplicates: true });
  console.log(`11. Assignments (${createdAssignments.length}) & Submissions (${submissionRows.length}) created.`);

  // 12. IN-APP NOTIFICATIONS (Bell icon demo data)
  const sampleNotifs = [
    {
      title: '📢 New Notice Published',
      body: 'Winter Vacation Schedule (Dec 25 – Dec 31, 2026) has been published.',
      entityType: 'notice',
      entityId: createdNotices[0].id,
      targetType: 'SCHOOL',
      targetIds: [...adminUsers.map((a) => a.id), accountsUser.id, ...students.slice(0, 10).map((s) => s.userId)],
      createdAt: new Date('2026-12-19T09:31:00Z'),
    },
    {
      title: '💰 UPI Payments Pending Verification',
      body: `${pendingVerCount} student UPI payments are waiting in your verification queue.`,
      entityType: 'payment',
      entityId: null,
      targetType: 'ROLE',
      targetIds: [accountsUser.id, ...adminUsers.map((a) => a.id)],
      createdAt: new Date('2026-12-19T15:00:00Z'),
    },
    {
      title: '📝 New Assignment Posted',
      body: 'Formal Letter Writing Assignment due Dec 24, 2026 for Class 10-A.',
      entityType: 'assignment',
      entityId: createdAssignments[12].id,
      targetType: 'SECTION',
      targetIds: students.filter((s) => s.className === '10').map((s) => s.userId),
      createdAt: new Date('2026-12-14T09:05:00Z'),
    },
  ];

  for (const n of sampleNotifs) {
    const log = await prisma.notificationLog.create({
      data: {
        schoolId: school.id,
        title: n.title,
        body: n.body,
        entityType: n.entityType,
        entityId: n.entityId,
        targetType: n.targetType,
        sentCount: n.targetIds.length,
        createdAt: n.createdAt,
      },
    });
    await prisma.userNotification.createMany({
      data: n.targetIds.map((userId, i) => ({
        userId,
        notificationLogId: log.id,
        isRead: i % 3 === 0,
        readAt: i % 3 === 0 ? new Date(n.createdAt.getTime() + 3600 * 1000) : null,
        createdAt: n.createdAt,
      })),
    });
  }
  console.log(`12. In-app notification logs (${sampleNotifs.length}) created.`);

  // 13. PRINT DEMO ACCESS SUMMARY
  const sampleByCohort = (cohort) => students.find((s) => s.cohort === cohort);
  const lowAttSample = students.find((s) => s.attendanceTier === 'LOW' && s.cohort === 'PAID');

  console.log('\n=== DEMO SCHOOL SEEDED SUCCESSFULLY ===');
  console.log(`School: ${SCHOOL_NAME} (Code: ${SCHOOL_CODE})`);
  console.log(`Default Password (all seeded accounts): ${DEFAULT_DEMO_PASSWORD}`);
  console.log(`Principal (Primary Admin): ${ADMINS[0].erpId} — ${ADMINS[0].name}`);
  console.log(`Vice Principal (Admin):    ${ADMINS[1].erpId} — ${ADMINS[1].name}`);
  console.log(`Accounts:                  ${ACCOUNTS_STAFF[0].erpId} — ${ACCOUNTS_STAFF[0].name}`);
  console.log(`Teachers:                  808004 – 808012 (9 teachers)`);
  console.log(`Students:                  808013 – 808262 (250 students, 25/class in 1-A..10-A)`);
  console.log('Sample Student Personas:');
  for (const [label, s] of [
    ['Paid (Regular)', sampleByCohort('PAID')],
    ['Pending (New Dec Admission)', sampleByCohort('PENDING')],
    ['Partially Paid', sampleByCohort('PARTIALLY_PAID')],
    ['UPI Pending Verification', sampleByCohort('UPI_PENDING_VERIFICATION')],
    ['Moderate Defaulter', sampleByCohort('MODERATE_DEFAULTER')],
    ['Severe Defaulter', sampleByCohort('SEVERE_DEFAULTER')],
    ['Low Attendance (<75%)', lowAttSample],
  ]) {
    if (s) console.log(`  - ${label}: ${s.erpId} (${s.name}, Class ${s.className}-A)`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
