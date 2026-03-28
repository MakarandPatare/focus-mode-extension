const statusElement = document.querySelector('#status');
const lockedTabsContainer = document.querySelector('#locked-tabs-container');
const actionsContainer = document.querySelector('#actions');

async function sendMessage(type, extra = {}) {
  const response = await chrome.runtime.sendMessage({ type, ...extra });

  if (!response?.ok) {
    throw new Error(response?.error || 'Request failed.');
  }

  return response.state;
}

async function enableFocus(maxTabs) {
  try {
    render(await sendMessage('ENABLE_FOCUS', { maxTabs }));
  } catch (error) {
    statusElement.textContent = error instanceof Error ? error.message : 'Failed to enable focus mode.';
  }
}

function renderDisabledState(state) {
  const openCount = state.openTabCount || 1;

  statusElement.textContent = `Focus mode is off. You have ${openCount} open tab${openCount !== 1 ? 's' : ''}. Set a tab limit to lock down:`;

  // --- Option 1: Lock only this tab ---
  const singleBtn = document.createElement('button');
  singleBtn.className = 'button button-danger';
  singleBtn.textContent = '🔒 Allow only 1 tab';
  singleBtn.addEventListener('click', async () => {
    if (openCount > 1) {
      const ok = confirm(
        `⚠️ This will close ${openCount - 1} other open tab${openCount - 1 !== 1 ? 's' : ''}.\n\nOnly the current tab will remain. Continue?`,
      );
      if (!ok) return;
    }
    singleBtn.disabled = true;
    await enableFocus(1);
    singleBtn.disabled = false;
  });
  actionsContainer.append(singleBtn);

  // --- Option 2: Keep all current tabs ---
  if (openCount > 1) {
    const allBtn = document.createElement('button');
    allBtn.className = 'button';
    allBtn.textContent = `🔒 Allow up to ${openCount} tabs (current count)`;
    allBtn.addEventListener('click', async () => {
      allBtn.disabled = true;
      await enableFocus(openCount);
      allBtn.disabled = false;
    });
    actionsContainer.append(allBtn);
  }

  // --- Option 3: Custom number (can be more than open tabs) ---
  const divider = document.createElement('p');
  divider.className = 'divider-text';
  divider.textContent = 'Or set a custom limit:';
  actionsContainer.append(divider);

  const customRow = document.createElement('div');
  customRow.className = 'custom-row';

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'tab-input';
  input.min = '1';
  input.value = String(Math.min(openCount, 3));
  input.placeholder = '#';

  const customBtn = document.createElement('button');
  customBtn.className = 'button button-secondary custom-btn';
  customBtn.textContent = 'Lock';

  const updateLabel = () => {
    const n = parseInt(input.value, 10);
    if (Number.isNaN(n) || n < 1) {
      customBtn.textContent = 'Lock';
      return;
    }
    const toClose = Math.max(0, openCount - n);
    if (n >= openCount) {
      customBtn.textContent = `Allow up to ${n} tab${n !== 1 ? 's' : ''}`;
    } else {
      customBtn.textContent = `Allow ${n} tab${n !== 1 ? 's' : ''} (closes ${toClose})`;
    }
  };
  updateLabel();

  input.addEventListener('input', updateLabel);

  customBtn.addEventListener('click', async () => {
    const n = parseInt(input.value, 10);
    if (Number.isNaN(n) || n < 1) return;
    const toClose = Math.max(0, openCount - n);
    if (toClose > 0) {
      const ok = confirm(
        `⚠️ This will close ${toClose} tab${toClose !== 1 ? 's' : ''} that exceed your limit.\n\nOnly ${n} tab${n !== 1 ? 's' : ''} will remain. Continue?`,
      );
      if (!ok) return;
    }
    customBtn.disabled = true;
    await enableFocus(n);
    customBtn.disabled = false;
  });

  customRow.append(input, customBtn);
  actionsContainer.append(customRow);
}

function renderEnabledState(state) {
  const max = state.maxAllowedTabs;
  const current = state.openTabCount;
  const remaining = Math.max(0, max - current);

  const card = document.createElement('div');
  card.className = 'card';

  const label = document.createElement('p');
  label.className = 'label';
  label.textContent = 'Tab limit';

  const info = document.createElement('p');
  info.className = 'title';
  info.textContent = `${current} / ${max} tab${max !== 1 ? 's' : ''} open`;

  const detail = document.createElement('p');
  detail.className = 'url';
  if (remaining > 0) {
    detail.textContent = `You can open ${remaining} more tab${remaining !== 1 ? 's' : ''} before hitting the limit.`;
  } else {
    detail.textContent = 'Limit reached — new tabs will be blocked.';
  }

  card.append(label, info, detail);
  lockedTabsContainer.append(card);

  statusElement.textContent = `Focus mode is on — max ${max} tab${max !== 1 ? 's' : ''}. Switch freely between open tabs.`;

  const disableBtn = document.createElement('button');
  disableBtn.className = 'button button-secondary';
  disableBtn.textContent = 'Turn off focus mode';
  disableBtn.addEventListener('click', async () => {
    disableBtn.disabled = true;
    try {
      render(await sendMessage('DISABLE_FOCUS'));
    } catch (error) {
      statusElement.textContent = error instanceof Error ? error.message : 'Failed to disable.';
    } finally {
      disableBtn.disabled = false;
    }
  });
  actionsContainer.append(disableBtn);
}

function render(state) {
  lockedTabsContainer.innerHTML = '';
  actionsContainer.innerHTML = '';

  if (!state) {
    statusElement.textContent = 'Unable to load the current focus state.';
    const retryBtn = document.createElement('button');
    retryBtn.className = 'button';
    retryBtn.textContent = 'Retry';
    retryBtn.addEventListener('click', refresh);
    actionsContainer.append(retryBtn);
    return;
  }

  if (state.enabled) {
    renderEnabledState(state);
  } else {
    renderDisabledState(state);
  }
}

async function refresh() {
  try {
    render(await sendMessage('GET_STATE'));
  } catch (error) {
    statusElement.textContent = error instanceof Error ? error.message : 'Unexpected popup error.';
  }
}

void refresh();
