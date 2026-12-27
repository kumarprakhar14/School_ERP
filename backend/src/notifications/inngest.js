// Inngest client initialization
// Single client instance shared across the backend.
// Configuration comes from environment variables only.
import { Inngest } from 'inngest';

export const inngest = new Inngest({
  id: 'schoolchakra-backend',
  // Inngest Cloud API key from environment
  // Inngest reads INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY from env automatically
});

export default inngest;
