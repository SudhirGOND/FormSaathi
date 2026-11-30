(() => {
  if (window.__formSaathiInjected) return;
  window.__formSaathiInjected = true;

  const DEBOUNCE_MS = 1800;

  // ── State ──────────────────────────────────────────────────────────────────
  const state = {
    open: false,
    minimized: false,
    mode: 'auto', // 'auto' (Wispr Flow) | 'manual' (Mic / Enter)
    fields: [],
    activeIndex: 0,
    pageSummary: '',
    isListening: false,
    isProcessing: false,
    isTranslating: false,
    liveText: '',
    statusMsg: '',
    errorMsg: '',
    recognition: null,
    debounceTimer: null,
  };

  let hostEl = null;
  let shadow = null;

  // ── Helper: Human-like Hindi TTS (Gemini TTS via background.js + browser fallback) ─
  let _cachedHindiVoice = undefined;
  let _activeAudio = null;
  let _speakToken = 0;
  const _ttsCache = new Map();

  function getBestHindiVoice() {
    if (_cachedHindiVoice !== undefined) return _cachedHindiVoice;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    _cachedHindiVoice =
      voices.find((v) => v.name.includes('Swara')) ||
      voices.find((v) => v.name.includes('Google हिन्दी')) ||
      voices.find((v) => v.name.includes('Hemant')) ||
      voices.find((v) => v.name.toLowerCase().includes('hindi')) ||
      voices.find((v) => v.lang === 'hi-IN') ||
      voices.find((v) => v.lang.startsWith('hi')) ||
      null;
    return _cachedHindiVoice;
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => { _cachedHindiVoice = undefined; };
  }

  function stopSpeaking() {
    _speakToken += 1;
    if (_activeAudio) {
      try {
        _activeAudio.pause();
        _activeAudio.currentTime = 0;
      } catch {}
      _activeAudio = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakBrowserFallback(text, token, onEnd) {
    if (token !== _speakToken) return;
    if (!text || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }
    window.speechSynthesis.cancel();

    function doSpeak() {
      if (token !== _speakToken) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'hi-IN';
      u.rate = 0.9;
      u.pitch = 1.03;
      u.volume = 1.0;
      const voice = getBestHindiVoice();
      if (voice) u.voice = voice;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (token === _speakToken && onEnd) onEnd();
      };
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      setTimeout(() => {
        if (!done && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
          finish();
        }
      }, 1000);
    }

    if (!window.speechSynthesis.getVoices().length) {
      setTimeout(doSpeak, 250);
    } else {
      doSpeak();
    }
  }

  function base64ToAudioUrl(base64, mimeType) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }));
  }

  function prefetchSpeech(text) {
    const clean = (text || '').trim();
    if (!clean || _ttsCache.has(clean)) return;
    chrome.runtime.sendMessage({ type: 'TTS_SPEAK', text: clean }, (resp) => {
      if (resp?.ok && resp.data?.audioBase64 && !_ttsCache.has(clean)) {
        try {
          _ttsCache.set(clean, base64ToAudioUrl(resp.data.audioBase64, resp.data.mimeType));
        } catch {}
      }
    });
  }

  function playAudioUrl(url, clean, token, onEnd) {
    try {
      const audio = new Audio(url);
      _activeAudio = audio;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (_activeAudio === audio) _activeAudio = null;
        if (token === _speakToken && onEnd) onEnd();
      };
      audio.onended = finish;
      audio.onerror = () => {
        if (_activeAudio === audio) _activeAudio = null;
        speakBrowserFallback(clean, token, onEnd);
      };
      audio.play().catch(() => {
        if (_activeAudio === audio) _activeAudio = null;
        speakBrowserFallback(clean, token, onEnd);
      });
    } catch {
      speakBrowserFallback(clean, token, onEnd);
    }
  }

  function speakHindi(text, onEnd) {
    const clean = (text || '').trim();
    if (!clean) {
      if (onEnd) onEnd();
      return;
    }
    stopSpeaking();
    const token = _speakToken;

    const cachedUrl = _ttsCache.get(clean);
    if (cachedUrl) {
      playAudioUrl(cachedUrl, clean, token, onEnd);
      return;
    }

    chrome.runtime.sendMessage({ type: 'TTS_SPEAK', text: clean }, (resp) => {
      if (token !== _speakToken) return;
      if (resp?.ok && resp.data?.audioBase64) {
        try {
          const url = base64ToAudioUrl(resp.data.audioBase64, resp.data.mimeType);
          if (_ttsCache.size > 30) {
            const firstKey = _ttsCache.keys().next().value;
            if (firstKey) {
              URL.revokeObjectURL(_ttsCache.get(firstKey));
              _ttsCache.delete(firstKey);
            }
          }
          _ttsCache.set(clean, url);
          playAudioUrl(url, clean, token, onEnd);
          return;
        } catch {}
      }
      speakBrowserFallback(clean, token, onEnd);
    });
  }

  // ── Helper: Is element visible & fillable ──────────────────────────────────
  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 5 && rect.height > 5;
  }

  function cleanLabel(text) {
    return (text || '').replace(/\s+/g, ' ').replace(/[*:\n]+$/g, '').trim();
  }

  function humanizeAttr(str) {
    return (str || '')
      .replace(/[_-]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim();
  }

  function extractLabel(el) {
    // 1. <label for="id">
    if (el.id) {
      try {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl && cleanLabel(lbl.innerText)) return cleanLabel(lbl.innerText);
      } catch {}
    }
    // 2. Wrapping <label>
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll('input,select,textarea').forEach((n) => n.remove());
      const txt = cleanLabel(clone.textContent);
      if (txt) return txt;
    }
    // 3. aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText || '')
        .join(' ');
      if (cleanLabel(text)) return cleanLabel(text);
    }
    // 4. aria-label
    if (cleanLabel(el.getAttribute('aria-label'))) {
      return cleanLabel(el.getAttribute('aria-label'));
    }
    // 5. Google Forms / card heading
    const listItem = el.closest('[role="listitem"], .form-group, .field, tr');
    if (listItem) {
      const heading = listItem.querySelector(
        '[role="heading"], th, .label, label'
      );
      if (heading && cleanLabel(heading.innerText)) {
        return cleanLabel(heading.innerText);
      }
    }
    // 6. Placeholder / name / id
    if (cleanLabel(el.placeholder)) return cleanLabel(el.placeholder);
    if (humanizeAttr(el.name)) return humanizeAttr(el.name);
    if (humanizeAttr(el.id)) return humanizeAttr(el.id);
    return 'Form Field';
  }

  function inferFieldType(el, label) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const l = label.toLowerCase();

    if (tag === 'select') return 'select';
    if (tag === 'textarea' || el.getAttribute('contenteditable') === 'true') {
      return 'textarea';
    }
    if (type === 'checkbox') return 'checkbox';
    if (type === 'email' || l.includes('email')) return 'email';
    if (type === 'date' || l.includes('dob') || l.includes('birth') || l.includes('date')) {
      return 'date';
    }
    if (type === 'tel' || l.includes('mobile') || l.includes('phone') || l.includes('contact')) {
      return 'phone';
    }
    if (l.includes('account') || l.includes('khata') || l.includes('aadhaar') || l.includes('ifsc')) {
      return l.includes('ifsc') ? 'text' : 'account';
    }
    if (l.includes('amount') || l.includes('rupee') || l.includes('rs') || l.includes('income')) {
      return 'amount';
    }
    if (type === 'number') return 'number';
    return 'text';
  }

  // ── Live Webpage Field Scanner ─────────────────────────────────────────────
  function scanPageFields() {
    clearHighlights();
    const seenRadioNames = new Set();
    const detected = [];

    const candidates = document.querySelectorAll(
      'input, textarea, select, [role="textbox"][contenteditable="true"], [role="radiogroup"]'
    );

    candidates.forEach((el) => {
      if (hostEl && hostEl.contains(el)) return;
      if (!isVisible(el)) return;

      const tag = el.tagName.toLowerCase();
      const inputType = (el.getAttribute('type') || '').toLowerCase();

      if (
        ['hidden', 'submit', 'button', 'reset', 'image', 'file', 'password'].includes(
          inputType
        )
      ) {
        return;
      }

      // Group native radio inputs by name
      if (tag === 'input' && inputType === 'radio') {
        const rName = el.name || `radio_${detected.length}`;
        if (seenRadioNames.has(rName)) return;
        seenRadioNames.add(rName);

        const group = Array.from(
          document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)
        ).filter(isVisible);

        const options = group.map((r) => extractLabel(r) || r.value);
        const groupLabel =
          cleanLabel(
            el.closest('fieldset,[role="listitem"]')?.querySelector('legend,[role="heading"]')
              ?.innerText
          ) || humanizeAttr(el.name) || 'Select Option';

        detected.push({
          id: `fs_${detected.length}`,
          element: el,
          radioGroup: group,
          labelEnglish: groupLabel,
          labelHindi: groupLabel,
          whereHint: '',
          voicePrompt: `${groupLabel} chunein: ${options.slice(0, 3).join(', ')}`,
          type: 'select',
          format: null,
          options,
          value: '',
          status: 'empty',
        });
        return;
      }

      // ARIA radiogroup (e.g., Google Forms)
      if (el.getAttribute('role') === 'radiogroup') {
        const radios = Array.from(el.querySelectorAll('[role="radio"]'));
        const options = radios
          .map((r) => cleanLabel(r.getAttribute('aria-label') || r.innerText))
          .filter(Boolean);
        const label = extractLabel(el);
        detected.push({
          id: `fs_${detected.length}`,
          element: el,
          ariaRadios: radios,
          labelEnglish: label,
          labelHindi: label,
          whereHint: '',
          voicePrompt: `${label} chunein: ${options.slice(0, 3).join(', ')}`,
          type: 'select',
          format: null,
          options,
          value: '',
          status: 'empty',
        });
        return;
      }

      const label = extractLabel(el);
      const inferredType = inferFieldType(el, label);
      let options = undefined;

      if (tag === 'select') {
        options = Array.from(el.options)
          .filter((o) => o.value !== '' && !o.disabled)
          .map((o) => cleanLabel(o.text));
      }

      detected.push({
        id: `fs_${detected.length}`,
        element: el,
        labelEnglish: label,
        labelHindi: label,
        whereHint: '',
        voicePrompt: `${label} boliye.`,
        type: inferredType,
        format: inputType === 'date' ? 'YYYY-MM-DD' : null,
        options,
        value: el.value || '',
        status: el.value ? 'filled' : 'empty',
      });
    });

    state.fields = detected;
    state.activeIndex = Math.max(
      0,
      detected.findIndex((f) => f.status !== 'filled')
    );
    if (state.activeIndex === -1) state.activeIndex = 0;

    return detected;
  }

  // ── Fill value into React/Angular/Vue/HTML DOM element ────────────────────
  function setNativeValue(el, value) {
    const proto =
      el.tagName.toLowerCase() === 'textarea'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function fillLiveField(field, value) {
    const el = field.element;
    if (!el) return;

    // 1. Native radio group
    if (field.radioGroup) {
      const target = field.radioGroup.find(
        (r) =>
          cleanLabel(extractLabel(r)).toLowerCase() === value.toLowerCase() ||
          (r.value || '').toLowerCase() === value.toLowerCase()
      );
      if (target) {
        target.click();
        target.checked = true;
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }

    // 2. ARIA radio group (Google Forms)
    if (field.ariaRadios) {
      const target = field.ariaRadios.find(
        (r) =>
          cleanLabel(r.getAttribute('aria-label') || r.innerText).toLowerCase() ===
          value.toLowerCase()
      );
      if (target) target.click();
      return;
    }

    // 3. <select>
    if (el.tagName.toLowerCase() === 'select') {
      const opt = Array.from(el.options).find(
        (o) =>
          cleanLabel(o.text).toLowerCase() === value.toLowerCase() ||
          o.value.toLowerCase() === value.toLowerCase()
      );
      if (opt) {
        el.value = opt.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }

    // 4. Checkbox
    if ((el.getAttribute('type') || '').toLowerCase() === 'checkbox') {
      const shouldCheck = value.toLowerCase() === 'true' || value.toLowerCase() === 'yes';
      if (el.checked !== shouldCheck) el.click();
      return;
    }

    // 5. contenteditable / Google Forms ARIA textbox
    if (el.getAttribute('contenteditable') === 'true') {
      el.focus();
      el.innerText = value;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
      return;
    }

    // 6. Standard <input> / <textarea>
    setNativeValue(el, value);
  }

  function clearHighlights() {
    document
      .querySelectorAll('.formsaathi-active-field, .formsaathi-filled-field')
      .forEach((el) => {
        el.classList.remove('formsaathi-active-field', 'formsaathi-filled-field');
      });
  }

  function syncHighlights() {
    clearHighlights();
    state.fields.forEach((f, idx) => {
      const target = f.element;
      if (!target) return;
      if (idx === state.activeIndex) {
        target.classList.add('formsaathi-active-field');
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (f.status === 'filled') {
        target.classList.add('formsaathi-filled-field');
      }
    });
  }

  // ── Backend Communication (via background.js) ──────────────────────────────
  function translateFieldsWithBackend() {
    if (state.fields.length === 0) return;
    state.isTranslating = true;
    render();

    const payload = {
      pageTitle: document.title,
      fields: state.fields.map((f) => ({
        id: f.id,
        label: f.labelEnglish,
        placeholder: f.element?.placeholder || '',
        type: f.type,
        options: f.options,
      })),
    };

    chrome.runtime.sendMessage(
      { type: 'TRANSLATE_FIELDS', payload },
      (resp) => {
        state.isTranslating = false;
        if (resp?.ok && resp.data?.fields) {
          const map = new Map(resp.data.fields.map((x) => [x.id, x]));
          state.fields = state.fields.map((f) => {
            const tr = map.get(f.id);
            return tr
              ? {
                  ...f,
                  labelHindi: tr.labelHindi || f.labelHindi,
                  voicePrompt: tr.voicePrompt || f.voicePrompt,
                  whereHint: tr.whereHint || '',
                }
              : f;
          });
          state.pageSummary =
            resp.data.pageSummaryHindi ||
            'Namaste! Main FormSaathi hoon. Chaliye is website ka form bolkar bharte hain.';
          state.errorMsg = '';
          if (state.fields[1]?.voicePrompt) {
            prefetchSpeech(state.fields[1].voicePrompt);
          }
        } else {
          state.pageSummary =
            'Namaste! Main FormSaathi hoon. Chaliye is website ka form bharte hain.';
          if (resp?.needsApiKey) {
            state.errorMsg =
              '⚠️ FormSaathi server chalu karein ya Extension popup mein Gemini API Key daalein.';
          } else if (resp?.error) {
            state.errorMsg = `Hindi anuvaad error: ${resp.error}`;
          }
        }

        syncHighlights();
        render();
        promptCurrentField(true);
      }
    );
  }

  function promptCurrentField(includeSummary = false) {
    const current = state.fields[state.activeIndex];
    if (!current) return;
    syncHighlights();
    const text = includeSummary
      ? `${state.pageSummary} ${current.voicePrompt}`
      : current.voicePrompt;

    const nextField = state.fields[state.activeIndex + 1];
    if (nextField?.voicePrompt) prefetchSpeech(nextField.voicePrompt);

    speakHindi(text, () => {
      if (state.mode === 'auto') {
        focusDictationBox();
      }
    });
  }

  function focusDictationBox() {
    const box = shadow?.getElementById('fs-dictation-input');
    if (box) box.focus();
  }

  function processSpokenText(rawText, audioPayload = null) {
    const current = state.fields[state.activeIndex];
    if (!current || state.isProcessing) return;
    if (!audioPayload && (!rawText || !rawText.trim())) return;

    clearTimeout(state.debounceTimer);
    state.isProcessing = true;
    state.errorMsg = '';
    state.statusMsg = 'Gemini AI samajh raha hai...';
    render();

    chrome.runtime.sendMessage(
      {
        type: 'PROCESS_VOICE',
        payload: {
          transcript: rawText ? rawText.trim() : undefined,
          audioBase64: audioPayload?.audioBase64,
          audioMimeType: audioPayload?.audioMimeType,
          fieldName: current.labelEnglish,
          fieldType: current.type,
          fieldFormat: current.format,
          options: current.options,
        },
      },
      (resp) => {
        state.isProcessing = false;
        if (!resp?.ok || !resp.data) {
          // Check if API key is needed
          if (resp?.needsApiKey) {
            state.errorMsg =
              '⚠️ Extension popup mein Gemini API Key daalo (aistudio.google.com se milegi). Phir dubara bolein.';
          } else {
            state.errorMsg =
              resp?.error || 'Server se connect nahi ho paya. Server ya API key check karein.';
          }
          state.statusMsg = '';
          render();
          speakHindi('Kuch gadbad hui. Extension mein settings check karein.');
          return;
        }

        const { extractedValue, hindiConfirmation } = resp.data;
        if (!extractedValue) {
          state.errorMsg = 'Awaaz saaf samajh nahi aayi. Kripya phir se boliye.';
          state.statusMsg = '';
          render();
          speakHindi('Mujhe samajh nahi aaya, kripya phir se boliye.');
          return;
        }

        // Fill on live website!
        fillLiveField(current, extractedValue);
        current.value = extractedValue;
        current.status = 'filled';
        state.liveText = '';
        state.statusMsg = hindiConfirmation || `${extractedValue} bhar diya hai.`;

        const box = shadow?.getElementById('fs-dictation-input');
        if (box) box.value = '';

        syncHighlights();
        render();

        speakHindi(state.statusMsg, () => {
          if (state.activeIndex + 1 < state.fields.length) {
            state.activeIndex += 1;
            render();
            promptCurrentField(false);
          } else {
            state.statusMsg = '🎉 Saare fields bhar gaye! Ab form check karke Submit karein.';
            render();
            speakHindi(
              'Bahut badiya! Is website ke saare fields bhar gaye hain. Ab aap dekhkar submit kar sakte hain.'
            );
          }
        });
      }
    );
  }

  // ── Universal Mic Recorder (MediaRecorder → Gemini Audio) ──────────────────
  async function toggleMic() {
    if (state.isListening && state.mediaRecorder) {
      try {
        state.mediaRecorder.stop();
      } catch {}
      state.isListening = false;
      render();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      state.errorMsg = 'Is browser mein mic support nahi hai. Wispr Flow ya typing use karein.';
      render();
      return;
    }

    stopSpeaking();
    state.errorMsg = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) =>
        MediaRecorder.isTypeSupported(t)
      ) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const chunks = [];
      state.mediaRecorder = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        state.isListening = false;
        const actualMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks, { type: actualMime });
        if (blob.size < 400) {
          state.errorMsg = 'Awaaz record nahi hui. Mic dabakar bolein aur phir stop karein.';
          render();
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result || '').toString().split(',')[1] || '';
          if (base64) {
            processSpokenText(null, { audioBase64: base64, audioMimeType: actualMime });
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      state.isListening = true;
      render();

      setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 12000);
    } catch {
      state.isListening = false;
      state.errorMsg = 'Mic permission nahi mili. Allow karein ya box mein type/Wispr Flow use karein.';
      render();
    }
  }

  // ── Floating Shadow DOM Panel UI ───────────────────────────────────────────
  function ensurePanel() {
    if (hostEl) return;
    hostEl = document.createElement('div');
    hostEl.id = 'formsaathi-ext-root';
    shadow = hostEl.attachShadow({ mode: 'open' });
    document.body.appendChild(hostEl);
  }

  function render() {
    if (!shadow || !state.open) return;

    const current = state.fields[state.activeIndex];
    const filledCount = state.fields.filter((f) => f.status === 'filled').length;

    if (state.minimized) {
      shadow.innerHTML = `
        <style>
          .pill {
            font-family: system-ui, sans-serif;
            background: linear-gradient(135deg, #f97316, #ea580c);
            color: white;
            border: none;
            border-radius: 999px;
            padding: 12px 18px;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            box-shadow: 0 8px 24px rgba(234, 88, 12, 0.4);
          }
        </style>
        <button id="fs-restore" class="pill">🎙️ FormSaathi (${filledCount}/${state.fields.length})</button>
      `;
      shadow.getElementById('fs-restore').onclick = () => {
        state.minimized = false;
        render();
      };
      return;
    }

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
        .panel {
          width: 365px;
          max-width: calc(100vw - 24px);
          background: #ffffff;
          border-radius: 20px;
          box-shadow: 0 18px 45px rgba(0,0,0,0.24);
          border: 2px solid #fed7aa;
          overflow: hidden;
          color: #111827;
        }
        .header {
          background: linear-gradient(135deg, #f97316, #ea580c);
          color: white;
          padding: 12px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .title { font-size: 15px; font-weight: 800; margin: 0; }
        .sub { font-size: 11px; opacity: 0.9; margin: 2px 0 0; }
        .h-actions { display: flex; gap: 6px; align-items: center; }
        .h-btn {
          background: rgba(255,255,255,0.22);
          border: none;
          color: white;
          border-radius: 999px;
          padding: 5px 10px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .body { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; max-height: 70vh; overflow-y: auto; }
        .progress { font-size: 11px; color: #6b7280; display: flex; justify-content: space-between; }
        .bar-bg { height: 6px; background: #f3f4f6; border-radius: 99px; overflow: hidden; }
        .bar-fill { height: 100%; background: #22c55e; transition: width 0.3s; }
        .prompt-box {
          background: #fff7ed;
          border: 1.5px solid #fdba74;
          border-radius: 12px;
          padding: 10px 12px;
        }
        .prompt-label { font-size: 11px; font-weight: 700; color: #c2410c; margin-bottom: 4px; }
        .prompt-text { font-size: 14px; font-weight: 600; color: #7c2d12; line-height: 1.4; }
        .hint { font-size: 11px; color: #6b7280; margin-top: 4px; }
        .val-pill {
          background: #f0fdf4;
          border: 1px solid #86efac;
          color: #166534;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 12px;
          font-weight: 600;
        }
        .dict-input {
          width: 100%;
          padding: 10px 12px;
          border: 2px solid #d1d5db;
          border-radius: 12px;
          font-size: 14px;
          outline: none;
        }
        .dict-input:focus { border-color: #f97316; background: #fffbf5; }
        .row { display: flex; gap: 8px; }
        .btn {
          flex: 1;
          padding: 10px;
          border: none;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }
        .btn-orange { background: #f97316; color: white; }
        .btn-red { background: #ef4444; color: white; }
        .btn-blue { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
        .btn-gray { background: #f3f4f6; color: #374151; }
        .msg-ok { background: #ecfdf5; color: #065f46; padding: 8px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; }
        .msg-err { background: #fef2f2; color: #991b1b; padding: 8px 10px; border-radius: 10px; font-size: 12px; }
        .empty { text-align: center; padding: 16px 8px; font-size: 13px; color: #4b5563; }
      </style>
      <div class="panel">
        <div class="header">
          <div>
            <p class="title">🎙️ FormSaathi Live</p>
            <p class="sub">${state.isTranslating ? 'Hindi mein samajh rahe hain...' : 'Is website par bolkar bharein'}</p>
          </div>
          <div class="h-actions">
            <button id="fs-mode" class="h-btn">${state.mode === 'auto' ? '⚡ Auto' : '✋ Manual'}</button>
            <button id="fs-rescan" class="h-btn" title="Dubara scan karein">🔄</button>
            <button id="fs-min" class="h-btn">—</button>
            <button id="fs-close" class="h-btn">✕</button>
          </div>
        </div>
        <div class="body">
          ${
            state.fields.length === 0
              ? `<div class="empty">
                  Is page par koi khali form field nahi mila.<br/>
                  Agar form abhi load hua hai to <strong>🔄</strong> dabayein.
                </div>`
              : `
                <div>
                  <div class="progress">
                    <span>Field ${state.activeIndex + 1} / ${state.fields.length}</span>
                    <span>${filledCount} bhare gaye</span>
                  </div>
                  <div class="bar-bg"><div class="bar-fill" style="width:${Math.round((filledCount / state.fields.length) * 100)}%"></div></div>
                </div>

                ${
                  current
                    ? `<div class="prompt-box">
                        <div class="prompt-label">${current.labelHindi} (${current.labelEnglish})</div>
                        <div class="prompt-text">${current.voicePrompt}</div>
                        ${current.whereHint ? `<div class="hint">💡 ${current.whereHint}</div>` : ''}
                      </div>`
                    : ''
                }

                ${
                  current?.value
                    ? `<div class="val-pill">✓ Bhara gaya: ${current.value}</div>`
                    : ''
                }

                <input
                  id="fs-dictation-input"
                  class="dict-input"
                  type="text"
                  value="${(state.liveText || '').replace(/"/g, '&quot;')}"
                  placeholder="${state.mode === 'auto' ? 'Wispr Flow se bolein ya yahan type karein...' : 'Mic dabayein ya yahan likhein...'}"
                />

                <div class="row">
                  <button id="fs-mic" class="btn ${state.isListening ? 'btn-red' : 'btn-orange'}">
                    ${state.isListening ? '⏹️ Sunna Band' : state.isProcessing ? '⏳ Samajh raha...' : '🎙️ Mic Bolein'}
                  </button>
                  <button id="fs-submit" class="btn btn-blue">✓ Bharein</button>
                </div>

                <div class="row">
                  <button id="fs-prev" class="btn btn-gray">◀ Pichla</button>
                  <button id="fs-speak" class="btn btn-gray">🔊 Suno</button>
                  <button id="fs-next" class="btn btn-gray">Agla ▶</button>
                </div>
              `
          }
          ${state.statusMsg ? `<div class="msg-ok">${state.statusMsg}</div>` : ''}
          ${state.errorMsg ? `<div class="msg-err">${state.errorMsg}</div>` : ''}
        </div>
      </div>
    `;

    // Wire events
    shadow.getElementById('fs-close').onclick = () => {
      state.open = false;
      stopSpeaking();
      clearHighlights();
      hostEl.remove();
      hostEl = null;
      shadow = null;
    };
    shadow.getElementById('fs-min').onclick = () => {
      state.minimized = true;
      render();
    };
    shadow.getElementById('fs-mode').onclick = () => {
      state.mode = state.mode === 'auto' ? 'manual' : 'auto';
      render();
      if (state.mode === 'auto') focusDictationBox();
    };
    shadow.getElementById('fs-rescan').onclick = () => {
      scanPageFields();
      translateFieldsWithBackend();
    };

    if (state.fields.length > 0) {
      const box = shadow.getElementById('fs-dictation-input');
      box.oninput = (e) => {
        state.liveText = e.target.value;
        if (state.mode === 'auto' && state.liveText.trim()) {
          clearTimeout(state.debounceTimer);
          state.debounceTimer = setTimeout(() => {
            processSpokenText(state.liveText);
          }, DEBOUNCE_MS);
        }
      };
      box.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          processSpokenText(box.value);
        }
      };
      shadow.getElementById('fs-mic').onclick = toggleMic;
      shadow.getElementById('fs-submit').onclick = () => processSpokenText(box.value);
      shadow.getElementById('fs-prev').onclick = () => {
        if (state.activeIndex > 0) {
          state.activeIndex -= 1;
          state.liveText = '';
          render();
          promptCurrentField(false);
        }
      };
      shadow.getElementById('fs-next').onclick = () => {
        if (state.activeIndex + 1 < state.fields.length) {
          state.activeIndex += 1;
          state.liveText = '';
          render();
          promptCurrentField(false);
        }
      };
      shadow.getElementById('fs-speak').onclick = () => promptCurrentField(false);
    }
  }

  // ── Message Listener from background.js ────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'PING') {
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'OPEN_PANEL') {
      ensurePanel();
      state.open = true;
      state.minimized = false;
      scanPageFields();
      render();
      translateFieldsWithBackend();
      sendResponse({ ok: true });
    }
  });
})();
