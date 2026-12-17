import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';
import net from 'net';

const PRIVATE_HOSTNAMES = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal']);

const isPrivateOrReservedIp = (ip) => {
  if (!ip) return true;
  let normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    normalized = normalized.slice(7);
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // fe80::/10
    return false;
  }
  return true;
};

const isSafePushEndpointUrl = (value) => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || PRIVATE_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (net.isIP(host) && isPrivateOrReservedIp(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const subscribeSchema = z.object({
  endpoint: z.string(reqMsg('Subscription endpoint is required'))
    .url('Invalid subscription endpoint')
    .refine(isSafePushEndpointUrl, 'Subscription endpoint must be a public HTTPS URL'),
  keys: z.object({
    p256dh: z.string(reqMsg('p256dh key is required')).min(1, 'p256dh key is required'),
    auth: z.string(reqMsg('auth key is required')).min(1, 'auth key is required'),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string(reqMsg('Subscription endpoint is required')).min(1, 'Subscription endpoint is required'),
});

export { subscribeSchema, unsubscribeSchema, isSafePushEndpointUrl, isPrivateOrReservedIp };
