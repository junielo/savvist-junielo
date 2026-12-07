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
      // Standard mock or live exchange rate
      const rate = from.toUpperCase() === 'USD' && to.toUpperCase() === 'PHP' ? 56.5 : 1.0;
      return wrapEnvelope({ from: from.toUpperCase(), to: to.toUpperCase(), rate });
    } catch (err: any) {
      return errorEnvelope(err?.message ?? String(err));
    }
  }

  async checkBuildCompleteness(items: string[]): Promise<ToolEnvelope<{ complete: boolean; missingCategories: string[] }>> {
    try {
      const text = items.join(' ').toLowerCase();
      const requiredCategories = ['CPU', 'GPU', 'RAM', 'Motherboard', 'PSU', 'Storage', 'Case'];
      const foundCategories = new Set<string>();

      if (text.includes('rtx') || text.includes('gtx') || text.includes('rx ') || text.includes('gpu')) foundCategories.add('GPU');
      if (text.includes('ryzen') || text.includes('core') || text.includes('cpu')) foundCategories.add('CPU');
      if (text.includes('ram') || text.includes('ddr')) foundCategories.add('RAM');
      if (text.includes('board') || text.includes('b650') || text.includes('z790')) foundCategories.add('Motherboard');
      if (text.includes('psu') || text.includes('power') || text.includes('watt')) foundCategories.add('PSU');
      if (text.includes('ssd') || text.includes('hdd') || text.includes('storage') || text.includes('nvme')) foundCategories.add('Storage');
      if (text.includes('case') || text.includes('chassis')) foundCategories.add('Case');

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
