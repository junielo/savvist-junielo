/* eslint-disable @typescript-eslint/no-explicit-any */
import { getWrappedServiceTools } from '../tools/wrapped';
import {
  ALL_GROUPED_TOOL_NAMES,
  CORE_TOOL_NAMES,
  filterToolsForGroups,
  resolveToolNamesForGroups,
  TOOL_GROUPS,
} from './tool-groups';

describe('tool-groups', () => {
  const allRegisteredTools = getWrappedServiceTools({
    dashboardService: {} as any,
    expensesService: {} as any,
    wishlistService: {} as any,
    recordLogsService: {} as any,
    usersService: {} as any,
    accountEntriesService: {} as any,
    entryRecordsService: {} as any,
    dailyMetricsService: {} as any,
    remindersService: {} as any,
    agentMemoriesService: {} as any,
    productSearchService: {} as any,
  });

  it('covers 100% of registered getWrappedServiceTools tool names with no duplicates or missing tools', () => {
    const registeredNames = allRegisteredTools.map((t) => t.name).sort();
    const groupedNames = [...ALL_GROUPED_TOOL_NAMES].sort();

    // No duplicates inside tool groups
    expect(new Set(ALL_GROUPED_TOOL_NAMES).size).toBe(ALL_GROUPED_TOOL_NAMES.length);

    // Exact 1-to-1 match with registered tools
    expect(groupedNames).toEqual(registeredNames);
    expect(registeredNames.length).toBe(35);
  });

  it('always includes core tools alongside selected domain groups', () => {
    const allowed = resolveToolNamesForGroups(['expenses']);
    for (const core of CORE_TOOL_NAMES) {
      expect(allowed.has(core)).toBe(true);
    }
    for (const exp of TOOL_GROUPS.expenses) {
      expect(allowed.has(exp)).toBe(true);
    }
    expect(allowed.has('list_wishlist')).toBe(false);
    expect(allowed.has('research_product')).toBe(false);
  });

  it('filters tool objects to selected groups + core tools', () => {
    const filtered = filterToolsForGroups(allRegisteredTools, ['wishlist', 'product_research']);
    const names = new Set(filtered.map((t) => t.name));

    expect(names.has('resolve_date_phrase')).toBe(true);
    expect(names.has('get_profile')).toBe(true);
    expect(names.has('list_memories')).toBe(true);
    expect(names.has('list_wishlist')).toBe(true);
    expect(names.has('research_product')).toBe(true);
    expect(names.has('fx_rate')).toBe(true);
    expect(names.has('list_expenses')).toBe(false);
    expect(names.has('list_reminders')).toBe(false);
  });

  it('fails open to all tools when selectedGroups is null, undefined, or empty', () => {
    expect(filterToolsForGroups(allRegisteredTools, null)).toHaveLength(allRegisteredTools.length);
    expect(filterToolsForGroups(allRegisteredTools, undefined)).toHaveLength(allRegisteredTools.length);
    expect(filterToolsForGroups(allRegisteredTools, [])).toHaveLength(allRegisteredTools.length);
  });

  it('fails open when filtering custom/unmapped tools would produce 0 tools', () => {
    const customTools = [{ name: 'custom_test_tool' }];
    expect(filterToolsForGroups(customTools, ['expenses'])).toEqual(customTools);
  });
});
