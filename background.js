import {
  makeDisabledState,
  normalizeState,
  isFocusEnabled,
  shouldCloseNewTab,
} from './src/core/focusPolicy.js';

const STORAGE_KEY = 'focusState';
let state = makeDisabledState('startup');
let stateLoadPromise = null;

// Serialize all state-mutating work so concurrent Chrome events
// cannot read/write `state` at the same time.
let taskQueue = Promise.resolve();

function enqueue(fn) {
  taskQueue = taskQueue.then(fn, fn);
}

async function persistState() {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

async function updateBadge() {
  await chrome.action.setBadgeBackgroundColor({ color: state.enabled ? '#2563eb' : '#6b7280' });
  await chrome.action.setBadgeText({ text: state.enabled ? `${state.maxAllowedTabs}` : '' });
  await chrome.action.setTitle({
    title: state.enabled
      ? `Focus Mode — max ${state.maxAllowedTabs} tab${state.maxAllowedTabs !== 1 ? 's' : ''}`
      : 'Focus Mode is off',
  });
}

async function disableFocus(reason = 'manual') {
  state = makeDisabledState(reason);
  await persistState();
  await updateBadge();
  return state;
}

async function loadState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  state = normalizeState(stored[STORAGE_KEY]);
  await persistState();
  await updateBadge();
  return state;
}

function ensureStateLoaded({ force = false } = {}) {
  if (!stateLoadPromise || force) {
    stateLoadPromise = loadState().catch((error) => {
      stateLoadPromise = null;
      throw error;
    });
  }

  return stateLoadPromise;
}

async function getAllOpenTabs() {
  return chrome.tabs.query({});
}

async function getActiveTabInLastFocusedWindow() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

async function focusMostRecentAllowedTab() {
  // Just activate the last focused window's active tab — it's always allowed under
  // the count model since excess tabs are closed instantly.
  const activeTab = await getActiveTabInLastFocusedWindow();
  if (activeTab) {
    try {
      await chrome.tabs.update(activeTab.id, { active: true });
      await chrome.windows.update(activeTab.windowId, { focused: true });
    } catch {
      // Best-effort.
    }
  }
}

async function enableFocus(maxAllowedTabs) {
  const max = Math.max(1, maxAllowedTabs);

  const allTabs = await getAllOpenTabs();
  const activeTab = await getActiveTabInLastFocusedWindow();
  const activeId = activeTab?.id;

  // Put active tab first, then the rest in their existing order
  const ordered = [];
  if (activeTab) {
    ordered.push(activeTab);
  }
  for (const tab of allTabs) {
    if (tab.id !== activeId) {
      ordered.push(tab);
    }
  }

  // Close excess tabs if current count > max
  const close = ordered.slice(max);
  for (const tab of close) {
    try {
      await chrome.tabs.remove(tab.id);
    } catch {
      // Tab may already be gone.
    }
  }

  state = {
    enabled: true,
    maxAllowedTabs: max,
    enabledAt: new Date().toISOString(),
    reason: 'enabled',
  };

  await persistState();
  await updateBadge();
  return state;
}

async function toggleFocus() {
  if (state.enabled) {
    return disableFocus('manual-toggle');
  }

  const allTabs = await getAllOpenTabs();
  return enableFocus(allTabs.length);
}

async function getPopupState() {
  const activeTab = await getActiveTabInLastFocusedWindow();
  const allTabs = await getAllOpenTabs();

  return {
    ...state,
    activeTabId: activeTab?.id ?? null,
    activeTabTitle: activeTab?.title ?? '',
    activeTabUrl: activeTab?.url ?? '',
    openTabCount: allTabs.length,
  };
}

// --- Chrome event listeners ---

chrome.runtime.onInstalled.addListener(() => {
  void ensureStateLoaded({ force: true });
});

chrome.runtime.onStartup.addListener(() => {
  void ensureStateLoaded({ force: true });
});

// Tab activation — never blocked. User can freely switch between open tabs.

chrome.tabs.onCreated.addListener((tab) => {
  enqueue(async () => {
    await ensureStateLoaded();

    if (!isFocusEnabled(state)) {
      return;
    }

    const allTabs = await getAllOpenTabs();
    if (!shouldCloseNewTab(state, allTabs.length)) {
      return;
    }

    if (tab.id) {
      try {
        await chrome.tabs.remove(tab.id);
      } catch {
        // Ignore cleanup failures.
      }
    }

    await focusMostRecentAllowedTab();
  });
});

chrome.tabs.onRemoved.addListener((_tabId, _removeInfo) => {
  enqueue(async () => {
    await ensureStateLoaded();
    // No state changes needed — count is enforced dynamically.
    // Focus mode stays on regardless of which tabs are closed.
  });
});

chrome.windows.onCreated.addListener((newWindow) => {
  enqueue(async () => {
    await ensureStateLoaded();

    if (!isFocusEnabled(state)) {
      return;
    }

    // A new window means new tab(s). Check if total count now exceeds limit.
    const allTabs = await getAllOpenTabs();
    if (allTabs.length <= state.maxAllowedTabs) {
      return;
    }

    // Close tabs in the new window that push us over the limit.
    try {
      const newWindowTabs = await chrome.tabs.query({ windowId: newWindow.id });
      for (const tab of newWindowTabs) {
        try {
          await chrome.tabs.remove(tab.id);
        } catch {
          // Tab may already be gone.
        }
      }
    } catch {
      // Window or tabs may already be gone.
    }

    await focusMostRecentAllowedTab();
  });
});

chrome.windows.onFocusChanged.addListener((_windowId) => {
  // No restrictions — user can freely switch between windows containing allowed tabs.
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-focus') {
    enqueue(async () => {
      await ensureStateLoaded();
      await toggleFocus();
    });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  enqueue(async () => {
    try {
      await ensureStateLoaded();

      switch (message?.type) {
        case 'GET_STATE':
          sendResponse({ ok: true, state: await getPopupState() });
          break;
        case 'ENABLE_FOCUS': {
          const maxTabs = Number.isInteger(message.maxTabs) && message.maxTabs > 0
            ? message.maxTabs
            : 1;
          await enableFocus(maxTabs);
          sendResponse({ ok: true, state: await getPopupState() });
          break;
        }
        case 'DISABLE_FOCUS':
          await disableFocus('manual');
          sendResponse({ ok: true, state: await getPopupState() });
          break;
        case 'TOGGLE_FOCUS':
          await toggleFocus();
          sendResponse({ ok: true, state: await getPopupState() });
          break;
        default:
          sendResponse({ ok: false, error: 'Unknown message type.' });
      }
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unexpected error.' });
    }
  });

  return true;
});

void ensureStateLoaded({ force: true });
