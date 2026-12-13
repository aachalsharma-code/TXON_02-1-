(() => {
  'use strict';

  function getDaylistContext() {
    const ns = window.Daylist || {};
    return {
      store: ns.store,
      utils: ns.utils,
      views: ns.views || {},
    };
  }

  const VALID_SECTIONS = [
    'overview',
    'tasks',
    'calendar',
    'focus',
    'habits',
    'notes',
    'analytics',
    'achievements',
    'settings',
  ];

  let activeSection = 'overview';
  const notifiedTaskIds = new Set();

  // Chrome Elements
  const sidebarEl = document.getElementById('app-sidebar');
  const sidebarBackdropEl = document.getElementById('sidebar-backdrop');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
  const navItems = document.querySelectorAll('.nav-item[data-section]');

  const sidebarLevelEl = document.getElementById('sidebar-level-badge');
  const sidebarXpTextEl = document.getElementById('sidebar-xp-text');
  const sidebarXpFillEl = document.getElementById('sidebar-xp-fill');
  const sidebarTaskBadgeEl = document.getElementById('nav-badge-tasks');
  const sidebarStreakEl = document.getElementById('sidebar-streak-value');
  const sidebarThemeToggle = document.getElementById('sidebar-theme-toggle');
  const sidebarThemeLabel = document.getElementById('sidebar-theme-label');

  const topbarGreetingEl = document.getElementById('topbar-greeting');
  const currentDateEl = document.getElementById('current-date');
  const liveClockEl = document.getElementById('live-clock');
  const overviewEditionEl = document.getElementById('overview-edition');

  const reminderBellBtn = document.getElementById('reminder-bell-btn');
  const reminderBadgeEl = document.getElementById('reminder-count-badge');
  const reminderPanelEl = document.getElementById('reminder-panel');
  const reminderListEl = document.getElementById('reminder-list');
  const enableBrowserNotifBtn = document.getElementById('enable-browser-notif-btn');

  const app = {
    store: null,
    utils: null,
    views: {},
    navigateTo,
    requestBrowserNotifications,
  };

  let initialized = false;

  function init() {
    if (initialized) return;
    const { store, utils, views } = getDaylistContext();
    if (!store || !utils || !views.overview || !views.tasks) {
      console.error('DAYLIST initialization failed: required modules are missing.', {
        hasStore: Boolean(store),
        hasUtils: Boolean(utils),
        views: Object.keys(views),
      });
      return;
    }

    initialized = true;
    app.store = store;
    app.utils = utils;

    store.load();

    // Initialize all 9 views
    app.views.overview = views.overview.init(app);
    app.views.tasks = views.tasks.init(app);
    app.views.calendar = views.calendar.init(app);
    app.views.focus = views.focus.init(app);
    app.views.habits = views.habits.init(app);
    app.views.notes = views.notes.init(app);
    app.views.analytics = views.analytics.init(app);
    app.views.achievements = views.achievements.init(app);
    app.views.settings = views.settings.init(app);

    bindNavigation();
    bindTopbarAndReminders();

    updateClockAndGreeting();
    window.setInterval(updateClockAndGreeting, 1000);
    window.setInterval(checkDueTimeNotifications, 30000);

    store.subscribe(() => {
      renderGlobalChrome();
      renderAllViews();
      refreshReminders(false);
    });

    const initialHash = window.location.hash.replace('#', '');
    if (VALID_SECTIONS.includes(initialHash)) {
      activeSection = initialHash;
    }

    renderGlobalChrome();
    renderAllViews();
    navigateTo(activeSection, false);
    refreshReminders(true);
  }

  function bindNavigation() {
    navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateTo(btn.dataset.section);
        closeMobileSidebar();
      });
    });

    document.querySelectorAll('[data-nav]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo(link.dataset.nav);
        closeMobileSidebar();
      });
    });

    mobileMenuBtn.addEventListener('click', openMobileSidebar);
    sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
    sidebarBackdropEl.addEventListener('click', closeMobileSidebar);

    window.addEventListener('resize', () => {
      if (window.innerWidth > 960) {
        closeMobileSidebar();
      }
    });

    sidebarThemeToggle.addEventListener('click', () => {
      const state = store.getState();
      state.settings.themeMode = state.settings.themeMode === 'dark' ? 'light' : 'dark';
      store.applyThemeSettings();
      store.save(true);
      utils.showToast(`Switched to ${state.settings.themeMode} mode.`);
    });

    window.addEventListener('hashchange', () => {
      const next = window.location.hash.replace('#', '');
      if (VALID_SECTIONS.includes(next) && next !== activeSection) {
        navigateTo(next, false);
      }
    });
  }

  function openMobileSidebar() {
    sidebarEl.classList.add('is-open');
    sidebarBackdropEl.hidden = false;
    mobileMenuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileSidebar() {
    sidebarEl.classList.remove('is-open');
    sidebarBackdropEl.hidden = true;
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function navigateTo(section, updateHash = true) {
    if (!VALID_SECTIONS.includes(section)) return;
    activeSection = section;

    if (updateHash) {
      try {
        window.history.replaceState(null, '', `#${section}`);
      } catch {
        // Ignore history restrictions in sandboxed/embedded frames
      }
    }

    navItems.forEach((btn) => {
      const current = btn.dataset.section === section;
      btn.classList.toggle('is-active', current);
      if (current) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    document.querySelectorAll('.workspace-view').forEach((sec) => {
      const current = sec.dataset.view === section;
      sec.hidden = !current;
      sec.classList.toggle('is-active', current);
    });

    if (app.views[section] && typeof app.views[section].render === 'function') {
      app.views[section].render();
    }
  }

  function renderAllViews() {
    Object.values(app.views).forEach((view) => {
      if (view && typeof view.render === 'function') {
        view.render();
      }
    });
  }

  function renderGlobalChrome() {
    const { store } = app;
    const state = store.getState();
    const m = store.getDashboardMetrics();
    const lvl = store.getLevelInfo();

    sidebarLevelEl.textContent = `Level ${lvl.level}`;
    sidebarXpTextEl.textContent = `${lvl.xp} XP`;
    sidebarXpFillEl.style.width = `${lvl.progressPct}%`;
    sidebarTaskBadgeEl.textContent = String(m.pending);
    sidebarStreakEl.textContent = `${m.streak} ${m.streak === 1 ? 'day' : 'days'}`;

    const isDark = state.settings.themeMode === 'dark';
    sidebarThemeLabel.textContent = isDark ? 'Light mode' : 'Dark mode';

    updateClockAndGreeting();
  }

  function updateClockAndGreeting() {
    const { store, utils } = app;
    if (!store || !utils) return;
    const now = new Date();
    const state = store.getState();
    const name = state ? state.settings.displayName : 'Planner';

    const hour = now.getHours();
    let salutation = 'Good evening';
    let edition = 'Evening Edition';

    if (hour >= 5 && hour < 12) {
      salutation = 'Good morning';
      edition = 'Morning Edition';
    } else if (hour >= 12 && hour < 17) {
      salutation = 'Good afternoon';
      edition = 'Afternoon Edition';
    } else if (hour >= 17 && hour < 21) {
      salutation = 'Good evening';
      edition = 'Evening Edition';
    } else {
      salutation = 'Quiet evening';
      edition = 'Night Edition';
    }

    topbarGreetingEl.textContent = `${salutation}, ${name}`;
    if (overviewEditionEl) overviewEditionEl.textContent = edition;

    currentDateEl.textContent = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(now);
    currentDateEl.setAttribute('datetime', utils.getLocalIsoFromDate(now));

    liveClockEl.textContent = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    }).format(now);
  }

  // Smart Reminders & Browser Notification Support
  function bindTopbarAndReminders() {
    reminderBellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = reminderPanelEl.hidden;
      reminderPanelEl.hidden = !willOpen;
      reminderBellBtn.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!reminderPanelEl.hidden && !e.target.closest('.reminder-popover-wrap')) {
        reminderPanelEl.hidden = true;
        reminderBellBtn.setAttribute('aria-expanded', 'false');
      }
    });

    enableBrowserNotifBtn.addEventListener('click', requestBrowserNotifications);
  }

  function requestBrowserNotifications() {
    const { utils } = app;
    if (typeof Notification === 'undefined') {
      utils.showToast('Browser notifications are unavailable; using in-app reminders.', {
        variant: 'warning',
      });
      return;
    }

    Notification.requestPermission()
      .then((perm) => {
        if (app.views.settings) app.views.settings.renderNotifStatus();
        if (perm === 'granted') {
          utils.showToast('Browser notifications enabled.');
          new Notification('DAYLIST Reminders Active', {
            body: 'You will receive alerts for upcoming tasks while DAYLIST is open.',
          });
        } else {
          utils.showToast('Notifications not granted — using in-app reminders.', {
            variant: 'warning',
          });
        }
      })
      .catch(() => {
        utils.showToast('Unable to request browser notifications.', { variant: 'warning' });
      });
  }

  function refreshReminders(notifyOnStartup) {
    const { store, utils } = app;
    const state = store.getState();
    const today = utils.getLocalIsoDate(0);
    const tomorrow = utils.getLocalIsoDate(1);

    const activeWithDates = state.tasks.filter((t) => !t.archived && !t.completed && t.dueDate);
    const overdue = activeWithDates.filter((t) => t.dueDate < today);
    const dueToday = activeWithDates.filter((t) => t.dueDate === today);
    const dueTomorrow = activeWithDates.filter((t) => t.dueDate === tomorrow);

    const alerts = [
      ...overdue.map((t) => ({ task: t, kind: 'overdue', label: `Overdue · ${utils.formatDateShort(t.dueDate)}` })),
      ...dueToday.map((t) => ({
        task: t,
        kind: 'today',
        label: `Due Today${t.dueTime ? ` at ${utils.formatDueTime(t.dueTime)}` : ''}`,
      })),
      ...dueTomorrow.map((t) => ({ task: t, kind: 'upcoming', label: 'Due Tomorrow' })),
    ];

    reminderBadgeEl.textContent = String(alerts.length);
    reminderBadgeEl.hidden = alerts.length === 0;

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      enableBrowserNotifBtn.textContent = 'Alerts active';
      enableBrowserNotifBtn.disabled = true;
    } else if (typeof Notification === 'undefined') {
      enableBrowserNotifBtn.textContent = 'In-app only';
      enableBrowserNotifBtn.disabled = true;
    } else {
      enableBrowserNotifBtn.textContent = 'Enable alerts';
      enableBrowserNotifBtn.disabled = false;
    }

    reminderListEl.textContent = '';
    if (alerts.length === 0) {
      const li = document.createElement('li');
      li.className = 'glance-empty';
      li.textContent = 'No overdue or upcoming reminders.';
      reminderListEl.appendChild(li);
    } else {
      alerts.forEach((al) => {
        const li = document.createElement('li');
        li.className = `reminder-item ${al.kind === 'overdue' ? 'is-overdue' : ''}`;
        const title = document.createElement('span');
        title.className = 'reminder-item-title';
        title.textContent = al.task.title;
        const meta = document.createElement('span');
        meta.className = 'reminder-item-meta';
        meta.textContent = `${al.label} · ${al.task.priority} priority`;
        li.append(title, meta);
        reminderListEl.appendChild(li);
      });
    }

    if (notifyOnStartup && state.settings.remindersEnabled && (overdue.length > 0 || dueToday.length > 0)) {
      const parts = [];
      if (overdue.length > 0) parts.push(`${overdue.length} overdue`);
      if (dueToday.length > 0) parts.push(`${dueToday.length} due today`);
      utils.showToast(`Reminder: You have ${parts.join(' and ')} ${overdue.length + dueToday.length === 1 ? 'task' : 'tasks'}.`);
    }
  }

  function checkDueTimeNotifications() {
    const { store, utils } = app;
    const state = store.getState();
    if (!state.settings.remindersEnabled) return;

    const now = new Date();
    const today = utils.getLocalIsoFromDate(now);
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${hh}:${mm}`;

    state.tasks.forEach((t) => {
      if (
        !t.archived &&
        !t.completed &&
        t.dueDate === today &&
        t.dueTime === currentTime &&
        !notifiedTaskIds.has(t.id)
      ) {
        notifiedTaskIds.add(t.id);
        utils.showToast(`Task due now: ${t.title}`);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('DAYLIST Task Due', { body: t.title });
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
