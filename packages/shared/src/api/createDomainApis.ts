import type { AxiosInstance } from 'axios';
import { createAcademicApis } from './domains/academics';
import { createAuthAndUserApis } from './domains/authAndUsers';
import { createCommunicationAndPlatformApis } from './domains/communicationAndPlatform';
import { createFinanceAndOpsApis } from './domains/financeAndOps';

export type DomainApis = ReturnType<typeof createDomainApis>;

/**
 * Binds all SchoolChakra domain API modules to a configured Axios instance.
 */
export function createDomainApis(api: AxiosInstance) {
  return {
    ...createAuthAndUserApis(api),
    ...createAcademicApis(api),
    ...createFinanceAndOpsApis(api),
    ...createCommunicationAndPlatformApis(api),
  };
}
