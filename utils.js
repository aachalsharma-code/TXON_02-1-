(() => {
  'use strict';

  window.Daylist = window.Daylist || {};

  function getToastRegion() {
    return document.getElementById('toast-region');
  }

  function getConfirmEls() {
    return {
      modal: document.getElementById('confirm-modal'),
      title: document.getElementById('confirm-modal-title'),
      message: document.getElementById('confirm-modal-message'),
      acceptBtn: document.getElementById('confirm-modal-accept'),
      cancelBtn: document.getElementById('confirm-modal-cancel'),
      closeBtn: document.getElementById('confirm-modal-close'),
    };
  }

  let activeConfirmHandler = null;
  let confirmBound = false;

  function createId(prefix = 'id') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function getLocalIsoFromDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLocalIsoDate(offsetDays = 0) {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    return getLocalIsoFromDate(date);
  }

  function parseIsoDateLocal(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return null;
    const parts = isoDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatDateShort(isoDate) {
    const date = parseIsoDateLocal(isoDate);
    if (!date) return isoDate || '';
    const currentYear = new Date().getFullYear();
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() !== currentYear ? { year: 'numeric' } : {}),
    }).format(date);
  }

  function formatDateHeading(isoDate) {
    const date = parseIsoDateLocal(isoDate);
    if (!date) return '';
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }).format(date);
  }

  function formatTimestamp(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return 'Just now';
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }

  function formatTimeOnly(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return 'Today';
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }

  function formatDueTime(hhmm) {
    if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return '';
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  }

  function getDueBadgeInfo(dueDate, dueTime, isCompleted) {
    if (!dueDate) return null;
    const todayStr = getLocalIsoDate(0);
    const tomorrowStr = getLocalIsoDate(1);
    const isOverdue = !isCompleted && dueDate < todayStr;
    const timeSuffix = dueTime ? ` · ${formatDueTime(dueTime)}` : '';

    if (isOverdue) {
      return { text: `Overdue · ${formatDateShort(dueDate)}${timeSuffix}`, isOverdue: true };
    }
    if (dueDate === todayStr) {
      return { text: `Due Today${timeSuffix}`, isOverdue: false };
    }
    if (dueDate === tomorrowStr) {
      return { text: `Due Tomorrow${timeSuffix}`, isOverdue: false };
    }
    return { text: `Due ${formatDateShort(dueDate)}${timeSuffix}`, isOverdue: false };
  }

  function getLastNDates(n) {
    const arr = [];
    for (let i = n - 1; i >= 0; i -= 1) {
      arr.push(getLocalIsoDate(-i));
    }
    return arr;
  }

  function showToast(message, options = {}) {
    const toastRegionEl = getToastRegion();
    if (!toastRegionEl) return;
    const { variant = 'default', onUndo = null, duration = onUndo ? 4800 : 2800 } = options;
    const maxToasts = window.innerWidth <= 640 ? 1 : 2;

    while (toastRegionEl.children.length >= maxToasts) {
      toastRegionEl.firstElementChild.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'toast';
    if (variant === 'warning') {
      toast.classList.add('is-warning');
    }
    toast.setAttribute('role', 'status');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-message';
    msgSpan.textContent = message;
    toast.appendChild(msgSpan);

    const dismiss = () => {
      toast.classList.remove('is-visible');
      window.setTimeout(() => toast.remove(), 220);
    };

    const timerId = window.setTimeout(dismiss, duration);

    if (typeof onUndo === 'function') {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo-btn';
      undoBtn.textContent = 'Undo';
      undoBtn.addEventListener('click', () => {
        window.clearTimeout(timerId);
        onUndo();
        dismiss();
      });
      toast.appendChild(undoBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      window.clearTimeout(timerId);
      dismiss();
    });
    toast.appendChild(closeBtn);

    toastRegionEl.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
  }

  function closeConfirmModal() {
    const { modal } = getConfirmEls();
    if (modal) modal.hidden = true;
    activeConfirmHandler = null;
  }

  function bindConfirmModalOnce() {
    if (confirmBound) return;
    const { modal, acceptBtn, cancelBtn, closeBtn } = getConfirmEls();
    if (!modal || !acceptBtn || !cancelBtn || !closeBtn) return;
    confirmBound = true;
    acceptBtn.addEventListener('click', () => {
      const fn = activeConfirmHandler;
      closeConfirmModal();
      if (typeof fn === 'function') fn();
    });
    cancelBtn.addEventListener('click', closeConfirmModal);
    closeBtn.addEventListener('click', closeConfirmModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeConfirmModal();
    });
  }

  function openConfirmModal({ title = 'Confirm Action', message, confirmText = 'Confirm', onConfirm }) {
    bindConfirmModalOnce();
    const { modal, title: titleEl, message: msgEl, acceptBtn } = getConfirmEls();
    if (!modal || !titleEl || !msgEl || !acceptBtn) return;
    titleEl.textContent = title;
    msgEl.textContent = message;
    acceptBtn.textContent = confirmText;
    activeConfirmHandler = onConfirm;
    modal.hidden = false;
    acceptBtn.focus();
  }

  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.18);
        gain.gain.setValueAtTime(0.001, now + idx * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.18 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.18);
        osc.stop(now + idx * 0.18 + 0.7);
      });
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  function animateValue(el, target, suffix = '') {
    if (!el) return;
    const numericTarget = Number(target);
    if (Number.isNaN(numericTarget)) {
      el.textContent = `${target}${suffix}`;
      return;
    }
    const startVal = Number.parseInt(el.dataset.lastNum ?? el.textContent, 10);
    el.dataset.lastNum = String(numericTarget);
    if (Number.isNaN(startVal) || startVal === numericTarget) {
      el.textContent = `${numericTarget}${suffix}`;
      return;
    }
    const duration = 260;
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const current = Math.round(startVal + (numericTarget - startVal) * progress);
      el.textContent = `${current}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = `${numericTarget}${suffix}`;
      }
    };
    requestAnimationFrame(step);
  }

  window.Daylist.utils = {
    createId,
    getLocalIsoFromDate,
    getLocalIsoDate,
    parseIsoDateLocal,
    formatDateShort,
    formatDateHeading,
    formatTimestamp,
    formatTimeOnly,
    formatDueTime,
    getDueBadgeInfo,
    getLastNDates,
    showToast,
    openConfirmModal,
    playGentleChime,
    animateValue,
  };
})();
