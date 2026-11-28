/**
 * PinDropApp: State management, Anti-Rigging settings, LocalStorage, URL query sync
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
    segButtons: document.querySelectorAll('.seg-btn[data-rows]'),
    optBlind: document.getElementById('opt-blind'),
    optRandomDrop: document.getElementById('opt-random-drop'),
    optAutoShuffle: document.getElementById('opt-auto-shuffle'),
    optChaos: document.getElementById('opt-chaos'),
    hintPill: document.getElementById('hint-pill'),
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
    const rowsParam = Number(params.get('rows'));
    const validRows = [8, 12, 16].includes(rowsParam) ? rowsParam : 8;

    if (sharedItems) {
      const parsed = sharedItems.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
      if (parsed.length >= 2) {
        return {
          mode: 'custom',
          items: parsed,
          history: [],
          soundEnabled: true,
          boardRows: validRows,
          blindMode: params.get('blind') === '1',
          randomDrop: params.get('rand') === '1',
          autoShuffle: params.get('shuffle') === '1',
          chaosMode: params.get('chaos') === '1'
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
            soundEnabled: saved.soundEnabled !== false,
            boardRows: [8, 12, 16].includes(saved.boardRows) ? saved.boardRows : 8,
            blindMode: Boolean(saved.blindMode),
            randomDrop: Boolean(saved.randomDrop),
            autoShuffle: Boolean(saved.autoShuffle),
            chaosMode: Boolean(saved.chaosMode)
          };
        }
      }
    } catch (_) {}

    return {
      mode: 'lunch',
      items: [...PRESETS.lunch],
      history: [],
      soundEnabled: true,
      boardRows: 8,
      blindMode: false,
      randomDrop: false,
      autoShuffle: false,
      chaosMode: false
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

  function shuffleItemsArray() {
    for (let i = state.items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.items[i], state.items[j]] = [state.items[j], state.items[i]];
    }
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

  function renderSettings() {
    els.segButtons.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.rows) === state.boardRows);
    });
    els.optBlind.checked = state.blindMode;
    els.optRandomDrop.checked = state.randomDrop;
    els.optAutoShuffle.checked = state.autoShuffle;
    els.optChaos.checked = state.chaosMode;
    els.hintPill.textContent = state.randomDrop
      ? '🎲 랜덤 투하 모드 활성 (위치 조작 불가)'
      : '보드를 클릭하면 원하는 위치에서 투하!';
  }

  function syncBoard() {
    engine.setItems(state.items);
    engine.setConfig({
      boardRows: state.boardRows,
      blindMode: state.blindMode,
      randomDrop: state.randomDrop,
      chaosMode: state.chaosMode
    });
    saveState();
    renderItems();
    renderPresets();
    renderSettings();
  }

  function triggerDrop() {
    els.resultBanner.classList.add('hidden');
    audio.ensureContext();
    if (state.autoShuffle) {
      shuffleItemsArray();
      syncBoard();
    }
    engine.dropMarble();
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

  els.segButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const rows = Number(btn.dataset.rows);
      if (![8, 12, 16].includes(rows)) return;
      state.boardRows = rows;
      els.resultBanner.classList.add('hidden');
      syncBoard();
      showToast(`핀볼 보드 길이를 ${rows}줄로 변경했습니다.`);
    });
  });

  els.optBlind.addEventListener('change', (e) => {
    state.blindMode = e.target.checked;
    syncBoard();
    showToast(state.blindMode ? '블라인드 모드 ON: 슬롯이 ???로 가려집니다.' : '블라인드 모드 OFF: 슬롯이 공개됩니다.');
  });

  els.optRandomDrop.addEventListener('change', (e) => {
    state.randomDrop = e.target.checked;
    syncBoard();
    showToast(state.randomDrop ? '랜덤 투하 ON: 무작위 위치에서 떨어집니다.' : '랜덤 투하 OFF: 원하는 위치를 클릭해 투하하세요.');
  });

  els.optAutoShuffle.addEventListener('change', (e) => {
    state.autoShuffle = e.target.checked;
    saveState();
    showToast(state.autoShuffle ? '매 판 자동 셔플 ON' : '매 판 자동 셔플 OFF');
  });

  els.optChaos.addEventListener('change', (e) => {
    state.chaosMode = e.target.checked;
    syncBoard();
    showToast(state.chaosMode ? '카오스 범퍼 & 돌풍 ON!' : '카오스 범퍼 & 돌풍 OFF');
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

  els.btnDrop.addEventListener('click', triggerDrop);

  els.btnShuffle.addEventListener('click', () => {
    shuffleItemsArray();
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
    url.searchParams.set('rows', String(state.boardRows));
    if (state.blindMode) url.searchParams.set('blind', '1'); else url.searchParams.delete('blind');
    if (state.randomDrop) url.searchParams.set('rand', '1'); else url.searchParams.delete('rand');
    if (state.autoShuffle) url.searchParams.set('shuffle', '1'); else url.searchParams.delete('shuffle');
    if (state.chaosMode) url.searchParams.set('chaos', '1'); else url.searchParams.delete('chaos');

    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('현재 보드와 공정성 설정 링크를 복사했습니다!');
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
    engine.setAimX(e.clientX);
    triggerDrop();
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && document.activeElement !== els.itemInput) {
      e.preventDefault();
      triggerDrop();
    }
  });

  // Boot
  renderSoundBtn();
  renderHistory();
  syncBoard();
  engine.start();
})();
