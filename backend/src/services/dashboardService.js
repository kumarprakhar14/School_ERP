import prisma from '../utils/db.js';
import { FEATURES } from '../config/features.js';
import { loadFeatureContext } from './featureContextLoader.js';
import { isFeatureEnabled } from './userQuotaService.js';

const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function buildAdminActivities({ rawUsers, rawNotices, rawPayments, rawAttendance }) {
  const mergedActivities = [];

  const userMinuteGroups = {};
  rawUsers.forEach(u => {
    const minStr = u.createdAt.toISOString().substring(0, 16);
    if (!userMinuteGroups[minStr]) userMinuteGroups[minStr] = [];
    userMinuteGroups[minStr].push(u);
  });

  Object.keys(userMinuteGroups).forEach(minStr => {
    const usersInMin = userMinuteGroups[minStr];
    const timestamp = new Date(minStr + ":00Z");

    if (usersInMin.length >= 5) {
      const roleCounts = { STUDENT: 0, TEACHER: 0 };
      usersInMin.forEach(u => roleCounts[u.role]++);

      let desc = `Bulk import completed successfully: `;
      if (roleCounts.STUDENT > 0 && roleCounts.TEACHER > 0) {
        desc += `${roleCounts.STUDENT} students and ${roleCounts.TEACHER} teachers imported`;
      } else if (roleCounts.STUDENT > 0) {
        desc += `${roleCounts.STUDENT} students imported`;
      } else {
        desc += `${roleCounts.TEACHER} teachers imported`;
      }

      mergedActivities.push({
        id: `import-${minStr}`,
        type: 'IMPORT_COMPLETED',
        description: desc,
        timestamp
      });
    } else {
      usersInMin.forEach(u => {
        mergedActivities.push({
          id: `user-${u.erpId}`,
          type: u.role === 'STUDENT' ? 'STUDENT_ADDED' : 'TEACHER_ADDED',
          description: u.role === 'STUDENT'
            ? `New student added: ${u.name} (${u.erpId})`
            : `New teacher added: ${u.name} (${u.erpId})`,
          timestamp: u.createdAt
        });
      });
    }
  });

  rawNotices.forEach((n, idx) => {
    const audience = n.targetRoles.length > 0 ? n.targetRoles.join(', ') : 'Everyone';
    mergedActivities.push({
      id: `notice-${n.id ?? idx}`,
      type: 'NOTICE_PUBLISHED',
      description: `Notice published for ${audience}: "${n.title}"`,
      timestamp: n.createdAt
    });
  });

  rawPayments.forEach((p, idx) => {
    let desc = `Fee payment of ₹${(p.amount / 100).toLocaleString('en-IN')} received from student ${p.invoice?.student?.name} (${p.invoice?.student?.erpId}) for ${MONTH_NAMES[p.invoice?.month]} ${p.invoice?.year}`;
    let activityType = 'FEE_PAID';

    if (p.status === 'PENDING_VERIFICATION') {
      desc = `Fee payment of ₹${(p.amount / 100).toLocaleString('en-IN')} verification pending from student ${p.invoice?.student?.name} (${p.invoice?.student?.erpId}) for ${MONTH_NAMES[p.invoice?.month]} ${p.invoice?.year}`;
      activityType = 'PAYMENT_PENDING';
    } else if (p.status === 'REJECTED') {
      desc = `Fee payment of ₹${(p.amount / 100).toLocaleString('en-IN')} rejected from student ${p.invoice?.student?.name} (${p.invoice?.student?.erpId}) for ${MONTH_NAMES[p.invoice?.month]} ${p.invoice?.year}`;
      activityType = 'PAYMENT_REJECTED';
    }

    mergedActivities.push({
      id: `payment-${p.id ?? idx}`,
      type: activityType,
      description: desc,
      timestamp: p.paidAt
    });
  });

  const attendanceGroups = {};
  rawAttendance.forEach(a => {
    const className = a.section?.class?.name || 'Unknown';
    const sectionName = a.section?.name || '';
    const classSectionStr = sectionName ? `${className}-${sectionName}` : className;
    const dateStr = a.date.toISOString().substring(0, 10);
    const minStr = a.createdAt.toISOString().substring(0, 16);
    const groupKey = `${classSectionStr}_${dateStr}_${minStr}`;

    if (!attendanceGroups[groupKey]) {
      attendanceGroups[groupKey] = {
        classSection: classSectionStr,
        date: a.date,
        createdAt: a.createdAt,
        count: 0
      };
    }
    attendanceGroups[groupKey].count++;
  });

  Object.keys(attendanceGroups).forEach(key => {
    const group = attendanceGroups[key];
    const dateFormatted = new Date(group.date).toLocaleDateString([], { month: 'short', day: 'numeric' });
    mergedActivities.push({
      id: `attendance-${key}`,
      type: 'ATTENDANCE_SUBMITTED',
      description: `Attendance submitted for Class ${group.classSection} on ${dateFormatted} (${group.count} students marked)`,
      timestamp: group.createdAt
    });
  });

  return mergedActivities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

function buildAccountsActivities({ rawPayments, rawInvoices, rawFeeStructures }) {
  const mergedActivities = [];

  rawPayments.forEach((p, idx) => {
    let desc = `Payment of ₹${(p.amount / 100).toLocaleString('en-IN')} received for invoice ${p.invoice?.invoiceNumber} (${p.invoice?.student?.name})`;
    let activityType = 'PAYMENT_RECEIVED';

    if (p.status === 'PENDING_VERIFICATION') {
      desc = `Payment of ₹${(p.amount / 100).toLocaleString('en-IN')} verification pending for invoice ${p.invoice?.invoiceNumber} (${p.invoice?.student?.name})`;
      activityType = 'PAYMENT_PENDING';
    } else if (p.status === 'REJECTED') {
      desc = `Payment of ₹${(p.amount / 100).toLocaleString('en-IN')} rejected for invoice ${p.invoice?.invoiceNumber} (${p.invoice?.student?.name})`;
      activityType = 'PAYMENT_REJECTED';
    }

    mergedActivities.push({
      id: `payment-${p.id ?? idx}`,
      type: activityType,
      description: desc,
      timestamp: p.paidAt
    });
  });

  rawInvoices.forEach((i, idx) => {
    mergedActivities.push({
      id: `invoice-${i.id ?? idx}`,
      type: 'INVOICE_GENERATED',
      description: `Invoice ${i.invoiceNumber} generated for ${i.student?.name}`,
      timestamp: i.createdAt
    });
  });

  rawFeeStructures.forEach((fs, idx) => {
    mergedActivities.push({
      id: `feestructure-${fs.id ?? idx}`,
      type: 'FEE_STRUCTURE_CREATED',
      description: `Fee structure "${fs.name}" was created`,
      timestamp: fs.createdAt
    });
  });

  return mergedActivities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

class DashboardService {
  async getAdminDashboardStats(schoolId) {
    // 1. Fetch core counts and feature context
    const [studentCount, teacherCount, classCount, featureContext] = await Promise.all([
      prisma.user.count({ where: { schoolId, role: 'STUDENT', isActive: true, isArchived: false } }),
      prisma.user.count({ where: { schoolId, role: 'TEACHER', isActive: true, isArchived: false } }),
      prisma.class.count({ where: { schoolId } }),
      loadFeatureContext(schoolId),
    ]);
    const attendanceEnabled = isFeatureEnabled(featureContext, FEATURES.ATTENDANCE);
    const feesEnabled = isFeatureEnabled(featureContext, FEATURES.FEES);
    const noticesEnabled = isFeatureEnabled(featureContext, FEATURES.NOTICES);

    const isNewSchool = studentCount === 0 && teacherCount === 0 && classCount === 0;

    // Default empty structure if brand-new school
    if (isNewSchool) {
      return {
        isNewSchool: true,
        studentCount: 0,
        teacherCount: 0,
        classCount: 0,
        attendanceTodayRate: 0,
        feesCollected: 0,
        pendingFees: 0,
        schoolHealth: {
          attendance: "Pending Marking",
          fees: "No Records",
          teacherActivity: "No Teachers Registered",
          pendingActionsCount: 0
        },
        actionCenter: {
          attendancePendingCount: 0,
          pendingFeeRecordsCount: 0,
          recentNoticesText: "No notices published yet",
          recentImportsText: "No recent data imports"
        },
        academicSnapshot: [],
        attendanceSnapshot: [],
        financialSnapshot: {
          feesCollected: 0,
          pendingFees: 0,
          collectionRate: 0
        },
        activities: []
      };
    }

    // 2. Fetch context dates for today (midnight bounds)
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    // 3. Compute today's attendance rate (only if attendance feature enabled)
    let totalMarkedToday = 0;
    let attendanceTodayRate = 0;
    if (attendanceEnabled) {
      const attendanceToday = await prisma.attendance.findMany({
        where: {
          section: { class: { schoolId } },
          date: { gte: todayStart, lt: todayEnd }
        },
        select: { status: true }
      });
      totalMarkedToday = attendanceToday.length;
      const presentToday = attendanceToday.filter(a => a.status === 'PRESENT').length;
      const leaveToday = attendanceToday.filter(a => a.status === 'LEAVE').length;
      attendanceTodayRate = totalMarkedToday > 0 ? Math.round(((presentToday + leaveToday) / totalMarkedToday) * 100) : 0;
    }

    // 4. Compute fee summary totals (only if fees feature enabled)
    let totalFees = 0;
    let feesCollected = 0;
    let pendingFees = 0;
    let collectionRate = 0;
    if (feesEnabled) {
      const [totalInvoicesAgg, totalPaymentsAgg] = await Promise.all([
        prisma.feeInvoice.aggregate({ where: { schoolId }, _sum: { totalAmount: true } }),
        prisma.payment.aggregate({ where: { schoolId, status: 'SUCCESS' }, _sum: { amount: true } })
      ]);
      totalFees = totalInvoicesAgg._sum.totalAmount || 0;
      feesCollected = totalPaymentsAgg._sum.amount || 0;
      pendingFees = Math.max(0, totalFees - feesCollected);
      collectionRate = totalFees > 0 ? Math.round((feesCollected / totalFees) * 100) : 0;
    }

    // 5. Compute action items
    // (a) Active sections and today's marked section count
    let attendancePendingCount = 0;
    if (attendanceEnabled) {
      const [activeSections, markedSectionsToday] = await Promise.all([
        prisma.section.findMany({
          where: { class: { schoolId, isArchived: false }, isArchived: false },
          include: { class: true }
        }),
        prisma.attendance.groupBy({
          by: ['sectionId'],
          where: {
            section: { class: { schoolId } },
            date: { gte: todayStart, lt: todayEnd }
          }
        })
      ]);
      const markedSectionIds = new Set(markedSectionsToday.map(s => s.sectionId).filter(Boolean));
      attendancePendingCount = activeSections.filter(s => !markedSectionIds.has(s.id)).length;
    }

    // (b) Pending student fees records count (computed in DB without loading all invoices/payments)
    let pendingFeeRecordsCount = 0;
    if (feesEnabled) {
      const pendingFeeCountRows = await prisma.$queryRaw`
        SELECT COUNT(*)::int AS count
        FROM "FeeInvoice" fi
        WHERE fi."schoolId" = ${schoolId}
          AND fi."totalAmount" > COALESCE((
            SELECT SUM(p."amount")
            FROM "Payment" p
            WHERE p."invoiceId" = fi.id AND p."status" = 'SUCCESS'
          ), 0)
      `;
      pendingFeeRecordsCount = Number(pendingFeeCountRows?.[0]?.count || 0);
    }

    // (c) Recent notice summary info
    let recentNoticesText = noticesEnabled ? "No recent notices published" : "Notices disabled";
    if (noticesEnabled) {
      const recentNoticesList = await prisma.notice.findMany({
        where: { schoolId, isArchived: false },
        orderBy: { createdAt: 'desc' },
        take: 5
      });
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const noticesThisWeek = recentNoticesList.filter(n => n.createdAt >= sevenDaysAgo).length;
      if (noticesThisWeek > 0) {
        recentNoticesText = `${noticesThisWeek} notice${noticesThisWeek > 1 ? 's' : ''} published this week`;
      } else if (recentNoticesList.length > 0) {
        recentNoticesText = `Latest: ${recentNoticesList[0].title}`;
      }
    }

    // (d) Detect recent imports dynamically by checking if multiple students/teachers are created in same minute
    const recentUsersForImportCheck = await prisma.user.findMany({
      where: { schoolId, role: { in: ['STUDENT', 'TEACHER'] } },
      select: { createdAt: true, role: true },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    const userGroups = {};
    recentUsersForImportCheck.forEach(u => {
      const minStr = u.createdAt.toISOString().substring(0, 16);
      if (!userGroups[minStr]) userGroups[minStr] = { STUDENTS: 0, TEACHERS: 0 };
      if (u.role === 'STUDENT') userGroups[minStr].STUDENTS++;
      if (u.role === 'TEACHER') userGroups[minStr].TEACHERS++;
    });
    let recentImportsText = "No recent data imports";
    const importTimes = Object.keys(userGroups).sort((a, b) => b.localeCompare(a));
    for (const timeStr of importTimes) {
      const group = userGroups[timeStr];
      if (group.STUDENTS >= 5 || group.TEACHERS >= 5) {
        const typeStr = group.STUDENTS >= 5 ? 'students' : 'teachers';
        const count = group.STUDENTS >= 5 ? group.STUDENTS : group.TEACHERS;
        const dateObj = new Date(timeStr + ":00Z");
        recentImportsText = `Imported ${count} ${typeStr} on ${dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
        break;
      }
    }

    // 6. Compute School Health Ratings
    let attendanceTodayRating = attendanceEnabled ? "Attendance pending today" : "Attendance disabled";
    if (attendanceEnabled && totalMarkedToday > 0) {
      if (attendancePendingCount > 0) {
        attendanceTodayRating = `Pending: ${attendancePendingCount} class${attendancePendingCount > 1 ? 'es' : ''}`;
      } else {
        attendanceTodayRating = `✓ ${attendanceTodayRate}% attendance marked`;
      }
    }

    let feeCollectionRating = feesEnabled ? "No fee records yet" : "Fees disabled";
    if (feesEnabled && totalFees > 0) {
      feeCollectionRating = `✓ ₹${(feesCollected / 100).toLocaleString('en-IN')} collected (${collectionRate}%)`;
    }

    let teacherActivityRating = "No teachers registered";
    if (teacherCount > 0) {
      if (!attendanceEnabled) {
        teacherActivityRating = "✓ Active";
      } else if (attendancePendingCount === 0) {
        teacherActivityRating = "✓ Teacher checklist complete";
      } else {
        teacherActivityRating = `${attendancePendingCount} class${attendancePendingCount > 1 ? 'es' : ''} awaiting marking`;
      }
    }

    const pendingActionsCount = attendancePendingCount + (pendingFeeRecordsCount > 0 ? 1 : 0);

    // 7. Academic Snapshot (Students per Class)
    const classesWithStudents = await prisma.class.findMany({
      where: { schoolId, isArchived: false },
      select: {
        name: true,
        sections: {
          where: { isArchived: false },
          select: {
            students: {
              where: { user: { isActive: true, isArchived: false } },
              select: { id: true }
            }
          }
        }
      }
    });
    const academicSnapshot = classesWithStudents
      .map(c => {
        const studentCount = c.sections.reduce((sum, s) => sum + s.students.length, 0);
        return {
          className: `Class ${c.name}`,
          studentCount
        };
      })
      .filter(c => c.studentCount > 0);

    // 8. Attendance Snapshot (Last 7 Days Trend - single grouped query)
    const sevenDaySlots = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);

      const dNext = new Date(d);
      dNext.setDate(dNext.getDate() + 1);

      sevenDaySlots.push({
        startMs: d.getTime(),
        endMs: dNext.getTime(),
        label: d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
        total: 0,
        presentOrLeave: 0
      });
    }

    const windowStart = new Date(sevenDaySlots[0].startMs);
    const windowEnd = new Date(sevenDaySlots[sevenDaySlots.length - 1].endMs);
    const groupedAttendance = attendanceEnabled
      ? await prisma.attendance.groupBy({
          by: ['date', 'status'],
          where: {
            section: { class: { schoolId } },
            date: { gte: windowStart, lt: windowEnd }
          },
          _count: { _all: true }
        })
      : [];

    groupedAttendance.forEach((row) => {
      const ts = new Date(row.date).getTime();
      const count = row._count?._all ?? 0;
      const slot = sevenDaySlots.find((s) => ts >= s.startMs && ts < s.endMs);
      if (!slot) return;
      slot.total += count;
      if (row.status === 'PRESENT' || row.status === 'LEAVE') {
        slot.presentOrLeave += count;
      }
    });

    const attendanceSnapshot = attendanceEnabled
      ? sevenDaySlots.map((slot) => ({
          date: slot.label,
          rate: slot.total > 0 ? Math.round((slot.presentOrLeave / slot.total) * 100) : null
        }))
      : [];

    // 9. unified Recent Activity Feed (Group bulk, list singular)
    const [rawUsers, rawNotices, rawPayments, rawAttendance] = await Promise.all([
      prisma.user.findMany({
        where: { schoolId, role: { in: ['STUDENT', 'TEACHER'] } },
        select: { name: true, role: true, erpId: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 30
      }),
      noticesEnabled
        ? prisma.notice.findMany({
            where: { schoolId, isArchived: false },
            select: { id: true, title: true, targetRoles: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 10
          })
        : Promise.resolve([]),
      feesEnabled
        ? prisma.payment.findMany({
            where: { schoolId },
            select: { id: true, status: true, amount: true, paidAt: true, invoice: { select: { month: true, year: true, student: { select: { name: true, erpId: true } } } } },
            orderBy: { paidAt: 'desc' },
            take: 15
          })
        : Promise.resolve([]),
      attendanceEnabled
        ? prisma.attendance.findMany({
            where: { section: { class: { schoolId } } },
            select: { createdAt: true, date: true, section: { select: { name: true, class: { select: { name: true } } } } },
            orderBy: { createdAt: 'desc' },
            take: 60
          })
        : Promise.resolve([])
    ]);

    const sortedActivities = buildAdminActivities({
      rawUsers,
      rawNotices,
      rawPayments,
      rawAttendance
    }).slice(0, 15);

    return {
      isNewSchool: false,
      studentCount,
      teacherCount,
      classCount,
      attendanceTodayRate,
      feesCollected,
      pendingFees,
      schoolHealth: {
        attendance: attendanceTodayRating,
        fees: feeCollectionRating,
        teacherActivity: teacherActivityRating,
        pendingActionsCount
      },
      actionCenter: {
        attendancePendingCount,
        pendingFeeRecordsCount,
        recentNoticesText,
        recentImportsText
      },
      academicSnapshot,
      attendanceSnapshot,
      financialSnapshot: {
        feesCollected,
        pendingFees,
        collectionRate
      },
      activities: sortedActivities
    };
  }

  async getStudentDashboardStats(userId, schoolId) {
    const today = new Date();
    today.setHours(0,0,0,0);
    const nextDate = new Date(today);
    nextDate.setDate(nextDate.getDate() + 1);

    const featureContext = await loadFeatureContext(schoolId);
    const attendanceEnabled = isFeatureEnabled(featureContext, FEATURES.ATTENDANCE);
    const assignmentsEnabled = isFeatureEnabled(featureContext, FEATURES.ASSIGNMENTS);

    const [attendance, profile] = await Promise.all([
      attendanceEnabled
        ? prisma.attendance.findFirst({
            where: {
              studentId: userId,
              section: { class: { schoolId } },
              date: { gte: today, lt: nextDate }
            }
          })
        : Promise.resolve(null),
      assignmentsEnabled
        ? prisma.studentProfile.findUnique({ where: { userId } })
        : Promise.resolve(null)
    ]);

    let pendingAssignments = 0;
    if (assignmentsEnabled && profile) {
      pendingAssignments = await prisma.assignment.count({
        where: {
          schoolId,
          isArchived: false,
          sectionId: profile.sectionId,
          dueDate: { gte: new Date() },
          submissions: { none: { studentId: userId } }
        }
      });
    }

    return { 
      attendanceStatus: attendanceEnabled ? (attendance ? attendance.status : 'NOT_MARKED') : 'DISABLED',
      pendingAssignments 
    };
  }

  async getAccountsDashboardStats(schoolId) {
    // 1. Base dates
    const now = new Date();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const w1End = new Date(now.getFullYear(), now.getMonth(), 8, 0, 0, 0, 0);
    const w2End = new Date(now.getFullYear(), now.getMonth(), 15, 0, 0, 0, 0);
    const w3End = new Date(now.getFullYear(), now.getMonth(), 22, 0, 0, 0, 0);

    // 2. Aggregate Totals & Top 5 Pending Invoices in DB (avoids loading all invoices & N+1 student queries)
    const [invoiceSummaryRows, pendingInvoiceRows, totalPaymentsAgg, monthlyTrendRows, paymentsToday] = await Promise.all([
      prisma.$queryRaw`
        WITH invoice_balances AS (
          SELECT
            fi.id,
            fi."totalAmount",
            fi."dueDate",
            GREATEST(0, fi."totalAmount" - COALESCE(SUM(p."amount"), 0))::bigint AS "outstandingAmount"
          FROM "FeeInvoice" fi
          LEFT JOIN "Payment" p
            ON p."invoiceId" = fi.id AND p."status" = 'SUCCESS'
          WHERE fi."schoolId" = ${schoolId}
          GROUP BY fi.id
        )
        SELECT
          COALESCE(SUM("totalAmount"), 0)::bigint AS "totalInvoiced",
          COALESCE(SUM("outstandingAmount"), 0)::bigint AS "totalOutstanding",
          COALESCE(SUM(CASE WHEN "outstandingAmount" > 0 AND "dueDate" IS NOT NULL AND "dueDate" < ${todayStart} THEN "outstandingAmount" ELSE 0 END), 0)::bigint AS "totalOverdue",
          COUNT(*) FILTER (WHERE "outstandingAmount" > 0 AND "dueDate" IS NOT NULL AND "dueDate" < ${todayStart})::int AS "overdueCount",
          COUNT(*) FILTER (WHERE "outstandingAmount" > 0 AND "dueDate" IS NOT NULL AND "dueDate" >= ${todayStart} AND "dueDate" < ${todayEnd})::int AS "invoicesDueTodayCount"
        FROM invoice_balances
      `,
      prisma.$queryRaw`
        WITH invoice_balances AS (
          SELECT
            fi.id,
            fi."invoiceNumber",
            fi."studentId",
            fi."totalAmount",
            fi."dueDate",
            COALESCE(SUM(p."amount"), 0)::bigint AS "paidAmount",
            (fi."totalAmount" - COALESCE(SUM(p."amount"), 0))::bigint AS "outstandingAmount"
          FROM "FeeInvoice" fi
          LEFT JOIN "Payment" p
            ON p."invoiceId" = fi.id AND p."status" = 'SUCCESS'
          WHERE fi."schoolId" = ${schoolId}
          GROUP BY fi.id
          HAVING (fi."totalAmount" - COALESCE(SUM(p."amount"), 0)) > 0
        )
        SELECT
          ib.id,
          ib."invoiceNumber",
          ib."studentId",
          ib."totalAmount",
          ib."paidAmount",
          ib."outstandingAmount",
          ib."dueDate",
          (ib."dueDate" IS NOT NULL AND ib."dueDate" < ${todayStart}) AS "isOverdue",
          u.name AS "studentName",
          u."erpId" AS "erpId"
        FROM invoice_balances ib
        LEFT JOIN "User" u ON u.id = ib."studentId"
        ORDER BY ib."outstandingAmount" DESC
        LIMIT 5
      `,
      prisma.payment.aggregate({ where: { schoolId, status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.$queryRaw`
        SELECT
          COUNT(*)::int AS "count",
          COALESCE(SUM(CASE WHEN "paidAt" < ${w1End} THEN amount ELSE 0 END), 0)::bigint AS "week1",
          COALESCE(SUM(CASE WHEN "paidAt" >= ${w1End} AND "paidAt" < ${w2End} THEN amount ELSE 0 END), 0)::bigint AS "week2",
          COALESCE(SUM(CASE WHEN "paidAt" >= ${w2End} AND "paidAt" < ${w3End} THEN amount ELSE 0 END), 0)::bigint AS "week3",
          COALESCE(SUM(CASE WHEN "paidAt" >= ${w3End} THEN amount ELSE 0 END), 0)::bigint AS "week4"
        FROM "Payment"
        WHERE "schoolId" = ${schoolId}
          AND "status" = 'SUCCESS'
          AND "paidAt" >= ${monthStart}
          AND "paidAt" <= ${monthEnd}
      `,
      prisma.payment.count({
        where: { schoolId, status: 'SUCCESS', paidAt: { gte: todayStart, lt: todayEnd } }
      })
    ]);

    const summaryRow = invoiceSummaryRows?.[0] || {};
    const totalCollected = totalPaymentsAgg._sum.amount || 0;
    const totalInvoiced = Number(summaryRow.totalInvoiced || 0);
    const totalOutstanding = Number(summaryRow.totalOutstanding || 0);
    const totalOverdue = Number(summaryRow.totalOverdue || 0);
    const overdueCount = Number(summaryRow.overdueCount || 0);
    const invoicesDueTodayCount = Number(summaryRow.invoicesDueTodayCount || 0);

    const monthRow = monthlyTrendRows?.[0] || {};
    const paymentsThisMonthCount = Number(monthRow.count || 0);

    const collectionRate = totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0;

    // 3. Collection Health Rules
    let collectionRateStatus = 'Healthy';
    if (collectionRate < 60) collectionRateStatus = 'Critical';
    else if (collectionRate <= 80) collectionRateStatus = 'Needs Attention';

    let outstandingInvoicesStatus = 'Healthy';
    if (overdueCount > 50) outstandingInvoicesStatus = 'Critical';
    else if (overdueCount > 10) outstandingInvoicesStatus = 'Needs Attention';

    let recentActivityStatus = paymentsThisMonthCount > 0 ? 'Active' : 'Quiet';

    // 4. Pending Invoices (Top 5 largest outstanding)
    const pendingInvoices = (pendingInvoiceRows || []).map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      studentId: inv.studentId,
      totalAmount: Number(inv.totalAmount || 0),
      paidAmount: Number(inv.paidAmount || 0),
      outstandingAmount: Number(inv.outstandingAmount || 0),
      dueDate: inv.dueDate,
      isOverdue: Boolean(inv.isOverdue),
      studentName: inv.studentName,
      erpId: inv.erpId
    }));

    // 5. Activity Feed
    const [rawPayments, rawInvoices, rawFeeStructures] = await Promise.all([
      prisma.payment.findMany({
        where: { schoolId },
        select: { id: true, status: true, amount: true, paidAt: true, invoice: { select: { invoiceNumber: true, student: { select: { name: true } } } } },
        orderBy: { paidAt: 'desc' },
        take: 15
      }),
      prisma.feeInvoice.findMany({
        where: { schoolId },
        select: { id: true, invoiceNumber: true, createdAt: true, student: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 15
      }),
      prisma.feeStructure.findMany({
        where: { schoolId },
        select: { id: true, name: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 5
      })
    ]);

    const recentActivity = buildAccountsActivities({
      rawPayments,
      rawInvoices,
      rawFeeStructures
    }).slice(0, 15);

    // 6. Notices
    const notices = await prisma.notice.findMany({
      where: { 
        schoolId, 
        isArchived: false,
        OR: [
          { targetRoles: { hasSome: ['ACCOUNTS'] } },
          { targetRoles: { isEmpty: true } } // effectively everyone
        ]
      },
      select: { id: true, title: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 3
    });

    // 7. This Month Collection Trend (Weekly breakdown from DB aggregate)
    const collectionTrend = [
      { name: 'Week 1', amount: Number(monthRow.week1 || 0) },
      { name: 'Week 2', amount: Number(monthRow.week2 || 0) },
      { name: 'Week 3', amount: Number(monthRow.week3 || 0) },
      { name: 'Week 4', amount: Number(monthRow.week4 || 0) }
    ];

    return {
      kpis: {
        totalCollected,
        totalOutstanding,
        overdueCount,
        paymentsThisMonthCount
      },
      health: {
        collectionRateStatus,
        collectionRate,
        outstandingInvoicesStatus,
        recentActivityStatus
      },
      priorities: {
        overdueInvoices: overdueCount,
        invoicesDueToday: invoicesDueTodayCount,
        paymentsReceivedToday: paymentsToday
      },
      pendingInvoices,
      recentActivity,
      notices,
      collectionSnapshot: {
        paidAmount: totalCollected,
        outstandingAmount: totalOutstanding - totalOverdue,
        overdueAmount: totalOverdue
      },
      collectionTrend
    };
  }

  async getDashboardActivities(schoolId, role, { page = 1, limit = 15 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 15));
    const skip = (safePage - 1) * safeLimit;
    const needed = skip + safeLimit;

    const featureContext = await loadFeatureContext(schoolId);
    const attendanceEnabled = isFeatureEnabled(featureContext, FEATURES.ATTENDANCE);
    const feesEnabled = isFeatureEnabled(featureContext, FEATURES.FEES);
    const noticesEnabled = isFeatureEnabled(featureContext, FEATURES.NOTICES);

    let sortedActivities = [];

    if (role === 'ADMIN') {
      const entityTake = Math.min(500, needed + 30);
      const attendanceTake = Math.min(1000, needed * 5 + 60);

      const [rawUsers, rawNotices, rawPayments, rawAttendance] = await Promise.all([
        prisma.user.findMany({
          where: { schoolId, role: { in: ['STUDENT', 'TEACHER'] } },
          select: { name: true, role: true, erpId: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: entityTake
        }),
        noticesEnabled
          ? prisma.notice.findMany({
              where: { schoolId, isArchived: false },
              select: { id: true, title: true, targetRoles: true, createdAt: true },
              orderBy: { createdAt: 'desc' },
              take: entityTake
            })
          : Promise.resolve([]),
        feesEnabled
          ? prisma.payment.findMany({
              where: { schoolId },
              select: { id: true, status: true, amount: true, paidAt: true, invoice: { select: { month: true, year: true, student: { select: { name: true, erpId: true } } } } },
              orderBy: { paidAt: 'desc' },
              take: entityTake
            })
          : Promise.resolve([]),
        attendanceEnabled
          ? prisma.attendance.findMany({
              where: { section: { class: { schoolId } } },
              select: { createdAt: true, date: true, section: { select: { name: true, class: { select: { name: true } } } } },
              orderBy: { createdAt: 'desc' },
              take: attendanceTake
            })
          : Promise.resolve([])
      ]);

      sortedActivities = buildAdminActivities({ rawUsers, rawNotices, rawPayments, rawAttendance });
    } else if (role === 'ACCOUNTS') {
      if (!feesEnabled) {
        return { data: [], pagination: { page: safePage, limit: safeLimit, total: 0, totalPages: 0 } };
      }

      const entityTake = Math.min(500, needed + 30);
      const [rawPayments, rawInvoices, rawFeeStructures] = await Promise.all([
        prisma.payment.findMany({
          where: { schoolId },
          select: { id: true, status: true, amount: true, paidAt: true, invoice: { select: { invoiceNumber: true, student: { select: { name: true } } } } },
          orderBy: { paidAt: 'desc' },
          take: entityTake
        }),
        prisma.feeInvoice.findMany({
          where: { schoolId },
          select: { id: true, invoiceNumber: true, createdAt: true, student: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: entityTake
        }),
        prisma.feeStructure.findMany({
          where: { schoolId },
          select: { id: true, name: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: Math.min(100, needed + 10)
        })
      ]);

      sortedActivities = buildAccountsActivities({ rawPayments, rawInvoices, rawFeeStructures });
    }

    const total = sortedActivities.length;
    const totalPages = Math.ceil(total / safeLimit);
    return {
      data: sortedActivities.slice(skip, skip + safeLimit),
      pagination: { page: safePage, limit: safeLimit, total, totalPages }
    };
  }
}

export default new DashboardService();
