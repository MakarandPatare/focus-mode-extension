export function makeDisabledState(reason = 'manual') {
  return {
    enabled: false,
    maxAllowedTabs: 0,
    enabledAt: null,
    reason,
  };
}

export function normalizeState(input) {
  if (!input || typeof input !== 'object') {
    return makeDisabledState('missing-state');
  }

  const enabled = Boolean(input.enabled);

  if (!enabled) {
    return makeDisabledState(input.reason ?? 'invalid-state');
  }

  // Migrate legacy single-tab state
  if (Number.isInteger(input.lockedTabId) && !input.maxAllowedTabs) {
    return {
      enabled: true,
      maxAllowedTabs: 1,
      enabledAt: typeof input.enabledAt === 'string' ? input.enabledAt : null,
      reason: typeof input.reason === 'string' ? input.reason : 'enabled',
    };
  }

  // Migrate previous lockedTabs-array state
  if (Array.isArray(input.lockedTabs) && !input.maxAllowedTabs) {
    return {
      enabled: true,
      maxAllowedTabs: input.lockedTabs.length || 1,
      enabledAt: typeof input.enabledAt === 'string' ? input.enabledAt : null,
      reason: typeof input.reason === 'string' ? input.reason : 'enabled',
    };
  }

  const maxAllowedTabs = Number.isInteger(input.maxAllowedTabs) && input.maxAllowedTabs > 0
    ? input.maxAllowedTabs
    : null;

  if (maxAllowedTabs === null) {
    return makeDisabledState(input.reason ?? 'invalid-state');
  }

  return {
    enabled: true,
    maxAllowedTabs,
    enabledAt: typeof input.enabledAt === 'string' ? input.enabledAt : null,
    reason: typeof input.reason === 'string' ? input.reason : 'enabled',
  };
}

export function isFocusEnabled(state) {
  return Boolean(state?.enabled && Number.isInteger(state.maxAllowedTabs) && state.maxAllowedTabs > 0);
}

/**
 * Returns true if the newly created tab should be closed because
 * accepting it would push the total count over the limit.
 *
 * @param {object} state        - current focus state
 * @param {number} currentCount - total open tabs *including* the new one
 */
export function shouldCloseNewTab(state, currentCount) {
  if (!isFocusEnabled(state)) {
    return false;
  }

  return currentCount > state.maxAllowedTabs;
}
