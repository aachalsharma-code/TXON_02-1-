(() => {
  'use strict';

  window.Daylist = window.Daylist || {};

  const APP_STORAGE_KEY = 'daylist_workspace_v2';
  const LEGACY_TASKS_KEY = 'daylist_tasks_v1';

  const VALID_PRIORITIES = ['high', 'medium', 'low'];
  const VALID_CATEGORIES = ['Personal', 'College', 'Work', 'Health', 'Shopping', 'Other'];
  const VALID_NOTE_CATEGORIES = ['Personal', 'Study', 'Work', 'Ideas', 'Journal'];
  const VALID_HABIT_CATEGORIES = ['Wellness', 'Study', 'Mindfulness', 'Health', 'Routine'];

  const LEVEL_TITLES = [
    'Beginner',
    'Mindful Planner',
    'Steady Builder',
    'Focused Mind',
    'Daily Architect',
    'Crafted Master',
  ];

  const ACHIEVEMENTS_CATALOG = [
    {
      id: 'first_step',
      title: 'First Step',
      description: 'Complete your very first task.',
      icon: '✦',
    },
    {
      id: 'getting_consistent',
      title: 'Getting Consistent',
      description: 'Maintain a 3-day task completion streak.',
      icon: '◈',
    },
    {
      id: 'productivity_pro',
      title: 'Productivity Pro',
      description: 'Complete 50 tasks across your planner.',
      icon: '❖',
    },
    {
      id: 'focus_master',
      title: 'Focus Master',
      description: 'Complete 10 Pomodoro focus sessions.',
      icon: '◎',
    },
    {
      id: 'perfect_day',
      title: 'Perfect Day',
      description: 'Complete all tasks scheduled for today (at least 1).',
      icon: '✧',
    },
    {
      id: 'habit_builder',
      title: 'Habit Builder',
      description: 'Log 7 total daily habit check-ins.',
      icon: '❀',
    },
    {
      id: 'note_keeper',
      title: 'Note Keeper',
      description: 'Write and save 3 personal notes.',
      icon: '✎',
    },
    {
      id: 'deep_work',
      title: 'Deep Work',
      description: 'Accumulate 120 minutes of total focus time.',
      icon: '⧖',
    },
    {
      id: 'organizer',
      title: 'Thoughtful Organizer',
      description: 'Create a task with subtasks and a due date.',
      icon: '▤',
    },
  ];

  const DEFAULT_STATE = {
    version: 2,
    tasks: [],
    habits: [],
    notes: [],
    focusSessions: [],
    xp: 0,
    unlockedAchievements: {},
    settings: {
      displayName: 'Planner',
      themeMode: 'light',
      accentTheme: 'forest',
      dailyTaskGoal: 5,
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      remindersEnabled: true,
      soundEnabled: true,
    },
  };

  let state = null;
  const listeners = new Set();

  function cloneDefault() {
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function normalizeTask(raw, idx = 0) {
    if (!raw || typeof raw.title !== 'string') return null;
    const subtasks = Array.isArray(raw.subtasks)
      ? raw.subtasks
          .filter((s) => s && typeof s.title === 'string' && s.title.trim())
          .map((s) => ({
            id: typeof s.id === 'string' ? s.id : window.Daylist.utils.createId('sub'),
            title: s.title.trim(),
            completed: Boolean(s.completed),
          }))
      : [];

    const completed = Boolean(raw.completed);
    return {
      id: typeof raw.id === 'string' ? raw.id : window.Daylist.utils.createId('task'),
      title: raw.title.trim(),
      description: typeof raw.description === 'string' ? raw.description : '',
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      priority: VALID_PRIORITIES.includes(raw.priority) ? raw.priority : 'medium',
      category: VALID_CATEGORIES.includes(raw.category) ? raw.category : 'Personal',
      dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : '',
      dueTime: typeof raw.dueTime === 'string' ? raw.dueTime : '',
      estimatedMinutes:
        Number.isFinite(Number(raw.estimatedMinutes)) && Number(raw.estimatedMinutes) > 0
          ? Number(raw.estimatedMinutes)
          : null,
      subtasks,
      completed,
      completedAt:
        typeof raw.completedAt === 'string'
          ? raw.completedAt
          : completed
          ? new Date().toISOString()
          : null,
      favourite: Boolean(raw.favourite),
      archived: Boolean(raw.archived),
      order: typeof raw.order === 'number' ? raw.order : idx,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      xpAwarded: Boolean(raw.xpAwarded),
    };
  }

  function normalizeHabit(raw) {
    if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;
    const history = {};
    if (raw.history && typeof raw.history === 'object') {
      Object.keys(raw.history).forEach((dateKey) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && raw.history[dateKey]) {
          history[dateKey] = true;
        }
      });
    }
    return {
      id: typeof raw.id === 'string' ? raw.id : window.Daylist.utils.createId('hab'),
      name: raw.name.trim(),
      category: VALID_HABIT_CATEGORIES.includes(raw.category) ? raw.category : 'Wellness',
      history,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    };
  }

  function normalizeNote(raw) {
    if (!raw || typeof raw.id !== 'string') return null;
    return {
      id: raw.id,
      title: typeof raw.title === 'string' ? raw.title : 'Untitled note',
      body: typeof raw.body === 'string' ? raw.body : '',
      category: VALID_NOTE_CATEGORIES.includes(raw.category) ? raw.category : 'Personal',
      pinned: Boolean(raw.pinned),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    };
  }

  function normalizeFocusSession(raw) {
    if (!raw || typeof raw.completedAt !== 'string') return null;
    const minutes = Number(raw.minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) return null;
    return {
      id: typeof raw.id === 'string' ? raw.id : window.Daylist.utils.createId('foc'),
      taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
      taskTitle: typeof raw.taskTitle === 'string' ? raw.taskTitle : 'Free focus session',
      minutes,
      completedAt: raw.completedAt,
    };
  }

  function normalizeState(raw) {
    const next = cloneDefault();
    if (!raw || typeof raw !== 'object') return next;

    if (Array.isArray(raw.tasks)) {
      next.tasks = raw.tasks.map((t, idx) => normalizeTask(t, idx)).filter(Boolean);
    }
    if (Array.isArray(raw.habits)) {
      next.habits = raw.habits.map(normalizeHabit).filter(Boolean);
    }
    if (Array.isArray(raw.notes)) {
      next.notes = raw.notes.map(normalizeNote).filter(Boolean);
    }
    if (Array.isArray(raw.focusSessions)) {
      next.focusSessions = raw.focusSessions.map(normalizeFocusSession).filter(Boolean);
    }

    next.xp = Number.isFinite(Number(raw.xp)) && Number(raw.xp) >= 0 ? Number(raw.xp) : 0;

    if (raw.unlockedAchievements && typeof raw.unlockedAchievements === 'object') {
      Object.keys(raw.unlockedAchievements).forEach((k) => {
        if (typeof raw.unlockedAchievements[k] === 'string') {
          next.unlockedAchievements[k] = raw.unlockedAchievements[k];
        }
      });
    }

    if (raw.settings && typeof raw.settings === 'object') {
      const s = raw.settings;
      next.settings.displayName =
        typeof s.displayName === 'string' && s.displayName.trim() ? s.displayName.trim() : 'Planner';
      next.settings.themeMode = s.themeMode === 'dark' ? 'dark' : 'light';
      next.settings.accentTheme = ['forest', 'sage', 'terracotta'].includes(s.accentTheme)
        ? s.accentTheme
        : 'forest';
      next.settings.dailyTaskGoal = clampInt(s.dailyTaskGoal, 1, 30, 5);
      next.settings.focusMinutes = clampInt(s.focusMinutes, 1, 120, 25);
      next.settings.shortBreakMinutes = clampInt(s.shortBreakMinutes, 1, 60, 5);
      next.settings.longBreakMinutes = clampInt(s.longBreakMinutes, 1, 60, 15);
      next.settings.remindersEnabled = s.remindersEnabled !== false;
      next.settings.soundEnabled = s.soundEnabled !== false;
    }

    return next;
  }

  function clampInt(val, min, max, fallback) {
    const num = Number.parseInt(val, 10);
    if (Number.isNaN(num)) return fallback;
    return Math.min(Math.max(num, min), max);
  }

  function load() {
    try {
      const rawV2 = localStorage.getItem(APP_STORAGE_KEY);
      if (rawV2) {
        state = normalizeState(JSON.parse(rawV2));
      } else {
        state = cloneDefault();
        // Migrate legacy v1 tasks if present
        const legacyRaw = localStorage.getItem(LEGACY_TASKS_KEY);
        if (legacyRaw) {
          const parsedLegacy = JSON.parse(legacyRaw);
          if (Array.isArray(parsedLegacy)) {
            state.tasks = parsedLegacy
              .map((t, idx) => normalizeTask(t, idx))
              .filter(Boolean);
            state.xp = state.tasks.filter((t) => t.completed).length * 20;
            state.tasks.forEach((t) => {
              if (t.completed) t.xpAwarded = true;
            });
          }
        }
        save(false);
      }
    } catch {
      state = cloneDefault();
    }
    applyThemeSettings();
    evaluateAchievements(false);
    return state;
  }

  function save(notify = true) {
    try {
      localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(state));
    } catch {
      window.Daylist.utils.showToast('Storage quota reached; unable to save.', { variant: 'warning' });
    }
    if (notify) {
      emit();
    }
  }

  function emit() {
    listeners.forEach((fn) => fn(state));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function applyThemeSettings() {
    const { themeMode, accentTheme } = state.settings;
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.setAttribute('data-accent', accentTheme);
  }

  // Calculations: Streaks, Productivity Score, XP Levels
  function getTaskStreak() {
    const completedDates = new Set();
    state.tasks.forEach((t) => {
      if (t.completed && t.completedAt) {
        const d = new Date(t.completedAt);
        if (!Number.isNaN(d.getTime())) {
          completedDates.add(window.Daylist.utils.getLocalIsoFromDate(d));
        }
      }
    });

    let streak = 0;
    const today = window.Daylist.utils.getLocalIsoDate(0);
    const yesterday = window.Daylist.utils.getLocalIsoDate(-1);

    let offset = 0;
    if (completedDates.has(today)) {
      offset = 0;
    } else if (completedDates.has(yesterday)) {
      offset = 1;
    } else {
      return 0;
    }

    while (completedDates.has(window.Daylist.utils.getLocalIsoDate(-offset))) {
      streak += 1;
      offset += 1;
    }
    return streak;
  }

  function getHabitStreak(habit) {
    const today = window.Daylist.utils.getLocalIsoDate(0);
    const yesterday = window.Daylist.utils.getLocalIsoDate(-1);
    let offset = 0;
    if (habit.history[today]) {
      offset = 0;
    } else if (habit.history[yesterday]) {
      offset = 1;
    } else {
      return 0;
    }

    let streak = 0;
    while (habit.history[window.Daylist.utils.getLocalIsoDate(-offset)]) {
      streak += 1;
      offset += 1;
    }
    return streak;
  }

  function getLevelInfo() {
    const xp = state.xp;
    const level = Math.floor(xp / 100) + 1;
    const xpInLevel = xp % 100;
    const title = LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
    return {
      xp,
      level,
      xpInLevel,
      xpNeeded: 100 - xpInLevel,
      progressPct: xpInLevel,
      title,
    };
  }

  function getDashboardMetrics() {
    const today = window.Daylist.utils.getLocalIsoDate(0);
    const activeTasks = state.tasks.filter((t) => !t.archived);
    const total = activeTasks.length;
    const completed = activeTasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const overdue = activeTasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).length;
    const completionPct = total === 0 ? 0 : Math.round((completed / total) * 100);

    const completedToday = state.tasks.filter((t) => {
      if (!t.completed || !t.completedAt) return false;
      const d = new Date(t.completedAt);
      return !Number.isNaN(d.getTime()) && window.Daylist.utils.getLocalIsoFromDate(d) === today;
    }).length;

    const focusTodayMinutes = state.focusSessions
      .filter((s) => {
        const d = new Date(s.completedAt);
        return !Number.isNaN(d.getTime()) && window.Daylist.utils.getLocalIsoFromDate(d) === today;
      })
      .reduce((acc, s) => acc + s.minutes, 0);

    const habitsTotal = state.habits.length;
    const habitsDoneToday = state.habits.filter((h) => h.history[today]).length;

    // Productivity Score (0-100): Goal progress (50) + Habit progress (25) + Focus (25)
    const goalTarget = state.settings.dailyTaskGoal || 5;
    const goalScore = Math.min(completedToday / goalTarget, 1) * 50;
    const habitScore = habitsTotal > 0 ? (habitsDoneToday / habitsTotal) * 25 : (completedToday > 0 ? 15 : 0);
    const focusScore = Math.min(focusTodayMinutes / 50, 1) * 25;
    const productivityScore = Math.round(goalScore + habitScore + focusScore);

    return {
      today,
      total,
      completed,
      pending,
      overdue,
      completionPct,
      completedToday,
      focusTodayMinutes,
      habitsTotal,
      habitsDoneToday,
      productivityScore,
      streak: getTaskStreak(),
      goalTarget,
    };
  }

  function awardXp(amount) {
    state.xp = Math.max(0, state.xp + amount);
  }

  function evaluateAchievements(notifyUnlock = true) {
    const today = window.Daylist.utils.getLocalIsoDate(0);
    const totalCompleted = state.tasks.filter((t) => t.completed).length;
    const streak = getTaskStreak();
    const focusCount = state.focusSessions.length;
    const focusTotalMin = state.focusSessions.reduce((a, s) => a + s.minutes, 0);
    const todayScheduled = state.tasks.filter((t) => !t.archived && t.dueDate === today);
    const perfectDay = todayScheduled.length > 0 && todayScheduled.every((t) => t.completed);
    const habitChecks = state.habits.reduce((acc, h) => acc + Object.keys(h.history).length, 0);
    const notesCount = state.notes.length;
    const hasOrganizedTask = state.tasks.some((t) => t.subtasks.length > 0 && Boolean(t.dueDate));

    const checks = {
      first_step: totalCompleted >= 1,
      getting_consistent: streak >= 3,
      productivity_pro: totalCompleted >= 50,
      focus_master: focusCount >= 10,
      perfect_day: perfectDay,
      habit_builder: habitChecks >= 7,
      note_keeper: notesCount >= 3,
      deep_work: focusTotalMin >= 120,
      organizer: hasOrganizedTask,
    };

    let newlyUnlocked = [];
    Object.keys(checks).forEach((achId) => {
      if (checks[achId] && !state.unlockedAchievements[achId]) {
        state.unlockedAchievements[achId] = new Date().toISOString();
        awardXp(50);
        const info = ACHIEVEMENTS_CATALOG.find((a) => a.id === achId);
        if (info) newlyUnlocked.push(info);
      }
    });

    if (newlyUnlocked.length > 0 && notifyUnlock) {
      save(false);
      newlyUnlocked.forEach((ach) => {
        window.Daylist.utils.showToast(`Achievement unlocked: ${ach.title} (+50 XP)`);
      });
    }
  }

  // Backup Export / Import / Reset
  function exportBackupJson() {
    return JSON.stringify(
      {
        app: 'DAYLIST',
        exportedAt: new Date().toISOString(),
        data: state,
      },
      null,
      2
    );
  }

  function importBackupJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    const payload = parsed && parsed.data ? parsed.data : parsed;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.tasks)) {
      throw new Error('Invalid DAYLIST backup file.');
    }
    state = normalizeState(payload);
    applyThemeSettings();
    evaluateAchievements(false);
    save(true);
  }

  function resetAllData() {
    state = cloneDefault();
    applyThemeSettings();
    save(true);
  }

  window.Daylist.store = {
    VALID_PRIORITIES,
    VALID_CATEGORIES,
    VALID_NOTE_CATEGORIES,
    VALID_HABIT_CATEGORIES,
    ACHIEVEMENTS_CATALOG,
    load,
    save,
    emit,
    subscribe,
    getState: () => state,
    applyThemeSettings,
    getTaskStreak,
    getHabitStreak,
    getLevelInfo,
    getDashboardMetrics,
    awardXp,
    evaluateAchievements,
    exportBackupJson,
    importBackupJson,
    resetAllData,
  };
})();
