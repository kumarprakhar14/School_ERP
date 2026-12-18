import test from 'node:test';
import assert from 'node:assert/strict';

import prisma from '../src/utils/db.js';
import { subscribeSchema, unsubscribeSchema, isSafePushEndpointUrl } from '../src/validators/pushNotificationSchemas.js';
import { saveSubscription, notifySection } from '../src/services/notificationService.js';
import { getAssignments, submitAssignment } from '../src/controllers/assignmentController.js';
import { submitAssignmentSchema } from '../src/validators/assignmentSchemas.js';
import { uploadImage, uploadDocument } from '../src/utils/cloudinary.js';

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(c) { this.statusCode = c; return this; },
  json(p) { this.body = p; return this; },
});

const captureNext = () => {
  let err = null;
  const next = (e) => { err = e || null; };
  return { next, getError: () => err };
};

test('pushNotificationSchemas blocks SSRF endpoints (http, localhost, RFC1918, metadata IP) and validates unsubscribe', () => {
  assert.equal(isSafePushEndpointUrl('http://fcm.googleapis.com/fcm/send/123'), false);
  assert.equal(isSafePushEndpointUrl('https://localhost/push'), false);
  assert.equal(isSafePushEndpointUrl('https://127.0.0.1/push'), false);
  assert.equal(isSafePushEndpointUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePushEndpointUrl('https://10.0.0.5/push'), false);
  assert.equal(isSafePushEndpointUrl('https://192.168.1.1/push'), false);
  assert.equal(isSafePushEndpointUrl('https://fcm.googleapis.com/fcm/send/abc123'), true);

  assert.equal(subscribeSchema.safeParse({
    endpoint: 'https://169.254.169.254/latest',
    keys: { p256dh: 'k1', auth: 'k2' },
  }).success, false);

  assert.equal(unsubscribeSchema.safeParse({}).success, false);
  assert.equal(unsubscribeSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/fcm/send/123' }).success, true);
});

test('saveSubscription prevents overwriting another user endpoint and notifySection filters inactive/archived students', async () => {
  const origFindUnique = prisma.pushSubscription.findUnique;
  const origStudentFindMany = prisma.studentProfile.findMany;

  try {
    prisma.pushSubscription.findUnique = async () => ({ id: 'sub-1', userId: 'user-A' });
    await assert.rejects(
      () => saveSubscription('user-B', 'school-1', {
        endpoint: 'https://8.8.8.8/push/abc',
        keys: { p256dh: 'k1', auth: 'k2' },
      }),
      (err) => err.statusCode === 403
    );

    let capturedWhere = null;
    prisma.studentProfile.findMany = async ({ where }) => {
      capturedWhere = where;
      return [];
    };
    await notifySection('sec-1', { title: 'Hi', body: 'Test', category: 'notices' });
    assert.deepEqual(capturedWhere, {
      sectionId: 'sec-1',
      user: { isActive: true, isArchived: false },
    });
  } finally {
    prisma.pushSubscription.findUnique = origFindUnique;
    prisma.studentProfile.findMany = origStudentFindMany;
  }
});

test('assignment controller blocks missing-profile leak, cross-section IDOR, and javascript: URL XSS', async () => {
  const origProfileFind = prisma.studentProfile.findUnique;
  const origAssignFind = prisma.assignment.findFirst;
  const origAssignFindMany = prisma.assignment.findMany;

  try {
    // 1. Missing studentProfile returns empty instead of querying all assignments
    prisma.studentProfile.findUnique = async () => null;
    let queriedAll = false;
    prisma.assignment.findMany = async () => { queriedAll = true; return []; };
    const resEmpty = createMockRes();
    await getAssignments({ query: {}, user: { userId: 'stu-no-prof', role: 'STUDENT', schoolId: 'school-1' } }, resEmpty, () => {});
    assert.equal(queriedAll, false);
    assert.deepEqual(resEmpty.body, []);

    // 2. javascript: URL blocked by schema and controller
    assert.equal(submitAssignmentSchema.safeParse({ fileUrl: 'javascript:alert(1)' }).success, false);
    assert.equal(submitAssignmentSchema.safeParse({ fileUrl: 'https://drive.google.com/file/1' }).success, true);

    const capXss = captureNext();
    await submitAssignment(
      { params: { assignmentId: 'a-1' }, body: { fileUrl: 'javascript:alert(1)' }, user: { userId: 'stu-1', role: 'STUDENT', schoolId: 'school-1' } },
      createMockRes(),
      capXss.next
    );
    assert.equal(capXss.getError()?.statusCode, 400);

    // 3. Cross-section submission blocked
    prisma.assignment.findFirst = async () => ({ id: 'a-1', schoolId: 'school-1', sectionId: 'sec-A', isArchived: false });
    prisma.studentProfile.findUnique = async () => ({ sectionId: 'sec-B' });
    const capIdor = captureNext();
    await submitAssignment(
      { params: { assignmentId: 'a-1' }, body: { fileUrl: 'https://example.com/work.pdf' }, user: { userId: 'stu-1', role: 'STUDENT', schoolId: 'school-1' } },
      createMockRes(),
      capIdor.next
    );
    assert.equal(capIdor.getError()?.statusCode, 403);
  } finally {
    prisma.studentProfile.findUnique = origProfileFind;
    prisma.assignment.findFirst = origAssignFind;
    prisma.assignment.findMany = origAssignFindMany;
  }
});

test('upload middlewares enforce fileSize limits and separate image vs document filters', () => {
  assert.equal(uploadImage.limits.fileSize, 5 * 1024 * 1024);
  assert.equal(uploadDocument.limits.fileSize, 10 * 1024 * 1024);

  let imgPdfErr = null;
  uploadImage.fileFilter({}, { mimetype: 'application/pdf' }, (err) => { imgPdfErr = err; });
  assert.equal(imgPdfErr?.statusCode, 400);

  let docPdfOk = false;
  uploadDocument.fileFilter({}, { mimetype: 'application/pdf' }, (err, ok) => { if (!err && ok) docPdfOk = true; });
  assert.equal(docPdfOk, true);
});
