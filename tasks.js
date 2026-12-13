(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    let statusFilter = 'all';
    let categoryFilter = 'all';
    let priorityFilter = 'all';
    let sortBy = 'manual';
    let searchQuery = '';
    let bulkMode = false;
    const selectedIds = new Set();
    let newlyAddedId = null;
    let draggedTaskId = null;

    // Form Elements
    const createForm = document.getElementById('task-create-form');
    const titleInput = document.getElementById('task-title-input');
    const expandBtn = document.getElementById('task-expand-btn');
    const expandDrawer = document.getElementById('task-expand-drawer');
    const descInput = document.getElementById('task-desc-input');
    const notesInput = document.getElementById('task-notes-input');
    const priorityInput = document.getElementById('task-priority-input');
    const categoryInput = document.getElementById('task-category-input');
    const dateInput = document.getElementById('task-date-input');
    const timeInput = document.getElementById('task-time-input');
    const estInput = document.getElementById('task-est-input');
    const subtasksInput = document.getElementById('task-subtasks-input');

    // Controls
    const statusTabs = document.querySelectorAll('[data-task-status]');
    const searchInput = document.getElementById('tasks-search-input');
    const catFilterEl = document.getElementById('tasks-filter-category');
    const priFilterEl = document.getElementById('tasks-filter-priority');
    const sortSelectEl = document.getElementById('tasks-sort-select');
    const clearCompletedBtn = document.getElementById('clear-completed-btn');

    const bulkToggleBtn = document.getElementById('toggle-bulk-mode-btn');
    const bulkBarEl = document.getElementById('bulk-bar');
    const bulkCountEl = document.getElementById('bulk-selected-count');
    const bulkSelectAllBtn = document.getElementById('bulk-select-all-btn');
    const bulkCompleteBtn = document.getElementById('bulk-complete-btn');
    const bulkArchiveBtn = document.getElementById('bulk-archive-btn');
    const bulkDeleteBtn = document.getElementById('bulk-delete-btn');

    const taskListEl = document.getElementById('task-list');
    const emptyStateEl = document.getElementById('tasks-empty-state');
    const emptyTitleEl = document.getElementById('tasks-empty-title');
    const emptyDescEl = document.getElementById('tasks-empty-desc');

    // Edit Modal
    const editModalEl = document.getElementById('task-edit-modal');
    const editFormEl = document.getElementById('edit-task-form');
    const editIdEl = document.getElementById('edit-task-id');
    const editTitleEl = document.getElementById('edit-task-title');
    const editDescEl = document.getElementById('edit-task-desc');
    const editNotesEl = document.getElementById('edit-task-notes');
    const editPriorityEl = document.getElementById('edit-task-priority');
    const editCategoryEl = document.getElementById('edit-task-category');
    const editEstEl = document.getElementById('edit-task-est');
    const editDateEl = document.getElementById('edit-task-date');
    const editTimeEl = document.getElementById('edit-task-time');
    const editSubtasksEl = document.getElementById('edit-task-subtasks');
    const editCloseBtn = document.getElementById('edit-modal-close');
    const editCancelBtn = document.getElementById('edit-modal-cancel');

    function parseSubtasksText(rawText) {
      if (!rawText || !rawText.trim()) return [];
      return rawText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title) => ({
          id: utils.createId('sub'),
          title,
          completed: false,
        }));
    }

    expandBtn.addEventListener('click', () => {
      const open = expandDrawer.classList.toggle('is-open');
      expandBtn.setAttribute('aria-expanded', String(open));
      expandDrawer.setAttribute('aria-hidden', String(!open));
    });

    titleInput.addEventListener('input', () => {
      titleInput.classList.remove('is-invalid');
    });

    createForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.classList.remove('is-invalid');
        void titleInput.offsetWidth;
        titleInput.classList.add('is-invalid');
        titleInput.focus();
        utils.showToast('Please enter a task title.', { variant: 'warning' });
        return;
      }

      const estNum = Number.parseInt(estInput.value, 10);
      addTask({
        title,
        description: descInput.value.trim(),
        notes: notesInput.value.trim(),
        priority: priorityInput.value,
        category: categoryInput.value,
        dueDate: dateInput.value,
        dueTime: timeInput.value,
        estimatedMinutes: !Number.isNaN(estNum) && estNum > 0 ? estNum : null,
        subtasks: parseSubtasksText(subtasksInput.value),
      });

      titleInput.value = '';
      descInput.value = '';
      notesInput.value = '';
      priorityInput.value = 'medium';
      categoryInput.value = 'Personal';
      dateInput.value = '';
      timeInput.value = '';
      estInput.value = '';
      subtasksInput.value = '';
      titleInput.focus();
    });

    function addTask(data) {
      const state = store.getState();
      const minOrder = state.tasks.reduce((m, t) => Math.min(m, t.order ?? 0), 0);
      const newTask = {
        id: utils.createId('task'),
        title: data.title,
        description: data.description || '',
        notes: data.notes || '',
        priority: store.VALID_PRIORITIES.includes(data.priority) ? data.priority : 'medium',
        category: store.VALID_CATEGORIES.includes(data.category) ? data.category : 'Personal',
        dueDate: data.dueDate || '',
        dueTime: data.dueTime || '',
        estimatedMinutes: data.estimatedMinutes || null,
        subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
        completed: false,
        completedAt: null,
        favourite: false,
        archived: false,
        order: minOrder - 1,
        createdAt: new Date().toISOString(),
        xpAwarded: false,
      };

      state.tasks.unshift(newTask);
      newlyAddedId = newTask.id;
      store.evaluateAchievements(true);
      store.save(true);
      utils.showToast('Task added to your planner.');
      return newTask;
    }

    function toggleTaskById(id) {
      const state = store.getState();
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;

      const today = utils.getLocalIsoDate(0);
      const todayActiveBefore = state.tasks.filter((t) => !t.archived && t.dueDate === today);
      const allTodayDoneBefore =
        todayActiveBefore.length > 0 && todayActiveBefore.every((t) => t.completed);

      task.completed = !task.completed;
      task.completedAt = task.completed ? new Date().toISOString() : null;

      if (task.completed && !task.xpAwarded) {
        task.xpAwarded = true;
        store.awardXp(20);
      }

      store.evaluateAchievements(true);
      store.save(true);

      const todayActiveAfter = state.tasks.filter((t) => !t.archived && t.dueDate === today);
      const allTodayDoneAfter =
        todayActiveAfter.length > 0 && todayActiveAfter.every((t) => t.completed);

      if (task.completed && allTodayDoneAfter && !allTodayDoneBefore) {
        utils.showToast('All tasks for today complete! (+20 XP)');
      } else if (task.completed) {
        utils.showToast('Task completed (+20 XP).');
      } else {
        utils.showToast('Task moved back to active.');
      }
    }

    function duplicateTask(id) {
      const state = store.getState();
      const src = state.tasks.find((t) => t.id === id);
      if (!src) return;
      const copy = {
        ...JSON.parse(JSON.stringify(src)),
        id: utils.createId('task'),
        title: `${src.title} (Copy)`,
        completed: false,
        completedAt: null,
        xpAwarded: false,
        createdAt: new Date().toISOString(),
        order: (src.order ?? 0) + 0.5,
      };
      copy.subtasks = copy.subtasks.map((s) => ({
        ...s,
        id: utils.createId('sub'),
        completed: false,
      }));
      state.tasks.unshift(copy);
      newlyAddedId = copy.id;
      store.save(true);
      utils.showToast('Task duplicated.');
    }

    function toggleArchive(id) {
      const state = store.getState();
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;
      task.archived = !task.archived;
      store.save(true);
      utils.showToast(task.archived ? 'Task archived.' : 'Task restored from archive.');
    }

    function toggleFavourite(id) {
      const state = store.getState();
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;
      task.favourite = !task.favourite;
      store.save(true);
    }

    function deleteTaskWithUndo(id, cardEl) {
      const state = store.getState();
      const index = state.tasks.findIndex((t) => t.id === id);
      if (index === -1) return;
      const deletedSnapshot = JSON.parse(JSON.stringify(state.tasks[index]));

      if (cardEl) cardEl.classList.add('is-removing');

      window.setTimeout(() => {
        const curState = store.getState();
        curState.tasks = curState.tasks.filter((t) => t.id !== id);
        selectedIds.delete(id);
        store.save(true);

        utils.showToast(`Removed “${deletedSnapshot.title}”.`, {
          onUndo: () => {
            const st = store.getState();
            st.tasks.splice(Math.min(index, st.tasks.length), 0, deletedSnapshot);
            newlyAddedId = deletedSnapshot.id;
            store.save(true);
            utils.showToast('Task restored.');
          },
        });
      }, 200);
    }

    function openEditModal(id) {
      const task = store.getState().tasks.find((t) => t.id === id);
      if (!task) return;
      editIdEl.value = task.id;
      editTitleEl.value = task.title;
      editDescEl.value = task.description || '';
      editNotesEl.value = task.notes || '';
      editPriorityEl.value = task.priority;
      editCategoryEl.value = task.category;
      editEstEl.value = task.estimatedMinutes || '';
      editDateEl.value = task.dueDate || '';
      editTimeEl.value = task.dueTime || '';
      editSubtasksEl.value = task.subtasks.map((s) => s.title).join('\n');
      editModalEl.hidden = false;
      editTitleEl.focus();
    }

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
      const title = editTitleEl.value.trim();
      if (!title) {
        utils.showToast('Task title cannot be empty.', { variant: 'warning' });
        editTitleEl.focus();
        return;
      }

      const task = store.getState().tasks.find((t) => t.id === editIdEl.value);
      if (!task) {
        closeEditModal();
        return;
      }

      const existingMap = new Map(task.subtasks.map((s) => [s.title, s.completed]));
      const nextSubtasks = editSubtasksEl.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({
          id: utils.createId('sub'),
          title: line,
          completed: Boolean(existingMap.get(line)),
        }));

      const estNum = Number.parseInt(editEstEl.value, 10);
      task.title = title;
      task.description = editDescEl.value.trim();
      task.notes = editNotesEl.value.trim();
      task.priority = editPriorityEl.value;
      task.category = editCategoryEl.value;
      task.estimatedMinutes = !Number.isNaN(estNum) && estNum > 0 ? estNum : null;
      task.dueDate = editDateEl.value;
      task.dueTime = editTimeEl.value;
      task.subtasks = nextSubtasks;

      store.evaluateAchievements(true);
      store.save(true);
      closeEditModal();
      utils.showToast('Task updated.');
    });

    // Filters & Sorting
    statusTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        statusFilter = tab.dataset.taskStatus;
        statusTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        render();
      });
    });

    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      render();
    });

    catFilterEl.addEventListener('change', () => {
      categoryFilter = catFilterEl.value;
      render();
    });

    priFilterEl.addEventListener('change', () => {
      priorityFilter = priFilterEl.value;
      render();
    });

    sortSelectEl.addEventListener('change', () => {
      sortBy = sortSelectEl.value;
      render();
    });

    clearCompletedBtn.addEventListener('click', () => {
      const state = store.getState();
      const count = state.tasks.filter((t) => !t.archived && t.completed).length;
      if (count === 0) return;
      utils.openConfirmModal({
        title: 'Clear Completed Tasks',
        message: `Remove ${count} completed ${count === 1 ? 'task' : 'tasks'} from your list?`,
        confirmText: 'Clear Completed',
        onConfirm: () => {
          const st = store.getState();
          st.tasks = st.tasks.filter((t) => t.archived || !t.completed);
          store.save(true);
          utils.showToast(`Cleared ${count} completed ${count === 1 ? 'task' : 'tasks'}.`);
        },
      });
    });

    // Bulk Selection
    bulkToggleBtn.addEventListener('click', () => {
      bulkMode = !bulkMode;
      if (!bulkMode) selectedIds.clear();
      bulkToggleBtn.textContent = bulkMode ? 'Done Selecting' : 'Bulk Select';
      render();
    });

    bulkSelectAllBtn.addEventListener('click', () => {
      const visible = getFilteredSortedTasks();
      const allSelected = visible.length > 0 && visible.every((t) => selectedIds.has(t.id));
      if (allSelected) {
        visible.forEach((t) => selectedIds.delete(t.id));
      } else {
        visible.forEach((t) => selectedIds.add(t.id));
      }
      render();
    });

    bulkCompleteBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) return;
      const state = store.getState();
      let newlyDone = 0;
      state.tasks.forEach((t) => {
        if (selectedIds.has(t.id) && !t.completed) {
          t.completed = true;
          t.completedAt = new Date().toISOString();
          if (!t.xpAwarded) {
            t.xpAwarded = true;
            store.awardXp(20);
          }
          newlyDone += 1;
        }
      });
      selectedIds.clear();
      store.evaluateAchievements(true);
      store.save(true);
      utils.showToast(`Marked ${newlyDone} tasks completed.`);
    });

    bulkArchiveBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) return;
      const state = store.getState();
      const count = selectedIds.size;
      state.tasks.forEach((t) => {
        if (selectedIds.has(t.id)) t.archived = true;
      });
      selectedIds.clear();
      store.save(true);
      utils.showToast(`Archived ${count} tasks.`);
    });

    bulkDeleteBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) return;
      const count = selectedIds.size;
      utils.openConfirmModal({
        title: 'Delete Selected Tasks',
        message: `Permanently delete ${count} selected ${count === 1 ? 'task' : 'tasks'}?`,
        confirmText: 'Delete',
        onConfirm: () => {
          const st = store.getState();
          st.tasks = st.tasks.filter((t) => !selectedIds.has(t.id));
          selectedIds.clear();
          store.save(true);
          utils.showToast(`Deleted ${count} ${count === 1 ? 'task' : 'tasks'}.`);
        },
      });
    });

    // Task List Click Delegation
    taskListEl.addEventListener('click', (e) => {
      const card = e.target.closest('.task-card');
      if (!card) return;
      const taskId = card.dataset.id;

      const actionBtn = e.target.closest('button');
      if (!actionBtn) return;

      if (actionBtn.classList.contains('task-checkbox-btn')) {
        toggleTaskById(taskId);
      } else if (actionBtn.dataset.action === 'edit') {
        openEditModal(taskId);
      } else if (actionBtn.dataset.action === 'delete') {
        deleteTaskWithUndo(taskId, card);
      } else if (actionBtn.dataset.action === 'duplicate') {
        duplicateTask(taskId);
      } else if (actionBtn.dataset.action === 'archive') {
        toggleArchive(taskId);
      } else if (actionBtn.dataset.action === 'fav') {
        toggleFavourite(taskId);
      }
    });

    taskListEl.addEventListener('change', (e) => {
      const card = e.target.closest('.task-card');
      if (!card) return;
      const taskId = card.dataset.id;

      if (e.target.classList.contains('bulk-checkbox')) {
        if (e.target.checked) selectedIds.add(taskId);
        else selectedIds.delete(taskId);
        updateBulkBar();
        return;
      }

      if (e.target.dataset.subtaskId) {
        const subId = e.target.dataset.subtaskId;
        const task = store.getState().tasks.find((t) => t.id === taskId);
        if (!task) return;
        const sub = task.subtasks.find((s) => s.id === subId);
        if (sub) {
          sub.completed = e.target.checked;
          store.save(true);
        }
      }
    });

    // Drag & Drop Reordering
    taskListEl.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.task-card');
      if (!card) return;
      draggedTaskId = card.dataset.id;
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedTaskId);
      }
    });

    taskListEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      const targetCard = e.target.closest('.task-card');
      taskListEl.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
      if (targetCard && targetCard.dataset.id !== draggedTaskId) {
        targetCard.classList.add('is-drag-over');
      }
    });

    taskListEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetCard = e.target.closest('.task-card');
      taskListEl.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
      if (!targetCard || !draggedTaskId || targetCard.dataset.id === draggedTaskId) return;

      const state = store.getState();
      const sorted = getFilteredSortedTasks();
      const fromIdx = sorted.findIndex((t) => t.id === draggedTaskId);
      const toIdx = sorted.findIndex((t) => t.id === targetCard.dataset.id);
      if (fromIdx === -1 || toIdx === -1) return;

      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);

      // Assign sequential order across visible list, switch to custom order
      sorted.forEach((t, idx) => {
        t.order = idx;
      });
      // Offset any non-visible tasks after
      let tail = sorted.length;
      state.tasks.forEach((t) => {
        if (!sorted.includes(t)) {
          t.order = tail;
          tail += 1;
        }
      });

      sortBy = 'manual';
      sortSelectEl.value = 'manual';
      store.save(true);
    });

    taskListEl.addEventListener('dragend', () => {
      draggedTaskId = null;
      taskListEl.querySelectorAll('.is-dragging, .is-drag-over').forEach((el) => {
        el.classList.remove('is-dragging', 'is-drag-over');
      });
    });

    function getFilteredSortedTasks() {
      const state = store.getState();
      const list = state.tasks.filter((t) => {
        if (statusFilter === 'archived') {
          if (!t.archived) return false;
        } else {
          if (t.archived) return false;
          if (statusFilter === 'active' && t.completed) return false;
          if (statusFilter === 'completed' && !t.completed) return false;
          if (statusFilter === 'favourites' && !t.favourite) return false;
        }

        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (searchQuery) {
          const hay = `${t.title} ${t.description} ${t.notes}`.toLowerCase();
          if (!hay.includes(searchQuery)) return false;
        }
        return true;
      });

      const pw = { high: 0, medium: 1, low: 2 };
      list.sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.createdAt) - new Date(a.createdAt);
        if (sortBy === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
        if (sortBy === 'priority') {
          const d = (pw[a.priority] ?? 1) - (pw[b.priority] ?? 1);
          return d !== 0 ? d : new Date(b.createdAt) - new Date(a.createdAt);
        }
        if (sortBy === 'dueDate') {
          if (a.dueDate && b.dueDate) {
            const cmp = a.dueDate.localeCompare(b.dueDate);
            if (cmp !== 0) return cmp;
          } else if (a.dueDate !== b.dueDate) {
            return a.dueDate ? -1 : 1;
          }
          return new Date(b.createdAt) - new Date(a.createdAt);
        }
        return (a.order ?? 0) - (b.order ?? 0);
      });

      return list;
    }

    function updateBulkBar() {
      bulkBarEl.hidden = !bulkMode;
      bulkCountEl.textContent = `${selectedIds.size} selected`;
    }

    function render() {
      const state = store.getState();
      const completedActiveCount = state.tasks.filter((t) => !t.archived && t.completed).length;
      clearCompletedBtn.disabled = completedActiveCount === 0;
      updateBulkBar();

      const visible = getFilteredSortedTasks();
      taskListEl.textContent = '';

      if (visible.length === 0) {
        emptyStateEl.hidden = false;
        if (searchQuery) {
          emptyTitleEl.textContent = 'No matching tasks.';
          emptyDescEl.textContent = 'Try adjusting your search keywords or filter selection.';
        } else if (statusFilter === 'archived') {
          emptyTitleEl.textContent = 'Archive is empty.';
          emptyDescEl.textContent = 'Archived tasks will be kept safely here.';
        } else if (statusFilter === 'favourites') {
          emptyTitleEl.textContent = 'No favourites yet.';
          emptyDescEl.textContent = 'Star important tasks to keep them close at hand.';
        } else {
          emptyTitleEl.textContent = 'Your task list is quiet.';
          emptyDescEl.textContent = 'Add a task above to begin organizing your day.';
        }
        newlyAddedId = null;
        return;
      }

      emptyStateEl.hidden = true;
      const frag = document.createDocumentFragment();

      visible.forEach((task) => {
        frag.appendChild(createTaskCard(task));
      });

      taskListEl.appendChild(frag);
      newlyAddedId = null;
    }

    function createTaskCard(task) {
      const li = document.createElement('li');
      li.className = 'task-card';
      if (task.completed) li.classList.add('is-completed');
      if (task.id === newlyAddedId) li.classList.add('is-entering');
      li.dataset.id = task.id;
      li.dataset.priority = task.priority;
      li.draggable = !bulkMode;

      const left = document.createElement('div');
      left.className = 'task-card-left';

      if (bulkMode) {
        const bulkCb = document.createElement('input');
        bulkCb.type = 'checkbox';
        bulkCb.className = 'bulk-checkbox';
        bulkCb.checked = selectedIds.has(task.id);
        bulkCb.setAttribute('aria-label', `Select ${task.title}`);
        left.appendChild(bulkCb);
      } else {
        const handle = document.createElement('span');
        handle.className = 'drag-handle';
        handle.title = 'Drag to reorder';
        handle.setAttribute('aria-hidden', 'true');
        handle.textContent = '⋮⋮';
        left.appendChild(handle);
      }

      const cbBtn = document.createElement('button');
      cbBtn.type = 'button';
      cbBtn.className = 'task-checkbox-btn';
      cbBtn.setAttribute('aria-label', task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`);
      cbBtn.setAttribute('aria-pressed', String(task.completed));
      cbBtn.innerHTML =
        '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.25 6.25L4.75 8.75L9.75 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

      const body = document.createElement('div');
      body.className = 'task-body';

      const titleLine = document.createElement('div');
      titleLine.className = 'task-title-line';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'task-title-text';
      titleSpan.textContent = task.title;
      titleLine.appendChild(titleSpan);
      body.appendChild(titleLine);

      if (task.description) {
        const desc = document.createElement('p');
        desc.className = 'task-desc-text';
        desc.textContent = task.description;
        body.appendChild(desc);
      }

      if (task.notes) {
        const note = document.createElement('p');
        note.className = 'task-notes-text';
        note.textContent = task.notes;
        body.appendChild(note);
      }

      const badges = document.createElement('div');
      badges.className = 'task-badges-row';

      const priBadge = document.createElement('span');
      priBadge.className = `badge badge-priority-${task.priority}`;
      priBadge.textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      badges.appendChild(priBadge);

      const catBadge = document.createElement('span');
      catBadge.className = 'badge badge-category';
      catBadge.textContent = task.category;
      badges.appendChild(catBadge);

      const dueInfo = utils.getDueBadgeInfo(task.dueDate, task.dueTime, task.completed);
      if (dueInfo) {
        const dueBadge = document.createElement('span');
        dueBadge.className = `badge badge-due ${dueInfo.isOverdue ? 'is-overdue' : ''}`;
        dueBadge.textContent = dueInfo.text;
        badges.appendChild(dueBadge);
      }

      if (task.estimatedMinutes) {
        const estBadge = document.createElement('span');
        estBadge.className = 'badge badge-est';
        estBadge.textContent = `~${task.estimatedMinutes}m`;
        badges.appendChild(estBadge);
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'task-created-time';
      timeEl.textContent = `Added ${utils.formatTimeOnly(task.createdAt)}`;
      badges.appendChild(timeEl);

      body.appendChild(badges);

      if (task.subtasks && task.subtasks.length > 0) {
        const subWrap = document.createElement('div');
        subWrap.className = 'subtasks-wrap';
        task.subtasks.forEach((sub) => {
          const row = document.createElement('label');
          row.className = `subtask-row ${sub.completed ? 'is-done' : ''}`;
          const scb = document.createElement('input');
          scb.type = 'checkbox';
          scb.checked = sub.completed;
          scb.dataset.subtaskId = sub.id;
          const stxt = document.createElement('span');
          stxt.textContent = sub.title;
          row.append(scb, stxt);
          subWrap.appendChild(row);
        });
        body.appendChild(subWrap);
      }

      left.append(cbBtn, body);

      const actions = document.createElement('div');
      actions.className = 'task-card-actions';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `icon-btn ${task.favourite ? 'is-fav-active' : ''}`;
      favBtn.dataset.action = 'fav';
      favBtn.title = task.favourite ? 'Remove from favourites' : 'Add to favourites';
      favBtn.setAttribute('aria-label', favBtn.title);
      favBtn.textContent = task.favourite ? '★' : '☆';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'icon-btn';
      editBtn.dataset.action = 'edit';
      editBtn.title = 'Edit task';
      editBtn.setAttribute('aria-label', `Edit ${task.title}`);
      editBtn.textContent = '✎';

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'icon-btn';
      dupBtn.dataset.action = 'duplicate';
      dupBtn.title = 'Duplicate task';
      dupBtn.setAttribute('aria-label', `Duplicate ${task.title}`);
      dupBtn.textContent = '⧉';

      const archBtn = document.createElement('button');
      archBtn.type = 'button';
      archBtn.className = 'icon-btn';
      archBtn.dataset.action = 'archive';
      archBtn.title = task.archived ? 'Unarchive task' : 'Archive task';
      archBtn.setAttribute('aria-label', archBtn.title);
      archBtn.textContent = '▤';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn';
      delBtn.dataset.action = 'delete';
      delBtn.title = 'Delete task';
      delBtn.setAttribute('aria-label', `Delete ${task.title}`);
      delBtn.textContent = '✕';

      actions.append(favBtn, editBtn, dupBtn, archBtn, delBtn);
      li.append(left, actions);
      return li;
    }

    function setStatusFilter(filter) {
      statusFilter = filter;
      statusTabs.forEach((t) => {
        const active = t.dataset.taskStatus === filter;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      render();
    }

    return {
      render,
      addTask,
      toggleTaskById,
      openEditModal,
      setStatusFilter,
    };
  }

  window.Daylist.views.tasks = { init };
})();
