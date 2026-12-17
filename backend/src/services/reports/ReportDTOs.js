/**
 * Data Transfer Objects for the Reports & Insights module.
 * These format the repository output into the exact JSON shape required by the client.
 */

export class ReportDTOs {
  static formatAttendanceSummary(repositoryResult) {
    const presentCount = Number(repositoryResult.presentCount || 0);
    const absentCount = Number(repositoryResult.absentCount || 0);
    const leaveCount = Number(repositoryResult.leaveCount || 0);
    const workingDays = Number(repositoryResult.workingDays || 0);
    const studentCount = Number(repositoryResult.studentCount || 0);
    const totalMarked = presentCount + absentCount + leaveCount;

    let attendancePercentage = null;
    if (workingDays > 0) {
      const expectedStudentDays = studentCount > 0
        ? Math.max(workingDays * studentCount, totalMarked)
        : totalMarked;
      if (expectedStudentDays > 0) {
        attendancePercentage = Math.min(100, parseFloat(((presentCount / expectedStudentDays) * 100).toFixed(2)));
      }
    }

    return {
      workingDays,
      presentCount,
      absentCount,
      leaveCount,
      attendancePercentage,
    };
  }

  static formatAttendanceRanking(repositoryResult) {
    return repositoryResult.map(student => ({
      studentId: student.id,
      name: student.name,
      erpId: student.erpId,
      presentCount: Number(student.present_count || 0),
      attendancePercentage: parseFloat(Number(student.attendance_percentage || 0).toFixed(2))
    }));
  }
  
  static formatLowAttendance(repositoryResult) {
    return repositoryResult.map(student => ({
      studentId: student.id,
      name: student.name,
      erpId: student.erpId,
      attendancePercentage: parseFloat(Number(student.attendance_percentage || 0).toFixed(2))
    }));
  }

  static formatFeeCollectionSummary(repositoryResult) {
    // Convert from paisa (stored in DB) to rupees (displayed to user)
    const expected = Number(repositoryResult.expectedAmount || 0) / 100;
    const collected = Number(repositoryResult.collectedAmount || 0) / 100;
    const outstanding = Number(repositoryResult.outstandingAmount || 0) / 100;

    return {
      expectedAmount: expected,
      collectedAmount: collected,
      outstandingAmount: outstanding,
      collectionPercentage: expected > 0 ? parseFloat(((collected / expected) * 100).toFixed(2)) : null
    };
  }

  static formatPaymentMethods(repositoryResult) {
    return repositoryResult.map(item => ({
      method: item.paymentMode || 'Unknown',
      amount: Number(item._sum.amount || 0) / 100
    }));
  }

  static formatFeeDefaulters(repositoryResult) {
    return repositoryResult.map(defaulter => ({
      invoiceId: defaulter.id,
      studentId: defaulter.studentId,
      studentName: defaulter.studentName,
      className: defaulter.className,
      sectionName: defaulter.sectionName,
      pendingAmount: Number(defaulter.pendingAmount || 0) / 100,
      dueDate: defaulter.dueDate,
      daysOverdue: defaulter.daysOverdue
    }));
  }
}
