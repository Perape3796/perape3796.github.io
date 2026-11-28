/* 박종혁 지역산업 DB·통계 — 화면 전환, 그래프, 계산기 */
(function () {
  'use strict';

  var VIEWS = ['home', 'analysis', 'indicators', 'books', 'about', 'sources'];
  var SITE = '박종혁 지역산업 DB·통계';
  var NS = 'http://www.w3.org/2000/svg';
  var DATA = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function fmt(n, d) { return Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function signed(n, d) { return (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d); }

  /* ───────── 화면 전환 ───────── */
  var shown = null;
  function current() {
    var h = '';
    try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { h = ''; }
    if (!h || h === 'top') return { view: 'home' };
    if (VIEWS.indexOf(h) >= 0) return { view: h };
    var el = document.getElementById(h);
    var v = el && el.closest ? el.closest('.view') : null;
    return v ? { view: v.getAttribute('data-view'), target: el } : { view: 'home' };
  }
  function route() {
    var c = current();
    if (c.view !== shown) {
      $$('.view').forEach(function (v) {
        var on = v.getAttribute('data-view') === c.view;
        v.hidden = !on;
        v.classList.remove('enter');
        if (on) { void v.offsetWidth; v.classList.add('enter'); }
      });
      $$('.nav a, .tabbar a').forEach(function (a) {
        if (a.getAttribute('href') === '#' + c.view) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      var link = $('.nav a[href="#' + c.view + '"]');
      document.title = c.view === 'home' || !link ? SITE : link.textContent + ' · ' + SITE;
      shown = c.view;
    }
    if (c.target) {
      if (c.target.tagName === 'DETAILS') c.target.open = true;
      requestAnimationFrame(function () { c.target.scrollIntoView({ block: 'start' }); });
    } else {
      window.scrollTo(0, 0);
    }
    if (c.view === 'analysis') renderCharts();
    if (c.view === 'indicators') initCalcs();
  }
  window.addEventListener('hashchange', route);

  /* ───────── 자료 불러오기 ───────── */
  function load() {
    fetch('data/gb-industry-2024.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { DATA = d; fillStats(); fillSource(); if (shown === 'analysis') renderCharts(true); })
      .catch(function () {
        $$('[data-stats]').forEach(function (b) { b.textContent = '자료를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'; });
      });
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function fillStats() {
    var g = DATA.gb, n = DATA.nat;
    var tiles = [
      ['제조업 종사자', fmt(g.mfg), '명', '17개 시도 중 ' + g.rankMfg + '위'],
      ['제조업 비중', fmt(g.mfgShare, 1), '%', '전국 ' + fmt(n.mfgShare, 1) + '%'],
      ['제조업 입지계수', fmt(g.lq, 2), '', '17개 시도 중 ' + g.rankLQ + '위'],
      ['전국 제조업 종사자 중 비중', fmt(g.natShare, 1), '%', '경상북도가 차지하는 몫']
    ];
    $$('[data-stats]').forEach(function (box) {
      box.textContent = '';
      tiles.forEach(function (t) {
        var s = el('div', 'stat');
        s.appendChild(el('div', 'l', t[0]));
        var v = el('div', 'v', t[1]);
        if (t[2]) v.appendChild(el('small', null, t[2]));
        s.appendChild(v);
        s.appendChild(el('div', 'd', t[3]));
        box.appendChild(s);
      });
    });
  }
  function fillSource() {
    var s = DATA.source, line = $('#src-line');
    if (line) line.textContent = '자료: ' + s.org + ', 「' + s.survey + '」 ' + s.table.replace(/\(’20~ \)/, '') + '(2024년 기준, 2025.12.29. 갱신). 국가통계포털(KOSIS) 2026.11.28. 조회. 비중·입지계수·증가율은 원자료로 계산했습니다.';
  }

  /* ───────── 그래프 도구 ───────── */
  function S(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function T(parent, x, y, text, cls, anchor) {
    var t = S('text', { x: x, y: y, 'class': cls || '', 'text-anchor': anchor || 'start' }, parent);
    t.textContent = text;
    return t;
  }
  var mctx = document.createElement('canvas').getContext('2d');
  function tw(s, size, weight) {
    mctx.font = (weight || 400) + ' ' + (size || 12) + 'px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    return mctx.measureText(s).width;
  }
  function hbar(x0, y, w, h, r) {
    if (w <= 0.5) return '';
    r = Math.min(r, w, h / 2);
    return 'M' + x0 + ',' + y + 'H' + (x0 + w - r) + 'Q' + (x0 + w) + ',' + y + ' ' + (x0 + w) + ',' + (y + r) +
      'V' + (y + h - r) + 'Q' + (x0 + w) + ',' + (y + h) + ' ' + (x0 + w - r) + ',' + (y + h) + 'H' + x0 + 'Z';
  }
  function tip(box) {
    var t = $('.tip', box);
    if (!t) { t = el('div', 'tip'); t.hidden = true; box.appendChild(t); }
    return t;
  }
  function showTip(box, info, x, y) {
    var t = tip(box);
    t.textContent = '';
    t.appendChild(el('b', null, info.title));
    info.rows.forEach(function (r) {
      var row = el('div', 'r');
      row.appendChild(el('span', null, r[0]));
      row.appendChild(el('span', null, r[1]));
      t.appendChild(row);
    });
    t.hidden = false;
    var bw = box.clientWidth, w = t.offsetWidth, h = t.offsetHeight;
    var left = x + 14; if (left + w > bw) left = Math.max(0, x - w - 14);
    var top = y - h - 10; if (top < 0) top = y + 16;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function hideTip(box) { var t = $('.tip', box); if (t) t.hidden = true; }
  function bindTip(box, node, info, onEnter, onLeave) {
    function on(e) {
      var r = box.getBoundingClientRect(), x, y;
      if (e.type !== 'focus' && e.clientX != null) { x = e.clientX - r.left; y = e.clientY - r.top; }
      else { var nb = node.getBoundingClientRect(); x = nb.left - r.left + nb.width / 2; y = nb.top - r.top + 4; }
      if (onEnter) onEnter();
      showTip(box, typeof info === 'function' ? info() : info, x, y);
    }
    function off() { hideTip(box); if (onLeave) onLeave(); }
    node.addEventListener('pointermove', on);
    node.addEventListener('focus', on);
    node.addEventListener('pointerleave', off);
    node.addEventListener('blur', off);
  }
  function fresh(box) { $$('svg', box).forEach(function (s) { s.remove(); }); hideTip(box); }
  function niceTicks(max, count) {
    var raw = max / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), step;
    var f = raw / mag; step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    var out = []; for (var v = 0; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  }

  /* 가로 막대 */
  function barChart(box, items, o) {
    fresh(box);
    var W = box.clientWidth; if (!W) return;
    var need = Math.max.apply(null, items.map(function (i) { return tw(i.label, 12, i.strong ? 600 : 400); })) + 14;
    var narrow = need > W * 0.42 || W < 300;
    var labelW = narrow ? 0 : need;
    var valW = 44, rowH = narrow ? 40 : 26, bh = 14, top = 18, axisH = 22;
    var plotX = labelW, plotW = W - labelW - valW;
    var max = o.max;
    function x(v) { return plotX + v / max * plotW; }
    var H = top + items.length * rowH + axisH;
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': o.aria });
    o.ticks.forEach(function (t) {
      S('line', { x1: x(t), x2: x(t), y1: top - 4, y2: H - axisH + 2, 'class': 'grid' }, svg);
      T(svg, x(t), H - 6, o.tickFmt(t), '', 'middle');
    });
    items.forEach(function (it, i) {
      var y0 = top + i * rowH;
      var g = S('g', { 'class': 'row', tabindex: 0, 'aria-label': it.aria }, svg);
      var by = narrow ? y0 + 18 : y0 + (rowH - bh) / 2;
      if (narrow) T(g, plotX, y0 + 12, it.label, it.strong ? 'strong' : 'ink');
      else T(g, labelW - 10, by + bh / 2 + 4, it.label, it.strong ? 'strong' : 'ink', 'end');
      S('path', { d: hbar(x(0), by, x(it.value) - x(0), bh, 4), 'class': 'bar ' + it.cls }, g);
      T(g, x(it.value) + 6, by + bh / 2 + 4, o.valFmt(it.value), it.strong ? 'strong' : '');
      S('rect', { x: 0, y: y0, width: W, height: rowH, 'class': 'hit' }, g);
      bindTip(box, g, it.tip);
    });
    if (o.ref != null) {
      S('line', { x1: x(o.ref), x2: x(o.ref), y1: top - 10, y2: H - axisH + 4, 'class': 'ref' }, svg);
      T(svg, x(o.ref) + 4, top - 8, o.refLabel, 'ink');
    }
    box.appendChild(svg);
  }

  /* 꺾은선 작은 그림 여러 개 */
  function trendChart(box, panels, years) {
    fresh(box);
    var W = box.clientWidth; if (!W) return;
    var cols = W < 520 ? 1 : 2, gap = 24;
    var pw = (W - gap * (cols - 1)) / cols, ph = 190;
    var rows = Math.ceil(panels.length / cols);
    var H = rows * (ph + 30);
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': '경상북도와 전국의 종사자 지수 추이' });
    var all = []; panels.forEach(function (p) { all = all.concat(p.a, p.b); });
    var lo = Math.floor(Math.min.apply(null, all) - 1), hi = Math.ceil(Math.max.apply(null, all) + 1);
    panels.forEach(function (p, k) {
      var ox = (k % cols) * (pw + gap), oy = Math.floor(k / cols) * (ph + 30);
      var L = 34, R = 50, Tp = 26, B = 22;
      var g = S('g', { transform: 'translate(' + ox + ',' + oy + ')' }, svg);
      T(g, 0, 14, p.title, 'strong');
      function X(i) { return L + i * (pw - L - R) / (years.length - 1); }
      function Y(v) { return Tp + (hi - v) / (hi - lo) * (ph - Tp - B); }
      var step = (hi - lo) <= 8 ? 2 : 5;
      for (var v = Math.ceil(lo / step) * step; v <= hi; v += step) {
        S('line', { x1: L, x2: pw - R, y1: Y(v), y2: Y(v), 'class': v === 100 ? 'axis' : 'grid' }, g);
        T(g, L - 6, Y(v) + 4, String(v), '', 'end');
      }
      years.forEach(function (yr, i) { T(g, X(i), ph - 4, String(yr), '', 'middle'); });
      [['b', p.b], ['a', p.a]].forEach(function (s) {
        var d = s[1].map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ',' + Y(v); }).join('');
        S('path', { d: d, 'class': 'l-' + s[0] }, g);
        var li = s[1].length - 1;
        S('circle', { cx: X(li), cy: Y(s[1][li]), r: 4, 'class': 'm-' + s[0] + ' ring' }, g);
      });
      var ea = p.a[p.a.length - 1], eb = p.b[p.b.length - 1];
      var ya = Y(ea), yb = Y(eb);
      if (Math.abs(ya - yb) < 14) { if (ya <= yb) { ya -= 7; yb += 7; } else { ya += 7; yb -= 7; } }
      T(g, pw - R + 8, ya + 4, fmt(ea, 1), 'ink');
      T(g, pw - R + 8, yb + 4, fmt(eb, 1), 'ink');
      var hair = S('line', { x1: 0, x2: 0, y1: Tp, y2: ph - B, 'class': 'hair', visibility: 'hidden' }, g);
      years.forEach(function (yr, i) {
        var w = (pw - L - R) / (years.length - 1);
        var hit = S('rect', { x: X(i) - w / 2, y: Tp, width: w, height: ph - Tp - B, 'class': 'hit', tabindex: 0, 'aria-label': p.title + ' ' + yr + '년' }, g);
        bindTip(box, hit, function () {
          return { title: p.title + ' · ' + yr + '년', rows: [
            ['경상북도', fmt(p.a[i], 1) + ' (' + fmt(p.aRaw[i]) + '명)'],
            ['전국', fmt(p.b[i], 1) + ' (' + fmt(p.bRaw[i]) + '명)']] };
        }, function () { hair.setAttribute('x1', X(i)); hair.setAttribute('x2', X(i)); hair.setAttribute('visibility', 'visible'); },
        function () { hair.setAttribute('visibility', 'hidden'); });
      });
    });
    box.appendChild(svg);
  }

  /* 점 비교(경상북도와 전국) */
  function dotChart(box, items, o) {
    fresh(box);
    var W = box.clientWidth; if (!W) return;
    var narrow = W < 520;
    var labelW = narrow ? 0 : Math.min(Math.max.apply(null, items.map(function (i) { return tw(i.label); })) + 14, W * 0.38);
    var rowH = narrow ? 38 : 24, top = 8, axisH = 22, R = 16;
    var plotX = labelW + 6, plotW = W - plotX - R;
    function x(v) { return plotX + v / o.max * plotW; }
    var H = top + items.length * rowH + axisH;
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': o.aria });
    o.ticks.forEach(function (t) {
      S('line', { x1: x(t), x2: x(t), y1: top - 2, y2: H - axisH + 2, 'class': 'grid' }, svg);
      T(svg, x(t), H - 6, o.tickFmt(t), '', 'middle');
    });
    items.forEach(function (it, i) {
      var y0 = top + i * rowH, cy = narrow ? y0 + 26 : y0 + rowH / 2;
      var g = S('g', { 'class': 'row', tabindex: 0, 'aria-label': it.aria }, svg);
      if (narrow) T(g, plotX - 6, y0 + 12, it.label, 'ink'); else T(g, labelW - 8, cy + 4, it.label, 'ink', 'end');
      S('line', { x1: x(Math.min(it.a, it.b)), x2: x(Math.max(it.a, it.b)), y1: cy, y2: cy, 'class': 'grid' }, g);
      S('circle', { cx: x(it.b), cy: cy, r: 5, 'class': 'm-b ring' }, g);
      S('circle', { cx: x(it.a), cy: cy, r: 5, 'class': 'm-a ring' }, g);
      S('rect', { x: 0, y: y0, width: W, height: rowH, 'class': 'hit' }, g);
      bindTip(box, g, it.tip);
    });
    box.appendChild(svg);
  }

  /* 거품 산점도(업종 포트폴리오) */
  function bubbleChart(box, items) {
    fresh(box);
    var W = box.clientWidth; if (!W) return;
    var H = Math.max(320, Math.min(480, Math.round(W * 0.58)));
    var L = 46, R = 16, Tp = 14, B = 40;
    var xmax = Math.ceil(Math.max.apply(null, items.map(function (i) { return i.lq; })) * 2 + 0.4) / 2;
    var ym = Math.max.apply(null, items.map(function (i) { return Math.abs(i.diff); }));
    var ymax = Math.ceil(ym + 0.6);
    function X(v) { return L + v / xmax * (W - L - R); }
    function Y(v) { return Tp + (ymax - v) / (2 * ymax) * (H - Tp - B); }
    var smax = Math.max.apply(null, items.map(function (i) { return i.size; }));
    var rmax = W < 520 ? 18 : 26;
    function rad(s) { return 4 + (rmax - 4) * Math.sqrt(s / smax); }
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': '경상북도 제조업 업종의 입지계수와 성장 격차' });
    for (var t = 0; t <= xmax + 1e-9; t += 0.5) {
      S('line', { x1: X(t), x2: X(t), y1: Tp, y2: H - B, 'class': 'grid' }, svg);
      T(svg, X(t), H - B + 16, fmt(t, 1), '', 'middle');
    }
    var ystep = ymax <= 4 ? 1 : 2;
    for (var v = -ymax; v <= ymax + 1e-9; v += ystep) {
      S('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), 'class': 'grid' }, svg);
      T(svg, L - 6, Y(v) + 4, signed(v, 0), '', 'end');
    }
    T(svg, (L + W - R) / 2, H - 6, '입지계수(전국 평균 = 1.0)', '', 'middle');
    var yl = T(svg, 12, (Tp + H - B) / 2, '성장 격차(%p)', '', 'middle');
    yl.setAttribute('transform', 'rotate(-90 12 ' + ((Tp + H - B) / 2) + ')');
    S('line', { x1: X(1), x2: X(1), y1: Tp, y2: H - B, 'class': 'ref' }, svg);
    S('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), 'class': 'ref' }, svg);
    T(svg, W - R - 4, Tp + 14, '선도', 'quad', 'end');
    T(svg, L + 6, Tp + 14, '성장유망', 'quad');
    T(svg, W - R - 4, H - B - 8, '성숙', 'quad', 'end');
    T(svg, L + 6, H - B - 8, '정체', 'quad');
    var order = items.slice().sort(function (a, b) { return b.size - a.size; });
    var placed = [];
    function hits(bx) { return placed.some(function (p) { return !(bx.x2 < p.x1 || bx.x1 > p.x2 || bx.y2 < p.y1 || bx.y1 > p.y2); }); }
    order.forEach(function (it) {
      var cx = X(it.lq), cy = Y(it.diff), r = rad(it.size);
      var g = S('g', { 'class': 'pt', tabindex: 0, 'aria-label': it.aria }, svg);
      S('circle', { cx: cx, cy: cy, r: r, 'class': 'bub m-b' }, g);
      S('circle', { cx: cx, cy: cy, r: Math.max(r + 6, 12), 'class': 'hit' }, g);
      bindTip(box, g, it.tip);
      placed.push({ x1: cx - r, x2: cx + r, y1: cy - r, y2: cy + r });
    });
    var labelled = 0;
    order.forEach(function (it) {
      if (labelled >= (W < 520 ? 5 : 8)) return;
      var cx = X(it.lq), cy = Y(it.diff), r = rad(it.size), w = tw(it.short) + 4;
      var cands = [[cx + r + 4, cy + 4, 'start'], [cx - r - 4, cy + 4, 'end'], [cx, cy - r - 6, 'middle'], [cx, cy + r + 14, 'middle'],
        [cx + r + 4, cy - 12, 'start'], [cx + r + 4, cy + 20, 'start'], [cx - r - 4, cy - 12, 'end'], [cx - r - 4, cy + 20, 'end']];
      for (var c = 0; c < cands.length; c++) {
        var p = cands[c], x1 = p[2] === 'start' ? p[0] : p[2] === 'end' ? p[0] - w : p[0] - w / 2;
        var bx = { x1: x1, x2: x1 + w, y1: p[1] - 11, y2: p[1] + 3 };
        if (bx.x1 < L || bx.x2 > W - R || bx.y1 < Tp || bx.y2 > H - B) continue;
        if (hits(bx)) continue;
        T(svg, p[0], p[1], it.short, 'ink', p[2]);
        placed.push(bx); labelled++; break;
      }
    });
    box.appendChild(svg);
  }

  /* 표 보기 */
  function tableInto(det, head, rows) {
    if ($('table', det)) return;
    var wrap = el('div', 'mini-wrap'), tb = el('table', 'mini'), th = el('thead'), tr = el('tr');
    head.forEach(function (h, i) { tr.appendChild(el('th', i ? 'num' : null, h)); });
    th.appendChild(tr); tb.appendChild(th);
    var body = el('tbody');
    rows.forEach(function (r) {
      var row = el('tr');
      r.forEach(function (c, i) { row.appendChild(el('td', i ? 'num' : null, c)); });
      body.appendChild(row);
    });
    tb.appendChild(body); wrap.appendChild(tb); det.appendChild(wrap);
  }

  /* ───────── 분석 화면 그리기 ───────── */
  var widths = {};
  function drawAll(force) {
    if (!DATA) return;
    var d = DATA;
    function need(id) { var b = document.getElementById(id); if (!b) return null; var w = b.clientWidth; if (!force && widths[id] === w) return null; widths[id] = w; return b; }

    var b1 = need('ch-sido');
    if (b1) {
      var maxLQ = Math.max.apply(null, d.sido.map(function (s) { return s.lq; }));
      barChart(b1, d.sido.map(function (s) {
        var gb = s.code === '37';
        return {
          label: s.name, value: s.lq, cls: gb ? 'm-a' : 'm-m', strong: gb,
          aria: s.name + ' 입지계수 ' + fmt(s.lq, 2),
          tip: { title: s.name + ' 제조업', rows: [['입지계수', fmt(s.lq, 2) + ' (' + s.rankLQ + '위)'], ['제조업 종사자', fmt(s.mfg) + '명'], ['전체 종사자 중 비중', fmt(s.share, 1) + '%']] }
        };
      }), { max: Math.ceil(maxLQ * 2) / 2 + 0.1, ticks: [0, 0.5, 1, 1.5, 2], tickFmt: function (t) { return fmt(t, 1); }, valFmt: function (v) { return fmt(v, 2); }, ref: 1, refLabel: '전국 평균 1.0', aria: '시도별 제조업 입지계수 막대그래프' });
    }

    var b2 = need('ch-trend');
    if (b2) {
      var tr = d.trend;
      function idx(a) { return a.map(function (v) { return v / a[0] * 100; }); }
      trendChart(b2, [
        { title: '전체 산업', a: idx(tr.gbTotal), b: idx(tr.natTotal), aRaw: tr.gbTotal, bRaw: tr.natTotal },
        { title: '제조업', a: idx(tr.gbMfg), b: idx(tr.natMfg), aRaw: tr.gbMfg, bRaw: tr.natMfg }
      ], tr.years);
    }

    var mids = d.mid.filter(function (m) { return m.gb >= 1000; });
    var b3 = need('ch-mid');
    if (b3) {
      var mx = Math.max.apply(null, mids.map(function (m) { return m.lq; }));
      barChart(b3, mids.map(function (m) {
        return {
          label: m.name, value: m.lq, cls: m.lq >= 1 ? 'm-b' : 'm-m',
          aria: m.name + ' 입지계수 ' + fmt(m.lq, 2),
          tip: { title: m.name + '(' + m.code.slice(1) + ')', rows: [['입지계수', fmt(m.lq, 2)], ['경상북도 종사자', fmt(m.gb) + '명'], ['전국 같은 업종 중 비중', fmt(m.shareNat, 1) + '%']] }
        };
      }), { max: Math.ceil(mx * 2) / 2 + 0.1, ticks: niceTicks(Math.ceil(mx * 2) / 2, 4), tickFmt: function (t) { return fmt(t, 1); }, valFmt: function (v) { return fmt(v, 2); }, ref: 1, refLabel: '전국 평균 1.0', aria: '경상북도 제조업 중분류 업종별 입지계수 막대그래프' });
      var small = d.mid.filter(function (m) { return m.gb < 1000; }).sort(function (a, b) { return b.gb - a.gb; });
      var note = $('#mid-note');
      if (note) note.textContent = '경상북도 종사자가 1,000명 미만이라 그래프에서 뺀 업종: ' + small.map(function (m) { return m.name + '(' + fmt(m.gb) + '명, 입지계수 ' + fmt(m.lq, 2) + ')'; }).join(', ') + '. 규모가 작으면 몇 명의 변화로도 값이 크게 흔들립니다.';
    }

    var b4 = need('ch-port');
    if (b4) {
      bubbleChart(b4, mids.map(function (m) {
        var diff = m.cagrGb - m.cagrNat;
        return {
          lq: m.lq, diff: diff, size: m.gb, short: m.name,
          aria: m.name + ' 입지계수 ' + fmt(m.lq, 2) + ', 성장 격차 ' + signed(diff, 1) + '%p',
          tip: { title: m.name, rows: [['입지계수(2024년)', fmt(m.lq, 2)], ['경상북도 연평균 증가율', signed(m.cagrGb, 1) + '%'], ['전국 연평균 증가율', signed(m.cagrNat, 1) + '%'], ['성장 격차', signed(diff, 1) + '%p'], ['종사자(2024년)', fmt(m.gb) + '명']] }
        };
      }));
    }

    var b5 = need('ch-big');
    if (b5) {
      var bigs = d.big.slice().sort(function (a, b) { return b.gbShare - a.gbShare; });
      var bm = Math.max.apply(null, bigs.map(function (x) { return Math.max(x.gbShare, x.natShare); }));
      var top = Math.ceil(bm / 5) * 5;
      dotChart(b5, bigs.map(function (x) {
        return {
          label: x.name, a: x.gbShare, b: x.natShare,
          aria: x.name + ' 경상북도 ' + fmt(x.gbShare, 1) + '%, 전국 ' + fmt(x.natShare, 1) + '%',
          tip: { title: x.name, rows: [['경상북도', fmt(x.gbShare, 1) + '% (' + fmt(x.gb) + '명)'], ['전국', fmt(x.natShare, 1) + '%'], ['차이', signed(x.gbShare - x.natShare, 1) + '%p']] }
        };
      }), { max: top, ticks: niceTicks(top, 5), tickFmt: function (t) { return fmt(t, 0) + '%'; }, aria: '대분류 산업별 종사자 비중 비교' });
    }
  }
  var tablesDone = false;
  function tables() {
    if (tablesDone || !DATA) return; tablesDone = true;
    var d = DATA;
    $$('details.tview').forEach(function (det) {
      det.addEventListener('toggle', function () {
        if (!det.open) return;
        var k = det.getAttribute('data-table');
        if (k === 'sido') tableInto(det, ['시도', '입지계수', '제조업 종사자(명)', '비중(%)'], d.sido.map(function (s) { return [s.name, fmt(s.lq, 2), fmt(s.mfg), fmt(s.share, 1)]; }));
        if (k === 'trend') tableInto(det, ['연도', '경북 전체', '전국 전체', '경북 제조업', '전국 제조업'], d.trend.years.map(function (y, i) { return [String(y), fmt(d.trend.gbTotal[i]), fmt(d.trend.natTotal[i]), fmt(d.trend.gbMfg[i]), fmt(d.trend.natMfg[i])]; }));
        if (k === 'mid') tableInto(det, ['업종(코드)', '입지계수', '경북 종사자(명)', '전국 대비(%)'], d.mid.map(function (m) { return [m.name + '(' + m.code.slice(1) + ')', fmt(m.lq, 2), fmt(m.gb), fmt(m.shareNat, 1)]; }));
        if (k === 'port') tableInto(det, ['업종', '입지계수', '경북 증가율(%)', '전국 증가율(%)', '격차(%p)'], d.mid.filter(function (m) { return m.gb >= 1000; }).map(function (m) { return [m.name, fmt(m.lq, 2), signed(m.cagrGb, 1), signed(m.cagrNat, 1), signed(m.cagrGb - m.cagrNat, 1)]; }));
        if (k === 'big') tableInto(det, ['산업', '경북(%)', '전국(%)', '경북 종사자(명)'], d.big.slice().sort(function (a, b) { return b.gbShare - a.gbShare; }).map(function (x) { return [x.name, fmt(x.gbShare, 1), fmt(x.natShare, 1), fmt(x.gb)]; }));
      });
    });
  }
  var ro = null, raf = 0;
  function renderCharts(force) {
    if (!DATA) return;
    tables();
    requestAnimationFrame(function () { drawAll(force); });
    if (!ro && 'ResizeObserver' in window) {
      ro = new ResizeObserver(function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { if (shown === 'analysis') drawAll(false); }); });
      $$('#analysis .chart').forEach(function (c) { ro.observe(c); });
    }
  }

  /* ───────── 계산기 ───────── */
  function num(input) { var v = parseFloat(String(input.value).replace(/[^0-9.\-]/g, '')); return isFinite(v) ? v : NaN; }
  var calcsReady = false;
  function initCalcs() {
    if (calcsReady) return; calcsReady = true;
    var lq = $('#calc-lq');
    if (lq) {
      var f = {}; $$('input', lq).forEach(function (i) { f[i.getAttribute('data-k')] = i; });
      var upd = function () {
        var a = num(f.a), b = num(f.b), c = num(f.c), d = num(f.d), out = $('[data-out]', lq), why = $('[data-why]', lq);
        if (!(a >= 0 && b > 0 && c > 0 && d > 0)) { out.textContent = '–'; why.textContent = '네 칸 모두 0보다 큰 숫자를 넣어 주세요.'; return; }
        if (a > b || c > d) { out.textContent = '–'; why.textContent = '해당 산업 종사자는 전체 종사자보다 클 수 없습니다.'; return; }
        var sa = a / b, sb = c / d, v = sa / sb, m = Math.max(sa, sb);
        out.textContent = fmt(v, 2);
        $('[data-sa]', lq).textContent = '지역 안 비중 ' + fmt(sa * 100, 1) + '%';
        $('[data-sb]', lq).textContent = '전국 안 비중 ' + fmt(sb * 100, 1) + '%';
        $('[data-fa]', lq).style.width = (sa / m * 100) + '%';
        $('[data-fb]', lq).style.width = (sb / m * 100) + '%';
        why.textContent = v >= 1.25 ? '전국 평균의 ' + fmt(v, 2) + '배로, 뚜렷한 특화(1.25 이상)로 봅니다.' : v >= 1 ? '전국 평균보다 조금 더 모여 있습니다(1.0 이상 1.25 미만).' : '전국 평균보다 덜 모여 있습니다(1.0 미만).';
      };
      bindInputs(lq, upd); upd();
    }
    var cg = $('#calc-cagr');
    if (cg) {
      var g = {}; $$('input', cg).forEach(function (i) { g[i.getAttribute('data-k')] = i; });
      var upd2 = function () {
        var y0 = num(g.y0), y1 = num(g.y1), v0 = num(g.v0), v1 = num(g.v1), out = $('[data-out]', cg), why = $('[data-why]', cg), mini = $('[data-mini]', cg);
        fresh(mini);
        var n = y1 - y0;
        if (!(n > 0 && n <= 100 && v0 > 0 && v1 >= 0)) { out.textContent = '–'; why.textContent = '마지막 연도는 시작 연도보다 커야 하고, 시작 값은 0보다 커야 합니다.'; return; }
        var r = Math.pow(v1 / v0, 1 / n) - 1, total = v1 / v0 - 1;
        out.textContent = signed(r * 100, 2); out.appendChild(el('small', null, '%'));
        why.textContent = '경과 연수 ' + fmt(n) + '년 · 기간 전체 증가율 ' + signed(total * 100, 1) + '%. 이를 연수로 단순히 나눈 ' + signed(total * 100 / n, 1) + '%와는 다릅니다.';
        var W = mini.clientWidth || 260, H = 90, L = 4, R = 4, Tp = 14, B = 16;
        var pts = Math.min(n, 60), vals = [];
        for (var i = 0; i <= pts; i++) vals.push(v0 * Math.pow(1 + r, n * i / pts));
        var lo = Math.min(v0, v1), hi = Math.max(v0, v1); if (hi === lo) { hi = lo + 1; }
        function X(i) { return L + i / pts * (W - L - R); }
        function Y(v) { return Tp + (hi - v) / (hi - lo) * (H - Tp - B); }
        var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': '해마다 같은 비율로 늘어나는 경로' });
        S('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, 'class': 'axis' }, svg);
        S('path', { d: vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ',' + Y(v); }).join(''), 'class': 'l-b' }, svg);
        S('circle', { cx: X(0), cy: Y(v0), r: 4, 'class': 'm-b ring' }, svg);
        S('circle', { cx: X(pts), cy: Y(v1), r: 4, 'class': 'm-b ring' }, svg);
        T(svg, X(0), H - 3, String(y0), '', 'start');
        T(svg, X(pts), H - 3, String(y1), '', 'end');
        mini.appendChild(svg);
      };
      bindInputs(cg, upd2); upd2();
    }
  }
  function bindInputs(root, fn) {
    $$('input', root).forEach(function (i) {
      i.addEventListener('input', fn);
      i.addEventListener('blur', function () {
        var v = num(i); if (!isFinite(v)) return;
        i.value = i.getAttribute('data-k').charAt(0) === 'y' ? String(Math.round(v)) : fmt(v, v % 1 ? 2 : 0);
      });
    });
  }

  /* ───────── 연락처 복사 ───────── */
  (function () {
    var btn = document.getElementById('copy-email'), addr = document.getElementById('email');
    if (!btn || !addr) return;
    btn.addEventListener('click', function () {
      var text = addr.textContent.trim();
      function selectIt() {
        var r = document.createRange(); r.selectNodeContents(addr);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        btn.textContent = '선택됨';
      }
      try { navigator.clipboard.writeText(text).then(function () { btn.textContent = '복사됨'; }, selectIt); } catch (e) { selectIt(); }
      setTimeout(function () { btn.textContent = '복사'; }, 2000);
    });
  })();

  /* ───────── 앱 설치 ───────── */
  (function () {
    var btn = document.getElementById('install-app'), hint = document.getElementById('ios-hint');
    var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (btn && !standalone) btn.hidden = false; });
    if (btn) btn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; btn.hidden = true; });
    });
    window.addEventListener('appinstalled', function () { if (btn) btn.hidden = true; });
    var ua = navigator.userAgent || '';
    var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (hint && ios && !standalone) hint.hidden = false;
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    }
  })();

  route();
  load();
})();
