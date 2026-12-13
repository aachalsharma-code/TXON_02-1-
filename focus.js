(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  const FOCUS_CIRCUMFERENCE = 2 * Math.PI * 106; // r = 106 -> ~666.02

  function init(app) {
    const { store, utils } = app;

    let mode = 'focus'; // 'focus' | 'short' | 'long'
    let totalSeconds = 25 * 60;
    let remainingSeconds = totalSeconds;
    let intervalId = null;
    let selectedTaskId = '';

    const modeTabs = document.querySelectorAll('[data-focus-mode]');
    const ringFillEl = document.getElementById('focus-ring-fill');
    const phaseLabelEl = document.getElementById('focus-phase-label');
    const timeDisplayEl = document.getElementById('focus-time-display');
    const selectedTaskTitleEl = document.getElementById('focus-selected-task-title');
    const taskSelectEl = document.getElementById('focus-task-select');

    const startBtn = document.getElementById('focus-start-btn');
    const pauseBtn = document.getElementById('focus-pause-btn');
    const resetBtn = document.getElementById('focus-reset-btn');

    const customWorkEl = document.getElementById('focus-custom-work');
    const customShortEl = document.getElementById('focus-custom-short');
    const customLongEl = document.getElementById('focus-custom-long');
    const applyCustomBtn = document.getElementById('focus-apply-custom-btn');

    const todayMinEl = document.getElementById('focus-today-minutes');
    const sessionCountEl = document.getElementById('focus-session-count');
    const historyListEl = document.getElementById('focus-history-list');
    const runningDotEl = document.getElementById('focus-running-dot');

    ringFillEl.style.strokeDasharray = `${FOCUS_CIRCUMFERENCE}`;

    function getModeMinutes(m) {
      const s = store.getState().settings;
      if (m === 'short') return s.shortBreakMinutes || 5;
      if (m === 'long') return s.longBreakMinutes || 15;
      return s.focusMinutes || 25;
    }

    function syncDurationFromSettings(resetIfIdle = true) {
      const s = store.getState().settings;
      customWorkEl.value = s.focusMinutes;
      customShortEl.value = s.shortBreakMinutes;
      customLongEl.value = s.longBreakMinutes;

      if (!intervalId && resetIfIdle) {
        totalSeconds = getModeMinutes(mode) * 60;
        remainingSeconds = totalSeconds;
        updateTimerUi();
      }
    }

    modeTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        if (intervalId) pauseTimer();
        mode = tab.dataset.focusMode;
        modeTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        totalSeconds = getModeMinutes(mode) * 60;
        remainingSeconds = totalSeconds;
        updateTimerUi();
      });
    });

    taskSelectEl.addEventListener('change', () => {
      selectedTaskId = taskSelectEl.value;
      updateSelectedTaskBanner();
    });

    startBtn.addEventListener('click', startTimer);
    pauseBtn.addEventListener('click', pauseTimer);
    resetBtn.addEventListener('click', resetTimer);

    applyCustomBtn.addEventListener('click', () => {
      const st = store.getState();
      const clamp = (v, min, max, fb) => {
        const n = Number.parseInt(v, 10);
        return Number.isNaN(n) ? fb : Math.min(Math.max(n, min), max);
      };
      st.settings.focusMinutes = clamp(customWorkEl.value, 1, 120, 25);
      st.settings.shortBreakMinutes = clamp(customShortEl.value, 1, 60, 5);
      st.settings.longBreakMinutes = clamp(customLongEl.value, 1, 60, 15);
      store.save(true);
      if (intervalId) pauseTimer();
      totalSeconds = getModeMinutes(mode) * 60;
      remainingSeconds = totalSeconds;
      updateTimerUi();
      utils.showToast('Focus timer durations updated.');
    });

    function startTimer() {
      if (intervalId) return;
      startBtn.disabled = true;
      pauseBtn.disabled = false;
      runningDotEl.hidden = false;

      intervalId = window.setInterval(() => {
        remainingSeconds -= 1;
        updateTimerUi();
        if (remainingSeconds <= 0) {
          completeSession();
        }
      }, 1000);
    }

    function pauseTimer() {
      if (intervalId) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      startBtn.disabled = false;
      pauseBtn.disabled = true;
      runningDotEl.hidden = true;
    }

    function resetTimer() {
      pauseTimer();
      totalSeconds = getModeMinutes(mode) * 60;
      remainingSeconds = totalSeconds;
      updateTimerUi();
    }

    function completeSession() {
      pauseTimer();
      const state = store.getState();
      if (state.settings.soundEnabled) {
        utils.playGentleChime();
      }

      if (mode === 'focus') {
        const task = state.tasks.find((t) => t.id === selectedTaskId);
        const minutes = getModeMinutes('focus');
        state.focusSessions.unshift({
          id: utils.createId('foc'),
          taskId: task ? task.id : '',
          taskTitle: task ? task.title : 'Free focus session',
          minutes,
          completedAt: new Date().toISOString(),
        });
        store.awardXp(30);
        store.evaluateAchievements(true);
        store.save(true);
        utils.showToast(`Focus session complete (${minutes}m)! +30 XP`);
      } else {
        utils.showToast('Break complete. Ready to return to focus.');
      }

      totalSeconds = getModeMinutes(mode) * 60;
      remainingSeconds = totalSeconds;
      updateTimerUi();
    }

    function updateTimerUi() {
      const mins = Math.floor(Math.max(remainingSeconds, 0) / 60);
      const secs = Math.max(remainingSeconds, 0) % 60;
      timeDisplayEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      const labels = {
        focus: 'Focus Session',
        short: 'Short Break',
        long: 'Long Break',
      };
      phaseLabelEl.textContent = labels[mode];

      const progress = totalSeconds > 0 ? (totalSeconds - remainingSeconds) / totalSeconds : 0;
      const offset = progress * FOCUS_CIRCUMFERENCE;
      ringFillEl.style.strokeDashoffset = `${offset}`;
    }

    function updateSelectedTaskBanner() {
      const task = store.getState().tasks.find((t) => t.id === selectedTaskId);
      selectedTaskTitleEl.textContent = task
        ? `${task.title} (${task.category})`
        : 'No task selected — free focus session';
    }

    function render() {
      const state = store.getState();
      const m = store.getDashboardMetrics();

      syncDurationFromSettings(false);
      if (!intervalId && remainingSeconds === totalSeconds) {
        totalSeconds = getModeMinutes(mode) * 60;
        remainingSeconds = totalSeconds;
      }
      updateTimerUi();

      // Populate active tasks selector
      const prevVal = selectedTaskId;
      taskSelectEl.textContent = '';
      const freeOpt = document.createElement('option');
      freeOpt.value = '';
      freeOpt.textContent = 'Free focus (no specific task)';
      taskSelectEl.appendChild(freeOpt);

      state.tasks
        .filter((t) => !t.archived && !t.completed)
        .forEach((task) => {
          const opt = document.createElement('option');
          opt.value = task.id;
          opt.textContent = `${task.title} [${task.priority}]`;
          taskSelectEl.appendChild(opt);
        });

      if (state.tasks.some((t) => t.id === prevVal && !t.archived)) {
        taskSelectEl.value = prevVal;
      } else {
        selectedTaskId = '';
        taskSelectEl.value = '';
      }
      updateSelectedTaskBanner();

      todayMinEl.textContent = `${m.focusTodayMinutes} min`;
      sessionCountEl.textContent = String(state.focusSessions.length);

      historyListEl.textContent = '';
      if (state.focusSessions.length === 0) {
        const li = document.createElement('li');
        li.className = 'glance-empty';
        li.textContent = 'Completed focus sessions will appear here.';
        historyListEl.appendChild(li);
      } else {
        state.focusSessions.slice(0, 6).forEach((s) => {
          const li = document.createElement('li');
          li.className = 'focus-history-item';
          const left = document.createElement('span');
          left.textContent = s.taskTitle;
          const right = document.createElement('span');
          right.className = 'task-created-time';
          right.textContent = `${s.minutes}m · ${utils.formatTimeOnly(s.completedAt)}`;
          li.append(left, right);
          historyListEl.appendChild(li);
        });
      }
    }

    return { render };
  }

  window.Daylist.views.focus = { init };
})();
