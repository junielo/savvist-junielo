import { ResearchTools } from './research.tools';

describe('ResearchTools', () => {
  let tools: ResearchTools;

  beforeEach(() => {
    tools = new ResearchTools();
  });

  it('rejects web_search query with private financial data (privacy filter)', async () => {
    const result = await tools.webSearch('my salary is 50000 and balance is 120000');
    expect(result.ok).toBe(false);
    expect(result.error?.toLowerCase()).toContain('privacy');
  });

  it('checks build completeness for PC components', async () => {
    const result = await tools.checkBuildCompleteness(['RTX 4060', 'Ryzen 5 5600', '16GB RAM']);
    expect(result.ok).toBe(true);
    expect(result.data.missingCategories).toContain('PSU');
    expect(result.data.missingCategories).toContain('Storage');
  });

  it('checks build completeness with structured objects and goal context', async () => {
    const result = await tools.checkBuildCompleteness(
      [
        { name: 'RTX 4060', category: 'GPU' },
        { name: 'Ryzen 5 5600', category: 'CPU' },
        { name: '16GB RAM', category: 'RAM' },
        { name: 'B650 Motherboard', category: 'Motherboard' },
        { name: '650W PSU', category: 'PSU' },
        { name: '1TB NVMe SSD', category: 'Storage' },
        { name: 'ATX Mid Tower Case', category: 'Case' },
      ],
      'Local AI Workspace PC'
    );
    expect(result.ok).toBe(true);
    expect(result.data.complete).toBe(true);
    expect(result.data.missingCategories).toEqual([]);
  });

  it('fetches valid URL content and rejects private IPs', async () => {
    const validResult = await tools.webFetch('https://example.com/specs');
    expect(validResult.ok).toBe(true);
    expect(validResult.data.content).toBeDefined();

    const invalidResult = await tools.webFetch('http://localhost:8080');
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.error?.toLowerCase()).toContain('policy violation');
  });
});
