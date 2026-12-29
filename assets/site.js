'use strict';
(() => {
  const $ = (key, root = document) => root.querySelector(key);
  const all = (key, root = document) => Array.from(root.querySelectorAll(key));
  function missing(img) {
    if (img.closest('.atlas .zoom, .plates, .opening .window')) return;
    const fig = img.closest('figure');
    img.hidden = true;
    if (fig && !img.closest('.atlas, .overture, .catalogue, .paths, .compare, .memory')) {
      fig.classList.add('failed');
      const label = $('figcaption', fig);
      if (label) label.textContent = '图片暂时无法显示 · ' + img.alt;
    }
  }
  for (const img of all('img')) {
    img.addEventListener('error', () => missing(img));
    if (img.complete && !img.naturalWidth) missing(img);
  }
  const search = $('.search');
  if (search && !document.querySelector('.catalogue')) {
    const input = $('#q'),
      rows = all('[data-id]');
    search.hidden = false;
    function filter() {
      const q = input.value.trim().toLowerCase();
      const id = /^\d{1,2}$/.test(q) ? ('0' + q).slice(-2) : '';
      let shown = 0;
      for (const row of rows) {
        row.hidden = id ? row.dataset.id !== id : !row.dataset.name.toLowerCase().includes(q);
        if (!row.hidden) shown++;
      }
      $('[data-count]').textContent = shown + ' 个结果';
      $('#empty').hidden = shown > 0;
      $('.jump').hidden = !!q;
    }
    input.addEventListener('input', filter);
    $('[data-clear]').addEventListener('click', () => {
      input.value = '';
      filter();
      input.focus();
    });
    window.addEventListener('pageshow', filter);
    filter();
  }
  const reading = $('.reading');
  if (reading) {
    const button = $('[data-size]');
    $('[data-size-controls]').hidden = false;
    function resize(large) {
      reading.dataset.font = large ? 'large' : 'normal';
      button.setAttribute('aria-pressed', String(large));
      try {
        localStorage.setItem('guide.test.readersize', reading.dataset.font);
      } catch {}
    }
    try {
      resize(localStorage.getItem('guide.test.readersize') === 'large');
    } catch {
      resize(false);
    }
    button.addEventListener('click', () => resize(reading.dataset.font !== 'large'));
    const box = $('.tabs'),
      tabs = all('[data-tab]');
    box.setAttribute('role', 'tablist');
    box.hidden = false;
    const panel = (t) => document.getElementById(t.dataset.tab);
    function open(t) {
      for (const tab of tabs) {
        tab.tabIndex = tab === t ? 0 : -1;
        tab.setAttribute('aria-selected', String(tab === t));
        panel(tab).hidden = tab !== t;
      }
    }
    for (const t of tabs) {
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', t.dataset.tab);
      panel(t).setAttribute('role', 'tabpanel');
      panel(t).setAttribute('aria-labelledby', t.id);
      t.addEventListener('click', () => open(t));
      t.addEventListener('keydown', (e) => {
        const i = tabs.indexOf(t);
        const index = {
          ArrowLeft: (i + tabs.length - 1) % tabs.length,
          ArrowRight: (i + 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1,
        }[e.key];
        if (index === undefined) return;
        e.preventDefault();
        open(tabs[index]);
        tabs[index].focus();
      });
    }
    open(
      tabs.find((t) => location.hash === '#' + t.dataset.tab) ||
        tabs.find((t) => t.dataset.tab === reading.dataset.first) ||
        tabs[0],
    );
  }
  // Don't replace the accessible native player when the stylesheet did not load.
  const a = $('[data-audio]');
  if (
    !a ||
    !a.play ||
    getComputedStyle(document.documentElement).getPropertyValue('--player-ready').trim() !== '1'
  )
    return;
  const bars = all('.bars i');
  let filled = 0;
  const play = $('[data-play]'),
    seek = $('[data-seek]'),
    time = $('[data-time]'),
    rate = $('[data-rate]'),
    status = $('[data-status]'),
    retry = $('[data-retry]');
  const initial = time.textContent;
  const stamp = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
  let requested = false,
    timer,
    attempt = 0;
  function refresh() {
    const playing = !a.paused && !a.ended;
    play.classList.toggle('running', playing);
    play.setAttribute('aria-label', playing ? '暂停测试提示音' : '播放测试提示音');
    const ok = Number.isFinite(a.duration) && a.duration > 0;
    seek.disabled = !ok;
    seek.value = ok ? Math.round((a.currentTime * 1000) / a.duration) : 0;
    seek.parentNode.style.setProperty('--played', seek.value / 10 + '%');
    time.textContent = ok ? stamp(a.currentTime) + ' / ' + stamp(a.duration) : initial;
    seek.setAttribute('aria-valuetext', time.textContent);
    const next = Math.floor((bars.length * Number(seek.value)) / 1000);
    while (filled < next) bars[filled++].classList.add('heard');
    while (filled > next) bars[--filled].classList.remove('heard');
  }
  function say(msg, failed = false) {
    clearTimeout(timer);
    status.textContent = msg;
    retry.hidden = !failed;
  }
  function wait(msg) {
    say(msg);
    timer = setTimeout(() => {
      if (!a.paused && a.readyState < 3) say('网络较慢，可重试或先读文稿。', true);
    }, 10000);
  }
  function error() {
    say('暂时无法播放，请重试或先读文稿。', true);
    refresh();
  }
  function start() {
    requested = true;
    const mine = ++attempt;
    wait('正在载入录音…');
    try {
      const p = a.play();
      if (p)
        p.catch((e) => {
          if (attempt === mine && e.name !== 'AbortError') error();
        });
    } catch {
      error();
    }
  }
  play.addEventListener('click', () => {
    if (a.error) retry.click();
    else if (a.paused || a.ended) start();
    else a.pause();
  });
  // A retry can itself fail before metadata arrives. Keep the last valid time.
  let interrupted = 0;
  a.addEventListener('loadedmetadata', () => {
    if (interrupted > 0 && interrupted < a.duration - 0.3) a.currentTime = interrupted;
    interrupted = 0;
  });
  retry.addEventListener('click', () => {
    interrupted = a.currentTime || interrupted;
    a.load();
    try {
      a.defaultPlaybackRate = a.playbackRate = Number(rate.value);
    } catch {}
    start();
    play.focus();
  });
  seek.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key) && Number.isFinite(a.duration)) {
      e.preventDefault();
      a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + (e.key === 'ArrowLeft' ? -1 : 1)));
      refresh();
    }
  });
  seek.addEventListener('input', () => {
    if (Number.isFinite(a.duration)) {
      a.currentTime = (Number(seek.value) / 1000) * a.duration;
      refresh();
    }
  });
  if (!('playbackRate' in a)) rate.closest('label').hidden = true;
  rate.addEventListener('change', () => {
    try {
      a.defaultPlaybackRate = a.playbackRate = Number(rate.value);
      if (Math.abs(a.playbackRate - Number(rate.value)) > 0.01) throw Error();
    } catch {
      try {
        a.playbackRate = 1;
      } catch {}
      rate.closest('label').hidden = true;
      say('浏览器不支持倍速，按原速收听。');
    }
  });
  a.addEventListener('play', refresh);
  a.addEventListener('playing', () => {
    say('正在播放');
    refresh();
  });
  a.addEventListener('waiting', () => {
    if (requested && !a.paused) wait('正在缓冲…');
  });
  a.addEventListener('pause', () => {
    if (requested && a.paused && !a.ended && !a.error) say('已暂停');
    refresh();
  });
  a.addEventListener('ended', () => {
    say('播放结束，可重新收听。');
    refresh();
  });
  a.addEventListener('error', () => {
    if (requested) error();
  });
  for (const e of ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked', 'emptied'])
    a.addEventListener(e, refresh);
  refresh();
  play.textContent = '';
  play.hidden = false;
  $('[data-custom]').hidden = false;
  a.controls = false;
  a.hidden = true;
})();

if(location.protocol==='file:')document.querySelectorAll('a[href]').forEach(a=>{if(a.pathname.endsWith('/'))a.pathname+='index.html'});
