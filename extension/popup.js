const DEFAULT_URL = 'http://localhost:3000';

const apiInput = document.getElementById('apiUrl');
const geminiKeyInput = document.getElementById('geminiKey');
const directApiToggle = document.getElementById('directApi');
const saveBtn = document.getElementById('saveBtn');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const launchBtn = document.getElementById('launchBtn');
const saveStatus = document.getElementById('saveStatus');
const serverStatusEl = document.getElementById('serverStatus');
const dotEl = document.getElementById('dot');

// ── Load saved settings ───────────────────────────────────────────────────────
chrome.storage.local.get(['apiBaseUrl', 'geminiApiKey', 'useDirectApi'], (data) => {
  apiInput.value = data.apiBaseUrl || DEFAULT_URL;
  geminiKeyInput.value = data.geminiApiKey ? '••••••••' : '';
  directApiToggle.checked = !!data.useDirectApi;
  checkServerStatus();
});

// ── Save server URL ───────────────────────────────────────────────────────────
saveBtn.addEventListener('click', () => {
  const val = (apiInput.value || DEFAULT_URL).trim().replace(/\/+$/, '');
  chrome.storage.local.set({ apiBaseUrl: val }, () => {
    showStatus('✓ Server URL save ho gaya!', 'status');
    checkServerStatus();
  });
});

// ── Save Gemini API key ───────────────────────────────────────────────────────
saveKeyBtn.addEventListener('click', () => {
  const val = geminiKeyInput.value.trim();
  if (!val || val === '••••••••') {
    showStatus('Pehle key daalo!', 'status err');
    return;
  }
  chrome.storage.local.set({ geminiApiKey: val }, () => {
    showStatus('✓ Gemini API key save ho gayi!', 'status');
    geminiKeyInput.value = '••••••••';
  });
});

// ── Direct API toggle ─────────────────────────────────────────────────────────
directApiToggle.addEventListener('change', () => {
  chrome.storage.local.set({ useDirectApi: directApiToggle.checked }, () => {
    showStatus(
      directApiToggle.checked
        ? '✓ Direct Gemini mode on — server use nahi hoga'
        : '✓ Server-first mode on',
      'status info'
    );
  });
});

// ── Check server health ───────────────────────────────────────────────────────
function checkServerStatus() {
  dotEl.className = 'dot dot-yellow';
  serverStatusEl.textContent = 'Checking...';

  chrome.runtime.sendMessage({ type: 'CHECK_SERVER' }, (resp) => {
    if (resp?.ok) {
      dotEl.className = 'dot dot-green';
      serverStatusEl.textContent = '✓ Server online hai';
    } else {
      chrome.storage.local.get(['geminiApiKey'], (data) => {
        if (data.geminiApiKey) {
          dotEl.className = 'dot dot-yellow';
          serverStatusEl.textContent = '⚡ Server offline — Gemini API se kaam karega';
        } else {
          dotEl.className = 'dot dot-red';
          serverStatusEl.textContent = '✗ Server nahi mila. URL ya API key check karein.';
        }
      });
    }
  });
}

// ── Launch on current tab ─────────────────────────────────────────────────────
launchBtn.addEventListener('click', async () => {
  showStatus('Page scan ho raha hai...', 'status info');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    showStatus('Active tab nahi mila.', 'status err');
    return;
  }

  if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('edge://')) {
    showStatus('Browser pages par nahi chal sakta. Koi website kholein.', 'status err');
    return;
  }

  chrome.runtime.sendMessage({ type: 'LAUNCH_ON_TAB', tabId: tab.id }, (resp) => {
    if (resp?.ok) {
      window.close();
    } else {
      showStatus(resp?.error || 'Is page par start nahi ho saka.', 'status err');
    }
  });
});

// ── Helper ────────────────────────────────────────────────────────────────────
function showStatus(text, className) {
  saveStatus.className = className;
  saveStatus.textContent = text;
  if (!className.includes('err')) {
    setTimeout(() => (saveStatus.textContent = ''), 3000);
  }
}
