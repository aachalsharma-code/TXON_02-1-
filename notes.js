(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    let selectedNoteId = null;
    let searchQuery = '';
    let categoryFilter = 'all';
    let autosaveTimer = null;

    const newNoteBtn = document.getElementById('new-note-btn');
    const searchInput = document.getElementById('notes-search-input');
    const categoryFilterEl = document.getElementById('notes-category-filter');
    const cardsGridEl = document.getElementById('notes-cards-grid');

    const editorPaneEl = document.getElementById('note-editor-pane');
    const noteCategoryEl = document.getElementById('note-category-select');
    const saveStatusEl = document.getElementById('note-save-status');
    const pinBtn = document.getElementById('note-pin-btn');
    const deleteBtn = document.getElementById('note-delete-btn');
    const titleInput = document.getElementById('note-title-input');
    const bodyInput = document.getElementById('note-body-input');
    const editedAtEl = document.getElementById('note-edited-at');

    function createNote() {
      const now = new Date().toISOString();
      const note = {
        id: utils.createId('note'),
        title: '',
        body: '',
        category: 'Personal',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      const state = store.getState();
      state.notes.unshift(note);
      selectedNoteId = note.id;
      store.evaluateAchievements(true);
      store.save(true);
      titleInput.focus();
      utils.showToast('New note created.');
    }

    function getActiveNote() {
      const notes = store.getState().notes;
      return notes.find((n) => n.id === selectedNoteId) || null;
    }

    function persistCurrentEditor(immediate = false) {
      const note = getActiveNote();
      if (!note) return;

      const write = () => {
        note.title = titleInput.value;
        note.body = bodyInput.value;
        note.category = noteCategoryEl.value;
        note.updatedAt = new Date().toISOString();
        saveStatusEl.textContent = `Saved · ${utils.formatTimeOnly(note.updatedAt)}`;
        editedAtEl.textContent = `Last edited: ${utils.formatTimestamp(note.updatedAt)}`;
        store.evaluateAchievements(true);
        store.save(true);
      };

      window.clearTimeout(autosaveTimer);
      if (immediate) {
        write();
      } else {
        saveStatusEl.textContent = 'Saving...';
        autosaveTimer = window.setTimeout(write, 280);
      }
    }

    newNoteBtn.addEventListener('click', createNote);

    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      renderCards();
    });

    categoryFilterEl.addEventListener('change', () => {
      categoryFilter = categoryFilterEl.value;
      renderCards();
    });

    titleInput.addEventListener('input', () => persistCurrentEditor(false));
    bodyInput.addEventListener('input', () => persistCurrentEditor(false));
    noteCategoryEl.addEventListener('change', () => persistCurrentEditor(true));

    pinBtn.addEventListener('click', () => {
      const note = getActiveNote();
      if (!note) return;
      note.pinned = !note.pinned;
      note.updatedAt = new Date().toISOString();
      store.save(true);
      utils.showToast(note.pinned ? 'Note pinned to top.' : 'Note unpinned.');
    });

    deleteBtn.addEventListener('click', () => {
      const note = getActiveNote();
      if (!note) return;
      const state = store.getState();
      const idx = state.notes.findIndex((n) => n.id === note.id);
      if (idx === -1) return;
      const snapshot = JSON.parse(JSON.stringify(note));
      state.notes.splice(idx, 1);
      selectedNoteId = state.notes[0] ? state.notes[0].id : null;
      store.save(true);
      utils.showToast('Note deleted.', {
        onUndo: () => {
          const st = store.getState();
          st.notes.splice(Math.min(idx, st.notes.length), 0, snapshot);
          selectedNoteId = snapshot.id;
          store.save(true);
        },
      });
    });

    cardsGridEl.addEventListener('click', (e) => {
      const card = e.target.closest('[data-note-id]');
      if (!card) return;
      selectedNoteId = card.dataset.noteId;
      render();
    });

    function renderCards() {
      const state = store.getState();
      const sorted = [...state.notes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });

      const visible = sorted.filter((n) => {
        if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
        if (searchQuery) {
          const hay = `${n.title} ${n.body}`.toLowerCase();
          if (!hay.includes(searchQuery)) return false;
        }
        return true;
      });

      cardsGridEl.textContent = '';
      if (visible.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'editorial-card empty-state';
        empty.innerHTML =
          '<h3 class="empty-title">No notes yet.</h3><p class="empty-desc">Click “+ New Note” to jot down ideas or study notes.</p>';
        cardsGridEl.appendChild(empty);
        return;
      }

      visible.forEach((note) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `note-card ${note.id === selectedNoteId ? 'is-selected' : ''}`;
        btn.dataset.noteId = note.id;

        const top = document.createElement('div');
        top.className = 'note-card-top';
        const title = document.createElement('span');
        title.className = 'note-card-title';
        title.textContent = note.title.trim() || 'Untitled note';
        top.appendChild(title);

        if (note.pinned) {
          const pin = document.createElement('span');
          pin.className = 'badge badge-category';
          pin.textContent = 'Pinned';
          top.appendChild(pin);
        }

        const preview = document.createElement('p');
        preview.className = 'note-card-preview';
        preview.textContent = note.body.trim() || 'Empty note...';

        const meta = document.createElement('div');
        meta.className = 'note-card-meta';
        const cat = document.createElement('span');
        cat.textContent = note.category;
        const dt = document.createElement('span');
        dt.textContent = utils.formatTimestamp(note.updatedAt);
        meta.append(cat, dt);

        btn.append(top, preview, meta);
        cardsGridEl.appendChild(btn);
      });
    }

    function renderEditor() {
      const state = store.getState();
      if (!selectedNoteId && state.notes.length > 0) {
        selectedNoteId = state.notes[0].id;
      }
      const note = getActiveNote();

      const disabled = !note;
      titleInput.disabled = disabled;
      bodyInput.disabled = disabled;
      noteCategoryEl.disabled = disabled;
      pinBtn.disabled = disabled;
      deleteBtn.disabled = disabled;
      editorPaneEl.style.opacity = disabled ? '0.65' : '1';

      if (!note) {
        titleInput.value = '';
        bodyInput.value = '';
        saveStatusEl.textContent = 'No note selected';
        editedAtEl.textContent = 'Last edited: —';
        pinBtn.textContent = 'Pin';
        pinBtn.setAttribute('aria-pressed', 'false');
        return;
      }

      if (document.activeElement !== titleInput) titleInput.value = note.title;
      if (document.activeElement !== bodyInput) bodyInput.value = note.body;
      noteCategoryEl.value = note.category;
      pinBtn.textContent = note.pinned ? 'Pinned ★' : 'Pin';
      pinBtn.setAttribute('aria-pressed', String(note.pinned));
      editedAtEl.textContent = `Last edited: ${utils.formatTimestamp(note.updatedAt)}`;
      saveStatusEl.textContent = 'Auto-saved';
    }

    function render() {
      renderCards();
      renderEditor();
    }

    return { render };
  }

  window.Daylist.views.notes = { init };
})();
