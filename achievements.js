(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    const levelTitleEl = document.getElementById('ach-level-title');
    const xpTotalEl = document.getElementById('ach-xp-total');
    const xpNextEl = document.getElementById('ach-xp-next');
    const levelFillEl = document.getElementById('ach-level-progress-fill');
    const gridEl = document.getElementById('achievements-grid');

    function render() {
      const state = store.getState();
      const lvl = store.getLevelInfo();

      levelTitleEl.textContent = `Level ${lvl.level} · ${lvl.title}`;
      xpTotalEl.textContent = `${lvl.xp} XP`;
      xpNextEl.textContent = `${lvl.xpNeeded} XP to Level ${lvl.level + 1}`;
      levelFillEl.style.width = `${lvl.progressPct}%`;

      gridEl.textContent = '';
      store.ACHIEVEMENTS_CATALOG.forEach((ach) => {
        const unlockedAt = state.unlockedAchievements[ach.id];
        const card = document.createElement('article');
        card.className = `achievement-card ${unlockedAt ? 'is-unlocked' : ''}`;

        const top = document.createElement('div');
        top.className = 'ach-top';
        const icon = document.createElement('span');
        icon.className = 'ach-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = ach.icon;

        const status = document.createElement('span');
        status.className = 'ach-status';
        status.textContent = unlockedAt
          ? `Unlocked · ${utils.formatDateShort(utils.getLocalIsoFromDate(new Date(unlockedAt)))}`
          : 'Locked';
        top.append(icon, status);

        const title = document.createElement('h3');
        title.className = 'ach-title';
        title.textContent = ach.title;

        const desc = document.createElement('p');
        desc.className = 'ach-desc';
        desc.textContent = ach.description;

        card.append(top, title, desc);
        gridEl.appendChild(card);
      });
    }

    return { render };
  }

  window.Daylist.views.achievements = { init };
})();
