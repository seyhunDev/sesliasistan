/* Ana sayfa canlı kareleri (Seyhun 2026-12-17 "animasyonlar gerçekçi değil; Optimist, hızlar, çizgiler"; örnek
   https://claude.ai/artifact/QL8poBRpiMA4XTcwyqomn8 onaylandı). Velora tarafının dosyası (Sailing'den kopyalanmadı):
   engine.js, boat-draw.js, rules.js, scenarios.js yüklendikten sonra çalışır.
   SailLive.sail(kutu, senaryo): hazır senaryo GERÇEK HIZDA (hızlandırılmadan) döngüde; hepsi Optimist; anlatılan teknelerde
     soluklaşan iz çizgisi, dümen suyu ve "3,8 kn" hız.
   SailLive.yonet(kutu): Antrenmanı yönet haritası gibi küçük bir orsa-pupa antrenmanı: start hattı, rüzgârüstü şamandıra, laylinelar;
     dört Optimist 45° orsa, tramolada yavaşlayıp hızlanır, şamandırayı dönen pupaya iner; rüzgâr birkaç derece salınır;
     "1302 · 3,6 kn". Hızlar Optimist'in rüzgâra göre orsa hızından (engine BOAT_CLASSES).
   İkisi de: ekranda değilken ve sekme gizliyken durur, ~30 kare/sn, "hareketi azalt" açıksa tek durağan kare. Dönen fonksiyon durdurur. */
(function () {
  const E = SailEngine, NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = v => v.toFixed(1).replace('.', ',');
  const DIRS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const LBL = 'font-family:-apple-system,system-ui,sans-serif;font-weight:600';

  // Sol üstte rüzgâr: ok (estiği yöne) + "10 kn K". SVG değil (kare içindeki svg kuralları tam kaplatır).
  function windChip(box) {
    const c = document.createElement('span');
    c.className = 'sl-wind';
    c.innerHTML = '<i>↓</i><b></b>';
    box.appendChild(c);
    let last = '';
    return (from, kn) => {
      const s = `${Math.round(from)}|${Math.round(kn)}`;
      if (s === last) return;
      last = s;
      c.firstChild.style.transform = `rotate(${Math.round(from)}deg)`;
      c.lastChild.textContent = `${Math.round(kn)} kn ${DIRS[Math.round((((from % 360) + 360) % 360) / 45) % 8]}`;
    };
  }

  // Ortak döngü: görünürken ~30 kare/sn çizer
  function loop(box, tick) {
    let raf = 0, vis = true, last = 0, prev = 0, stop = false;
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !raf && !stop) raf = requestAnimationFrame(f); });
    io.observe(box);
    function f(now) {
      raf = 0;
      if (stop || !vis) return;
      raf = requestAnimationFrame(f);
      if (document.hidden || now - last < 33) return;
      const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0;
      prev = last = now;
      tick(dt, now);
    }
    if (reduce()) tick(0, 0, true);
    else raf = requestAnimationFrame(f);
    return () => { stop = true; cancelAnimationFrame(raf); io.disconnect(); };
  }

  /* ---------- Velora Sailing: hazır senaryo gerçek hızda ---------- */
  const CROWD = ['#c9d6e3', '#b8c7d6', '#aab9c9', '#d5dde6', '#bfcbd8', '#a3b3c4'];
  function sail(box, scn) {
    const specs = (scn.crowd || []).map(c => {
      const sp = { tack: c.tack || 'starboard', row: c.row || 0, back: c.back || 0, v0: c.v0, wait: c.wait, drift: c.drift };
      if (c.slot != null && scn.line) { const { pin, boat } = scn.line; sp.slot = { x: pin.x + (boat.x - pin.x) * c.slot, y: pin.y + (boat.y - pin.y) * c.slot }; }
      else sp.pos = c.pos;
      return sp;
    });
    const sc = SailRules.buildScene(scn, specs);
    const boats = sc.extras.map((track, i) => ({ id: 'f' + i, color: CROWD[i % CROWD.length], track, crowd: true }))
      .concat(scn.boats.map((b, i) => ({ id: b.id || String(i), color: b.color, track: sc.scripted[i] })));
    const bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const add = (x, y) => { bb.x0 = Math.min(bb.x0, x); bb.x1 = Math.max(bb.x1, x); bb.y0 = Math.min(bb.y0, y); bb.y1 = Math.max(bb.y1, y); };
    for (const b of boats) if (!b.crowd) for (let t = 0; t <= scn.duration; t += 0.5) { const p = E.sampleTrack(b.track, t); add(p.x, p.y); }
    for (const m of scn.marks || []) add(m.x, m.y);
    const side = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0, 260) + 120, cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, k = side / 180;
    const svg = el('svg', { viewBox: `${(cx - side / 2).toFixed(0)} ${(cy - side / 2).toFixed(0)} ${side.toFixed(0)} ${side.toFixed(0)}`, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    box.appendChild(svg);
    if (scn.line) {
      const { pin, boat } = scn.line;
      el('line', { x1: pin.x, y1: pin.y, x2: boat.x, y2: boat.y, stroke: '#ffd166', 'stroke-width': 1.4 * k, 'stroke-dasharray': `${5 * k} ${4 * k}`, opacity: 0.8 }, svg);
      el('circle', { cx: pin.x, cy: pin.y, r: 3.5 * k, fill: '#ff8c42' }, svg);
      const cb = E.drawCommitteeBoat(el, svg);
      cb.setAttribute('transform', E.committeeBoatTransform(boat.x, boat.y, E.windAt(scn.wind, 0)));
    }
    for (const m of scn.marks || []) el('circle', { cx: m.x, cy: m.y, r: 4.5 * k, fill: '#ff8c42', stroke: '#fff', 'stroke-width': k }, svg);
    const trails = el('g', {}, svg), hulls = el('g', {}, svg), labels = el('g', {}, svg);
    const windKn = scn.windKn || 10, base = scn.baseSpeed || 55, up = E.upwindKn('optimist', windKn);
    const first = sc.extras.length;
    const nodes = boats.map((b, i) => ({
      ...b, seed: E.seedOf(b.id), g: el('g', {}, hulls),
      trail: b.crowd ? null : [0, 1, 2, 3].map(j => el('polyline', { fill: 'none', stroke: b.color, 'stroke-width': 1.6 * k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: (0.12 + j * 0.16).toFixed(2) }, trails)),
      lab: b.crowd || i >= first + 3 ? null : el('text', { style: LBL, 'font-size': 9 * k, fill: '#fff', 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: 'rgba(11,20,36,.75)', 'stroke-width': 3 * k }, labels),
    }));
    const wc = windChip(box);
    const D = scn.duration + 1.5, TRAIL = 6;
    let clock = 0;
    const stop = loop(box, (dt, _now, still) => {
      clock += dt;
      const t = still ? scn.duration * 0.6 : Math.min(scn.duration, clock % D);
      const w = E.windAt(scn.wind, t);
      wc(w, windKn);
      for (const n of nodes) {
        const s = E.sampleTrack(n.track, t);
        n.g.setAttribute('transform', `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${s.h.toFixed(1)}) scale(1.5)`);
        n.g.textContent = '';
        const sp = E.sailPose(s.h, w, { v: s.v, base, t, seed: n.seed, back: !!s.back });
        BoatDraw.draw(n.g, 'optimist', { color: n.color, pose: sp, t, seed: n.seed, heading: s.h, speed: (s.v || 0) / base, rich: !n.crowd, strokeW: n.crowd ? 1 : 1.5, stroke: n.crowd ? 'rgba(255,255,255,.55)' : '#fff' });
        if (n.trail) {
          const a = Math.max(0, t - TRAIL), seg = (t - a) / 4;
          n.trail.forEach((pl, j) => {
            const pts = [];
            for (let q = a + j * seg; q <= a + (j + 1) * seg + 0.001; q += 0.2) { const p = E.sampleTrack(n.track, q); pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`); }
            pl.setAttribute('points', pts.join(' '));
          });
        }
        if (n.lab) {
          n.lab.setAttribute('x', s.x.toFixed(1));
          n.lab.setAttribute('y', (s.y - 20 * k).toFixed(1));
          n.lab.textContent = `${fmt(Math.min(up * 1.25, (up * (s.v || 0)) / base))} kn`;
        }
      }
    });
    return () => { stop(); box.textContent = ''; };
  }

  /* ---------- Antrenmanı yönet: orsa-pupa antrenmanı ---------- */
  // Ölçek: 1 tekne boyu (Optimist 2,31 m) = 50 birim; 1 kn = 0,514 m/s. Alan 1400 birim ≈ 65 m; tekneler haritadaki gibi büyük çizilir.
  const U = (50 / 2.31) * 0.514;
  const W = 1400, MARK = { x: 700, y: 170 }, PIN = { x: 380, y: 1230 }, CB = { x: 1020, y: 1230 }, WIND0 = 0, WKN = 10;
  const COLORS = ['#ff6b4a', '#8fc1ff', '#5fd3a8', '#f5c76b'];
  const n360 = a => ((a % 360) + 360) % 360;
  const d180 = a => ((a + 540) % 360) - 180;
  function yonet(box) {
    const svg = el('svg', { viewBox: `0 0 ${W} ${W}`, preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' });
    box.appendChild(svg);
    const grid = el('g', { stroke: '#fff', 'stroke-opacity': 0.05 }, svg);
    for (let i = 0; i <= W; i += 140) el('path', { d: `M${i} 0V${W}M0 ${i}H${W}` }, grid);
    const lay = el('path', { fill: 'none', stroke: '#8fc1ff', 'stroke-opacity': 0.28, 'stroke-width': 4, 'stroke-dasharray': '16 14' }, svg);
    el('line', { x1: PIN.x, y1: PIN.y, x2: CB.x, y2: CB.y, stroke: '#ffd166', 'stroke-width': 4.5, 'stroke-dasharray': '20 14', opacity: 0.8 }, svg);
    el('circle', { cx: PIN.x, cy: PIN.y, r: 13, fill: '#ff8c42' }, svg);
    E.drawCommitteeBoat(el, svg).setAttribute('transform', E.committeeBoatTransform(CB.x, CB.y, WIND0) + ' scale(2)');
    el('circle', { cx: MARK.x, cy: MARK.y, r: 17, fill: '#ff8c42', stroke: '#fff', 'stroke-width': 4 }, svg);
    const tr = el('g', {}, svg), hl = el('g', {}, svg), lb = el('g', {}, svg);
    const upKn = E.upwindKn('optimist', WKN), downKn = upKn * 0.85;
    const fleet = [
      { sail: '1302', x: 560, y: 1080, tack: -1, f: 1.0 },
      { sail: '1287', x: 920, y: 860, tack: 1, f: 0.97 },
      { sail: '305', x: 470, y: 660, tack: 1, f: 0.94 },
      { sail: '918', x: 1000, y: 460, tack: -1, f: 0.99 },
    ].map((b, i) => ({
      ...b, color: COLORS[i], seed: E.seedOf(b.sail), leg: 'up', dtack: 1, h: n360(WIND0 + b.tack * 45), v: upKn * b.f * U, next: 6 + i * 3.5, hist: [], g: el('g', {}, hl),
      tr: [0, 1, 2, 3].map(j => el('polyline', { fill: 'none', stroke: COLORS[i], 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: (0.1 + j * 0.15).toFixed(2) }, tr)),
      lab: el('text', { style: LBL, 'font-size': 50, fill: '#fff', 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: 'rgba(11,20,36,.85)', 'stroke-width': 12 }, lb),
    }));
    let wind = WIND0, simT = 0;
    function step(dt) {
      simT += dt;
      wind = WIND0 + 6 * Math.sin(simT / 23) + 3 * Math.sin(simT / 9.7); // salınan rüzgâr
      for (const b of fleet) {
        let target;
        if (b.leg === 'up') {
          // layline'ı geçince ya da süresi dolunca tramola (rüzgâr ±45)
          const dx = b.x - MARK.x, dy = b.y - MARK.y;
          const beyond = Math.abs(dx) > dy * 0.95 + 40 && Math.sign(dx) === b.tack;
          if (beyond || (simT > b.next && Math.abs(dx) < dy * 0.8)) { b.tack *= -1; b.next = simT + 9 + ((b.seed * 97) % 7); }
          target = n360(wind + b.tack * 45);
          if (dy < 60 && Math.abs(dx) < 110) { b.leg = 'down'; b.dtack = dx > 0 ? -1 : 1; }
        } else {
          target = n360(wind + 180 + b.dtack * 20);
          if (b.y > PIN.y - 60) { b.leg = 'up'; b.tack = b.x < (PIN.x + CB.x) / 2 ? 1 : -1; b.next = simT + 7 + ((b.seed * 53) % 6); }
        }
        if (b.x < 140) b.dtack = 1;
        if (b.x > W - 140) b.dtack = -1;
        // dönüş ~32°/sn; rüzgârdan geçerken hız düşer, sonra Optimist hızlanma sabitiyle tam hıza
        const diff = d180(target - b.h);
        b.h = n360(b.h + Math.max(-32 * dt, Math.min(32 * dt, diff)));
        const twa = Math.abs(d180(b.h - wind));
        const full = (b.leg === 'up' ? upKn : downKn) * b.f * U * (1 + 0.04 * Math.sin(simT * 0.7 + b.seed * 9));
        const want = twa < 32 ? full * 0.35 : full;
        const tau = want < b.v ? 1.2 : E.accelTau('optimist', WKN, 1);
        b.v += (want - b.v) * Math.min(1, dt / tau);
        const r = (b.h * Math.PI) / 180;
        b.x += Math.sin(r) * b.v * dt;
        b.y -= Math.cos(r) * b.v * dt;
        b.hist.push({ t: simT, x: b.x, y: b.y });
        while (b.hist.length && simT - b.hist[0].t > 9) b.hist.shift();
      }
    }
    const wc = windChip(box);
    function draw() {
      const L = 2000, wr = (wind * Math.PI) / 180, a1 = wr + Math.PI + Math.PI / 4, a2 = wr + Math.PI - Math.PI / 4;
      lay.setAttribute('d', `M${MARK.x} ${MARK.y} l${(Math.sin(a1) * L).toFixed(0)} ${(-Math.cos(a1) * L).toFixed(0)} M${MARK.x} ${MARK.y} l${(Math.sin(a2) * L).toFixed(0)} ${(-Math.cos(a2) * L).toFixed(0)}`);
      wc(wind, WKN);
      for (const b of fleet) {
        b.g.setAttribute('transform', `translate(${b.x.toFixed(1)},${b.y.toFixed(1)}) rotate(${b.h.toFixed(1)}) scale(2.3)`);
        b.g.textContent = '';
        const sp = E.sailPose(b.h, wind, { v: b.v, base: upKn * U, t: simT, seed: b.seed });
        BoatDraw.draw(b.g, 'optimist', { color: b.color, pose: sp, t: simT, seed: b.seed, heading: b.h, speed: b.v / (upKn * U), rich: true, strokeW: 1.5, stroke: '#fff' });
        const H = b.hist, q = Math.ceil(H.length / 4);
        b.tr.forEach((pl, j) => pl.setAttribute('points', H.slice(j * q, (j + 1) * q + 1).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')));
        b.lab.setAttribute('x', b.x.toFixed(1));
        b.lab.setAttribute('y', (b.y - 86).toFixed(1));
        b.lab.textContent = `${b.sail} · ${fmt(b.v / U)} kn`;
      }
    }
    for (let i = 0; i < 160; i++) step(0.05); // ısınma: hızlanmış ve izli başlasın
    const stop = loop(box, dt => { step(dt); draw(); });
    return () => { stop(); box.textContent = ''; };
  }

  window.SailLive = { sail, yonet };
})();
