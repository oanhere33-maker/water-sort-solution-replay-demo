(function () {
  const CAPACITY = 4;
  const PLAY_INTERVAL_MS = 700;
  const numberColors = [
    '#ef4444', '#2563eb', '#16a34a', '#facc15',
    '#7c3aed', '#f97316', '#ec4899', '#06b6d4',
    '#92400e', '#64748b', '#14b8a6', '#84cc16'
  ];
  const namedColors = {
    red: '#ef4444',
    blue: '#2563eb',
    green: '#16a34a',
    yellow: '#facc15',
    purple: '#7c3aed',
    orange: '#f97316',
    pink: '#ec4899',
    cyan: '#06b6d4',
    brown: '#92400e',
    gray: '#64748b'
  };

  const levels = Array.isArray(window.GUIDE_LEVELS) && window.GUIDE_LEVELS.length
    ? window.GUIDE_LEVELS
    : [window.GUIDE_LEVELS_FALLBACK].filter(Boolean);

  const select = document.getElementById('level-select');
  const levelName = document.getElementById('level-name');
  const levelNote = document.getElementById('level-note');
  const guideLink = document.getElementById('guide-link');
  const preview = document.getElementById('bottle-preview');
  const jsonOutput = document.getElementById('json-output');
  const jsonToggle = document.getElementById('json-toggle');
  const replayButton = document.getElementById('replay-btn');
  const solutionOutput = document.getElementById('solution-output');
  const replaySummary = document.getElementById('replay-summary');

  let currentLevel = null;
  let states = [];
  let currentStep = 0;
  let playTimer = null;
  let jsonVisible = false;

  function bottleLabel(index) {
    return 'Bottle ' + (index + 1);
  }

  function colorKey(value) {
    return String(value).trim();
  }

  function defaultColorFor(value) {
    if (typeof value === 'number') return numberColors[(Math.max(1, Math.floor(value)) - 1) % numberColors.length];
    const key = colorKey(value).toLowerCase();
    if (/^\d+$/.test(key)) return numberColors[(Math.max(1, Number(key)) - 1) % numberColors.length];
    if (namedColors[key]) return namedColors[key];
    const hash = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return numberColors[Math.abs(hash) % numberColors.length];
  }

  function colorFor(value, palette) {
    const key = colorKey(value);
    return palette?.[key] || defaultColorFor(value);
  }

  function cloneState(state) {
    return state.map((bottle) => bottle.slice());
  }

  function moveLayers(move) {
    return Number.isInteger(move.layers) && move.layers > 0 ? move.layers : 1;
  }

  function moveText(move) {
    const layers = moveLayers(move);
    return 'Move: ' + bottleLabel(move.from) + ' \u2192 ' + bottleLabel(move.to) + (layers > 1 ? ' (' + layers + ' layers)' : '');
  }

  function formatLevelJson(level) {
    return '[\n' + level.map((bottle) => (
      '  [' + bottle.map((color) => JSON.stringify(color)).join(', ') + ']'
    )).join(',\n') + '\n]';
  }

  function renderBottleArea(container, state, palette) {
    container.innerHTML = '';
    state.forEach((bottle, index) => {
      const card = document.createElement('div');
      card.className = 'bottle-card';
      const glass = document.createElement('div');
      glass.className = 'bottle';
      for (let slot = 0; slot < CAPACITY; slot += 1) {
        const layer = document.createElement('div');
        layer.className = 'layer';
        if (typeof bottle[slot] !== 'undefined') {
          layer.style.background = colorFor(bottle[slot], palette);
          layer.title = 'Color ID: ' + colorKey(bottle[slot]);
        } else {
          layer.classList.add('is-empty');
        }
        glass.appendChild(layer);
      }
      const label = document.createElement('div');
      label.className = 'bottle-label';
      label.textContent = String(index + 1);
      card.appendChild(glass);
      card.appendChild(label);
      container.appendChild(card);
    });
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const layers = moveLayers(move);
    for (let count = 0; count < layers; count += 1) {
      next[move.to].push(next[move.from].pop());
    }
    return next;
  }

  function buildStates(level) {
    const generated = [cloneState(level.bottles)];
    let state = cloneState(level.bottles);
    (level.moves || []).forEach((move) => {
      state = applyMove(state, move);
      generated.push(cloneState(state));
    });
    return generated;
  }

  function currentMoveDescription() {
    if (!currentLevel || !currentLevel.moves?.length) return 'Replay data is not available yet';
    const total = currentLevel.moves.length;
    if (currentStep === 0) {
      return 'Initial layout' + (currentLevel.moves[0] ? ' - Next: ' + moveText(currentLevel.moves[0]) : '');
    }
    const current = moveText(currentLevel.moves[currentStep - 1]);
    if (currentStep >= total) return current + ' - Completed.';
    return current + ' - Next: ' + moveText(currentLevel.moves[currentStep]);
  }

  function stopPlayback() {
    if (playTimer) window.clearInterval(playTimer);
    playTimer = null;
  }

  function setStep(step) {
    if (!currentLevel) return;
    currentStep = Math.max(0, Math.min(step, states.length - 1));
    updateReplayView();
  }

  function keepActiveMoveVisible(row) {
    const list = row.closest('.move-list');
    if (!list) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const targetTop = list.scrollTop + (rowRect.top - listRect.top) - Math.round(list.clientHeight * 0.35);
    const maxScroll = Math.max(0, list.scrollHeight - list.clientHeight);
    list.scrollTop = Math.max(0, Math.min(targetTop, maxScroll));
  }

  function updateReplayView() {
    const playerPreview = solutionOutput.querySelector('.replay-preview');
    const stepText = solutionOutput.querySelector('.current-move');
    const progress = solutionOutput.querySelector('.step-progress');
    const playButton = solutionOutput.querySelector('[data-action="play"]');
    const previousButton = solutionOutput.querySelector('[data-action="previous"]');
    const nextButton = solutionOutput.querySelector('[data-action="next"]');
    const resetButton = solutionOutput.querySelector('[data-action="reset"]');
    const total = Math.max(0, states.length - 1);

    if (playerPreview && states[currentStep]) renderBottleArea(playerPreview, states[currentStep], currentLevel.palette);
    if (stepText) stepText.textContent = currentMoveDescription();
    if (progress) progress.textContent = 'Step ' + currentStep + ' / ' + total;
    replaySummary.textContent = 'Step ' + currentStep + ' / ' + total;

    if (previousButton) previousButton.disabled = currentStep === 0;
    if (nextButton) nextButton.disabled = currentStep >= total;
    if (resetButton) resetButton.disabled = currentStep === 0 && !playTimer;
    if (playButton) {
      playButton.disabled = currentStep >= total || !currentLevel.moves?.length;
      playButton.textContent = playTimer ? 'Pause' : 'Play';
    }

    solutionOutput.querySelectorAll('.move-row').forEach((row) => {
      const active = Number(row.dataset.step) === currentStep;
      row.classList.toggle('is-active', active);
      if (active) {
        row.setAttribute('aria-current', 'step');
      } else {
        row.removeAttribute('aria-current');
      }
      if (active) keepActiveMoveVisible(row);
    });
  }

  function renderReplayPlayer() {
    if (!currentLevel.moves?.length) {
      solutionOutput.classList.add('is-error');
      solutionOutput.innerHTML = '<p class="empty-replay">Replay data is not available yet.</p>';
      replaySummary.textContent = 'Step 0 / 0';
      return;
    }

    solutionOutput.classList.remove('is-error');
    solutionOutput.innerHTML = '';
    const player = document.createElement('div');
    player.className = 'replay-player';
    player.innerHTML = ''
      + '<div class="step-progress"></div>'
      + '<div class="current-move"></div>'
      + '<div class="bottle-preview replay-preview" aria-live="polite"></div>'
      + '<div class="player-controls">'
      + '<button class="secondary-button" type="button" data-action="previous">Previous</button>'
      + '<button type="button" data-action="play">Play</button>'
      + '<button class="secondary-button" type="button" data-action="next">Next</button>'
      + '<button class="secondary-button" type="button" data-action="reset">Reset</button>'
      + '</div>'
      + '<h3>Move List</h3>'
      + '<div class="move-list" role="list"></div>';
    solutionOutput.appendChild(player);

    const list = player.querySelector('.move-list');
    currentLevel.moves.forEach((move, index) => {
      const row = document.createElement('button');
      const step = index + 1;
      row.className = 'move-row';
      row.type = 'button';
      row.dataset.step = String(step);
      row.textContent = step + '. ' + moveText(move).replace(/^Move: /, '');
      row.addEventListener('click', () => {
        stopPlayback();
        setStep(step);
      });
      list.appendChild(row);
    });

    player.querySelector('.player-controls').addEventListener('click', (event) => {
      const action = event.target?.dataset?.action;
      if (!action) return;
      if (action === 'previous') {
        stopPlayback();
        setStep(currentStep - 1);
      } else if (action === 'next') {
        stopPlayback();
        setStep(currentStep + 1);
      } else if (action === 'reset') {
        stopPlayback();
        setStep(0);
      } else if (action === 'play') {
        if (playTimer) {
          stopPlayback();
          updateReplayView();
          return;
        }
        playTimer = window.setInterval(() => {
          if (currentStep >= states.length - 1) {
            stopPlayback();
            updateReplayView();
            return;
          }
          currentStep += 1;
          updateReplayView();
        }, PLAY_INTERVAL_MS);
        updateReplayView();
      }
    });

    setStep(0);
  }

  function currentSelectedLevel() {
    return levels[Number(select.value)] || levels[0];
  }

  function setJsonVisibility(visible) {
    jsonVisible = visible;
    jsonOutput.hidden = !visible;
    jsonToggle.textContent = visible ? 'Hide JSON' : 'Show JSON';
    jsonToggle.setAttribute('aria-expanded', String(visible));
    jsonOutput.closest('.json-section')?.classList.toggle('is-collapsed', !visible);
  }

  function loadLevel() {
    stopPlayback();
    currentLevel = currentSelectedLevel();
    states = buildStates(currentLevel);
    currentStep = 0;

    levelName.textContent = currentLevel.title;
    levelNote.textContent = currentLevel.description || 'Replay the solution from the Cocos Water Sort guide.';
    guideLink.href = currentLevel.guideUrl || '#';
    guideLink.hidden = !currentLevel.guideUrl;
    jsonOutput.textContent = formatLevelJson(currentLevel.bottles);
    renderBottleArea(preview, currentLevel.bottles, currentLevel.palette);
    setJsonVisibility(false);
    renderReplayPlayer();
  }

  levels.forEach((level, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = level.title || level.id;
    select.appendChild(option);
  });

  select.addEventListener('change', loadLevel);
  jsonToggle.addEventListener('click', () => setJsonVisibility(!jsonVisible));
  replayButton.addEventListener('click', () => {
    renderReplayPlayer();
    solutionOutput.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  loadLevel();
})();
