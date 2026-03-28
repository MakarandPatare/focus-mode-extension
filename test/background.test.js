import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, resolve, reject };
}

async function flushAsyncWork(turns = 4) {
  for (let index = 0; index < turns; index += 1) {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function importBackgroundWithChrome(chrome) {
  globalThis.chrome = chrome;

  const moduleUrl = `${pathToFileURL(path.resolve('background.js')).href}?test=${Date.now()}-${Math.random()}`;
  await import(moduleUrl);
}

function createChromeStub({ storedState, storageGetPromise = Promise.resolve(), tabsById: initialTabsById } = {}) {
  const listeners = {};
  const removedTabIds = [];
  const focusedTabs = [];
  const focusedWindows = [];
  const badgeTexts = [];
  const titles = [];
  const storageWrites = [];
  const tabsById = new Map(
    Object.entries(initialTabsById ?? {}).map(([tabId, tab]) => [Number(tabId), { ...tab }]),
  );

  return {
    listeners,
    removedTabIds,
    focusedTabs,
    focusedWindows,
    badgeTexts,
    titles,
    storageWrites,
    tabsById,
    chrome: {
      storage: {
        local: {
          async get() {
            await storageGetPromise;
            return { focusState: storedState };
          },
          async set(payload) {
            storageWrites.push(payload);
          },
        },
      },
      action: {
        async setBadgeBackgroundColor() {},
        async setBadgeText(payload) {
          badgeTexts.push(payload.text);
        },
        async setTitle(payload) {
          titles.push(payload.title);
        },
      },
      tabs: {
        async get(tabId) {
          const tab = tabsById.get(tabId);

          if (!tab) {
            throw new Error(`Unknown tab: ${tabId}`);
          }

          return { ...tab };
        },
        async update(tabId, payload) {
          focusedTabs.push({ tabId, payload });
        },
        async remove(tabId) {
          removedTabIds.push(tabId);
          tabsById.delete(tabId);
        },
        async query(queryInfo) {
          if (queryInfo?.windowId !== undefined) {
            return [...tabsById.values()].filter((tab) => tab.windowId === queryInfo.windowId);
          }

          // For { active: true, lastFocusedWindow: true } — return the first tab
          if (queryInfo?.active && queryInfo?.lastFocusedWindow) {
            const first = [...tabsById.values()][0];
            return first ? [first] : [];
          }

          // For {} (all tabs)
          return [...tabsById.values()];
        },
        onActivated: {
          addListener(callback) {
            listeners.onActivated = callback;
          },
        },
        onAttached: {
          addListener(callback) {
            listeners.onAttached = callback;
          },
        },
        onCreated: {
          addListener(callback) {
            listeners.onCreated = callback;
          },
        },
        onRemoved: {
          addListener(callback) {
            listeners.onRemoved = callback;
          },
        },
        onReplaced: {
          addListener(callback) {
            listeners.onReplaced = callback;
          },
        },
        onUpdated: {
          addListener(callback) {
            listeners.onUpdated = callback;
          },
        },
      },
      windows: {
        WINDOW_ID_NONE: -1,
        async update(windowId, payload) {
          focusedWindows.push({ windowId, payload });
        },
        onCreated: {
          addListener(callback) {
            listeners.onWindowCreated = callback;
          },
        },
        onFocusChanged: {
          addListener(callback) {
            listeners.onWindowFocusChanged = callback;
          },
        },
      },
      runtime: {
        onInstalled: {
          addListener(callback) {
            listeners.onInstalled = callback;
          },
        },
        onStartup: {
          addListener(callback) {
            listeners.onStartup = callback;
          },
        },
        onMessage: {
          addListener(callback) {
            listeners.onMessage = callback;
          },
        },
      },
      commands: {
        onCommand: {
          addListener(callback) {
            listeners.onCommand = callback;
          },
        },
      },
    },
  };
}

test('new tab is closed when it exceeds the allowed limit', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 2,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      11: { id: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  // Open a 3rd tab — should be closed since limit is 2
  stub.tabsById.set(30, { id: 30, windowId: 5, title: 'New Tab', url: 'chrome://newtab/' });
  stub.listeners.onCreated({ id: 30, windowId: 5 });
  await flushAsyncWork();

  assert.ok(stub.removedTabIds.includes(30), 'new tab should have been removed');
});

test('new tab is allowed when under the limit', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 3,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  // Open a 2nd tab — should be allowed since limit is 3
  stub.tabsById.set(20, { id: 20, windowId: 5, title: 'Tab B', url: 'https://example.com/b' });
  stub.listeners.onCreated({ id: 20, windowId: 5 });
  await flushAsyncWork();

  assert.ok(!stub.removedTabIds.includes(20), 'new tab should NOT have been removed');
});

test('new tab is closed when restoring state takes time', async () => {
  const deferredStorage = createDeferred();
  const storedState = {
    enabled: true,
    maxAllowedTabs: 1,
  };

  const stub = createChromeStub({
    storedState,
    storageGetPromise: deferredStorage.promise,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);

  // Tab created before state loads
  stub.tabsById.set(22, { id: 22, windowId: 5, title: 'Sneaky tab', url: 'https://example.com/sneaky' });
  stub.listeners.onCreated({ id: 22, windowId: 5 });
  await flushAsyncWork();
  assert.deepEqual(stub.removedTabIds, []);

  deferredStorage.resolve();
  await flushAsyncWork();

  assert.deepEqual(stub.removedTabIds, [22]);
});

test('switching between any open tabs is always allowed', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 3,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      11: { id: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
      12: { id: 12, windowId: 5, title: 'Tab C', url: 'https://example.com/c' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  // No onActivated listener should bounce — switching is free
  // (there is no onActivated listener in the count model)
  assert.equal(stub.focusedTabs.length, 0, 'should NOT have any forced tab focuses');
});

test('opening a new window that pushes count over limit closes the new window tabs', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 1,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      50: { id: 50, windowId: 20, title: 'New Tab', url: 'chrome://newtab/' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  stub.listeners.onWindowCreated({ id: 20, incognito: false });
  await flushAsyncWork();

  assert.ok(stub.removedTabIds.includes(50), 'tabs in new window should have been removed');
});

test('opening a new window is fine when under the limit', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 5,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      50: { id: 50, windowId: 20, title: 'New window tab', url: 'chrome://newtab/' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  stub.listeners.onWindowCreated({ id: 20, incognito: false });
  await flushAsyncWork();

  assert.ok(!stub.removedTabIds.includes(50), 'new window tab should NOT have been removed');
});

test('focus mode stays on when tabs are closed by the user', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 3,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      11: { id: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
      12: { id: 12, windowId: 5, title: 'Tab C', url: 'https://example.com/c' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  // User closes a tab — focus mode should stay on
  stub.tabsById.delete(12);
  stub.listeners.onRemoved(12, { isWindowClosing: false, windowId: 5 });
  await flushAsyncWork();

  // State should still be enabled
  const finalState = stub.storageWrites.at(-1)?.focusState;
  assert.equal(finalState.enabled, true);
  assert.equal(finalState.maxAllowedTabs, 3);
});

test('badge shows the maxAllowedTabs number', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 5,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  assert.ok(stub.badgeTexts.includes('5'), 'badge should show the max allowed tabs');
});

test('limit higher than open tabs allows opening new tabs up to the limit', async () => {
  const storedState = {
    enabled: true,
    maxAllowedTabs: 5,
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      11: { id: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  // Open tabs 3, 4, 5 — all under the limit of 5
  stub.tabsById.set(13, { id: 13, windowId: 5, title: 'Tab C', url: 'https://example.com/c' });
  stub.listeners.onCreated({ id: 13, windowId: 5 });
  await flushAsyncWork();
  assert.ok(!stub.removedTabIds.includes(13), 'tab 3 should be allowed');

  stub.tabsById.set(14, { id: 14, windowId: 5, title: 'Tab D', url: 'https://example.com/d' });
  stub.listeners.onCreated({ id: 14, windowId: 5 });
  await flushAsyncWork();
  assert.ok(!stub.removedTabIds.includes(14), 'tab 4 should be allowed');

  stub.tabsById.set(15, { id: 15, windowId: 5, title: 'Tab E', url: 'https://example.com/e' });
  stub.listeners.onCreated({ id: 15, windowId: 5 });
  await flushAsyncWork();
  assert.ok(!stub.removedTabIds.includes(15), 'tab 5 should be allowed');

  // Now tab 6 should be blocked
  stub.tabsById.set(16, { id: 16, windowId: 5, title: 'Tab F', url: 'https://example.com/f' });
  stub.listeners.onCreated({ id: 16, windowId: 5 });
  await flushAsyncWork();
  assert.ok(stub.removedTabIds.includes(16), 'tab 6 should be blocked');
});

test('legacy state with lockedTabId is migrated to count model', async () => {
  const storedState = {
    enabled: true,
    lockedTabId: 10,
    lockedWindowId: 5,
    lockedTitle: 'Legacy tab',
    lockedUrl: 'https://example.com/legacy',
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Legacy tab', url: 'https://example.com/legacy' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  const migratedState = stub.storageWrites.at(-1)?.focusState;
  assert.equal(migratedState.enabled, true);
  assert.equal(migratedState.maxAllowedTabs, 1);
  // No more lockedTabs array
  assert.equal(migratedState.lockedTabs, undefined);
});

test('previous lockedTabs-array state is migrated to count model', async () => {
  const storedState = {
    enabled: true,
    lockedTabs: [
      { tabId: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      { tabId: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
    ],
  };

  const stub = createChromeStub({
    storedState,
    tabsById: {
      10: { id: 10, windowId: 5, title: 'Tab A', url: 'https://example.com/a' },
      11: { id: 11, windowId: 5, title: 'Tab B', url: 'https://example.com/b' },
    },
  });

  await importBackgroundWithChrome(stub.chrome);
  await flushAsyncWork();

  const migratedState = stub.storageWrites.at(-1)?.focusState;
  assert.equal(migratedState.enabled, true);
  assert.equal(migratedState.maxAllowedTabs, 2);
});
