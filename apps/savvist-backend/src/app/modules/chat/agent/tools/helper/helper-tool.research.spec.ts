import { checkPrivacy, webSearchHelper, webFetchHelper, fxRateHelper } from './helper-tool.research';

describe('Helper Tool Research & SSRF Protections', () => {
  describe('checkPrivacy & webSearchHelper', () => {
    it('should reject queries containing forbidden privacy terms', async () => {
      const forbiddenQueries = [
        'What is my salary?',
        'Show my account balance',
        'Check my savings fund',
        'php 5000 budget',
        '₱ 1000 items',
      ];

      for (const q of forbiddenQueries) {
        expect(checkPrivacy(q)).toBe(false);
        const res = await webSearchHelper(q);
        expect(res.ok).toBe(false);
        expect(res.error).toContain('Privacy violation');
      }
    });

    it('should allow clean general search queries', async () => {
      const cleanQ = 'RTX 4065 specs review';
      expect(checkPrivacy(cleanQ)).toBe(true);
      const res = await webSearchHelper(cleanQ);
      expect(res.ok).toBe(true);
      expect(res.data?.query).toBe(cleanQ);
      expect(Array.isArray(res.data?.results)).toBe(true);
    });
  });

  describe('webFetchHelper SSRF Protections', () => {
    it('should block non-http/https protocols', async () => {
      const res = await webFetchHelper('file:///etc/passwd');
      expect(res.ok).toBe(false);
      expect(res.error).toContain('unsupported protocol');
    });

    it('should block localhost and loopback IPs', async () => {
      const badUrls = [
        'http://localhost:8080/admin',
        'http://127.0.0.1/secret',
        'http://[::1]/',
      ];
      for (const u of badUrls) {
        const res = await webFetchHelper(u);
        expect(res.ok).toBe(false);
      }
    });

    it('should block cloud metadata endpoints and private IP ranges', async () => {
      const badUrls = [
        'http://169.254.169.254/latest/meta-data/',
        'http://10.0.0.1/',
        'http://192.168.1.1/',
        'http://172.16.0.1/',
      ];
      for (const u of badUrls) {
        const res = await webFetchHelper(u);
        expect(res.ok).toBe(false);
      }
    });
  });

  describe('fxRateHelper', () => {
    it('should return rate 1.0 when source and target currencies are identical', async () => {
      const res = await fxRateHelper('USD', 'USD');
      expect(res.ok).toBe(true);
      expect(res.data?.rate).toBe(1.0);
      expect(res.data?.from).toBe('USD');
      expect(res.data?.to).toBe('USD');
    });

    it('should handle invalid or unknown currency codes gracefully with error', async () => {
      const res = await fxRateHelper('INVALID1', 'INVALID2');
      expect(res.ok).toBe(false);
    });
  });
});
