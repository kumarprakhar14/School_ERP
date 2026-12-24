const parseMaxSuffix = (rows, prefix) => {
  let maxNum = 0;
  for (const row of rows) {
    const id = row?.erpId;
    if (typeof id !== 'string' || !id.startsWith(prefix)) continue;
    const numericPart = id.slice(prefix.length);
    if (!/^\d+$/.test(numericPart)) continue;
    const parsed = parseInt(numericPart, 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return maxNum;
};

const acquireErpLock = async (db, schoolId) => {
  if (typeof db?.$executeRaw === 'function') {
    const lockKey = schoolId ? `erp:${schoolId}` : 'erp:SUPER_ADMIN';
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
  }
};

const generateNextErpId = async (prisma, schoolId, schoolCode) => {
  await acquireErpLock(prisma, schoolId);

  // For SUPER_ADMIN, schoolId and schoolCode will be null/undefined.
  if (!schoolCode) {
    const admins = await prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', erpId: { startsWith: 'SA' } },
      select: { erpId: true },
    });
    const maxIdNum = parseMaxSuffix(admins, 'SA');
    return 'SA' + String(maxIdNum + 1).padStart(3, '0');
  }

  const users = await prisma.user.findMany({
    where: {
      schoolId,
      erpId: { startsWith: schoolCode },
    },
    select: { erpId: true },
  });

  const maxIdNum = parseMaxSuffix(users, schoolCode);
  return schoolCode + String(maxIdNum + 1).padStart(3, '0');
};

/**
 * Generates an array of sequential ERP IDs for a batch operation.
 * @param {Object} prisma - Prisma transaction or client
 * @param {string} schoolId - The school ID
 * @param {string} schoolCode - The school's unique code
 * @param {number} count - Number of ERP IDs needed
 * @returns {Promise<string[]>} - Array of sequential ERP IDs
 */
const generateBatchErpIds = async (prisma, schoolId, schoolCode, count) => {
  const startingErpIdStr = await generateNextErpId(prisma, schoolId, schoolCode);
  const prefix = schoolCode || 'SA';
  const numericPart = startingErpIdStr.slice(prefix.length);
  const startingIdNum = parseInt(numericPart, 10);

  const erpIds = [];
  for (let i = 0; i < count; i++) {
    erpIds.push(prefix + String(startingIdNum + i).padStart(3, '0'));
  }

  return erpIds;
};

export { acquireErpLock, generateNextErpId, generateBatchErpIds };
