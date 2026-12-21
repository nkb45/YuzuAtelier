export function stripIpBrackets(host: string): string {
  const trimmed = host.trim().toLowerCase();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseIpv4Octets(input: string): [number, number, number, number] | null {
  const parts = input.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    octets.push(value);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

export function parseIpv6Hextets(input: string): number[] | null {
  if (!input || input.includes('%')) return null;

  let working = input.toLowerCase();

  // Check for trailing dotted IPv4 quad (e.g. ::ffff:127.0.0.1 or 64:ff9b::127.0.0.1)
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.includes('.')) {
    const tail = working.slice(lastColon + 1);
    const ipv4 = parseIpv4Octets(tail);
    if (!ipv4) return null;
    const hHigh = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const hLow = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${hHigh}:${hLow}`;
  }

  const doubleColonParts = working.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const out: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      out.push(parseInt(token, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 2) {
    const left = parseSide(doubleColonParts[0]);
    const right = parseSide(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    return [...left, ...new Array<number>(missing).fill(0), ...right];
  }

  const full = parseSide(working);
  if (!full || full.length !== 8) return null;
  return full;
}

export function isBlockedIpv4Octets(a: number, b: number, c: number, _d: number): boolean {
  // 0.0.0.0/8 - "this" network / unspecified
  if (a === 0) return true;
  // 10.0.0.0/8 - RFC 1918 private
  if (a === 10) return true;
  // 100.64.0.0/10 - Carrier-Grade NAT (RFC 6598)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 - loopback
  if (a === 127) return true;
  // 169.254.0.0/16 - link-local & cloud metadata
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 - RFC 1918 private
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 - IETF protocol assignments
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 - TEST-NET-1
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.88.99.0/24 - deprecated 6to4 relay anycast
  if (a === 192 && b === 88 && c === 99) return true;
  // 192.168.0.0/16 - RFC 1918 private
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 - benchmarking
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 - TEST-NET-2
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 - TEST-NET-3
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 - multicast, 240.0.0.0/4 - reserved / broadcast
  if (a >= 224) return true;
  return false;
}

export function isIpLiteral(rawHost: string): 4 | 6 | 0 {
  const host = stripIpBrackets(rawHost);
  if (!host) return 0;
  if (parseIpv4Octets(host) !== null) return 4;
  if (host.includes(':') && parseIpv6Hextets(host) !== null) return 6;
  return 0;
}

export function isBlockedPrivateIp(rawIp: string): boolean {
  const normalized = stripIpBrackets(rawIp);
  if (!normalized || normalized.includes('%')) return true;

  const v4 = parseIpv4Octets(normalized);
  if (v4) {
    return isBlockedIpv4Octets(v4[0], v4[1], v4[2], v4[3]);
  }

  const h = parseIpv6Hextets(normalized);
  if (!h) {
    // Fail-closed on unparseable / malformed IP strings
    return true;
  }

  const [h0, h1, h2, h3, h4, h5, h6, h7] = h;

  // ::/128 (unspecified) and ::1/128 (loopback) and ::/96 (IPv4-compatible, deprecated)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6 — both dotted and hex canonical forms)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
    return isBlockedIpv4Octets((h6 >> 8) & 0xff, h6 & 0xff, (h7 >> 8) & 0xff, h7 & 0xff);
  }

  // ::ffff:0:0:0/96 (IPv4-translated IPv6)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0xffff && h5 === 0) {
    return isBlockedIpv4Octets((h6 >> 8) & 0xff, h6 & 0xff, (h7 >> 8) & 0xff, h7 & 0xff);
  }

  // 64:ff9b::/96 (NAT64 well-known prefix)
  if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    return true;
  }

  // 64:ff9b:1::/48 (NAT64 local-use prefix)
  if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0x0001) {
    return true;
  }

  // 100::/64 (discard-only prefix, RFC 6666)
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) {
    return true;
  }

  // 2001::/32 (Teredo tunneling)
  if (h0 === 0x2001 && h1 === 0x0000) {
    return true;
  }

  // 2001:2::/48 (benchmarking)
  if (h0 === 0x2001 && h1 === 0x0002 && h2 === 0x0000) {
    return true;
  }

  // 2001:db8::/32 (documentation)
  if (h0 === 0x2001 && h1 === 0x0db8) {
    return true;
  }

  // 2002::/16 (6to4 — check embedded IPv4 address)
  if (h0 === 0x2002) {
    return isBlockedIpv4Octets((h1 >> 8) & 0xff, h1 & 0xff, (h2 >> 8) & 0xff, h2 & 0xff);
  }

  // fc00::/7 (Unique Local Address)
  if ((h0 & 0xfe00) === 0xfc00) {
    return true;
  }

  // fe80::/10 (Link-Local)
  if ((h0 & 0xffc0) === 0xfe80) {
    return true;
  }

  // fec0::/10 (Deprecated Site-Local)
  if ((h0 & 0xffc0) === 0xfec0) {
    return true;
  }

  // ff00::/8 (Multicast)
  if ((h0 & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}
