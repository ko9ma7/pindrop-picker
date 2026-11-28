/**
 * PinDropApp: State management, LocalStorage persistence, URL query sync
 */
(() => {
  const STORAGE_KEY = 'pindrop_picker_state_v1';
  const PRESETS = {
    lunch: ['김치찌개', '돈까스', '초밥', '마라탕', '제육볶음', '파스타'],
    coffee: ['팀장님', '김대리', '박주임', '이매니저', '막내'],
    order: ['1번 발표', '2번 발표', '3번 발표', '4번 발표'],
    penalty: ['설거지 당첨', '간식 쏘기', '노래 한 곡', '면제권!']
  };
  const PALETTE = [
    '#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#34d399',
    '#fb7185', '#60a5fa', '#f97316', '#2dd4bf', '#c084fc'
  ];

  const els = {
    canvas: document.getElementById('pinball-canvas'),
    presetChips: document.querySelectorAll('.chip[data-preset]'),
    btnDrop: document.getElementById('btn-drop'),
    btnShuffle: document.getElementById('btn-shuffle'),
    btnSound: document.getElementById('btn-sound'),
    btnShare: document.getElementById('btn-share'),
    btnReset: document.getElementById('btn-reset'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    addForm: document.getElementById('add-form'),
    itemInput: document.getElementById('item-input'),
    itemList: document.getElementById('item-list'),
    itemCount: document.getElementById('item-count'),
    historyList: document.getElementById('history-list'),
    resultBanner: document.getElementById('result-banner'),
    resultText: document.getElementById('result-text'),
    toast: document.getElementById('toast')
  };

  let state = loadState();
  const audio = new window.PinDropAudio();
  audio.setEnabled(state.soundEnabled);

  const engine = new window.PinDropEngine(els.canvas, audio, (winner) => {
    showResult(winner);
    addHistory(winner);
  });

  function loadState() {
    const params = new URLSearchParams(window.location.search);
    const sharedItems = params.get('items');
    if (sharedItems) {
      const parsed = sharedItems.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
      if (parsed.length >= 2) {
        return {
          mode: 'custom',
          items: parsed,
          history: [],
          soundEnabled: true
        };
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.items) && saved.items.length >= 2) {
          return {
            mode: saved.mode || 'lunch',
            items: saved.items.slice(0, 10),
            history: Array.isArray(saved.history) ? saved.history.slice(0, 12) : [],
            soundEnabled: saved.soundEnabled !== false
          };
        }
      }
    } catch (_) {}

    return {
      mode: 'lunch',
      items: [...PRESETS.lunch],
      history: [],
      soundEnabled: true
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.add('hidden'), 2200);
  }

  function showResult(winner) {
    els.resultText.textContent = winner;
    els.resultBanner.classList.remove('hidden');
  }

  function addHistory(winner) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    state.history.unshift({ winner, time: `${hh}:${mm}` });
    state.history = state.history.slice(0, 12);
    saveState();
    renderHistory();
  }

  function renderItems() {
    els.itemCount.textContent = String(state.items.length);
    els.itemList.innerHTML = '';

    state.items.forEach((name, idx) => {
      const li = document.createElement('li');
      li.className = 'item-row';

      const left = document.createElement('div');
      left.className = 'item-left';

      const dot = document.createElement('span');
      dot.className = 'color-dot';
      dot.style.backgroundColor = PALETTE[idx % PALETTE.length];

      const span = document.createElement('span');
      span.className = 'item-name';
      span.textContent = name;

      left.append(dot, span);

      const del = document.createElement('button');
      del.className = 'remove-btn';
      del.type = 'button';
      del.textContent = '×';
      del.title = `${name} 삭제`;
      del.addEventListener('click', () => {
        if (state.items.length <= 2) {
          showToast('최소 2개 항목은 남아야 합니다.');
          return;
        }
        state.items.splice(idx, 1);
        syncBoard();
      });

      li.append(left, del);
      els.itemList.appendChild(li);
    });
  }

  function renderHistory() {
    els.historyList.innerHTML = '';
    if (state.history.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-state';
      li.textContent = '아직 추첨 기록이 없습니다.';
      els.historyList.appendChild(li);
      return;
    }

    state.history.forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'history-row';
      const strong = document.createElement('strong');
      strong.textContent = `🏆 ${entry.winner}`;
      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = entry.time;
      li.append(strong, time);
      els.historyList.appendChild(li);
    });
  }

  function renderSoundBtn() {
    els.btnSound.textContent = state.soundEnabled ? '🔊 효과음 ON' : '🔇 효과음 OFF';
    els.btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
  }

  function renderPresets() {
    els.presetChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.preset === state.mode);
    });
  }

  function syncBoard() {
    engine.setItems(state.items);
    saveState();
    renderItems();
    renderPresets();
  }

  // Event bindings
  els.presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.dataset.preset;
      if (!PRESETS[key]) return;
      state.mode = key;
      state.items = [...PRESETS[key]];
      els.resultBanner.classList.add('hidden');
      syncBoard();
    });
  });

  els.addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = els.itemInput.value.trim();
    if (!val) return;
    if (state.items.length >= 10) {
      showToast('최대 10개까지만 추가할 수 있습니다.');
      return;
    }
    state.items.push(val);
    state.mode = 'custom';
    els.itemInput.value = '';
    syncBoard();
  });

  els.btnDrop.addEventListener('click', () => {
    els.resultBanner.classList.add('hidden');
    audio.ensureContext();
    engine.dropMarble();
  });

  els.btnShuffle.addEventListener('click', () => {
    for (let i = state.items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.items[i], state.items[j]] = [state.items[j], state.items[i]];
    }
    syncBoard();
    showToast('슬롯 순서를 섞었습니다.');
  });

  els.btnSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    audio.setEnabled(state.soundEnabled);
    saveState();
    renderSoundBtn();
  });

  els.btnShare.addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('items', state.items.join(','));
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('현재 보드 링크를 클립보드에 복사했습니다!');
    } catch (_) {
      showToast('주소창 URL을 복사해 공유해주세요.');
    }
  });

  els.btnReset.addEventListener('click', () => {
    state.mode = 'lunch';
    state.items = [...PRESETS.lunch];
    els.resultBanner.classList.add('hidden');
    syncBoard();
    showToast('기본 점심 메뉴로 초기화했습니다.');
  });

  els.btnClearHistory.addEventListener('click', () => {
    state.history = [];
    saveState();
    renderHistory();
  });

  els.canvas.addEventListener('mousemove', (e) => engine.setAimX(e.clientX));
  els.canvas.addEventListener('click', (e) => {
    els.resultBanner.classList.add('hidden');
    audio.ensureContext();
    engine.setAimX(e.clientX);
    engine.dropMarble();
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && document.activeElement !== els.itemInput) {
      e.preventDefault();
      els.resultBanner.classList.add('hidden');
      audio.ensureContext();
      engine.dropMarble();
    }
  });

  // Boot
  renderSoundBtn();
  renderHistory();
  syncBoard();
  engine.start();
})();
