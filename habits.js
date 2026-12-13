(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  const STARTER_HABITS = [
    { name: 'Drink 2 litres of water', category: 'Health' },
    { name: 'Read for 20 minutes', category: 'Study' },
    { name: 'Exercise', category: 'Health' },
    { name: 'Study for 2 hours', category: 'Study' },
    { name: 'Avoid junk food', category: 'Wellness' },
  ];

  function init(app) {
    const { store, utils } = app;

    const formEl = document.getElementById('habit-form');
    const nameInput = document.getElementById('habit-name-input');
    const categoryInput = document.getElementById('habit-category-input');
    const loadStartersBtn = document.getElementById('habits-load-starters-btn');
    const weekRangeEl = document.getElementById('habits-week-range');
    const consistencyBadgeEl = document.getElementById('habits-consistency-badge');
    const tableWrapEl = document.getElementById('habit-table-wrap');
    const monthlyGridEl = document.getElementById('habit-monthly-grid');

    // Edit Modal
    const editModalEl = document.getElementById('habit-edit-modal');
    const editFormEl = document.getElementById('habit-edit-form');
    const editIdEl = document.getElementById('edit-habit-id');
    const editNameEl = document.getElementById('edit-habit-name');
    const editCategoryEl = document.getElementById('edit-habit-category');
    const editCloseBtn = document.getElementById('habit-modal-close');
    const editCancelBtn = document.getElementById('habit-modal-cancel');

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!name) {
        utils.showToast('Please enter a habit name.', { variant: 'warning' });
        nameInput.focus();
        return;
      }

      const state = store.getState();
      state.habits.push({
        id: utils.createId('hab'),
        name,
        category: categoryInput.value,
        history: {},
        createdAt: new Date().toISOString(),
      });
      nameInput.value = '';
      store.save(true);
      utils.showToast('Habit added.');
    });

    loadStartersBtn.addEventListener('click', () => {
      const state = store.getState();
      const existingNames = new Set(state.habits.map((h) => h.name.toLowerCase()));
      let added = 0;
      STARTER_HABITS.forEach((item) => {
        if (!existingNames.has(item.name.toLowerCase())) {
          state.habits.push({
            id: utils.createId('hab'),
            name: item.name,
            category: item.category,
            history: {},
            createdAt: new Date().toISOString(),
          });
          added += 1;
        }
      });
      if (added === 0) {
        utils.showToast('Starter habits are already on your list.');
        return;
      }
      store.save(true);
      utils.showToast(`Added ${added} starter habits.`);
    });

    function toggleHabitDay(habitId, dateIso) {
      const state = store.getState();
      const habit = state.habits.find((h) => h.id === habitId);
      if (!habit) return;

      if (habit.history[dateIso]) {
        delete habit.history[dateIso];
      } else {
        habit.history[dateIso] = true;
        store.awardXp(10);
      }

      store.evaluateAchievements(true);
      store.save(true);
    }

    function toggleTodayById(habitId) {
      toggleHabitDay(habitId, utils.getLocalIsoDate(0));
    }

    tableWrapEl.addEventListener('click', (e) => {
      const checkBtn = e.target.closest('[data-habit-toggle]');
      if (checkBtn) {
        toggleHabitDay(checkBtn.dataset.habitToggle, checkBtn.dataset.habitDate);
        return;
      }
      const editBtn = e.target.closest('[data-habit-edit]');
      if (editBtn) {
        const habit = store.getState().habits.find((h) => h.id === editBtn.dataset.habitEdit);
        if (!habit) return;
        editIdEl.value = habit.id;
        editNameEl.value = habit.name;
        editCategoryEl.value = habit.category;
        editModalEl.hidden = false;
        editNameEl.focus();
        return;
      }
      const delBtn = e.target.closest('[data-habit-delete]');
      if (delBtn) {
        const id = delBtn.dataset.habitDelete;
        const state = store.getState();
        const idx = state.habits.findIndex((h) => h.id === id);
        if (idx === -1) return;
        const snapshot = JSON.parse(JSON.stringify(state.habits[idx]));
        state.habits.splice(idx, 1);
        store.save(true);
        utils.showToast(`Removed habit “${snapshot.name}”.`, {
          onUndo: () => {
            store.getState().habits.splice(idx, 0, snapshot);
            store.save(true);
          },
        });
      }
    });

    function closeEditModal() {
      editModalEl.hidden = true;
    }

    editCloseBtn.addEventListener('click', closeEditModal);
    editCancelBtn.addEventListener('click', closeEditModal);
    editModalEl.addEventListener('click', (e) => {
      if (e.target === editModalEl) closeEditModal();
    });

    editFormEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = editNameEl.value.trim();
      if (!name) {
        utils.showToast('Habit name cannot be empty.', { variant: 'warning' });
        return;
      }
      const habit = store.getState().habits.find((h) => h.id === editIdEl.value);
      if (habit) {
        habit.name = name;
        habit.category = editCategoryEl.value;
        store.save(true);
        utils.showToast('Habit updated.');
      }
      closeEditModal();
    });

    function render() {
      const state = store.getState();
      const weekDates = utils.getLastNDates(7);
      const todayIso = utils.getLocalIsoDate(0);

      weekRangeEl.textContent = `${utils.formatDateShort(weekDates[0])} – ${utils.formatDateShort(weekDates[6])}`;

      const totalHabits = state.habits.length;
      const doneToday = state.habits.filter((h) => h.history[todayIso]).length;
      const pctToday = totalHabits === 0 ? 0 : Math.round((doneToday / totalHabits) * 100);
      consistencyBadgeEl.textContent = `${pctToday}% today`;

      tableWrapEl.textContent = '';

      if (totalHabits === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.innerHTML =
          '<h3 class="empty-title">No habits tracked yet.</h3><p class="empty-desc">Create a custom habit above or click “Add Starter Habits” to begin.</p>';
        tableWrapEl.appendChild(empty);
      } else {
        const table = document.createElement('table');
        table.className = 'habit-table';

        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        const thName = document.createElement('th');
        thName.textContent = 'Habit';
        headRow.appendChild(thName);

        weekDates.forEach((iso) => {
          const d = utils.parseIsoDateLocal(iso);
          const th = document.createElement('th');
          th.textContent = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
          if (iso === todayIso) th.style.color = 'var(--forest)';
          headRow.appendChild(th);
        });

        const thStreak = document.createElement('th');
        thStreak.textContent = 'Streak';
        headRow.appendChild(thStreak);
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        state.habits.forEach((habit) => {
          const tr = document.createElement('tr');
          const tdName = document.createElement('td');

          const nameCell = document.createElement('div');
          nameCell.className = 'habit-name-cell';

          const info = document.createElement('div');
          const title = document.createElement('strong');
          title.textContent = habit.name;
          const cat = document.createElement('span');
          cat.className = 'badge badge-category';
          cat.style.marginLeft = '0.45rem';
          cat.textContent = habit.category;
          info.append(title, cat);

          const btns = document.createElement('div');
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'icon-btn';
          editBtn.dataset.habitEdit = habit.id;
          editBtn.title = 'Edit habit';
          editBtn.textContent = '✎';

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'icon-btn';
          delBtn.dataset.habitDelete = habit.id;
          delBtn.title = 'Delete habit';
          delBtn.textContent = '✕';

          btns.append(editBtn, delBtn);
          nameCell.append(info, btns);
          tdName.appendChild(nameCell);
          tr.appendChild(tdName);

          weekDates.forEach((iso) => {
            const td = document.createElement('td');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `habit-check-btn ${habit.history[iso] ? 'is-checked' : ''}`;
            btn.dataset.habitToggle = habit.id;
            btn.dataset.habitDate = iso;
            btn.setAttribute('aria-pressed', String(Boolean(habit.history[iso])));
            btn.setAttribute('aria-label', `${habit.name} on ${iso}`);
            btn.textContent = habit.history[iso] ? '✓' : '';
            td.appendChild(btn);
            tr.appendChild(td);
          });

          const tdStreak = document.createElement('td');
          tdStreak.textContent = `${store.getHabitStreak(habit)}d`;
          tr.appendChild(tdStreak);
          tbody.appendChild(tr);
        });

        table.appendChild(tbody);
        tableWrapEl.appendChild(table);
      }

      // 30-day history heatmap
      const monthDates = utils.getLastNDates(30);
      monthlyGridEl.textContent = '';
      monthDates.forEach((iso) => {
        const doneCount = state.habits.filter((h) => h.history[iso]).length;
        const ratio = totalHabits > 0 ? doneCount / totalHabits : 0;
        const tile = document.createElement('div');
        tile.className = 'habit-day-tile';
        if (ratio > 0 && ratio < 0.5) tile.classList.add('lvl-1');
        else if (ratio >= 0.5 && ratio < 1) tile.classList.add('lvl-2');
        else if (ratio === 1 && totalHabits > 0) tile.classList.add('lvl-3');

        const d = utils.parseIsoDateLocal(iso);
        tile.title = `${utils.formatDateShort(iso)}: ${doneCount}/${totalHabits} habits`;
        tile.textContent = String(d.getDate());
        monthlyGridEl.appendChild(tile);
      });
    }

    return { render, toggleTodayById };
  }

  window.Daylist.views.habits = { init };
})();
