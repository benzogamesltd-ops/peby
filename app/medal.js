/* Большая медаль биржи: цапля, на обороте Погоня. 36 кадров полного оборота; крутится мышью, пальцем и стрелками, по щелчку делает оборот */
import { T } from './core.js';
const N = 36, still = matchMedia('(prefers-reduced-motion:reduce)').matches, mod = (a, n) => ((a % n) + n) % n;
export function medal(el, auto) {
  el.innerHTML = `<button class="md" aria-label="${T('Повернуть медаль')}"><img src="/icons/heron-big.webp" width="440" height="320" alt="" draggable="false"><i></i></button>`;
  const b = el.firstChild, i = b.lastChild; let a = 0, v = 0, raf = 0, load = null, drag = null, moved = false;
  const show = () => { const f = Math.round(mod(a, N)) % N; b.classList.toggle('on', f !== 0); i.style.backgroundPosition = `${(f % 6) * 20}% ${Math.floor(f / 6) * 20}%`; };
  const ready = () => load ||= (async () => { const im = new Image(); im.src = '/icons/heron-round.webp'; await im.decode(); i.style.backgroundImage = 'url(/icons/heron-round.webp)'; })();
  const run = step => { cancelAnimationFrame(raf); let t = performance.now(); const go = n => { const d = Math.min(50, n - t); t = n; if (!b.isConnected) return; if (step(d)) raf = requestAnimationFrame(go); show(); }; raf = requestAnimationFrame(go); };
  const to = (z, ms) => { const s = a; let t = 0; run(d => { t += d; const q = Math.min(1, t / ms), e = .25 * q + .75 * (.5 - .5 * Math.cos(Math.PI * q)); a = s + (z - s) * e; if (q === 1) a = mod(z, N); return q < 1; }); };
  const spin = () => ready().then(() => to((Math.floor(a / N) + 1) * N, 1900)).catch(() => {});
  const rest = () => run(d => { a += v * d; v *= Math.exp(-d / 420); if (Math.abs(v) > .004) return true; const z = Math.round(a / N) * N; to(z, 260 + Math.abs(z - a) * 45); return false; });   // инерция, потом медаль возвращается лицом
  b.onpointerdown = e => { if (e.button) return; ready().catch(() => {}); drag = { x: e.clientX, t: e.timeStamp }; moved = false; v = 0; cancelAnimationFrame(raf); b.setPointerCapture(e.pointerId); };
  b.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.t); if (Math.abs(dx) > 3 || moved) { moved = true; const k = -dx / b.clientWidth * N * .7; a += k; v = v * .6 + k / dt * .4; drag = { x: e.clientX, t: e.timeStamp }; show(); } };
  b.onpointerup = b.onpointercancel = () => { if (!drag) return; drag = null; if (moved) rest(); };
  b.onclick = () => { if (!moved) spin(); moved = false; };
  b.onkeydown = e => { const k = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!k) return; e.preventDefault(); ready().then(() => { a += k; show(); }).catch(() => {}); };
  if (auto && !still) setTimeout(spin, 1500);
}
