/* ============================================================
   script.js — TimerX Multi Timer App
   ============================================================ */

/* ─────────────────────────────────────────────────────────────
   STATE
   Each timer object: { id, label, total, remaining, intervalId }
───────────────────────────────────────────────────────────── */
const timers = {};  // keyed by timer id
let nextId = 1;     // auto-increment id counter

/* ─────────────────────────────────────────────────────────────
   DOM REFERENCES
───────────────────────────────────────────────────────────── */
const hoursInput   = document.getElementById('hours');
const minutesInput = document.getElementById('minutes');
const secondsInput = document.getElementById('seconds');
const nameInput    = document.getElementById('timerName');
const startBtn     = document.getElementById('startBtn');
const errorMsg     = document.getElementById('errorMsg');
const timersGrid   = document.getElementById('timersGrid');
const emptyState   = document.getElementById('emptyState');
const timerCount   = document.getElementById('timerCount');

/* ─────────────────────────────────────────────────────────────
   AUDIO ALERT
   Uses Web Audio API — no external audio files required.
   Plays three ascending beeps when a timer reaches zero.
───────────────────────────────────────────────────────────── */
function playAlertSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Play 3 ascending beeps with slight delays
    [0, 0.22, 0.44].forEach((delay, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.value = 880 + i * 220; // 880Hz, 1100Hz, 1320Hz

      // Envelope: quick attack, short decay
      gain.gain.setValueAtTime(0, ctx.currentTime + delay);
      gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.35);

      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.4);
    });
  } catch (e) {
    // Silently fail if Web Audio API is unavailable
    console.warn('Audio alert unavailable:', e);
  }
}

/* ─────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────── */

/**
 * Zero-pad a number to at least 2 digits.
 * @param {number} n
 * @returns {string}
 */
function pad(n) {
  return String(Math.max(0, n)).padStart(2, '0');
}

/**
 * Convert total seconds to a HH:MM:SS or MM:SS string.
 * Hours are omitted when zero.
 * @param {number} totalSeconds
 * @returns {string}
 */
function formatTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0
    ? `${pad(h)}:${pad(m)}:${pad(s)}`
    : `${pad(m)}:${pad(s)}`;
}

/**
 * Clamp an <input type="number"> value between min and max.
 * @param {HTMLInputElement} input
 * @param {number} min
 * @param {number} max
 */
function clampInput(input, min, max) {
  let v = parseInt(input.value, 10);
  if (isNaN(v) || v < min) v = min;
  if (v > max) v = max;
  input.value = v;
}

/**
 * Escape special HTML characters to prevent XSS in innerHTML.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Return the current local time as a short HH:MM string.
 * @returns {string}
 */
function currentTimeString() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Update the count badge and toggle the empty state message.
 */
function updateCountBadge() {
  const count = Object.keys(timers).length;
  timerCount.textContent = count;
  emptyState.style.display = count === 0 ? 'block' : 'none';
}

/* ─────────────────────────────────────────────────────────────
   START TIMER
   Reads input values, validates, creates a timer state object,
   builds the card DOM, and kicks off a setInterval tick.
───────────────────────────────────────────────────────────── */
function startTimer() {
  // Clamp all inputs to valid ranges before reading
  clampInput(hoursInput,   0, 99);
  clampInput(minutesInput, 0, 59);
  clampInput(secondsInput, 0, 59);

  const h = parseInt(hoursInput.value,   10) || 0;
  const m = parseInt(minutesInput.value, 10) || 0;
  const s = parseInt(secondsInput.value, 10) || 0;
  const total = h * 3600 + m * 60 + s;

  // Validate: must be at least 1 second
  if (total <= 0) {
    errorMsg.classList.add('visible');
    [hoursInput, minutesInput, secondsInput].forEach(el => {
      el.classList.add('error');
      setTimeout(() => el.classList.remove('error'), 600);
    });
    return;
  }
  errorMsg.classList.remove('visible');

  const id    = nextId++;
  const label = nameInput.value.trim() || `Timer ${id}`;

  // Store timer state
  timers[id] = {
    id,
    label,
    total,
    remaining: total,
    intervalId: null,
  };

  // Build and insert the card
  const card = createTimerCard(id, label, total);
  emptyState.style.display = 'none';
  timersGrid.appendChild(card);

  // Start the countdown interval (fires every 1 second)
  timers[id].intervalId = setInterval(() => tickTimer(id), 1000);

  updateCountBadge();

  // Reset input fields
  hoursInput.value   = 0;
  minutesInput.value = 0;
  secondsInput.value = 0;
  nameInput.value    = '';
}

/* ─────────────────────────────────────────────────────────────
   TICK TIMER
   Called every second by setInterval. Decrements the remaining
   time and updates the card, or triggers the end state.
───────────────────────────────────────────────────────────── */
function tickTimer(id) {
  const timer = timers[id];
  if (!timer) return;

  timer.remaining--;

  const card = document.getElementById(`timer-${id}`);
  if (!card) return;

  if (timer.remaining <= 0) {
    // ── Timer ended ──────────────────────────────────────────
    clearInterval(timer.intervalId);
    timer.intervalId = null;
    timer.remaining  = 0;

    // Switch to "Timer End Display Design"
    card.querySelector('.timer-display').textContent       = '00:00';
    card.querySelector('.timer-progress').style.width      = '0%';
    card.querySelector('.timer-meta').textContent          = `Set for ${formatTime(timer.total)}`;
    card.classList.remove('active');
    card.classList.add('ended');

    // Play audio alert
    playAlertSound();

  } else {
    // ── Update live countdown ─────────────────────────────────
    const pct = (timer.remaining / timer.total) * 100;
    card.querySelector('.timer-display').textContent  = formatTime(timer.remaining);
    card.querySelector('.timer-progress').style.width = pct + '%';
  }
}

/* ─────────────────────────────────────────────────────────────
   STOP TIMER
   Clears the interval, removes the timer from state, and
   animates the card out of the DOM.
───────────────────────────────────────────────────────────── */
function stopTimer(id) {
  const timer = timers[id];
  if (!timer) return;

  // Stop the countdown
  clearInterval(timer.intervalId);
  delete timers[id];

  // Animate card removal
  const card = document.getElementById(`timer-${id}`);
  if (card) {
    card.style.animation = 'remove 0.25s ease forwards';
    setTimeout(() => {
      card.remove();
      updateCountBadge();
    }, 260);
  }
}

/* ─────────────────────────────────────────────────────────────
   CREATE TIMER CARD
   Builds the article element for a single active timer and
   wires up its Stop button.
───────────────────────────────────────────────────────────── */
function createTimerCard(id, label, total) {
  const card = document.createElement('article');
  card.className = 'timer-card active';
  card.id = `timer-${id}`;
  card.setAttribute('aria-label', `Timer: ${label}`);

  card.innerHTML = `
    <!-- Shrinking progress bar across the top -->
    <div class="timer-progress" style="width:100%" aria-hidden="true"></div>

    <!-- "Complete" badge — hidden until timer ends (CSS .ended class shows it) -->
    <div class="done-label" aria-live="polite">
      <span class="pulse-dot" aria-hidden="true"></span>
      Complete
    </div>

    <!-- User-defined or auto-generated label -->
    <div class="timer-label">${escapeHtml(label)}</div>

    <!-- Big countdown display -->
    <div class="timer-display" aria-live="polite">${formatTime(total)}</div>

    <!-- Meta info row -->
    <p class="timer-meta">Started at ${currentTimeString()}</p>

    <!-- Stop / cancel button -->
    <button class="btn-stop" type="button" data-id="${id}" aria-label="Stop timer ${escapeHtml(label)}">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="2"/>
      </svg>
      Stop Timer
    </button>
  `;

  // Attach stop button listener
  card.querySelector('.btn-stop').addEventListener('click', () => stopTimer(id));

  return card;
}

/* ─────────────────────────────────────────────────────────────
   EVENT LISTENERS
───────────────────────────────────────────────────────────── */

// Start button click
startBtn.addEventListener('click', startTimer);

// Allow pressing Enter from any input field to start a timer
[hoursInput, minutesInput, secondsInput, nameInput].forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') startTimer();
  });
});

// Auto-advance focus: once 2 digits are typed in hours → jump to minutes, etc.
hoursInput.addEventListener('input', () => {
  if (hoursInput.value.length >= 2) minutesInput.focus();
});
minutesInput.addEventListener('input', () => {
  if (minutesInput.value.length >= 2) secondsInput.focus();
});

// Clear the validation error message as soon as the user edits an input
[hoursInput, minutesInput, secondsInput].forEach(el => {
  el.addEventListener('input', () => errorMsg.classList.remove('visible'));
});

/* ─────────────────────────────────────────────────────────────
   INIT
───────────────────────────────────────────────────────────── */
updateCountBadge();