import { createDomainApis } from '@schoolchakra/shared';
import { apiClient } from './auth';

export const apis = createDomainApis(apiClient);
export { apiClient };
