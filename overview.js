(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  const RING_CIRCUMFERENCE = 2 * Math.PI * 40; // r = 40 -> ~251.33

  const QUOTES = [
    {
      text: '“Simplicity is about subtracting the obvious and adding the meaningful.”',
      author: '— John Maeda',
    },
    {
      text: '“How we spend our days is, of course, how we spend our lives.”',
      author: '— Annie Dillard',
    },
    {
      text: '“Little by little, one travels far.”',
      author: '— J.R.R. Tolkien',
    },
    {
      text: '“Discipline is choosing between what you want now and what you want most.”',
      author: '— Abraham Lincoln',
    },
    {
      text: '“Do not rush; quiet consistency shapes lasting work.”',
      author: '— Daily Note',
    },
    {
      text: '“You do not rise to the level of your goals. You fall to the level of your systems.”',
      author: '— James Clear',
    },
  ];

  let quoteIdx = 0;
  let lastWasComplete = false;
  let celebrationTimer = null;

  function init(app) {
    const { store } = app;

    const ringFillEl = document.getElementById('progress-ring-fill');
    const ringWrapEl = document.getElementById('progress-ring-wrap');
    const pctEl = document.getElementById('overview-completion-pct');
    const ratioEl = document.getElementById('overview-progress-ratio');
    const trackEl = document.getElementById('overview-progress-track');
    const fillEl = document.getElementById('overview-progress-fill');
    const captionEl = document.getElementById('overview-progress-caption');

    const statTotalEl = document.getElementById('dash-stat-total');
    const statCompletedEl = document.getElementById('dash-stat-completed');
    const statPendingEl = document.getElementById('dash-stat-pending');
    const statOverdueEl = document.getElementById('dash-stat-overdue');
    const statScoreEl = document.getElementById('dash-stat-score');
    const statStreakEl = document.getElementById('dash-stat-streak');

    const glanceDueTodayEl = document.getElementById('glance-due-today');
    const glanceHabitsTodayEl = document.getElementById('glance-habits-today');
    const glanceFocusTodayEl = document.getElementById('glance-focus-today');
    const glanceTaskListEl = document.getElementById('glance-task-list');
    const glanceHabitListEl = document.getElementById('glance-habit-list');

    const goalBadgeEl = document.getElementById('goal-status-badge');
    const goalDescEl = document.getElementById('goal-description');
    const goalFillEl = document.getElementById('daily-goal-fill');
    const levelSummaryEl = document.getElementById('overview-level-summary');

    const welcomeMsgEl = document.getElementById('overview-welcome-msg');
    const quoteCardEl = document.querySelector('.quote-card');
    const quoteTextEl = document.getElementById('quote-text');
    const quoteAuthorEl = document.getElementById('quote-author');
    const quoteRefreshBtn = document.getElementById('quote-refresh-btn');

    ringFillEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;

    const dayIdx = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    quoteIdx = dayIdx % QUOTES.length;
    applyQuote();

    function applyQuote() {
      const q = QUOTES[quoteIdx];
      quoteTextEl.textContent = q.text;
      quoteAuthorEl.textContent = q.author;
    }

    quoteRefreshBtn.addEventListener('click', () => {
      quoteIdx = (quoteIdx + 1) % QUOTES.length;
      quoteCardEl.classList.add('is-fading');
      window.setTimeout(() => {
        applyQuote();
        quoteCardEl.classList.remove('is-fading');
      }, 180);
    });

    document.getElementById('overview-add-task-cta').addEventListener('click', () => {
      app.navigateTo('tasks');
      window.setTimeout(() => {
        const input = document.getElementById('task-title-input');
        if (input) input.focus();
      }, 60);
    });

    document.getElementById('overview-start-focus-cta').addEventListener('click', () => {
      app.navigateTo('focus');
    });

    document.querySelectorAll('[data-jump-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.navigateTo(btn.dataset.jumpSection);
      });
    });

    // Quick toggle from Your Day at a Glance
    glanceTaskListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-glance-toggle-task]');
      if (!btn) return;
      app.views.tasks.toggleTaskById(btn.dataset.glanceToggleTask);
    });

    glanceHabitListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-glance-toggle-habit]');
      if (!btn) return;
      app.views.habits.toggleTodayById(btn.dataset.glanceToggleHabit);
    });

    function render() {
      const state = store.getState();
      const m = store.getDashboardMetrics();
      const lvl = store.getLevelInfo();
      const { utils } = app;

      welcomeMsgEl.textContent = `Welcome back, ${state.settings.displayName}. You have ${m.pending} pending ${m.pending === 1 ? 'task' : 'tasks'} and ${m.habitsTotal - m.habitsDoneToday} habits remaining today.`;

      pctEl.textContent = `${m.completionPct}%`;
      ratioEl.textContent = `${m.completed} / ${m.total} ${m.total === 1 ? 'task' : 'tasks'}`;
      fillEl.style.width = `${m.completionPct}%`;
      trackEl.setAttribute('aria-valuenow', String(m.completionPct));

      const offset = RING_CIRCUMFERENCE - (m.completionPct / 100) * RING_CIRCUMFERENCE;
      ringFillEl.style.strokeDashoffset = `${offset}`;

      if (m.total === 0 || m.completionPct === 0) {
        captionEl.textContent = "A fresh start. Let's begin!";
      } else if (m.completionPct < 50) {
        captionEl.textContent = "You're getting somewhere!";
      } else if (m.completionPct < 75) {
        captionEl.textContent = 'Halfway there. Keep going!';
      } else if (m.completionPct < 100) {
        captionEl.textContent = "Almost there. You've got this!";
      } else {
        captionEl.textContent = 'Everything is done. Take a breath.';
      }

      const isNowComplete = m.total > 0 && m.completionPct === 100;
      if (isNowComplete && !lastWasComplete) {
        ringWrapEl.classList.remove('is-celebrating');
        void ringWrapEl.offsetWidth;
        ringWrapEl.classList.add('is-celebrating');
        window.clearTimeout(celebrationTimer);
        celebrationTimer = window.setTimeout(() => {
          ringWrapEl.classList.remove('is-celebrating');
        }, 1000);
      }
      lastWasComplete = isNowComplete;

      utils.animateValue(statTotalEl, m.total);
      utils.animateValue(statCompletedEl, m.completed);
      utils.animateValue(statPendingEl, m.pending);
      utils.animateValue(statOverdueEl, m.overdue);
      utils.animateValue(statScoreEl, m.productivityScore);
      statStreakEl.textContent = `${m.streak}d`;

      // Daily Goal Tracker
      const goalPct = Math.min(Math.round((m.completedToday / m.goalTarget) * 100), 100);
      goalBadgeEl.textContent = `${m.completedToday} / ${m.goalTarget}`;
      goalFillEl.style.width = `${goalPct}%`;
      goalDescEl.textContent =
        m.completedToday >= m.goalTarget
          ? `Goal achieved! You completed ${m.completedToday} tasks today.`
          : `Complete ${m.goalTarget - m.completedToday} more ${m.goalTarget - m.completedToday === 1 ? 'task' : 'tasks'} today to reach your goal.`;
      levelSummaryEl.textContent = `Level ${lvl.level} (${lvl.title}) · ${lvl.xp} XP`;

      // Your Day at a Glance
      const todayTasks = state.tasks.filter((t) => !t.archived && t.dueDate === m.today);
      glanceDueTodayEl.textContent = String(todayTasks.length);
      glanceHabitsTodayEl.textContent = `${m.habitsDoneToday} / ${m.habitsTotal}`;
      glanceFocusTodayEl.textContent = `${m.focusTodayMinutes}m`;

      // Render top 4 priority / today tasks
      const glanceTasks = state.tasks
        .filter((t) => !t.archived)
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const aToday = a.dueDate === m.today ? 0 : 1;
          const bToday = b.dueDate === m.today ? 0 : 1;
          if (aToday !== bToday) return aToday - bToday;
          const pw = { high: 0, medium: 1, low: 2 };
          return (pw[a.priority] ?? 1) - (pw[b.priority] ?? 1);
        })
        .slice(0, 4);

      glanceTaskListEl.textContent = '';
      if (glanceTasks.length === 0) {
        const li = document.createElement('li');
        li.className = 'glance-empty';
        li.textContent = 'No active tasks scheduled yet.';
        glanceTaskListEl.appendChild(li);
      } else {
        glanceTasks.forEach((task) => {
          const li = document.createElement('li');
          li.className = `glance-row ${task.completed ? 'is-done' : ''}`;

          const left = document.createElement('div');
          left.className = 'glance-row-left';

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = task.completed;
          cb.dataset.glanceToggleTask = task.id;
          cb.setAttribute('aria-label', `Toggle ${task.title}`);

          const span = document.createElement('span');
          span.className = 'glance-row-text';
          span.textContent = task.title;

          left.append(cb, span);

          const tag = document.createElement('span');
          tag.className = `badge badge-priority-${task.priority}`;
          tag.textContent = task.priority;

          li.append(left, tag);
          glanceTaskListEl.appendChild(li);
        });
      }

      // Render today's habits
      glanceHabitListEl.textContent = '';
      if (state.habits.length === 0) {
        const li = document.createElement('li');
        li.className = 'glance-empty';
        li.textContent = 'No habits tracked yet. Visit Habits to add one.';
        glanceHabitListEl.appendChild(li);
      } else {
        state.habits.slice(0, 4).forEach((habit) => {
          const done = Boolean(habit.history[m.today]);
          const li = document.createElement('li');
          li.className = `glance-row ${done ? 'is-done' : ''}`;

          const left = document.createElement('div');
          left.className = 'glance-row-left';

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = done;
          cb.dataset.glanceToggleHabit = habit.id;
          cb.setAttribute('aria-label', `Toggle habit ${habit.name}`);

          const span = document.createElement('span');
          span.className = 'glance-row-text';
          span.textContent = habit.name;

          left.append(cb, span);

          const streak = store.getHabitStreak(habit);
          const meta = document.createElement('span');
          meta.className = 'task-created-time';
          meta.textContent = `${streak}d`;

          li.append(left, meta);
          glanceHabitListEl.appendChild(li);
        });
      }
    }

    return { render };
  }

  window.Daylist.views.overview = { init };
})();
