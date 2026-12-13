(() => {
  'use strict';

  window.Daylist = window.Daylist || {};
  window.Daylist.views = window.Daylist.views || {};

  function init(app) {
    const { store, utils } = app;

    const todayEl = document.getElementById('an-today');
    const weekEl = document.getElementById('an-week');
    const monthEl = document.getElementById('an-month');
    const avgRateEl = document.getElementById('an-avg-rate');
    const focusTotalEl = document.getElementById('an-focus-total');
    const bestDayEl = document.getElementById('an-best-day');
    const streakEl = document.getElementById('an-streak');
    const habitRateEl = document.getElementById('an-habit-rate');

    const weeklyBarsEl = document.getElementById('chart-weekly-bars');
    const trendLineEl = document.getElementById('chart-trend-line');
    const categoriesEl = document.getElementById('chart-categories');
    const focusBarsEl = document.getElementById('chart-focus-bars');

    function render() {
      const state = store.getState();
      const todayIso = utils.getLocalIsoDate(0);
      const last7 = utils.getLastNDates(7);
      const last30 = utils.getLastNDates(30);

      // Completed tasks grouped by local completion date
      const completedByDate = new Map();
      state.tasks.forEach((t) => {
        if (t.completed && t.completedAt) {
          const d = new Date(t.completedAt);
          if (!Number.isNaN(d.getTime())) {
            const iso = utils.getLocalIsoFromDate(d);
            completedByDate.set(iso, (completedByDate.get(iso) || 0) + 1);
          }
        }
      });

      const completedToday = completedByDate.get(todayIso) || 0;
      const completedWeek = last7.reduce((sum, iso) => sum + (completedByDate.get(iso) || 0), 0);

      const now = new Date();
      const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      let completedMonth = 0;
      completedByDate.forEach((count, iso) => {
        if (iso.startsWith(currentMonthPrefix)) completedMonth += count;
      });

      const activeTasks = state.tasks.filter((t) => !t.archived);
      const avgRate =
        activeTasks.length === 0
          ? 0
          : Math.round((activeTasks.filter((t) => t.completed).length / activeTasks.length) * 100);

      const totalFocusMin = state.focusSessions.reduce((sum, s) => sum + s.minutes, 0);

      // Most productive day across recorded completions
      let bestIso = null;
      let bestCount = 0;
      completedByDate.forEach((count, iso) => {
        if (count > bestCount) {
          bestCount = count;
          bestIso = iso;
        }
      });

      // Habit consistency across last 7 days
      let habitPossible = state.habits.length * 7;
      let habitDone = 0;
      state.habits.forEach((h) => {
        last7.forEach((iso) => {
          if (h.history[iso]) habitDone += 1;
        });
      });
      const habitRate = habitPossible === 0 ? 0 : Math.round((habitDone / habitPossible) * 100);

      todayEl.textContent = String(completedToday);
      weekEl.textContent = String(completedWeek);
      monthEl.textContent = String(completedMonth);
      avgRateEl.textContent = `${avgRate}%`;
      focusTotalEl.textContent =
        totalFocusMin >= 60
          ? `${Math.floor(totalFocusMin / 60)}h ${totalFocusMin % 60}m`
          : `${totalFocusMin}m`;
      bestDayEl.textContent = bestIso ? `${utils.formatDateShort(bestIso)} (${bestCount})` : '—';
      streakEl.textContent = `${store.getTaskStreak()}d`;
      habitRateEl.textContent = `${habitRate}%`;

      // 1. Weekly Productivity Bar Chart
      renderBarChart(
        weeklyBarsEl,
        last7.map((iso) => ({
          label: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(utils.parseIsoDateLocal(iso)),
          value: completedByDate.get(iso) || 0,
          tooltip: `${utils.formatDateShort(iso)}: ${completedByDate.get(iso) || 0} tasks`,
        }))
      );

      // 2. Task Completion Trend SVG Line/Area
      renderTrendSvg(
        trendLineEl,
        last7.map((iso) => ({
          label: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(utils.parseIsoDateLocal(iso)),
          value: completedByDate.get(iso) || 0,
        }))
      );

      // 3. Category Distribution
      renderCategoryDistribution(categoriesEl, activeTasks);

      // 4. Focus Time Chart (last 7 days)
      const focusByDate = new Map();
      state.focusSessions.forEach((s) => {
        const d = new Date(s.completedAt);
        if (!Number.isNaN(d.getTime())) {
          const iso = utils.getLocalIsoFromDate(d);
          focusByDate.set(iso, (focusByDate.get(iso) || 0) + s.minutes);
        }
      });

      renderBarChart(
        focusBarsEl,
        last7.map((iso) => ({
          label: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(utils.parseIsoDateLocal(iso)),
          value: focusByDate.get(iso) || 0,
          unit: 'm',
          tooltip: `${utils.formatDateShort(iso)}: ${focusByDate.get(iso) || 0} min focused`,
        }))
      );
    }

    function renderBarChart(container, items) {
      container.textContent = '';
      const maxVal = Math.max(...items.map((i) => i.value), 1);

      const chart = document.createElement('div');
      chart.className = 'bar-chart';

      items.forEach((item) => {
        const col = document.createElement('div');
        col.className = 'bar-col';
        col.title = item.tooltip;

        const val = document.createElement('span');
        val.className = 'bar-val';
        val.textContent = `${item.value}${item.unit || ''}`;

        const rect = document.createElement('div');
        rect.className = 'bar-rect';
        const pct = item.value === 0 ? 4 : Math.max(10, Math.round((item.value / maxVal) * 100));
        rect.style.height = `${pct}%`;
        if (item.value === 0) rect.style.opacity = '0.25';

        const lbl = document.createElement('span');
        lbl.className = 'bar-label';
        lbl.textContent = item.label;

        col.append(val, rect, lbl);
        chart.appendChild(col);
      });

      container.appendChild(chart);
    }

    function renderTrendSvg(container, points) {
      container.textContent = '';
      const width = 420;
      const height = 160;
      const padX = 24;
      const padY = 20;
      const maxVal = Math.max(...points.map((p) => p.value), 1);
      const stepX = (width - padX * 2) / Math.max(points.length - 1, 1);

      const coords = points.map((p, idx) => {
        const x = padX + idx * stepX;
        const y = height - padY - (p.value / maxVal) * (height - padY * 2);
        return { x, y, ...p };
      });

      const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
      const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${width} ${height + 24}`);
      svg.setAttribute('class', 'trend-svg');

      const area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      area.setAttribute('d', areaPath);
      area.setAttribute('fill', 'var(--forest-tint)');
      svg.appendChild(area);

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', linePath);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', 'var(--forest)');
      line.setAttribute('stroke-width', '2.2');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(line);

      coords.forEach((c) => {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', String(c.x));
        dot.setAttribute('cy', String(c.y));
        dot.setAttribute('r', '4');
        dot.setAttribute('fill', 'var(--bg-paper)');
        dot.setAttribute('stroke', 'var(--forest)');
        dot.setAttribute('stroke-width', '2');
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `${c.label}: ${c.value} tasks`;
        dot.appendChild(title);
        svg.appendChild(dot);

        const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        lbl.setAttribute('x', String(c.x));
        lbl.setAttribute('y', String(height + 10));
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('font-size', '11');
        lbl.setAttribute('fill', 'var(--charcoal-soft)');
        lbl.textContent = c.label;
        svg.appendChild(lbl);
      });

      container.appendChild(svg);
    }

    function renderCategoryDistribution(container, tasks) {
      container.textContent = '';
      if (tasks.length === 0) {
        const p = document.createElement('p');
        p.className = 'glance-empty';
        p.textContent = 'Add tasks to see category distribution.';
        container.appendChild(p);
        return;
      }

      const counts = new Map();
      store.VALID_CATEGORIES.forEach((c) => counts.set(c, 0));
      tasks.forEach((t) => {
        counts.set(t.category, (counts.get(t.category) || 0) + 1);
      });

      const wrap = document.createElement('div');
      wrap.className = 'category-bars';

      counts.forEach((count, cat) => {
        const pct = Math.round((count / tasks.length) * 100);
        const row = document.createElement('div');
        row.className = 'cat-bar-row';

        const top = document.createElement('div');
        top.className = 'cat-bar-top';
        const name = document.createElement('span');
        name.textContent = cat;
        const val = document.createElement('span');
        val.className = 'task-created-time';
        val.textContent = `${count} (${pct}%)`;
        top.append(name, val);

        const track = document.createElement('div');
        track.className = 'cat-bar-track';
        const fill = document.createElement('div');
        fill.className = 'cat-bar-fill';
        fill.style.width = `${pct}%`;
        track.appendChild(fill);

        row.append(top, track);
        wrap.appendChild(row);
      });

      container.appendChild(wrap);
    }

    return { render };
  }

  window.Daylist.views.analytics = { init };
})();
