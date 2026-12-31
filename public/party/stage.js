// Presentation only. Read the player's existing server-adjusted clock and state.
// No independent schedule, network calls, playback or writes to party state.
(() => {
  const arena = document.querySelector('.stage');
  const digits = [...arena.querySelectorAll('.digits b')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.getElementById('pyro');
  const cable = arena.querySelector('.cable');
  let wasFinale = false, initialized = false, previous, currentRow;

  function fireworks() {
    if (reduced.matches || document.hidden || !canvas.hidden) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width = innerWidth, h = canvas.height = innerHeight;
    const start = performance.now(), bursts = [];
    canvas.hidden = false;
    // Render only around the edges of the viewport while the player is visible.
    function frame(time) {
      const t = (time - start) / 1000;
      if (t > 9 || document.hidden || reduced.matches) {
        canvas.hidden = true;
        canvas.width = canvas.height = 1;
        return;
      }
      const video = document.querySelector('.video').getBoundingClientRect();
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(video.x, video.y, video.width, video.height);
      ctx.clip('evenodd');
      ctx.globalCompositeOperation = 'lighter';
      if (bursts.length < 16 && t >= bursts.length * .45) {
        const n = bursts.length;
        bursts.push({x:w * (n%2 ? .81 : .19), y:h * (.12 + Math.random() * .38),
          hue:['#ff2134','#ffc45a','#fff4e1','#ff3f19'][n%4], at:t});
      }
      for (const burst of bursts) {
        const age = t - burst.at;
        if (age > 1.7) continue;
        ctx.strokeStyle = burst.hue;
        ctx.globalAlpha = (1 - age / 1.7) ** 1.4;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 85; i++) {
          const a = i * 2.4 + burst.at;
          const v = Math.min(290, w * .43) * (.45 + (i * 13 % 41) / 68);
          const x = Math.cos(a) * v, y = Math.sin(a) * v;
          const head = 1 - Math.exp(-age * 2.4);
          const tail = 1 - Math.exp(-Math.max(0, age - .08) * 2.4);
          ctx.moveTo(burst.x + x * tail, burst.y + y * tail + 61 * age ** 2);
          ctx.lineTo(burst.x + x * head, burst.y + y * head + 66 * age ** 2);
        }
        ctx.stroke();
        // A warm halo behind the expanding sparks, fading with the burst.
        const radius = Math.min(180, w * .32) * (.18 + Math.min(1, age * 2));
        const glow = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, radius);
        glow.addColorStop(0, burst.hue + '70');
        glow.addColorStop(1, burst.hue + '00');
        ctx.fillStyle = glow;
        ctx.fillRect(burst.x - radius, burst.y - radius, radius * 2, radius * 2);
      }
      ctx.restore();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function paint() {
    if (!state || document.hidden) return;
    const end = target(), left = end - now();
    const stamp = clockText(left);
    if (stamp !== previous) {
      previous = stamp;
      stamp.split(':').forEach((value, i) => digits[i].textContent = value);
    }
    const descending = left <= 600000 && left > -10000;
    arena.classList.toggle('descending', descending);
    arena.classList.toggle('rehearsing', state.mode === 'rehearsal');
    if (descending) {
      const progress = Math.min(1, 1 - left / 600000);
      const distance = cable.offsetHeight;
      const offset = distance * .6 * (progress - 1);
      cable.style.setProperty('--fall', offset + 'px');
      cable.style.setProperty('--wire', (14 + distance * .6 * progress) + 'px');
    } else if (cable.hasAttribute('style')) {
      cable.removeAttribute('style');
    }
    const crossed = left <= 0 && left > -10000;
    arena.classList.toggle('last-ten', left > 0 && left <= 10000);
    const finale = crossed || state.celebration;
    arena.classList.toggle('finale', finale);
    if (finale && !wasFinale && (crossed || initialized)) {
      fireworks();
    }
    initialized = true;
    wasFinale = finale;
    document.body.classList.toggle('playing', !!state.playing);
    const transport = document.getElementById('transport');
    const text = state.playing ? 'Now playing' : state.current ? 'Paused' : 'Standby';
    if (transport.textContent !== text) transport.textContent = text;
    document.getElementById('mosh-pit').classList.toggle('open', !!pitState?.enabled && !pitState.expired);
    const row = !state.override && document.getElementById('queue').children[state.index];
    if (row !== currentRow) {
      currentRow?.classList?.remove('selected');
      if (row) row.classList.add('selected');
      currentRow = row;
    }
  }
  document.querySelector('a[href="#host"]').addEventListener('click', () => {
    document.getElementById('host').open = true;
  });
  // Keep presentation downstream of the original timer and API render functions.
  const message = document.getElementById("player-status");
  new MutationObserver(() => {
    document.getElementById("host-alert").textContent = message.classList.contains("warning") ? message.textContent : "";
  }).observe(message, {childList:true});
  new MutationObserver(paint).observe(document.getElementById('countdown'), {childList:true});
  document.addEventListener('visibilitychange', paint);
  paint();
})();
