import test from 'node:test';
import assert from 'node:assert/strict';

import {
  makeDisabledState,
  normalizeState,
  isFocusEnabled,
  shouldCloseNewTab,
} from '../src/core/focusPolicy.js';

test('normalizeState falls back to a disabled state for invalid input', () => {
  assert.deepEqual(normalizeState(null), makeDisabledState('missing-state'));
  assert.deepEqual(normalizeState(undefined), makeDisabledState('missing-state'));
  assert.deepEqual(normalizeState('hello'), makeDisabledState('missing-state'));
  assert.equal(normalizeState({ enabled: false }).enabled, false);
  assert.equal(normalizeState({ enabled: true }).enabled, false); // no maxAllowedTabs
});

test('normalizeState produces valid enabled state', () => {
  const state = normalizeState({ enabled: true, maxAllowedTabs: 3 });
  assert.equal(state.enabled, true);
  assert.equal(state.maxAllowedTabs, 3);
});

test('normalizeState migrates legacy single-tab state', () => {
  const legacy = { enabled: true, lockedTabId: 10, lockedWindowId: 5, lockedTitle: 'LeetCode' };
  const migrated = normalizeState(legacy);
  assert.equal(migrated.enabled, true);
  assert.equal(migrated.maxAllowedTabs, 1);
});

test('normalizeState migrates previous lockedTabs-array state', () => {
  const prev = {
    enabled: true,
    lockedTabs: [
      { tabId: 10, windowId: 5 },
      { tabId: 11, windowId: 5 },
      { tabId: 12, windowId: 5 },
    ],
  };
  const migrated = normalizeState(prev);
  assert.equal(migrated.enabled, true);
  assert.equal(migrated.maxAllowedTabs, 3);
});

test('normalizeState rejects maxAllowedTabs <= 0', () => {
  assert.equal(normalizeState({ enabled: true, maxAllowedTabs: 0 }).enabled, false);
  assert.equal(normalizeState({ enabled: true, maxAllowedTabs: -1 }).enabled, false);
});

test('isFocusEnabled checks enabled and valid maxAllowedTabs', () => {
  assert.equal(isFocusEnabled({ enabled: true, maxAllowedTabs: 3 }), true);
  assert.equal(isFocusEnabled({ enabled: false, maxAllowedTabs: 3 }), false);
  assert.equal(isFocusEnabled({ enabled: true, maxAllowedTabs: 0 }), false);
  assert.equal(isFocusEnabled(null), false);
});

test('shouldCloseNewTab returns true when total count exceeds limit', () => {
  const state = { enabled: true, maxAllowedTabs: 3 };

  // 3 tabs open (at limit) — no close needed
  assert.equal(shouldCloseNewTab(state, 3), false);

  // 4 tabs open (over limit) — close the new one
  assert.equal(shouldCloseNewTab(state, 4), true);

  // 2 tabs open (under limit) — fine
  assert.equal(shouldCloseNewTab(state, 2), false);
});

test('shouldCloseNewTab returns false when focus is disabled', () => {
  const state = { enabled: false, maxAllowedTabs: 1 };
  assert.equal(shouldCloseNewTab(state, 5), false);
});

test('shouldCloseNewTab with limit of 1', () => {
  const state = { enabled: true, maxAllowedTabs: 1 };
  assert.equal(shouldCloseNewTab(state, 1), false);
  assert.equal(shouldCloseNewTab(state, 2), true);
});

test('shouldCloseNewTab with high limit allows many tabs', () => {
  const state = { enabled: true, maxAllowedTabs: 50 };
  assert.equal(shouldCloseNewTab(state, 49), false);
  assert.equal(shouldCloseNewTab(state, 50), false);
  assert.equal(shouldCloseNewTab(state, 51), true);
});
