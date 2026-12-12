export interface ExplainWorkspaceState {
  activeSampleId: string | null;
  rawPlan: string;
  sqlText: string;
  pgVersion: string;
  tableContextRaw: string;
}

/**
 * Replaces a loaded sample with custom pasted/typed plan text and immediately
 * clears sample SQL, Postgres version, and \d+ schema context so sample tables
 * never leak into a user's copied agent prompt.
 */
export function applyCustomPlanChange(
  prev: ExplainWorkspaceState,
  nextRawPlan: string,
): ExplainWorkspaceState {
  if (prev.activeSampleId !== null) {
    return {
      activeSampleId: null,
      rawPlan: nextRawPlan,
      sqlText: '',
      pgVersion: '',
      tableContextRaw: '',
    };
  }
  return {
    ...prev,
    rawPlan: nextRawPlan,
  };
}
