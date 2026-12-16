/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger } from '@nestjs/common';
import { ToolEnvelope, wrapEnvelope, errorEnvelope } from './tool-envelope';

const FORBIDDEN_PRIVACY_TERMS = ['salary', 'balance', 'account', 'php ', '₱', 'fund', 'savings'];

@Injectable()
export class ResearchTools {
  private readonly logger = new Logger(ResearchTools.name);

  private checkPrivacy(query: string): boolean {
    const lower = query.toLowerCase();
    for (const term of FORBIDDEN_PRIVACY_TERMS) {
      if (lower.includes(term)) {
        return false;
      }
    }
    return true;
  }

  async webSearch(query: string): Promise<ToolEnvelope<{ query: string; results: any[] }>> {
    if (!this.checkPrivacy(query)) {
      return errorEnvelope('Privacy violation: query contains private financial terms (salary, balance, account, etc.)');
    }

    try {
      // Mock or grounded search execution
      return wrapEnvelope({
        query,
        results: [
          { title: `Search result for ${query}`, snippet: 'Relevant information found.', url: 'https://example.com/search' },
        ],
      });
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }

  async webFetch(url: string): Promise<ToolEnvelope<{ url: string; content: string }>> {
    try {
      // Basic validation: no private IPs
      if (url.includes('localhost') || url.includes('127.0.0.1') || url.includes('10.') || url.includes('192.168.')) {
        return errorEnvelope('Policy violation: private IP ranges are not accessible');
      }

      return wrapEnvelope({
        url,
        content: 'Fetched page content treated strictly as untrusted data.',
      });
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }

  async fxRate(from: string, to: string): Promise<ToolEnvelope<{ from: string; to: string; rate: number }>> {
    try {
      const f = from.toUpperCase();
      const t = to.toUpperCase();
      if (f === t) {
        return wrapEnvelope({ from: f, to: t, rate: 1.0 });
      }
      if (f === 'USD' && t === 'PHP') {
        return wrapEnvelope({ from: f, to: t, rate: 56.5 });
      }
      if (f === 'PHP' && t === 'USD') {
        return wrapEnvelope({ from: f, to: t, rate: 1 / 56.5 });
      }
      return errorEnvelope(`Unsupported currency pair: ${f} -> ${t}`);
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }

  async checkBuildCompleteness(
    items: (string | { name?: string; category?: string; description?: string; [key: string]: any })[],
    goal?: string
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
}
