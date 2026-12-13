(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    const profileForm = document.getElementById('settings-profile-form');
    const nameInput = document.getElementById('setting-display-name');
    const goalInput = document.getElementById('setting-daily-goal');

    const themeLightBtn = document.getElementById('theme-btn-light');
    const themeDarkBtn = document.getElementById('theme-btn-dark');
    const accentSelect = document.getElementById('setting-accent-select');

    const timerForm = document.getElementById('settings-timer-form');
    const focusMinInput = document.getElementById('setting-focus-min');
    const shortMinInput = document.getElementById('setting-short-min');
    const longMinInput = document.getElementById('setting-long-min');
    const remindersChk = document.getElementById('setting-reminders-enabled');
    const soundChk = document.getElementById('setting-sound-enabled');
    const reqNotifBtn = document.getElementById('setting-request-notif-btn');
    const notifStatusEl = document.getElementById('setting-notif-status');

    const exportBtn = document.getElementById('export-data-btn');
    const importInput = document.getElementById('import-data-input');
    const resetBtn = document.getElementById('reset-data-btn');

    profileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const state = store.getState();
      const nextName = nameInput.value.trim() || 'Planner';
      const goal = Number.parseInt(goalInput.value, 10);
      state.settings.displayName = nextName;
      state.settings.dailyTaskGoal = !Number.isNaN(goal) && goal >= 1 ? Math.min(goal, 30) : 5;
      store.save(true);
      utils.showToast('Profile and daily goal saved.');
    });

    function setThemeMode(mode) {
      const state = store.getState();
      state.settings.themeMode = mode === 'dark' ? 'dark' : 'light';
      store.applyThemeSettings();
      store.save(true);
      utils.showToast(`Switched to ${state.settings.themeMode} mode.`);
    }

    themeLightBtn.addEventListener('click', () => setThemeMode('light'));
    themeDarkBtn.addEventListener('click', () => setThemeMode('dark'));

    accentSelect.addEventListener('change', () => {
      const state = store.getState();
      state.settings.accentTheme = accentSelect.value;
      store.applyThemeSettings();
      store.save(true);
      utils.showToast('Accent palette updated.');
    });

    timerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const state = store.getState();
      const clamp = (val, min, max, fb) => {
        const n = Number.parseInt(val, 10);
        return Number.isNaN(n) ? fb : Math.min(Math.max(n, min), max);
      };
      state.settings.focusMinutes = clamp(focusMinInput.value, 1, 120, 25);
      state.settings.shortBreakMinutes = clamp(shortMinInput.value, 1, 60, 5);
      state.settings.longBreakMinutes = clamp(longMinInput.value, 1, 60, 15);
      state.settings.remindersEnabled = remindersChk.checked;
      state.settings.soundEnabled = soundChk.checked;
      store.save(true);
      utils.showToast('Timer and reminder preferences saved.');
    });

    reqNotifBtn.addEventListener('click', () => {
      app.requestBrowserNotifications();
    });

    exportBtn.addEventListener('click', () => {
      const json = store.exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daylist-backup-${utils.getLocalIsoDate(0)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      utils.showToast('Backup JSON downloaded.');
    });

    importInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          store.importBackupJson(String(reader.result || ''));
          utils.showToast('Backup restored successfully.');
        } catch {
          utils.showToast('Invalid backup JSON file.', { variant: 'warning' });
        } finally {
          importInput.value = '';
        }
      };
      reader.readAsText(file);
    });

    resetBtn.addEventListener('click', () => {
      utils.openConfirmModal({
        title: 'Reset All Data',
        message: 'This will permanently erase all tasks, habits, notes, focus sessions, XP, and settings.',
        confirmText: 'Reset Everything',
        onConfirm: () => {
          store.resetAllData();
          utils.showToast('All DAYLIST data has been reset.');
        },
      });
    });

    function renderNotifStatus() {
      if (typeof Notification === 'undefined') {
        notifStatusEl.textContent = 'Status: Not supported in this browser (using in-app alerts)';
        reqNotifBtn.disabled = true;
      } else {
        notifStatusEl.textContent = `Status: ${Notification.permission}`;
      }
    }

    function render() {
      const s = store.getState().settings;
      nameInput.value = s.displayName;
      goalInput.value = s.dailyTaskGoal;
      accentSelect.value = s.accentTheme;

      themeLightBtn.classList.toggle('is-selected', s.themeMode === 'light');
      themeDarkBtn.classList.toggle('is-selected', s.themeMode === 'dark');

      focusMinInput.value = s.focusMinutes;
      shortMinInput.value = s.shortBreakMinutes;
      longMinInput.value = s.longBreakMinutes;
      remindersChk.checked = s.remindersEnabled;
      soundChk.checked = s.soundEnabled;

      renderNotifStatus();
    }

    return { render, renderNotifStatus };
  }

  window.Daylist.views.settings = { init };
})();
