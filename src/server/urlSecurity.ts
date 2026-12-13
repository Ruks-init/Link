import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

function ipv4ToNumber(ip: string): number {
  const parts = ip.split('.').map((part) => Number(part));
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isInCidr4(ipNum: number, network: string, prefixLen: number): boolean {
  const netNum = ipv4ToNumber(network);
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = ip.indexOf('%');
  const cleanIp = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const family = net.isIP(cleanIp);

  if (family === 4) {
    const num = ipv4ToNumber(cleanIp);
    return (
      isInCidr4(num, '0.0.0.0', 8) || // "This" network
      isInCidr4(num, '10.0.0.0', 8) || // Private RFC1918
      isInCidr4(num, '100.64.0.0', 10) || // Carrier-grade NAT
      isInCidr4(num, '127.0.0.0', 8) || // Loopback
      isInCidr4(num, '169.254.0.0', 16) || // Link-local / Metadata
      isInCidr4(num, '172.16.0.0', 12) || // Private RFC1918
      isInCidr4(num, '192.0.0.0', 24) || // IETF protocol assignments
      isInCidr4(num, '192.0.2.0', 24) || // TEST-NET-1
      isInCidr4(num, '192.168.0.0', 16) || // Private RFC1918
      isInCidr4(num, '198.18.0.0', 15) || // Benchmarking
      isInCidr4(num, '224.0.0.0', 4) || // Multicast
      isInCidr4(num, '240.0.0.0', 4) // Reserved / Broadcast
    );
  }

  if (family === 6) {
    if (cleanIp === '::' || cleanIp === '::1') return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (cleanIp.startsWith('::ffff:')) {
      const mapped = cleanIp.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) {
        return isBlockedIpAddress(mapped);
      }
      // Handle hex form like ::ffff:7f00:1
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isBlockedIpAddress(ipv4);
        }
      }
    }
    // Unique local addresses (fc00::/7 -> fc00..fdff)
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) return true;
    // Link-local (fe80::/10)
    if (/^fe[89ab]/.test(cleanIp)) return true;
    // Multicast (ff00::/8)
    if (cleanIp.startsWith('ff')) return true;
    return false;
  }

  return true;
}

export function validateUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid web URL starting with http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// web links are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local network and internal addresses cannot be fetched.');
  }

  if (net.isIP(host) !== 0 && isBlockedIpAddress(host)) {
    throw new Error('Private or reserved IP addresses cannot be fetched.');
  }

  return parsed;
}

export async function validatePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = validateUrlSyntax(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(host) !== 0) {
    if (isBlockedIpAddress(host)) {
      throw new Error('Private or reserved IP addresses cannot be fetched.');
    }
    return parsed;
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve host "${host}". Check the URL and try again.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`No public address found for "${host}".`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Target host resolves to a restricted private or local network address.');
    }
  }

  return parsed;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetchWithRedirects(
  rawUrl: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    maxRedirects?: number;
  } = {}
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = options.maxRedirects ?? 5;
  let currentUrl = (await validatePublicUrl(rawUrl)).toString();
  let method = options.method ?? 'GET';

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const response = await fetch(currentUrl, {
      method,
      headers: {
        'User-Agent': 'FetchStream/1.0 (+https://fetchstream.local)',
        Accept: '*/*',
        ...(options.headers ?? {}),
      },
      redirect: 'manual',
      signal: options.signal,
    });

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: currentUrl };
      }
      // Consume body to free socket
      await response.body?.cancel().catch(() => {});
      const nextUrl = new URL(location, currentUrl).toString();
      await validatePublicUrl(nextUrl);
      currentUrl = nextUrl;
      if (response.status === 303) {
        method = 'GET';
      }
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new Error('Too many redirects while resolving this link.');
}
