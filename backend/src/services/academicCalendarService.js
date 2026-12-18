import prisma from '../utils/db.js';
import { BadRequestError } from '../errors/index.js';

const parseUtcDate = (dateInput) => {
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const y = Number(dateOnlyMatch[1]);
      const m = Number(dateOnlyMatch[2]);
      const d = Number(dateOnlyMatch[3]);
      const utc = new Date(Date.UTC(y, m - 1, d));
      if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== m - 1 || utc.getUTCDate() !== d) {
        throw new BadRequestError('Invalid date');
      }
      return utc;
    }
  }
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) {
    throw new BadRequestError('Invalid date');
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};

class AcademicCalendarService {
  /**
   * Retrieves the effective status of a specific date for a school.
   * Logic:
   * 1. Check for explicit overrides for this date.
   * 2. If no override, check if Sunday (HOLIDAY).
   * 3. Otherwise, WORKING.
   * @param {string} schoolId
   * @param {string} dateString (YYYY-MM-DD or valid date string)
   * @returns {Promise<{date: string, status: string, reason?: string}>}
   */
  async getEffectiveStatus(schoolId, dateString) {
    const searchDate = parseUtcDate(dateString);

    // Find any override that encompasses this date
    const override = await prisma.academicCalendarOverride.findFirst({
      where: {
        schoolId,
        startDate: { lte: searchDate },
        endDate: { gte: searchDate }
      }
    });

    if (override) {
      return {
        date: searchDate.toISOString().split('T')[0],
        status: override.status,
        ...(override.reason && { reason: override.reason })
      };
    }

    // Default rules
    const isSunday = searchDate.getUTCDay() === 0;

    return {
      date: searchDate.toISOString().split('T')[0],
      status: isSunday ? 'HOLIDAY' : 'WORKING'
    };
  }

  /**
   * Internal method to resolve the status of every day in a date range.
   * Fetches overrides once to prevent N+1 queries.
   */
  async _resolveRange(schoolId, startDateString, endDateString) {
    const start = parseUtcDate(startDateString);
    const end = parseUtcDate(endDateString);

    const overrides = await prisma.academicCalendarOverride.findMany({
      where: {
        schoolId,
        startDate: { lte: end },
        endDate: { gte: start }
      }
    });

    const days = [];
    let current = new Date(start);

    while (current <= end) {
      const currentDateString = current.toISOString().split('T')[0];
      const isSunday = current.getUTCDay() === 0;
      let status = isSunday ? 'HOLIDAY' : 'WORKING';

      const activeOverride = overrides.find(o => 
        new Date(o.startDate) <= current && new Date(o.endDate) >= current
      );

      if (activeOverride) {
        status = activeOverride.status;
      }

      days.push({
        date: currentDateString,
        status
      });

      current.setUTCDate(current.getUTCDate() + 1);
    }

    return days;
  }

  /**
   * Public method for reporting and metrics to get the total number of working days in a range.
   * @param {string|Date} startDate
   * @param {string|Date} endDate
   */
  async countWorkingDays(schoolId, startDate, endDate) {
    const days = await this._resolveRange(schoolId, startDate, endDate);
    return days.filter(d => d.status === 'WORKING').length;
  }

  /**
   * Create a new academic calendar override.
   */
  async createOverride(schoolId, data, userId) {
    // Normalize to UTC midnight
    const normalizedStartDate = parseUtcDate(data.startDate);
    const normalizedEndDate = parseUtcDate(data.endDate);

    // Check for overlapping overrides
    const overlapping = await prisma.academicCalendarOverride.findFirst({
      where: {
        schoolId,
        OR: [
          {
            startDate: { lte: normalizedEndDate },
            endDate: { gte: normalizedStartDate }
          }
        ]
      }
    });

    if (overlapping) {
      throw new Error('An overlapping override already exists for this date range.');
    }

    return await prisma.academicCalendarOverride.create({
      data: {
        schoolId,
        startDate: normalizedStartDate,
        endDate: normalizedEndDate,
        status: data.status,
        reason: data.reason,
        createdBy: userId
      }
    });
  }

  /**
   * Update an existing academic calendar override.
   */
  async updateOverride(id, schoolId, data, userId) {
    const existing = await prisma.academicCalendarOverride.findUnique({
      where: { id, schoolId }
    });

    if (!existing) {
      throw new Error('Override not found.');
    }

    let normalizedStartDate = existing.startDate;
    let normalizedEndDate = existing.endDate;

    if (data.startDate) {
      normalizedStartDate = parseUtcDate(data.startDate);
    }
    if (data.endDate) {
      normalizedEndDate = parseUtcDate(data.endDate);
    }

    // Check for overlaps excluding the current override
    if (data.startDate || data.endDate) {
      const overlapping = await prisma.academicCalendarOverride.findFirst({
        where: {
          schoolId,
          id: { not: id },
          OR: [
            {
              startDate: { lte: normalizedEndDate },
              endDate: { gte: normalizedStartDate }
            }
          ]
        }
      });

      if (overlapping) {
        throw new Error('An overlapping override already exists for this date range.');
      }
    }

    return await prisma.academicCalendarOverride.update({
      where: { id },
      data: {
        startDate: normalizedStartDate,
        endDate: normalizedEndDate,
        status: data.status !== undefined ? data.status : existing.status,
        reason: data.reason !== undefined ? data.reason : existing.reason,
      }
    });
  }

  /**
   * Delete an override.
   */
  async deleteOverride(id, schoolId) {
    const existing = await prisma.academicCalendarOverride.findUnique({
      where: { id, schoolId }
    });

    if (!existing) {
      throw new Error('Override not found.');
    }

    await prisma.academicCalendarOverride.delete({
      where: { id }
    });

    return { message: 'Override deleted successfully' };
  }

  /**
   * List all overrides for a school, optionally filtered by month or date range.
   */
  async listOverrides(schoolId, filters = {}) {
    const where = { schoolId };

    if (filters.startDate && filters.endDate) {
      where.startDate = { gte: parseUtcDate(filters.startDate) };
      where.endDate = { lte: parseUtcDate(filters.endDate) };
    }

    return await prisma.academicCalendarOverride.findMany({
      where,
      orderBy: { startDate: 'asc' }
    });
  }
}

export default new AcademicCalendarService();
