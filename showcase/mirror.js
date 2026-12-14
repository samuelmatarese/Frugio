// Mirrors the live prototype between two copies of the web app: the one on the 3D phone in the presentation and
// the one in the speaker notes (notes.html). Both copies run the same build with the same fresh demo data at the
// same size, so replaying one copy's input in the other keeps them in step:
// - taps (pointer down/up and the click that triggers onPress), scrolling (by position), text input (by value) and
//   Enter/Escape in text fields are recorded in one copy and replayed in the other;
// - where the pointer is, is drawn as a virtual pointer over the other copy, so the audience sees what is pressed.
// Only real input is recorded (isTrusted), so replayed events are never sent back. Both pages are on the same origin
// (GitHub Pages), which is what lets the parent page listen to and dispatch events inside the iframe.
window.FrugioMirror = function FrugioMirror(opts) {
  const { frame, overlay, send } = opts; // frame(): the iframe or null; overlay(): element over the iframe for the pointer
  let attached = null, moveQ = null, scrollQ = new Map(), raf = 0;
  const quiet = new WeakMap(); // element -> {top, left, until}: scroll positions we set ourselves

  // an element as the list of child positions from <html> down, the same in both copies while their screens match
  function pathOf(el, doc) {
    const p = [];
    for (let n = el; n && n !== doc.documentElement; n = n.parentElement) {
      if (!n.parentElement) return null;
      p.unshift(Array.prototype.indexOf.call(n.parentElement.children, n));
    }
    return p;
  }
  function byPath(p, doc) {
    let n = doc.documentElement;
    for (const i of p || []) { n = n && n.children[i]; if (!n) return null; }
    return n;
  }
  // the element to act on: what lies under the pointer (cx/cy: the middle of a text field for typing), unless the
  // path names that very element or one inside it. The two copies' pages can differ in structure (each keeps the
  // screens it visited before mounted), so the same path may name a large container elsewhere that merely covers the
  // point; the tap then went to that container and not to the button under it.
  function target(m, doc) {
    const el = byPath(m.path, doc);
    const x = m.x !== undefined ? m.x : m.cx, y = m.x !== undefined ? m.y : m.cy;
    if (x === undefined) return el;
    const hit = doc.elementFromPoint(x, y);
    if (!hit) return el;
    return el && (el === hit || hit.contains(el)) ? el : hit;
  }
  // the list to scroll (same idea as target): of the scrollable elements under the middle of the list scrolled in the
  // other copy, the one the path names, else the one closest to its size (a sideways row inside a scrolling page
  // lies under the same point as the page); by path only when nothing scrollable lies under the point
  const canScroll = (n, win) => { if (n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1) return false; const o = win.getComputedStyle(n); return /auto|scroll/.test(o.overflowY + o.overflowX); };
  function scroller(m, doc) {
    const el = byPath(m.path, doc), win = doc.defaultView;
    if (m.cx === undefined) return el;
    const lists = [];
    for (let n = doc.elementFromPoint(m.cx, m.cy); n && n !== doc.documentElement; n = n.parentElement) if (canScroll(n, win)) lists.push(n);
    if (!lists.length) return el;
    if (el && lists.includes(el)) return el;
    const off = (n) => Math.abs(n.clientWidth - m.cw) + Math.abs(n.clientHeight - m.ch);
    return lists.reduce((a, b) => (off(b) < off(a) ? b : a));
  }
  const mid = (el) => { const r = el.getBoundingClientRect(); return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) }; };

  function flush() {
    raf = 0;
    if (moveQ) { send(moveQ); moveQ = null; }
    scrollQ.forEach((m) => send(m)); scrollQ.clear();
  }
  const later = () => { if (!raf) raf = requestAnimationFrame(flush); };

  function attach() {
    const f = frame(); const win = f && f.contentWindow;
    let doc = null; try { doc = win && win.document; } catch (e) { return; } // another origin: nothing to mirror
    if (!doc || !doc.documentElement || attached === doc) return;
    attached = doc;
    const xy = (e) => ({ x: Math.round(e.clientX * 10) / 10, y: Math.round(e.clientY * 10) / 10 });
    const on = (type, fn) => win.addEventListener(type, (e) => { if (e.isTrusted) fn(e); }, true);
    on('pointermove', (e) => { moveQ = { t: 'move', ...xy(e), down: e.buttons > 0 }; later(); });
    on('pointerdown', (e) => send({ t: 'down', ...xy(e), path: pathOf(e.target, doc) }));
    on('pointerup', (e) => send({ t: 'up', ...xy(e), path: pathOf(e.target, doc) }));
    on('pointercancel', (e) => send({ t: 'up', ...xy(e), path: null }));
    on('click', (e) => send({ t: 'click', ...xy(e), path: pathOf(e.target, doc) }));
    doc.documentElement.addEventListener('pointerleave', (e) => { if (e.isTrusted && e.target === doc.documentElement) send({ t: 'leave' }); });
    on('scroll', (e) => {
      const el = e.target === doc ? doc.scrollingElement : e.target;
      if (!el || !el.parentElement && el !== doc.scrollingElement) return;
      const q = quiet.get(el);
      if (q && performance.now() < q.until && Math.abs(el.scrollTop - q.top) < 2 && Math.abs(el.scrollLeft - q.left) < 2) return; // our own replay
      const path = pathOf(el, doc);
      scrollQ.set(path.join('.'), { t: 'scroll', path, ...(el === doc.scrollingElement ? {} : { ...mid(el), cw: el.clientWidth, ch: el.clientHeight }), top: el.scrollTop, left: el.scrollLeft }); later();
    });
    on('input', (e) => { if ('value' in e.target) send({ t: 'input', path: pathOf(e.target, doc), ...mid(e.target), value: e.target.value }); });
    on('keydown', (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName) && (e.key === 'Enter' || e.key === 'Escape')) send({ t: 'key', path: pathOf(e.target, doc), ...mid(e.target), key: e.key, shift: e.shiftKey }); });
  }

  // ---- spoken input of this copy (see the app's src/embed.ts): passed on like a tap
  addEventListener('message', (e) => {
    const f = frame(); const d = e.data || {};
    if (e.origin !== location.origin || !f || e.source !== f.contentWindow || d.type !== 'frugio:speech') return;
    send({ t: 'speech', state: d.state, transcript: typeof d.transcript === 'string' ? d.transcript : '', problem: typeof d.problem === 'string' ? d.problem : null, final: typeof d.final === 'string' ? d.final : null });
  });

  // ---- the virtual pointer: a ring that follows the other copy's pointer, fills while pressed, ripples on a tap
  let dot = null, hideT = 0;
  function pointer(m) {
    const host = overlay(); if (!host) return;
    if (!dot || dot.parentElement !== host) {
      dot = document.createElement('div'); dot.className = 'mirror-dot';
      Object.assign(dot.style, { position: 'absolute', left: 0, top: 0, width: '28px', height: '28px', margin: '-14px 0 0 -14px', borderRadius: '50%', border: '2.5px solid #fff', background: 'rgba(95,174,125,.25)', boxShadow: '0 0 0 1.5px rgba(0,0,0,.35), 0 4px 14px rgba(0,0,0,.35)', pointerEvents: 'none', zIndex: 5, opacity: 0, transition: 'opacity .25s, transform .12s, background .12s', willChange: 'transform' });
      host.appendChild(dot);
    }
    if (m.t === 'leave') { dot.style.opacity = 0; return; }
    dot.style.left = m.x + 'px'; dot.style.top = m.y + 'px'; dot.style.opacity = 1;
    const down = m.t === 'down' || (m.t === 'move' && m.down);
    dot.style.transform = down ? 'scale(.78)' : 'none';
    dot.style.background = down ? 'rgba(95,174,125,.75)' : 'rgba(95,174,125,.25)';
    if (m.t === 'click') {
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'absolute', left: m.x + 'px', top: m.y + 'px', width: '28px', height: '28px', margin: '-14px 0 0 -14px', borderRadius: '50%', border: '2px solid #5fae7d', pointerEvents: 'none', zIndex: 5, transition: 'transform .45s ease-out, opacity .45s ease-out' });
      host.appendChild(r);
      requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transform = 'scale(2.4)'; r.style.opacity = 0; }));
      setTimeout(() => r.remove(), 600);
    }
    clearTimeout(hideT); hideT = setTimeout(() => { if (dot) dot.style.opacity = 0; }, 3000);
  }

  // ---- replaying the other copy's input
  function replay(m) {
    attach();
    if (m.x !== undefined || m.t === 'leave') pointer(m);
    const f = frame(); const win = f && f.contentWindow;
    let doc = null; try { doc = win && win.document; } catch (e) { return; }
    if (!doc || m.t === 'move' || m.t === 'leave') return;
    // spoken input: only the copy that was tapped listens (one microphone); the other gets what it heard
    if (m.t === 'speech') { win.postMessage({ type: 'frugio:speech-in', state: m.state, transcript: m.transcript, problem: m.problem, final: m.final }, location.origin); return; }
    let el = m.t === 'scroll' ? scroller(m, doc) : target(m, doc); if (!el) return;
    // typing: the field itself (the point may land on its wrapper)
    if ((m.t === 'input' || m.t === 'key') && !/INPUT|TEXTAREA/.test(el.tagName)) { const f2 = el.querySelector && el.querySelector('input, textarea'); if (!f2) return; el = f2; }
    const mouse = (type, buttons) => ({ bubbles: true, cancelable: true, composed: true, view: win, clientX: m.x, clientY: m.y, screenX: m.x, screenY: m.y, button: 0, buttons });
    if (m.t === 'down') {
      el.dispatchEvent(new win.PointerEvent('pointerdown', { ...mouse('pointerdown', 1), pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      el.dispatchEvent(new win.MouseEvent('mousedown', mouse('mousedown', 1)));
    } else if (m.t === 'up') {
      el.dispatchEvent(new win.PointerEvent('pointerup', { ...mouse('pointerup', 0), pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      el.dispatchEvent(new win.MouseEvent('mouseup', mouse('mouseup', 0)));
    } else if (m.t === 'click') {
      // a text field is focused by a click; the synthetic click does not do that on its own
      const field = el.closest && el.closest('input, textarea');
      if (field) field.focus();
      el.dispatchEvent(new win.MouseEvent('click', mouse('click', 0)));
    } else if (m.t === 'scroll') {
      // the other copy may still be loading this list (not tall enough yet): try again for a moment
      const put = (n) => {
        quiet.set(el, { top: m.top, left: m.left, until: performance.now() + 400 });
        el.scrollTop = m.top; el.scrollLeft = m.left;
        if (n > 0 && Math.abs(el.scrollTop - m.top) > 2) setTimeout(() => put(n - 1), 150);
      };
      put(12);
    } else if (m.t === 'input' && 'value' in el) {
      // through the prototype's setter, so React notices the change
      const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, 'value').set;
      set.call(el, m.value);
      el.dispatchEvent(new win.Event('input', { bubbles: true }));
    } else if (m.t === 'key') {
      const k = { key: m.key, code: m.key, shiftKey: !!m.shift, bubbles: true, cancelable: true, composed: true, view: win };
      el.dispatchEvent(new win.KeyboardEvent('keydown', k));
      el.dispatchEvent(new win.KeyboardEvent('keyup', k));
      if (m.key === 'Escape') el.blur();
    }
  }
  // whether an event can be replayed yet: its element is there and, for a tap, is what lies under the pointer (the
  // catch-up of a notes window opened later waits for that, e.g. until the review screen has come after a scan)
  function ready(m) {
    const f = frame(); const win = f && f.contentWindow;
    let doc = null; try { doc = win && win.document; } catch (e) { return true; }
    if (!doc || !doc.documentElement) return false;
    if (!m.path) return true;
    const el = byPath(m.path, doc);
    if (m.x === undefined) return !!el;
    const hit = doc.elementFromPoint(m.x, m.y);
    // the path may differ between the copies (see target): then the point alone decides
    return !!hit && (!el || hit === el || el.contains(hit) || hit.contains(el));
  }
  return { attach, replay, ready, reset: () => { attached = null; } };
};
