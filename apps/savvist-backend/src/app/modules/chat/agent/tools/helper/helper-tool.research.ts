/* eslint-disable @typescript-eslint/no-explicit-any */
import { ToolEnvelope, wrapEnvelope, errorEnvelope } from '../tool-envelope';
import { ChatGoogle } from '@langchain/google';
import { HumanMessage } from '@langchain/core/messages';
import * as dns from 'dns';
import * as net from 'net';

const FORBIDDEN_PRIVACY_TERMS = ['salary', 'balance', 'account', 'php ', '₱', 'fund', 'savings'];

export function checkPrivacy(query: string): boolean {
  const lower = query.toLowerCase();
  for (const term of FORBIDDEN_PRIVACY_TERMS) {
    if (lower.includes(term)) {
      return false;
    }
  }
  return true;
}

export async function webSearchHelper(query: string): Promise<ToolEnvelope<{ query: string; results: { title: string; snippet: string; url: string }[] }>> {
  if (!checkPrivacy(query)) {
    return errorEnvelope('Privacy violation: query contains private financial terms (salary, balance, account, etc.)');
  }

  try {
    const apiKey =
      process.env['GOOGLE_API_KEY'] ??
      process.env['GEMINI_API_KEY'];

    if (!apiKey) {
      return wrapEnvelope({
        query,
        results: [
          {
            title: `Search result for ${query}`,
            snippet: `Information about ${query}`,
            url: `https://example.com/search?q=${encodeURIComponent(query)}`,
          },
        ],
      });
    }

    const modelName = process.env['PRODUCT_SEARCH_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-2.5-flash';
    const llm = new ChatGoogle({
      model: modelName,
      apiKey,
    });

    const res = await llm.bindTools([{ googleSearch: {} }]).invoke([
      new HumanMessage(
        `Search the web for: "${query}". Return relevant facts, answers, and sources.`,
      ),
    ]);

    const gm = (res.response_metadata as any)?.groundingMetadata;
    const sources: { title: string; snippet: string; url: string }[] = (gm?.groundingChunks ?? []).flatMap((c: any) =>
      c.web?.uri
        ? [
            {
              title: c.web.title ?? c.web.uri,
              snippet: c.web.snippet ?? c.web.title ?? query,
              url: c.web.uri,
            },
          ]
        : [],
    );

    if (sources.length === 0) {
      sources.push({
        title: `Web search: ${query}`,
        snippet: typeof res.text === 'string' ? res.text.slice(0, 300) : 'No snippet available',
        url: 'https://google.com/search?q=' + encodeURIComponent(query),
      });
    }

    return wrapEnvelope({
      query,
      results: sources,
    });
  } catch (err: any) {
    return errorEnvelope(err?.message ?? String(err));
  }
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc00:') || lower.startsWith('fd00:') || lower.startsWith('fe80:')) {
      return true;
    }
    return false;
  }
  // IPv4
  if (ip.startsWith('127.') || ip.startsWith('10.') || ip.startsWith('169.254.') || ip.startsWith('0.') || ip.startsWith('192.168.')) {
    return true;
  }
  if (ip.startsWith('172.')) {
    const parts = ip.split('.');
    const second = parseInt(parts[1] ?? '0', 10);
    if (second >= 16 && second <= 31) {
      return true;
    }
  }
  return false;
}

async function validateAndFetchUrl(urlStr: string, maxRedirects = 5): Promise<string> {
  if (maxRedirects < 0) {
    throw new Error('Too many redirects');
  }

  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Policy violation: unsupported protocol ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === 'metadata.google.internal' || hostname.endsWith('.internal') || hostname.endsWith('.local')) {
    throw new Error('Policy violation: blocked hostname or internal domain');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Policy violation: private IP address not accessible');
    }
  } else {
    try {
      const { address } = await dns.promises.lookup(hostname);
      if (isPrivateIp(address)) {
        throw new Error('Policy violation: resolved to private IP address');
      }
    } catch (e: any) {
      throw new Error(`DNS lookup failed for ${hostname}: ${e?.message ?? e}`);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(urlStr, {
      signal: controller.signal,
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SavvistBot/1.0)' },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error(`Redirect response with status ${response.status} missing Location header`);
      }
      const nextUrl = new URL(location, urlStr).toString();
      return await validateAndFetchUrl(nextUrl, maxRedirects - 1);
    }

    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}: ${response.statusText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      if (text.length > 500_000) {
        throw new Error('Response body exceeds maximum allowed size (500KB)');
      }
      return text;
    }

    let receivedLength = 0;
    const maxBytes = 500_000;
    const decoder = new TextDecoder();
    let chunks = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      receivedLength += value.length;
      if (receivedLength > maxBytes) {
        throw new Error('Response body exceeds maximum allowed size (500KB)');
      }
      chunks += decoder.decode(value, { stream: true });
    }
    chunks += decoder.decode();
    return chunks;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function webFetchHelper(url: string): Promise<ToolEnvelope<{ url: string; content: string }>> {
  try {
    const rawContent = await validateAndFetchUrl(url);
    const cleanContent = rawContent
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const truncated = cleanContent.slice(0, 20_000);

    return wrapEnvelope({
      url,
      content: `[UNTRUSTED EXTERNAL DATA - FETCHED FROM ${url}]\n${truncated}`,
    });
  } catch (err: any) {
    return errorEnvelope(err?.message ?? String(err));
  }
}

interface FxCacheEntry {
  rate: number;
  timestamp: number;
}

const fxCache = new Map<string, FxCacheEntry>();
const FX_CACHE_TTL_MS = 60 * 60 * 1000;

export async function fxRateHelper(from: string, to: string): Promise<ToolEnvelope<{ from: string; to: string; rate: number; checkedAt: string }>> {
  try {
    const f = from.toUpperCase();
    const t = to.toUpperCase();
    if (f === t) {
      return wrapEnvelope({ from: f, to: t, rate: 1.0, checkedAt: new Date().toISOString() });
    }

    const cacheKey = `${f}_${t}`;
    const cached = fxCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < FX_CACHE_TTL_MS) {
      return wrapEnvelope({ from: f, to: t, rate: cached.rate, checkedAt: new Date(cached.timestamp).toISOString() });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8_000);

    try {
      const res = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        if (res.status === 404 || res.status === 400) {
          return errorEnvelope(`Unsupported currency pair or code: ${f} -> ${t}`);
        }
        throw new Error(`Upstream exchange rate API error ${res.status}: ${res.statusText}`);
      }

      const data = (await res.json()) as any;
      const rate = data?.rates?.[t];
      if (typeof rate !== 'number' || !Number.isFinite(rate)) {
        return errorEnvelope(`Currency rate not available for pair: ${f} -> ${t}`);
      }

      fxCache.set(cacheKey, { rate, timestamp: Date.now() });

      return wrapEnvelope({
        from: f,
        to: t,
        rate,
        checkedAt: data.date ? `${data.date}T00:00:00.000Z` : new Date().toISOString(),
      });
    } catch (apiErr: any) {
      clearTimeout(timeoutId);
      if (apiErr?.name === 'AbortError') {
        return errorEnvelope('Exchange rate request timed out');
      }
      throw apiErr;
    }
  } catch (err: any) {
    return errorEnvelope(err?.message ?? String(err));
  }
}

export async function checkBuildCompletenessHelper(
  items: (string | { name?: string; category?: string; description?: string; [key: string]: any })[],
  goal?: string,
): Promise<ToolEnvelope<{ complete: boolean; missingCategories: string[] }>> {
  try {
    const itemsText = items
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, any>;
          return [obj['name'], obj['category'], obj['description']].filter(Boolean).join(' ');
        }
        return String(item);
      })
      .join(' ');

    const text = [goal ?? '', itemsText].join(' ').toLowerCase();
    const requiredCategories = ['CPU', 'GPU', 'RAM', 'Motherboard', 'PSU', 'Storage', 'Case'];
    const foundCategories = new Set<string>();

    if (text.includes('rtx') || text.includes('gtx') || text.includes('rx ') || text.includes('gpu') || text.includes('graphics') || text.includes('video card')) foundCategories.add('GPU');
    if (text.includes('ryzen') || text.includes('core') || text.includes('cpu') || text.includes('processor')) foundCategories.add('CPU');
    if (text.includes('ram') || text.includes('ddr') || text.includes('memory')) foundCategories.add('RAM');
    if (text.includes('board') || text.includes('b650') || text.includes('z790') || text.includes('motherboard') || text.includes('mainboard')) foundCategories.add('Motherboard');
    if (text.includes('psu') || text.includes('power') || text.includes('watt') || text.includes('supply')) foundCategories.add('PSU');
    if (text.includes('ssd') || text.includes('hdd') || text.includes('storage') || text.includes('nvme') || text.includes('m.2')) foundCategories.add('Storage');
    if (text.includes('case') || text.includes('chassis') || text.includes('tower')) foundCategories.add('Case');

    const missingCategories = requiredCategories.filter((cat) => !foundCategories.has(cat));

    return wrapEnvelope({
      complete: missingCategories.length === 0,
      missingCategories,
    });
  } catch (err: any) {
    return errorEnvelope(err?.message ?? String(err));
  }
}
