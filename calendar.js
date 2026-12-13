(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    let calView = 'month'; // 'month' | 'week' | 'day'
    let cursorDate = new Date();
    let selectedIso = utils.getLocalIsoDate(0);

    const viewTabs = document.querySelectorAll('[data-cal-view]');
    const periodLabelEl = document.getElementById('calendar-period-label');
    const prevBtn = document.getElementById('cal-prev-btn');
    const todayBtn = document.getElementById('cal-today-btn');
    const nextBtn = document.getElementById('cal-next-btn');
    const gridContainer = document.getElementById('calendar-grid-container');

    const selectedTitleEl = document.getElementById('cal-selected-date-title');
    const quickAddForm = document.getElementById('cal-quick-add-form');
    const quickTitleInput = document.getElementById('cal-quick-title');
    const quickPriorityInput = document.getElementById('cal-quick-priority');
    const quickTimeInput = document.getElementById('cal-quick-time');
    const dayTaskListEl = document.getElementById('cal-day-task-list');

    viewTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        calView = tab.dataset.calView;
        viewTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        render();
      });
    });

    prevBtn.addEventListener('click', () => shiftPeriod(-1));
    nextBtn.addEventListener('click', () => shiftPeriod(1));
    todayBtn.addEventListener('click', () => {
      cursorDate = new Date();
      selectedIso = utils.getLocalIsoDate(0);
      render();
    });

    function shiftPeriod(dir) {
      if (calView === 'month') {
        cursorDate = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + dir, 1);
      } else if (calView === 'week') {
        cursorDate.setDate(cursorDate.getDate() + dir * 7);
      } else {
        cursorDate.setDate(cursorDate.getDate() + dir);
        selectedIso = utils.getLocalIsoFromDate(cursorDate);
      }
      render();
    }

    quickAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = quickTitleInput.value.trim();
      if (!title) {
        utils.showToast('Enter a task title for this date.', { variant: 'warning' });
        quickTitleInput.focus();
        return;
      }

      app.views.tasks.addTask({
        title,
        priority: quickPriorityInput.value,
        category: 'Personal',
        dueDate: selectedIso,
        dueTime: quickTimeInput.value,
      });

      quickTitleInput.value = '';
      quickTimeInput.value = '';
      quickPriorityInput.value = 'medium';
    });

    gridContainer.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-cal-date]');
      if (!cell) return;
      selectedIso = cell.dataset.calDate;
      const parsed = utils.parseIsoDateLocal(selectedIso);
      if (parsed) cursorDate = parsed;
      render();
    });

    dayTaskListEl.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-cal-toggle]');
      if (toggleBtn) {
        app.views.tasks.toggleTaskById(toggleBtn.dataset.calToggle);
        return;
      }
      const editBtn = e.target.closest('[data-cal-edit]');
      if (editBtn) {
        app.views.tasks.openEditModal(editBtn.dataset.calEdit);
      }
    });

    function getTasksByDateMap() {
      const map = new Map();
      const tasks = store.getState().tasks.filter((t) => !t.archived && t.dueDate);
      tasks.forEach((t) => {
        if (!map.has(t.dueDate)) map.set(t.dueDate, []);
        map.get(t.dueDate).push(t);
      });
      return map;
    }

    function render() {
      const byDate = getTasksByDateMap();
      const todayIso = utils.getLocalIsoDate(0);
      gridContainer.textContent = '';

      if (calView === 'month') {
        renderMonthView(byDate, todayIso);
      } else if (calView === 'week') {
        renderWeekView(byDate, todayIso);
      } else {
        renderDayView(byDate);
      }

      renderSelectedDayPanel(byDate);
    }

    function renderMonthView(byDate, todayIso) {
      const year = cursorDate.getFullYear();
      const month = cursorDate.getMonth();
      periodLabelEl.textContent = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
      }).format(new Date(year, month, 1));

      const weekdaysEl = document.createElement('div');
      weekdaysEl.className = 'cal-weekdays';
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((wd) => {
        const span = document.createElement('span');
        span.className = 'cal-weekday';
        span.textContent = wd;
        weekdaysEl.appendChild(span);
      });
      gridContainer.appendChild(weekdaysEl);

      const grid = document.createElement('div');
      grid.className = 'cal-month-grid';

      const firstDay = new Date(year, month, 1);
      const startOffset = firstDay.getDay();
      const startCellDate = new Date(year, month, 1 - startOffset);

      for (let i = 0; i < 42; i += 1) {
        const d = new Date(startCellDate);
        d.setDate(startCellDate.getDate() + i);
        const iso = utils.getLocalIsoFromDate(d);
        const dayTasks = byDate.get(iso) || [];

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cal-cell';
        cell.dataset.calDate = iso;
        if (d.getMonth() !== month) cell.classList.add('is-outside');
        if (iso === todayIso) cell.classList.add('is-today');
        if (iso === selectedIso) cell.classList.add('is-selected');

        const num = document.createElement('span');
        num.className = 'cal-cell-num';
        num.textContent = String(d.getDate());
        cell.appendChild(num);

        dayTasks.slice(0, 2).forEach((task) => {
          const item = document.createElement('span');
          item.className = `cal-mini-task is-${task.priority} ${task.completed ? 'is-done' : ''}`;
          item.textContent = task.title;
          cell.appendChild(item);
        });

        if (dayTasks.length > 2) {
          const more = document.createElement('span');
          more.className = 'task-created-time';
          more.textContent = `+${dayTasks.length - 2} more`;
          cell.appendChild(more);
        }

        grid.appendChild(cell);
      }

      gridContainer.appendChild(grid);
    }

    function renderWeekView(byDate, todayIso) {
      const ref = utils.parseIsoDateLocal(selectedIso) || cursorDate;
      const start = new Date(ref);
      start.setDate(ref.getDate() - ref.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      periodLabelEl.textContent = `${utils.formatDateShort(utils.getLocalIsoFromDate(start))} – ${utils.formatDateShort(utils.getLocalIsoFromDate(end))}`;

      const weekGrid = document.createElement('div');
      weekGrid.className = 'cal-week-grid';

      for (let i = 0; i < 7; i += 1) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const iso = utils.getLocalIsoFromDate(d);
        const dayTasks = byDate.get(iso) || [];

        const col = document.createElement('div');
        col.className = 'cal-week-col';
        col.dataset.calDate = iso;
        if (iso === selectedIso) col.classList.add('is-selected');
        if (iso === todayIso) col.classList.add('is-today');

        const head = document.createElement('div');
        head.className = 'cal-cell-num';
        head.textContent = new Intl.DateTimeFormat('en-US', {
          weekday: 'short',
          day: 'numeric',
        }).format(d);
        col.appendChild(head);

        dayTasks.forEach((task) => {
          const item = document.createElement('span');
          item.className = `cal-mini-task is-${task.priority} ${task.completed ? 'is-done' : ''}`;
          item.textContent = `${task.dueTime ? `${utils.formatDueTime(task.dueTime)} ` : ''}${task.title}`;
          col.appendChild(item);
        });

        weekGrid.appendChild(col);
      }

      gridContainer.appendChild(weekGrid);
    }

    function renderDayView(byDate) {
      const activeIso = selectedIso;
      periodLabelEl.textContent = utils.formatDateHeading(activeIso);

      const dayTasks = [...(byDate.get(activeIso) || [])].sort((a, b) =>
        (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99')
      );

      const wrap = document.createElement('div');
      wrap.className = 'cal-day-schedule';

      if (dayTasks.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'glance-empty';
        empty.textContent = 'No tasks scheduled for this day. Add one from the panel on the right.';
        wrap.appendChild(empty);
      } else {
        dayTasks.forEach((task) => {
          const slot = document.createElement('div');
          slot.className = 'cal-schedule-slot';

          const time = document.createElement('span');
          time.className = 'cal-slot-time';
          time.textContent = task.dueTime ? utils.formatDueTime(task.dueTime) : 'Anytime';

          const info = document.createElement('div');
          info.className = 'task-body';
          const t = document.createElement('span');
          t.className = `task-title-text ${task.completed ? 'glance-row is-done' : ''}`;
          t.textContent = task.title;
          const badge = document.createElement('span');
          badge.className = `badge badge-priority-${task.priority}`;
          badge.textContent = `${task.priority} · ${task.category}`;
          info.append(t, document.createElement('div'), badge);

          slot.append(time, info);
          wrap.appendChild(slot);
        });
      }

      gridContainer.appendChild(wrap);
    }

    function renderSelectedDayPanel(byDate) {
      selectedTitleEl.textContent = utils.formatDateHeading(selectedIso);
      const dayTasks = byDate.get(selectedIso) || [];
      dayTaskListEl.textContent = '';

      if (dayTasks.length === 0) {
        const li = document.createElement('li');
        li.className = 'glance-empty';
        li.textContent = 'No tasks due on this date.';
        dayTaskListEl.appendChild(li);
        return;
      }

      dayTasks.forEach((task) => {
        const li = document.createElement('li');
        li.className = 'cal-day-task-item';

        const left = document.createElement('div');
        left.className = 'glance-row-left';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = task.completed;
        cb.dataset.calToggle = task.id;
        cb.setAttribute('aria-label', `Toggle ${task.title}`);

        const txt = document.createElement('span');
        txt.className = 'glance-row-text';
        if (task.completed) txt.style.textDecoration = 'line-through';
        txt.textContent = task.title;

        left.append(cb, txt);

        const right = document.createElement('div');
        right.className = 'task-card-actions';
        right.style.opacity = '1';

        const pri = document.createElement('span');
        pri.className = `badge badge-priority-${task.priority}`;
        pri.textContent = task.priority;

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'icon-btn';
        editBtn.dataset.calEdit = task.id;
        editBtn.title = 'Edit task';
        editBtn.textContent = '✎';

        right.append(pri, editBtn);
        li.append(left, right);
        dayTaskListEl.appendChild(li);
      });
    }

    return { render };
  }

  window.Daylist.views.calendar = { init };
})();
