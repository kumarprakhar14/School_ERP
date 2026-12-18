import { config } from '../config/env.js';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const connectionString = config.databaseUrl;
const productionSslConfig = config.nodeEnv === 'production'
  ? {
      ssl: {
        rejectUnauthorized: config.databaseSslRejectUnauthorized,
        ...(config.databaseSslCa ? { ca: config.databaseSslCa } : {}),
      },
    }
  : {};
const pool = new Pool({
  connectionString,
  ...productionSslConfig,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

export default prisma;
