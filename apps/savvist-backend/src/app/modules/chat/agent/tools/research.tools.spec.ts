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
});
