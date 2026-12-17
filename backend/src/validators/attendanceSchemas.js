import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const VALID_STATUSES = ['PRESENT', 'ABSENT', 'LEAVE'];

const attendanceRecordSchema = z.object({
  studentId: z.string(reqMsg('Student ID is required')).uuid('Invalid student ID format'),
  status: z.enum(VALID_STATUSES, reqMsg('Status is required', `Status must be one of: ${VALID_STATUSES.join(', ')}`))
});

const markAttendanceSchema = z.object({
  sectionId: z.string(reqMsg('Section ID is required')).uuid('Invalid section ID format'),
  date: z.string(reqMsg('Date is required')),
  records: z.array(attendanceRecordSchema, reqMsg('Attendance records are required')).min(1, 'At least one attendance record is required')
});

const attendanceStateSchema = z.object({
  sectionId: z.string(reqMsg('Section ID is required')).uuid('Invalid section ID format'),
  date: z.string(reqMsg('Date is required'))
});

export { markAttendanceSchema, attendanceStateSchema  };
