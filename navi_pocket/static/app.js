'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const icon = (name, size = 18) => {
  const paths = {
    play: '<path d="m8 5 11 7-11 7V5Z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" stroke="none"/>',
    next: '<path d="m5 5 10 7-10 7V5ZM17 5v14"/>',
    previous: '<path d="m19 5-10 7 10 7V5ZM7 5v14"/>',
    shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M17 4l3 3-3 3M3 17h3c2 0 3-2 4-4M17 14l3 3-3 3"/>',
    repeat: '<path d="M4 11V8a3 3 0 0 1 3-3h13M17 2l3 3-3 3M20 13v3a3 3 0 0 1-3 3H4M7 22l-3-3 3-3"/>',
    heart: '<path d="M20 8.5c0 5-8 9.5-8 9.5S4 13.5 4 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 2.5Z"/>',
    tabs: '<path d="M3 5h18v14H3zM7 5v14M11 5v14M15 5v14"/>',
    lyrics: '<path d="M4 5h16v14H8l-4 3V5ZM8 9h8M8 13h5"/>',
    eq: '<path d="M5 3v6M5 15v6M12 3v10M12 19v2M19 3v2M19 11v10M2 11h6M9 15h6M16 7h6"/>',
    more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M9 20v-6h6v6"/>',
    library: '<path d="M4 4v16M8 6v12M11 4v16M15 5l5 13"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6"/>',
    volume: '<path d="M4 10h4l5-4v12l-5-4H4v-4ZM17 9l4 6M21 9l-4 6"/>',
    mute: '<path d="M4 10h4l5-4v12l-5-4H4v-4ZM17 9l4 6M21 9l-4 6"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    radio: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m7 7 10-4M7 12h4M7 16h7M17 11v5M14.5 13.5h5"/>',
    wifi: '<path d="M3 9a15 15 0 0 1 18 0M6 12.5a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M6.1 8.5A7 7 0 0 1 19 10M17.9 15.5A7 7 0 0 1 5 14"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.more}</svg>`;
};

// ---------------------------------------------------------------------------
// Shared state and small helpers
// ---------------------------------------------------------------------------

const state = {
  name: 'Navi Pocket',
  version: '0.1',
  theme: 'dark',
  profiles: [],
  profile: null,
  serverInfo: null,
  connected: false,
  settings: { eqEnabled: false, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], volume: 0.8, muted: false, shuffle: false, repeat: 'off' },
  route: { name: 'recent' },
  routeSerial: 0,
  queue: [],
  queueIndex: -1,
  originalQueue: [],
  currentTime: 0,
  duration: 0,
  playing: false,
  shuffle: false,
  repeat: 'off',
  eqEnabled: false,
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  volume: 0.8,
  muted: false,
  lyrics: null,
  lyricsKey: null,
  lyricsLoading: false,
  artistInfo: null,
  artistKey: null,
  artistLoading: false,
  drawerOpen: false,
  drawerTab: 'now',
  currentSong: null,
  radios: [],
  radioInfo: null,
  radioKey: null,
  radioLoading: false,
  radioPollTimer: null,
  radioRefreshTimer: null,
  radioRefreshPending: false,
  radioRetryTimer: null,
  radioRetryCount: 0,
  playbackKind: 'none',
  serverError: '',
  searchTimer: null,
  saveTimer: null,
  scrollTimer: null,
};

const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  'Bass boost+': [8, 7, 5, 3, 0, 0, 0, 0, 0, 0],
  Vocals: [-2, -2, -1, 1, 3, 4, 4, 2, 0, -1],
  'V-shape': [4, 3, 2, 0, -1, -1, 0, 2, 3, 4],
  Warm: [3, 2, 1, 1, 0, -1, -1, -1, -2, -2],
  Rock: [4, 3, 1, -1, -2, 1, 3, 4, 4, 3],
  Loud: [4, 3, 1, 0, -1, -1, 0, 2, 3, 4],
};

const audio = $('#audio');
const player = {
  audioCtx: null,
  source: null,
  preamp: null,
  filters: [],
  eqConnected: false,
};

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmtTime = (seconds) => {
  seconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
};
const fmtDuration = (seconds) => {
  seconds = Math.max(0, Math.round(Number(seconds) || 0));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes} min`;
};
const plural = (count, singular, pluralForm = singular + 's') => `${count} ${count === 1 ? singular : pluralForm}`;
const initials = (text) => String(text || '?').trim().slice(0, 1).toUpperCase() || '?';

function toast(message, kind = '', timeout = 3300) {
  const node = document.createElement('div');
  node.className = `toast ${kind}`;
  node.textContent = message;
  $('#toastRoot').appendChild(node);
  setTimeout(() => node.remove(), timeout);
}

async function api(path, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    throw new Error('Could not reach the local app service');
  }
  let data = {};
  try { data = await response.json(); } catch (error) { /* non-JSON */ }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

const albumUrl = (id) => `/navi-api/album?id=${encodeURIComponent(id)}`;
const coverMarkup = (coverId, size = 300, extraClass = '') => {
  if (!coverId) return `<div class="cover ${extraClass}"><span aria-hidden="true">♪</span></div>`;
  return `<div class="cover ${extraClass}"><img loading="lazy" decoding="async" src="/navi-media/cover?id=${encodeURIComponent(coverId)}&size=${size}" alt="" data-cover-img></div>`;
};

function mediaUrl(endpoint, params) {
  return `/navi-media/${endpoint}?${new URLSearchParams(params).toString()}`;
}

function pageShell(eyebrow, title, subtitle, actions = '') {
  return `<div class="page-head"><div><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1>${subtitle ? `<p class="page-sub">${esc(subtitle)}</p>` : ''}</div><div class="head-actions">${actions}</div></div>`;
}

function emptyState(title, description, action = '') {
  return `<div class="empty"><div class="empty-icon">♪</div><h2>${esc(title)}</h2><p>${esc(description)}</p>${action}</div>`;
}

// ---------------------------------------------------------------------------
// Drawer (Now playing / Lyrics / Band info / Queue)
// ---------------------------------------------------------------------------

function openDrawer(tab = 'now') {
  state.drawerOpen = true;
  state.drawerTab = tab;
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
  $('#scrim').classList.add('show');
  updateDrawerTabs();
  renderDrawer();
  ensureActiveTabData();
}

function closeDrawer() {
  state.drawerOpen = false;
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden', 'true');
  $('#scrim').classList.remove('show');
}

function updateDrawerTabs() {
  $$('#drawerTabs button').forEach((button) => button.setAttribute('aria-selected', String(button.dataset.tab === state.drawerTab)));
  $('#drawer').classList.toggle('now-layout', state.drawerTab === 'now');
  for (const tab of ['now', 'lyrics', 'artist', 'queue']) {
    const panel = $(`#${tab}Panel`);
    if (panel) panel.classList.toggle('active', state.drawerTab === tab);
  }
}

function renderDrawer() {
  if (state.drawerTab === 'now') renderNowPanel();
  else if (state.drawerTab === 'lyrics') renderLyricsPanel();
  else if (state.drawerTab === 'artist') renderArtistPanel();
  else renderQueuePanel();
}

function ensureActiveTabData() {
  const song = state.currentSong;
  if (!song) return;
  if (state.drawerTab === 'now') {
    if (state.playbackKind === 'radio') {
      if (!state.radioInfo || state.radioKey !== radioKeyFor(song)) ensureRadioInfo(song);
      const live = radioNowPlaying(song, state.radioInfo);
      const key = `radio|${radioKeyFor(song)}|${live.artist}|${live.title}`;
      if (!state.lyrics || state.lyricsKey !== key) loadLyrics(song);
    } else if (!state.lyrics || state.lyricsKey !== lyricsKeyFor(song)) loadLyrics(song);
  } else if (state.drawerTab === 'lyrics') {
    if (state.playbackKind === 'radio') {
      if (!state.radioInfo || state.radioKey !== radioKeyFor(song)) ensureRadioInfo(song);
      const live = radioNowPlaying(song, state.radioInfo);
      const key = `radio|${radioKeyFor(song)}|${live.artist}|${live.title}`;
      if (!state.lyrics || state.lyricsKey !== key) loadLyrics(song);
    } else if (!state.lyrics || state.lyricsKey !== lyricsKeyFor(song)) loadLyrics(song);
  } else if (state.drawerTab === 'artist') {
    if (!state.artistInfo || state.artistKey !== artistKeyFor(song)) loadArtistInfo(song);
  }
}

const lyricsKeyFor = (song) => `${song.id}|${song.artist}|${song.title}`;
const artistKeyFor = (song) => `${song.artistId || ''}|${song.artist || ''}`;
const radioKeyFor = (song) => `${song.radioId || ''}|${song.streamUrl || ''}|${song.name || ''}`;

function renderLyricsPanel() {
  const panel = $('#lyricsPanel');
  const song = state.currentSong;
  if (!song) {
    panel.innerHTML = `<div class="lyrics-empty"><p>Play a song to fetch its lyrics.</p></div>`;
    return;
  }
  if (state.lyricsLoading) {
    panel.innerHTML = `<div class="loading-pane"><span class="spinner"></span> Finding lyrics…</div>`;
    return;
  }
  const lyrics = state.lyrics;
  if (!lyrics || !lyrics.lines || !lyrics.lines.length) {
    const label = song.kind === 'radio' ? (radioNowPlaying(song, state.radioInfo).title || 'the live track') : song.title;
    panel.innerHTML = `<div class="lyrics-empty"><p>No lyrics found for <strong>${esc(label)}</strong>.</p><button class="button small" id="retryLyrics">Try again</button></div>`;
    const retry = $('#retryLyrics');
    if (retry) retry.onclick = () => { state.lyricsKey = null; loadLyrics(song, { force: true }); };
    return;
  }
  panel.innerHTML = `
    <div class="source-tags">${lyrics.synced ? 'Synced lyrics' : 'Lyrics'}${lyrics.source ? ` · ${esc(lyrics.source)}` : ''}</div>
    ${lyrics.lines.map((line, index) => `<div class="lyric-line" data-index="${index}" ${line.time !== null && line.time !== undefined ? `data-time="${line.time}"` : ''}>${esc(line.text)}</div>`).join('')}
  `;
  updateLyricHighlight(true);
}

function renderArtistPanel() {
  const panel = $('#artistPanel');
  const song = state.currentSong;
  if (!song) {
    panel.innerHTML = `<div class="lyrics-empty"><p>Play a song to see the band.</p></div>`;
    return;
  }
  if (state.artistLoading) {
    panel.innerHTML = `<div class="loading-pane"><span class="spinner"></span> Looking up the band…</div>`;
    return;
  }
  const info = state.artistInfo;
  if (!info || !info.name) {
    panel.innerHTML = `<div class="lyrics-empty"><p>No band information found for <strong>${esc(song.artist)}</strong>.</p></div>`;
    return;
  }
  const meta = [info.formed && `Formed ${info.formed}`, info.country, info.genre, info.style].filter(Boolean);
  panel.innerHTML = `
    ${info.image || info.banner ? `<div class="artist-profile">${info.image ? `<img src="${esc(info.image)}" alt="${esc(info.name)}" loading="lazy" data-cover-img>` : ''}</div>` : ''}
    <h2>${esc(info.name)}</h2>
    ${meta.length ? `<p class="source-tags">${esc(meta.join(' · '))}</p>` : ''}
    <p class="artist-bio">${info.bio ? esc(info.bio) : 'No biography was found, but you can explore the band through these links.'}</p>
    <div class="artist-links">${(info.urls || []).map((link) => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} ↗</a>`).join('')}</div>
    ${(info.albums || []).length ? `<span class="meta-label">Albums</span><div class="mini-albums">${info.albums.slice(0, 8).map((album) => `<button class="mini-album" data-album="${esc(album.id || '')}">${album.cover ? `<img src="${esc(album.cover)}" alt="" loading="lazy">` : ''}<div class="name">${esc(album.title)}</div></button>`).join('')}</div>` : ''}
    ${(info.similar || []).length ? `<span class="meta-label">Similar artists</span><div class="artist-links">${info.similar.slice(0, 8).map((row) => `<a href="https://www.songsterr.com/?inst=bass&search=${encodeURIComponent(row.name || row)}" target="_blank" rel="noopener noreferrer">${esc(row.name || row)}</a>`).join('')}</div>` : ''}
  `;
  $$('.mini-album[data-album]', panel).forEach((button) => {
    button.addEventListener('click', () => {
      // External (Deezer) albums aren't necessarily Navidrome IDs; search by title.
      closeDrawer();
      // Use the last album title in the panel to trigger a library search.
      const title = button.querySelector('.name')?.textContent || '';
      if (title) { $('#searchInput').value = title; performSearch(title); }
    });
  });
}

function renderQueuePanel() {
  const panel = $('#queuePanel');
  if (!state.queue.length) {
    panel.innerHTML = `<div class="lyrics-empty"><p>Your play queue is empty.</p></div>`;
    return;
  }
  panel.innerHTML = `
    <div class="source-tags">${plural(state.queue.length, 'track')} · position ${state.queueIndex + 1}</div>
    ${state.queue.map((song, index) => `
      <div class="queue-row ${index === state.queueIndex ? 'current' : ''}" data-qindex="${index}">
        <span class="qnum">${index === state.queueIndex ? '▶' : index + 1}</span>
        ${coverMarkup(song.coverArt, 100, 'small')}
        <div class="q-info"><div class="q-title">${esc(song.title)}</div><div class="q-sub">${esc(song.artist)}</div></div>
        <button class="icon" data-qremove="${index}" title="Remove from queue" aria-label="Remove ${esc(song.title)} from queue">×</button>
      </div>`).join('')}
    <div style="margin-top:12px;display:flex;gap:7px;flex-wrap:wrap"><button class="button small" id="queueClear">Clear queue</button></div>
  `;
  $$('.queue-row', panel).forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('[data-qremove]')) return;
      playIndex(Number(row.dataset.qindex));
    });
  });
  $$('[data-qremove]', panel).forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.qremove);
      state.queue.splice(index, 1);
      if (index < state.queueIndex) state.queueIndex--;
      else if (index === state.queueIndex) {
        if (state.queue.length) playIndex(Math.min(index, state.queue.length - 1));
        else { state.queueIndex = -1; stopPlayback(); }
      }
      updateQueueBadge();
      renderQueuePanel();
    });
  });
  $('#queueClear').onclick = () => {
    state.queue = [];
    state.queueIndex = -1;
    stopPlayback();
    updateQueueBadge();
    renderQueuePanel();
  };
}

// ---------------------------------------------------------------------------
// Player transport, queue, lyrics and EQ
// ---------------------------------------------------------------------------

let trackLoadSerial = 0;

function setPlayIcon() {
  const name = state.playing ? 'pause' : 'play';
  $('#playIcon').innerHTML = icon(name, 20);
  $('#playButton').setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  $('#playButton').title = state.playing ? 'Pause' : 'Play';
  // Keep the big play button in the Now playing pane in sync when it exists.
  const npButton = $('#nowPanel [data-np-action="play"]');
  if (npButton) {
    npButton.innerHTML = icon(name, 22);
    npButton.title = state.playing ? 'Pause' : 'Play';
    npButton.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  }
  updateNavNowIndicator();
}

function refreshNowControls() {
  setPlayIcon();
  if (state.drawerOpen && state.drawerTab === 'now') {
    const playButton = $('#nowPanel [data-np-action="play"]');
    if (playButton) playButton.innerHTML = icon(state.playing ? 'pause' : 'play', 22);
  }
}

function updateQueueBadge() {
  const badge = $('#queueCount');
  badge.textContent = String(state.queue.length);
  badge.classList.toggle('hidden', state.queue.length === 0);
  $('#queueButton').classList.toggle('active', state.drawerOpen && state.drawerTab === 'queue');
}


function playShuffled(songs) {
  if (!songs || !songs.length) { toast('No playable songs found'); return; }
  state.shuffle = true;
  state.settings.shuffle = true;
  $('#shuffleButton').classList.add('active');
  saveSettingsSoon();
  setQueue(songs, 0, { shuffle: true });
}

function setQueue(songs, startIndex = 0, { shuffle = state.shuffle } = {}) {
  if (!songs || !songs.length) { toast('No songs to play'); return; }
  state.originalQueue = songs.slice();
  if (shuffle) {
    // Keep the chosen track first, then shuffle the rest.
    const first = songs[startIndex % songs.length];
    const rest = songs.filter((_, index) => index !== startIndex % songs.length);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    state.queue = [first, ...rest];
    state.queueIndex = 0;
  } else {
    state.queue = songs.slice();
    state.queueIndex = startIndex % songs.length;
  }
  updateQueueBadge();
  if (state.drawerTab === 'queue') renderQueuePanel();
  playIndex(state.queueIndex);
}

function playIndex(index) {
  if (index < 0 || index >= state.queue.length) return;
  state.queueIndex = index;
  loadTrack(state.queue[index]);
}

function stopRadioRefresh() {
  clearTimeout(state.radioRefreshTimer);
  state.radioRefreshTimer = null;
  state.radioRefreshPending = false;
}

function appendToQueue(songs) {
  if (!songs.length) return;
  const firstNew = state.queue.length === 0;
  state.queue.push(...songs.map((song) => ({ ...song })));
  state.originalQueue.push(...songs.map((song) => ({ ...song })));
  updateQueueBadge();
  if (firstNew) playIndex(0);
  else { toast(`Added ${plural(songs.length, 'song')} to the queue`); if (state.drawerTab === 'queue') renderQueuePanel(); }
}

function shuffleQueue() {
  state.shuffle = !state.shuffle;
  state.settings.shuffle = state.shuffle;
  saveSettingsSoon();
  $('#shuffleButton').classList.toggle('active', state.shuffle);
  // Rebuild upcoming order while preserving the current song.
  if (state.queue.length && state.queueIndex >= 0) {
    const current = state.queue[state.queueIndex];
    const rest = state.queue.filter((_, index) => index !== state.queueIndex);
    if (state.shuffle) {
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
    } else if (state.originalQueue.length === state.queue.length) {
      const order = state.originalQueue.slice();
      const restOriginal = order.filter((song) => song.id !== current.id);
      state.queue = [current, ...restOriginal];
      state.queueIndex = 0;
      updateQueueBadge();
      if (state.drawerTab === 'queue') renderQueuePanel();
      return;
    }
    state.queue = [current, ...rest];
    state.queueIndex = 0;
    updateQueueBadge();
    if (state.drawerTab === 'queue') renderQueuePanel();
  }
}

function cycleRepeat() {
  state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
  state.settings.repeat = state.repeat;
  saveSettingsSoon();
  const button = $('#repeatButton');
  button.classList.toggle('active', state.repeat !== 'off');
  button.title = state.repeat === 'off' ? 'Repeat off' : state.repeat === 'all' ? 'Repeat all' : 'Repeat one';
  $('#repeatOne').classList.toggle('hidden', state.repeat !== 'one');
}

function nextTrack(auto = false) {
  if (!state.queue.length) return;
  if (auto && state.repeat === 'one') {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }
  if (state.queueIndex < state.queue.length - 1) {
    playIndex(state.queueIndex + 1);
  } else if (state.repeat === 'all' || !auto) {
    playIndex(0);
  } else {
    state.playing = false;
    setPlayIcon();
  }
}

function previousTrack() {
  if (!state.queue.length) return;
  if (audio.currentTime > 4) { audio.currentTime = 0; return; }
  if (state.queueIndex > 0) playIndex(state.queueIndex - 1);
  else playIndex(state.queue.length - 1);
}

function stopPlayback() {
  audio.pause();
  clearTimeout(state.radioRetryTimer);
  state.radioRetryTimer = null;
  audio.removeAttribute('src');
  audio.load();
  $('#seekBar').disabled = false;
  stopRadioRefresh();
  if (state.radioPollTimer) { clearInterval(state.radioPollTimer); state.radioPollTimer = null; }
  state.playing = false;
  state.currentTime = 0;
  state.duration = 0;
  state.currentSong = null;
  state.lyrics = null;
  state.lyricsKey = null;
  state.artistInfo = null;
  state.artistKey = null;
  state.radioInfo = null;
  state.radioKey = null;
  state.radioLoading = false;
  state.playbackKind = 'none';
  setPlayIcon();
  $('#playerTitle').textContent = 'Nothing playing';
  $('#playerArtist').textContent = 'Choose a song to get started';
  $('#playerCover').innerHTML = '<span aria-hidden="true">♪</span>';
  $('#playerStar').style.visibility = 'visible';
  $('#playerStar').disabled = false;
  $('#tabsButton').disabled = false;
  $('#currentTime').textContent = '0:00';
  $('#durationTime').textContent = '0:00';
  $('#seekBar').value = 0;
  $('#playerStar').textContent = '♡';
  $('#playerStar').classList.remove('starred');
  if (state.drawerOpen) renderDrawer();
}

async function loadTrack(song) {
  stopRadioRefresh();
  clearTimeout(state.radioRetryTimer);
  state.radioRetryTimer = null;
  // A queue entry may be an internet radio station (kind: 'radio').
  const isRadio = song.kind === 'radio';
  const serial = ++trackLoadSerial;
  state.currentSong = { ...song };
  state.playbackKind = isRadio ? 'radio' : 'song';
  state.currentTime = 0;
  state.duration = isRadio ? 0 : Number(song.duration) || 0;
  state.lyrics = null;
  state.lyricsKey = null;
  state.lyricsLoading = false;
  state.artistInfo = null;
  state.artistKey = null;
  state.artistLoading = false;
  state.radioInfo = null;
  state.radioKey = null;
  state.radioLoading = false;
  updateNowPlayingUI();
  updateQueueBadge();
  $('#currentTime').textContent = '0:00';
  $('#durationTime').textContent = isRadio ? 'LIVE' : fmtTime(state.duration);
  $('#seekBar').value = 0;
  $('#seekBar').disabled = isRadio;

  // Songs stream through the server's authenticated Subsonic endpoint.  Radio
  // stations stream through the same-origin station proxy; no auth needed.
  const source = isRadio
    ? mediaUrl('radio-stream', { url: song.streamUrl || '' })
    : mediaUrl('stream', { id: song.id });
  audio.src = source;
  audio.load();
  try {
    await audio.play();
  } catch (error) {
    if (serial !== trackLoadSerial) return;
    if (error?.name !== 'AbortError') {
      if (isRadio) scheduleRadioReconnect(song);
      else toast(`Could not play "${song.title}". Check the server connection.`, 'error');
    }
  }
  if (serial !== trackLoadSerial) return;
  if (isRadio && audio.error) scheduleRadioReconnect(song);

  // Lyrics, band and radio metadata load lazily so playback starts immediately.
  if (state.drawerOpen && ['now', 'lyrics'].includes(state.drawerTab)) loadLyrics(song);
  if (state.drawerOpen && state.drawerTab === 'artist') loadArtistInfo(song);
  if (state.drawerOpen && state.drawerTab === 'now') renderNowPanel();
  if (state.drawerTab === 'queue') renderQueuePanel();
  if (isRadio) {
    ensureRadioInfo(song, true);
    scheduleRadioRefresh(state.currentSong);
  }

  if (!isRadio) {
    api('/navi-api/scrobble', { method: 'POST', body: { id: song.id, submission: false } }).catch(() => {});
    if (song.artistId && /^[0-9a-f-]{8,}$/i.test(song.artistId)) preloadArtist(song);
  }
  if ('mediaSession' in navigator) {
    try {
      const np = isRadio ? radioNowPlaying(song, state.radioInfo) : null;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: isRadio ? (np?.title ? (np.artist ? `${np.artist} — ${np.title}` : np.title) : song.title) : song.title,
        artist: isRadio ? (state.radioInfo?.name || song.artist || 'Internet radio') : song.artist,
        album: isRadio ? 'Internet radio' : (song.album || ''),
        artwork: song.coverArt ? [{ src: mediaUrl('cover', { id: song.coverArt, size: 512 }), sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch (error) { /* older WebView */ }
  }
}

function preloadArtist(song) {
  const key = `${song.artistId}|${song.artist}`;
  if (state.artistKey === key) return;
  state.artistKey = key;
  api(`/navi-api/artist-info?artistId=${encodeURIComponent(song.artistId)}&name=${encodeURIComponent(song.artist)}`)
    .then((info) => { if (state.currentSong?.id === song.id) { state.artistInfo = info; if (state.drawerOpen && state.drawerTab === 'artist') renderArtistPanel(); } })
    .catch(() => {});
}

function playRadio(radio) {
  clearTimeout(state.radioRetryTimer);
  state.radioRetryTimer = null;
  state.radioRetryCount = 0;
  const station = {
    queueId: `radio:${radio.id || radio.streamUrl}`,
    id: `radio:${radio.id || radio.streamUrl}`,
    radioId: radio.id || '',
    kind: 'radio',
    title: radio.name || 'Internet radio',
    artist: 'Internet radio',
    album: '',
    coverArt: radio.coverArt || '',
    streamUrl: radio.streamUrl || '',
    homepageUrl: radio.homepageUrl || '',
    duration: 0,
    starred: false,
    isDir: false,
  };
  // Radio is one live stream, not a list; replace the queue with just it.
  state.queue = [station];
  state.originalQueue = [station];
  state.queueIndex = 0;
  updateQueueBadge();
  if (state.drawerTab === 'queue') renderQueuePanel();
  loadTrack(station);
}

function ensureRadioInfo(song, force = false) {
  if (!song || song.kind !== 'radio') return;
  const key = radioKeyFor(song);
  if (!force && state.radioKey === key && (state.radioInfo || state.radioLoading)) return;
  state.radioKey = key;
  state.radioLoading = true;
  if (state.drawerOpen && state.drawerTab === 'now') renderNowPanel();
  const params = new URLSearchParams({
    id: song.radioId || '', name: song.name || song.title || '',
    streamUrl: song.streamUrl || '', homepageUrl: song.homepageUrl || '',
  });
  api(`/navi-api/radio-info?${params}`).then((info) => {
    if (state.radioKey !== key) return;
    state.radioInfo = info;
    state.radioLoading = false;
    if (state.currentSong && state.radioKey === radioKeyFor(state.currentSong)) {
      if (info.streamTitle) state.currentSong.streamTitle = info.streamTitle;
      if (info.name) state.currentSong.radioName = info.name;
    }
    const np = radioNowPlaying(song, info);
    const lyricKey = `radio|${radioKeyFor(song)}|${np.artist}|${np.title}`;
    if (np.title && state.lyricsKey !== lyricKey) loadLyrics(song, { force: true });
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: np.title ? (np.artist ? `${np.artist} — ${np.title}` : np.title) : info.name,
          artist: info.name || song.title,
          album: np.title ? 'Live radio' : 'Internet radio',
          artwork: info.image ? [{ src: radioArtUrl(info), sizes: '512x512', type: 'image/jpeg' }] : [],
        });
      } catch (error) { /* older WebView */ }
    }
    updateNowPlayingUI();
    if (state.drawerOpen && state.drawerTab === 'now') renderNowPanel();
  }).catch(() => {
    if (state.radioKey !== key) return;
    state.radioInfo = { name: song.title, streamUrl: song.streamUrl || '', description: '', tags: [], source: [] };
    state.radioLoading = false;
    if (state.drawerOpen && state.drawerTab === 'now') renderNowPanel();
  });
}

function scheduleRadioReconnect(song) {
  if (!song || song.kind !== 'radio' || state.radioRetryTimer) return;
  const key = radioKeyFor(song);
  const delay = Math.min(30000, 1500 * (2 ** Math.min(state.radioRetryCount, 5)));
  state.radioRetryCount += 1;
  toast(`Radio connection interrupted. Retrying in ${Math.ceil(delay / 1000)}s…`, 'error', delay);
  state.radioRetryTimer = setTimeout(() => {
    state.radioRetryTimer = null;
    if (state.playbackKind === 'radio' && radioKeyFor(state.currentSong) === key) loadTrack(state.currentSong);
  }, delay);
}

function scheduleRadioRefresh(song) {
  stopRadioRefresh();
  // Icecast now-playing changes can be minutes apart; 45 s is light on the Pi.
  state.radioRefreshTimer = setTimeout(() => {
    if (state.playbackKind !== 'radio' || radioKeyFor(state.currentSong) !== radioKeyFor(song) || audio.paused) return;
    const key = radioKeyFor(song);
    if (state.radioKey === key && state.radioLoading) {
      scheduleRadioRefresh(song);
      return;
    }
    ensureRadioInfo(song, true);
    scheduleRadioRefresh(song);
  }, 45000);
}

// Work out what a radio station is actually playing right now: an Icecast
// stream title ("Artist - Song"), an online now-playing line, or the station
// name itself.  Returns {title, artist, station, isLive}.
function radioNowPlaying(song = state.currentSong, info = state.radioInfo) {
  const stationName = info?.name || song?.title || 'Internet radio';
  const raw = (info?.streamTitle || info?.streamNowPlaying || song?.streamTitle || '').trim();
  if (!raw) return { title: '', artist: '', station: stationName, isLive: true };
  // Radio directories variously provide "Artist - Title", "Title by Artist",
  // or a bare title. Accept common separators and clean station decorations.
  const normalized = raw.replace(/^\s*(?:now playing|playing)\s*:?\s*/i, '').replace(/\s+/g, ' ').trim();
  const match = normalized.match(/^(.{1,100}?)\s+[\-–—]\s+(.+)$/);
  if (match) return { title: match[2].trim(), artist: match[1].trim(), station: stationName, isLive: true };
  const byMatch = normalized.match(/^(.+)\s+\bby\b\s+(.+)$/i);
  if (byMatch) return { title: byMatch[1].trim(), artist: byMatch[2].trim(), station: stationName, isLive: true };
  return { title: normalized, artist: '', station: stationName, isLive: true };
}

function lyricsQueryFor(song, radioInfo) {
  if (song.kind === 'radio') {
    const np = radioNowPlaying(song, radioInfo);
    return { artist: np.artist, title: np.title, album: '', duration: 0 };
  }
  return { artist: song.artist || '', title: song.title || '', album: song.album || '', duration: song.duration || 0 };
}

function loadLyrics(song = state.currentSong, { force = false } = {}) {
  if (!song) return;
  const info = song.kind === 'radio' ? (state.radioInfo || {}) : null;
  const np = song.kind === 'radio' ? radioNowPlaying(song, info) : null;
  // For radio, don't look up lyrics for the station name shown before a live
  // track is known; wait for metadata and retry when the now-playing changes.
  if (song.kind === 'radio' && (!np || (!np.title && !np.artist))) {
    state.lyrics = { lines: [], source: null, empty: 'waiting' };
    state.lyricsLoading = false;
    state.lyricsKey = `radio|${radioKeyFor(song)}||`;
    if (state.drawerOpen && ['lyrics', 'now'].includes(state.drawerTab)) renderDrawer();
    return;
  }
  const query = lyricsQueryFor(song, info);
  const key = song.kind === 'radio'
    ? `radio|${radioKeyFor(song)}|${query.artist}|${query.title}`
    : lyricsKeyFor(song);
  if (!force && state.lyricsKey === key && (state.lyrics || state.lyricsLoading)) return;
  state.lyricsKey = key;
  state.lyricsLoading = true;
  state.lyrics = null;
  if (state.drawerOpen && ['lyrics', 'now'].includes(state.drawerTab)) renderDrawer();
  const params = new URLSearchParams({ artist: query.artist, title: query.title, album: query.album, duration: String(query.duration), songId: song.kind === 'radio' ? '' : (song.id || '') });
  api(`/navi-api/lyrics?${params}`).then((lyrics) => {
    if (state.lyricsKey !== key) return;
    state.lyrics = lyrics;
    state.lyricsLoading = false;
    if (state.drawerOpen && ['lyrics', 'now'].includes(state.drawerTab)) renderDrawer();
    updateLyricHighlight(true);
  }).catch(() => {
    if (state.lyricsKey !== key) return;
    state.lyrics = { lines: [] };
    state.lyricsLoading = false;
    if (state.drawerOpen && ['lyrics', 'now'].includes(state.drawerTab)) renderDrawer();
  });
}

function loadArtistInfo(song = state.currentSong) {
  if (!song) return;
  const key = `${song.artistId}|${song.artist}`;
  state.artistKey = key;
  state.artistLoading = true;
  renderArtistPanel();
  const params = new URLSearchParams({ artistId: song.artistId || '', name: song.artist || '' });
  api(`/navi-api/artist-info?${params}`).then((info) => {
    if (state.artistKey !== key) return;
    state.artistInfo = info;
    state.artistLoading = false;
    if (state.drawerOpen && state.drawerTab === 'artist') renderArtistPanel();
  }).catch(() => {
    if (state.artistKey !== key) return;
    state.artistInfo = { name: song.artist, urls: [{ label: 'Songsterr bass tabs', url: songsterrUrl(song.artist) }] };
    state.artistLoading = false;
    if (state.drawerOpen && state.drawerTab === 'artist') renderArtistPanel();
  });
}

function updateLyricHighlight(force = false) {
  // Synced lyrics can be shown in either the dedicated tab or Now Playing.
  for (const panelId of ['lyricsPanel', 'nowPanel']) {
    const panel = $(`#${panelId}`);
    const lines = $$('.lyric-line', panel);
    if (!lines.length) continue;
    const firstTime = lines.find((line) => line.dataset.time !== undefined);
    if (!firstTime) continue;
    let activeIndex = 0;
    lines.forEach((line, index) => {
      if (line.dataset.time !== undefined && Number(line.dataset.time) <= state.currentTime + 0.15) activeIndex = index;
    });
    if (!force && lines[activeIndex].classList.contains('active')) continue;
    lines.forEach((line, index) => line.classList.toggle('active', index === activeIndex));
    if (state.drawerOpen && ((panelId === 'lyricsPanel' && state.drawerTab === 'lyrics') || (panelId === 'nowPanel' && state.drawerTab === 'now'))) {
      lines[activeIndex].scrollIntoView({ block: 'center', behavior: force ? 'auto' : 'smooth' });
    }
  }
}

function radioArtUrl(info, size = 320) {
  if (!info || !info.image) return '';
  const image = String(info.image);
  if (image.startsWith('/')) return image;
  return mediaUrl('radio-image', { url: image }) + `&size=${size}`;
}

function updateNowPlayingUI() {
  const song = state.currentSong;
  if (!song) return;
  const isRadio = song.kind === 'radio';
  const info = isRadio ? state.radioInfo : null;
  const np = isRadio ? radioNowPlaying(song, info) : null;
  let title = song.title, subtitle = `${song.artist}${song.album ? ` · ${song.album}` : ''}`;
  if (isRadio) {
    // Show the live track when the station exposes one, else the station name.
    title = np.title ? (np.artist ? `${np.artist} — ${np.title}` : np.title) : (info?.name || song.title);
    subtitle = `LIVE · ${info?.name || song.title}`;
  }
  $('#playerTitle').textContent = title;
  $('#playerTitle').title = title;
  $('#playerArtist').textContent = subtitle;
  $('#playerCover').innerHTML = isRadio
    ? (info?.image
      ? `<img src="${esc(radioArtUrl(info, 160))}" alt="" data-cover-img>`
      : (song.coverArt ? `<img src="${mediaUrl('cover', { id: song.coverArt, size: 160 })}" alt="" data-cover-img>` : '<span aria-hidden="true">📻</span>'))
    : (song.coverArt
      ? `<img src="${mediaUrl('cover', { id: song.coverArt, size: 160 })}" alt="" data-cover-img>`
      : '<span aria-hidden="true">♪</span>');
  $('#playerStar').textContent = song.starred ? '♥' : '♡';
  $('#playerStar').classList.toggle('starred', !!song.starred);
  $('#playerStar').classList.toggle('active', !!song.starred);
  $('#playerStar').style.visibility = isRadio ? 'hidden' : 'visible';
  $('#playerStar').disabled = isRadio;
  $('#tabsButton').disabled = !!(isRadio && !np?.title);
  $('#tabsButton').title = isRadio
    ? (np?.title ? 'Search Songsterr for bass tabs of the live track' : 'Waiting for the station to report its playing track')
    : 'Songsterr bass tabs';
  $('#drawerTitle').textContent = isRadio ? (np?.title || info?.name || song.title) : song.title;
  $('#drawerSubtitle').textContent = isRadio ? `LIVE · ${info?.name || song.title}` : `${song.artist}${song.album ? ` — ${song.album}` : ''}`;
  $('#drawerEyebrow').textContent = isRadio ? 'Internet radio' : 'Now playing';
  // Refresh the currently visible track list highlight.
  $$('.track.current').forEach((row) => row.classList.remove('current'));
  $$(`.track[data-song-id="${CSS.escape(song.id)}"]`).forEach((row) => row.classList.add('current'));
  if (state.drawerOpen && state.drawerTab === 'now') renderNowPanel();
}

function renderNowPanel() {
  const panel = $('#nowPanel');
  if (!panel) return;
  const song = state.currentSong;
  if (!song) {
    panel.innerHTML = `<div class="lyrics-empty"><p>Nothing is playing yet.</p><p style="font-size:12px;color:var(--faint)">Choose an album, song or radio station and playback details will appear here.</p></div>`;
    return;
  }
  const isRadio = song.kind === 'radio';
  const info = isRadio ? state.radioInfo : null;
  const np = isRadio ? radioNowPlaying(song, info) : null;
  const art = isRadio && info?.image ? radioArtUrl(info) : (song.coverArt ? mediaUrl('cover', { id: song.coverArt, size: 600 }) : '');
  const meta = isRadio && info ? stationMetaChips(info) : [];
  const lyricLines = state.lyrics?.lines || [];
  const hasLyrics = lyricLines.length > 0;
  const lyricsContent = state.lyricsLoading
    ? `<div class="loading-pane"><span class="spinner"></span> Finding lyrics…</div>`
    : hasLyrics
      ? `<div class="np-lyrics-scroll"><div class="np-lyrics-lines">${lyricLines.map((line, index) => `<div class="lyric-line" data-index="${index}" ${line.time !== null && line.time !== undefined ? `data-time="${line.time}"` : ''}>${esc(line.text)}</div>`).join('')}</div></div>
        <div class="source-tags">${state.lyrics.synced ? 'Synced' : 'Full lyrics'}${state.lyrics.source ? ` · ${esc(state.lyrics.source)}` : ''} · <button class="text-button" data-np-action="open-lyrics" style="color:var(--accent)">Lyrics tab</button></div>`
      : `<div class="np-empty">${isRadio ? 'Lyrics are looked up for the live song when the station reports it.' : `No lyrics found for “${esc(song.title)}”.`}</div>`;
  panel.innerHTML = `
    <div class="now-playing-layout">
      <div class="now-playing-details">
       <div class="now-playing-panel">
      <div class="np-heading">
        <div class="np-art-wrap ${isRadio ? 'radio-cover' : ''}">${art ? `<img src="${esc(art)}" alt="${esc(song.title)}" data-cover-img>` : `<span aria-hidden="true">${isRadio ? '📻' : '♪'}</span>`}</div>
        ${isRadio ? '<span class="live-badge" style="margin-top:12px">Live radio</span>' : ''}
        <h2>${esc(isRadio ? (np?.title || info?.name || song.title) : song.title)}</h2>
        <p>${esc(isRadio ? (np?.artist ? `${np.artist} · ${info?.name || ''}` : (info?.name || song.title)) : `${song.artist}${song.album ? ` · ${song.album}` : ''}`)}</p>
      </div>
      <div class="np-controls" aria-label="Playback controls">
        <button class="icon" data-np-action="shuffle" title="Shuffle" aria-label="Shuffle">${icon('shuffle', 18)}</button>
        <button class="icon" data-np-action="prev" title="Previous" aria-label="Previous track">${icon('previous', 18)}</button>
        <button class="play-button" data-np-action="play" title="${state.playing ? 'Pause' : 'Play'}" aria-label="${state.playing ? 'Pause' : 'Play'}">${icon(state.playing ? 'pause' : 'play', 22)}</button>
        <button class="icon" data-np-action="next" title="Next" aria-label="Next track">${icon('next', 18)}</button>
        <button class="icon" data-np-action="repeat" title="Repeat" aria-label="Repeat">${icon('repeat', 18)}</button>
      </div>
      ${isRadio ? `<div class="np-nowline">${state.radioLoading && !info ? 'Looking up station information…' : (np?.title ? `Now playing: ${esc(np.artist ? `${np.artist} — ${np.title}` : np.title)}` : 'Live stream · song details will appear when the station provides them')}</div>` : `<div class="np-timeline"><span id="npCurrent">${fmtTime(state.currentTime)}</span><input id="npSeek" type="range" min="0" max="1000" value="${state.duration ? Math.round((state.currentTime / state.duration) * 1000) : 0}" aria-label="Seek"><span id="npDuration">${fmtTime(state.duration)}</span></div>`}
      <div class="np-volume">${icon('volume', 17)}<input id="npVolume" type="range" min="0" max="1" step="0.01" value="${state.volume}" aria-label="Volume"><span style="width:34px;text-align:right;font-size:11px">${Math.round(state.volume * 100)}%</span><button class="icon small" data-np-action="mute" title="Mute" aria-label="Mute">${icon(state.muted ? 'mute' : 'volume', 17)}</button></div>
      <div class="np-actions">
        ${isRadio ? `<button class="button small" data-np-action="refresh">${icon('refresh', 14)} Refresh info</button>` : `<button class="button small" data-np-action="tabs">${icon('tabs', 14)} Bass tabs</button><button class="button small" data-np-action="band">${icon('user', 14)} Band info</button>`}
        <button class="button small" data-np-action="eq">${icon('eq', 14)} Equalizer</button>
        <button class="button small" data-np-action="queue">${icon('list', 14)} Queue</button>
      </div>
      ${isRadio && info ? `
        <div class="np-section">
          <h3>Station information</h3>
          ${info.description ? `<p class="np-station-bio">${esc(info.description)}</p>` : ''}
          <dl class="np-facts">
            ${info.country ? `<div class="np-fact"><dt>Country</dt><dd>${esc(info.country)}</dd></div>` : ''}
            ${info.language ? `<div class="np-fact"><dt>Language</dt><dd>${esc(info.language)}</dd></div>` : ''}
            ${info.codec || info.bitrate ? `<div class="np-fact"><dt>Stream</dt><dd>${esc([info.codec, info.bitrate ? `${info.bitrate} kbps` : ''].filter(Boolean).join(' · '))}</dd></div>` : ''}
            ${info.votes ? `<div class="np-fact"><dt>Popularity</dt><dd>${plural(info.votes, 'vote')}</dd></div>` : ''}
            ${info.streamStatus && info.streamStatus !== 'unknown' ? `<div class="np-fact"><dt>Status</dt><dd>${info.streamStatus === 'online' ? 'Stream available' : esc(info.streamStatus)}</dd></div>` : ''}
            ${info.listeners ? `<div class="np-fact"><dt>Listeners</dt><dd>${esc(String(info.listeners))}</dd></div>` : ''}
          </dl>
          ${meta.length ? `<div class="radio-meta">${meta.map((tag) => `<span class="pill">${esc(tag)}</span>`).join('')}</div>` : ''}
          ${(info.urls || []).length ? `<div class="artist-links">${info.urls.map((link) => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} ↗</a>`).join('')}</div>` : ''}
          ${(info.source || []).length ? `<div class="source-tags">Metadata: ${esc(info.source.join(' · '))}</div>` : '<div class="source-tags">No online station information found yet.</div>'}
        </div>` : ''}
      ${!isRadio && (song.artistId || song.albumId) ? `<div class="np-actions">${song.artistId ? `<button class="button small" data-np-action="goto-artist">${icon('user', 14)} Go to artist</button>` : ''}${song.albumId ? `<button class="button small" data-np-action="goto-album">${icon('library', 14)} Go to album</button>` : ''}</div>` : ''}
      </div>
      </div>
      <section class="np-section np-lyrics-section">
        <h3>Lyrics</h3>
        ${lyricsContent}
      </section>
    </div>
  `;
  $$('[data-np-action]', panel).forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    const action = button.dataset.npAction;
    if (action === 'play') $('#playButton').click();
    else if (action === 'prev') { if (song.kind === 'radio') toast('Previous track is unavailable for a live radio stream'); else previousTrack(); }
    else if (action === 'next') { if (song.kind === 'radio') toast('Next track is unavailable for a live radio stream'); else nextTrack(false); }
    else if (action === 'shuffle') { if (song.kind === 'radio') toast('Shuffle is available for song queues, not live radio'); else shuffleQueue(); }
    else if (action === 'repeat') { if (song.kind === 'radio') toast('Repeat is unavailable for a live radio stream'); else cycleRepeat(); }
    else if (action === 'eq') equalizerModal();
    else if (action === 'queue') { state.drawerTab = 'queue'; updateDrawerTabs(); renderQueuePanel(); updateQueueBadge(); }
    else if (action === 'band') { state.drawerTab = 'artist'; updateDrawerTabs(); ensureActiveTabData(); }
    else if (action === 'open-lyrics') { state.drawerTab = 'lyrics'; updateDrawerTabs(); ensureActiveTabData(); }
    else if (action === 'tabs') openTabsSearch();
    else if (action === 'mute') $('#muteButton').click();
    else if (action === 'refresh') { ensureRadioInfo(state.currentSong, true); toast('Refreshing station information…'); }
    else if (action === 'goto-artist') { closeDrawer(); if (song.artistId) navigate({ name: 'artist', id: song.artistId }); else toast('No artist link'); }
    else if (action === 'goto-album') { closeDrawer(); if (song.albumId) navigate({ name: 'album', id: song.albumId }); else toast('No album link'); }
  }));
  const npSeek = $('#npSeek', panel);
  if (npSeek) npSeek.addEventListener('input', (event) => {
    if (!state.duration) return;
    const target = (Number(event.target.value) / 1000) * state.duration;
    state.currentTime = target;
    if (audio.readyState >= 1) audio.currentTime = target;
    const label = $('#npCurrent', panel); if (label) label.textContent = fmtTime(target);
  });
  const npVolume = $('#npVolume', panel);
  if (npVolume) npVolume.addEventListener('input', (event) => { state.volume = Number(event.target.value); if (state.volume > 0) state.muted = false; applyVolume(); saveSettingsSoon(); });
  // Synced-line highlighting:
  updateLyricHighlight(true);
}

function stationMetaChips(info) {
  const chips = [];
  if (info.country) chips.push(info.country);
  if (info.language) chips.push(info.language);
  if (info.genre) chips.push(info.genre);
  if (info.codec) chips.push(info.codec);
  if (info.bitrate) chips.push(`${info.bitrate} kbps`);
  for (const tag of (info.tags || []).slice(0, 8)) chips.push(tag);
  return chips;
}

function songsterrUrl(artist, title = '') {
  // Songsterr uses a free-text search; select the bass instrument to land on
  // bass tabs.  Include the artist and song title the client is playing.
  const q = [title, artist].filter(Boolean).join(' ').trim();
  return `https://www.songsterr.com/?inst=bass&search=${encodeURIComponent(q)}`;
}

async function openTabsSearch() {
  const song = state.currentSong;
  if (!song) { toast('Play a song first to search for bass tabs'); return; }
  let url;
  if (song.kind === 'radio') {
    const np = radioNowPlaying(song, state.radioInfo);
    if (!np.title) { toast('The station has not reported a song to search for yet'); return; }
    url = songsterrUrl(np.artist, np.title);
  } else url = songsterrUrl(song.artist, song.title);
  try {
    await api('/navi-api/open-external', { method: 'POST', body: { url } });
  } catch (error) {
    toast(`Could not open Songsterr: ${error.message}`, 'error');
  }
}

function ensureAudioGraph() {
  if (player.audioCtx) return player.audioCtx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx({ latencyHint: 'playback' });
  const source = ctx.createMediaElementSource(audio);
  const preamp = ctx.createGain();
  const filters = EQ_FREQUENCIES.map((frequency) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = 1.1;
    filter.gain.value = 0;
    return filter;
  });
  // Connect source -> preamp -> filters (series) -> destination.
  source.connect(preamp);
  let tail = preamp;
  filters.forEach((filter) => { tail.connect(filter); tail = filter; });
  tail.connect(ctx.destination);
  player.audioCtx = ctx; player.source = source; player.preamp = preamp; player.filters = filters;
  player.eqConnected = true;
  return ctx;
}

function applyEqGraph() {
  const enabled = !!state.eqEnabled;
  const targetGains = enabled ? state.eqBands : EQ_FREQUENCIES.map(() => 0);
  if (!player.audioCtx && enabled) ensureAudioGraph();
  if (player.audioCtx && player.filters.length) {
    const ctx = player.audioCtx;
    player.filters.forEach((filter, index) => {
      filter.gain.setTargetAtTime(Number(targetGains[index] || 0), ctx.currentTime, 0.025);
    });
    // Leave headroom when boosting so the equalizer does not clip as quickly.
    const maxBoost = Math.max(0, ...targetGains);
    player.preamp.gain.setTargetAtTime(enabled ? Math.pow(10, (-Math.min(6, maxBoost * 0.4)) / 20) : 1, ctx.currentTime, 0.025);
  }
  // Make sure EQ bypass works even before the graph exists.
  if (player.audioCtx) {
    try {
      player.preamp.gain.value = player.preamp.gain.value;
    } catch (error) { /* ignore */ }
  }
}

function applyVolume() {
  audio.volume = Math.max(0, Math.min(1, Number(state.volume) || 0));
  audio.muted = !!state.muted;
  $('#volumeBar').value = state.volume;
  $('#muteButton').innerHTML = state.muted || state.volume === 0 ? icon('mute', 18) : icon('volume', 18);
  $('#muteButton').setAttribute('aria-label', state.muted ? 'Unmute' : 'Mute');
}

function applyTheme(theme) {
  const allowed = ['dark', 'light', 'raspberry-pi'];
  state.theme = allowed.includes(theme) ? theme : 'dark';
  document.documentElement.dataset.theme = state.theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.content = state.theme === 'light' ? '#f3f4f5' : state.theme === 'raspberry-pi' ? '#171116' : '#111315';
  }
}

function saveSettingsSoon() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => {
    api('/navi-api/settings', { method: 'POST', body: {
      eqEnabled: state.eqEnabled, eqBands: state.eqBands, volume: state.volume, muted: state.muted,
      shuffle: state.shuffle, repeat: state.repeat, theme: state.theme,
    } }).catch(() => {});
  }, 350);
}

// ---------------------------------------------------------------------------
// Equalizer modal
// ---------------------------------------------------------------------------

function equalizerModal() {
  const maxBoost = Math.max(0, ...state.eqBands);
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal wide" role="dialog" aria-modal="true" aria-label="Equalizer">
      <div class="modal-head"><h2>Equalizer</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body">
        <div class="eq-head"><label class="toggle"><input type="checkbox" id="eqEnabled" ${state.eqEnabled ? 'checked' : ''}> Enable 10-band equalizer</label><button class="button small" id="eqReset">Reset to flat</button></div>
        <p class="page-sub" style="font-size:12px;margin:6px 0 15px">Adjustments apply to the local player. Use a little preamp headroom when boosting low end.</p>
        <div class="eq-presets" id="eqPresets">${Object.keys(EQ_PRESETS).map((name) => `<button data-preset="${name}" class="${state.eqBands.every((value, index) => value === EQ_PRESETS[name][index]) ? 'active' : ''}">${name}</button>`).join('')}</div>
        <div class="eq-bands" style="margin-top:13px">
          ${EQ_FREQUENCIES.map((freq, index) => `<div class="eq-band"><output data-output="${index}">${state.eqBands[index] > 0 ? '+' : ''}${state.eqBands[index]}</output><input type="range" min="-12" max="12" step="1" value="${state.eqBands[index]}" data-eq="${index}" aria-label="${EQ_LABELS[index]} hertz"><label>${EQ_LABELS[index]}</label></div>`).join('')}
        </div>
        <div class="notice" style="margin-top:14px;font-size:12px">${maxBoost > 0 ? `Maximum boost: +${maxBoost} dB.` : 'Flat boost — output level is unchanged.'}</div>
      </div>
      <div class="modal-foot"><button class="button primary" data-close>Done</button></div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => { modal.remove(); };
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });

  $$('input[data-eq]', modal).forEach((input) => {
    input.addEventListener('input', () => {
      const index = Number(input.dataset.eq);
      state.eqBands[index] = Number(input.value);
      const output = $(`[data-output="${index}"]`, modal);
      output.textContent = `${state.eqBands[index] > 0 ? '+' : ''}${state.eqBands[index]}`;
      state.eqEnabled = true;
      $('#eqEnabled').checked = true;
      applyEqGraph();
      saveSettingsSoon();
      $$('#eqPresets button', modal).forEach((button) => button.classList.remove('active'));
    });
  });
  $('#eqEnabled').addEventListener('change', (event) => {
    state.eqEnabled = event.target.checked;
    if (state.eqEnabled && !player.audioCtx && audio.readyState >= 2) ensureAudioGraph();
    applyEqGraph();
    saveSettingsSoon();
  });
  $('#eqReset').addEventListener('click', () => {
    state.eqBands = EQ_FREQUENCIES.map(() => 0);
    $$('input[data-eq]', modal).forEach((input) => {
      input.value = 0;
      $(`[data-output="${input.dataset.eq}"]`, modal).textContent = '0';
    });
    applyEqGraph();
    saveSettingsSoon();
    $$('#eqPresets button', modal).forEach((button) => button.classList.toggle('active', button.dataset.preset === 'Flat'));
  });
  $$('#eqPresets button', modal).forEach((button) => {
    button.addEventListener('click', () => {
      const values = EQ_PRESETS[button.dataset.preset];
      state.eqBands = values.slice();
      state.eqEnabled = true;
      $('#eqEnabled').checked = true;
      $$('input[data-eq]', modal).forEach((input) => {
        const index = Number(input.dataset.eq);
        input.value = values[index];
        $(`[data-output="${index}"]`, modal).textContent = `${values[index] > 0 ? '+' : ''}${values[index]}`;
      });
      $$('#eqPresets button', modal).forEach((item) => item.classList.toggle('active', item === button));
      applyEqGraph();
      saveSettingsSoon();
    });
  });
  ensureAudioGraph();
}

// Wire up audio element events.
audio.addEventListener('playing', () => {
  state.playing = true;
  if (state.playbackKind === 'radio') state.radioRetryCount = 0;
  setPlayIcon();
  if (state.eqEnabled && !player.audioCtx) ensureAudioGraph();
  if (state.eqEnabled) applyEqGraph();
  if (player.audioCtx?.state === 'suspended') player.audioCtx.resume().catch(() => {});
});
audio.addEventListener('pause', () => { state.playing = false; setPlayIcon(); refreshNowControls(); });
audio.addEventListener('play', () => { refreshNowControls(); });
audio.addEventListener('waiting', () => { /* buffering; browser handles spinner */ });
audio.addEventListener('loadedmetadata', () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) { state.duration = audio.duration; }
  $('#durationTime').textContent = fmtTime(state.duration);
});
audio.addEventListener('durationchange', () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) state.duration = audio.duration;
  $('#durationTime').textContent = fmtTime(state.duration);
});
audio.addEventListener('timeupdate', () => {
  state.currentTime = audio.currentTime || 0;
  if (state.duration > 0) $('#seekBar').value = String(Math.round((state.currentTime / state.duration) * 1000));
  $('#currentTime').textContent = fmtTime(state.currentTime);
  // Update only the two numbers in the Now playing view; rebuilding the whole
  // panel four times a second would thrash DOM and interrupt the scroll.
  const npCurrent = $('#npCurrent');
  if (npCurrent) npCurrent.textContent = fmtTime(state.currentTime);
  const npSeek = $('#npSeek');
  if (npSeek && state.duration > 0 && document.activeElement !== npSeek) npSeek.value = String(Math.round((state.currentTime / state.duration) * 1000));
  updateLyricHighlight();
});
audio.addEventListener('ended', () => {
  const song = state.currentSong;
  // Radio is an endless live stream; if it ever ends, reconnect to it.
  if (song && song.kind === 'radio') {
    scheduleRadioReconnect(song);
    return;
  }
  if (song) api('/navi-api/scrobble', { method: 'POST', body: { id: song.id, submission: true, time: Date.now() } }).catch(() => {});
  nextTrack(true);
});
audio.addEventListener('error', () => {
  if (!audio.src || !state.currentSong) return;
  state.playing = false; setPlayIcon(); refreshNowControls();
  if (state.currentSong.kind === 'radio') {
    toast(`Could not connect to "${state.currentSong.title}". Retrying automatically…`, 'error');
    scheduleRadioReconnect(state.currentSong);
  } else {
    toast(`Playback error for "${state.currentSong.title}". The server may be offline.`, 'error');
  }
});

$('#playButton').addEventListener('click', () => {
  if (!state.currentSong) {
    if (state.queue.length) playIndex(Math.max(0, state.queueIndex));
    else if (state.route.name === 'recent') { /* nothing loaded yet */ toast('Choose an album or playlist to start listening'); }
    return;
  }
  if (audio.paused) {
    if (state.eqEnabled && !player.audioCtx) ensureAudioGraph();
    audio.play().catch(() => toast('Playback could not start', 'error'));
  } else audio.pause();
});
$('#nextButton').addEventListener('click', () => nextTrack(false));
$('#prevButton').addEventListener('click', previousTrack);
$('#shuffleButton').addEventListener('click', shuffleQueue);
$('#repeatButton').addEventListener('click', cycleRepeat);
$('#eqButton').addEventListener('click', equalizerModal);
$('#tabsButton').addEventListener('click', openTabsSearch);
$('#closeAppButton').addEventListener('click', async () => {
  if (!window.confirm('Close Navi Pocket and stop the local app service?')) return;
  try {
    await api('/navi-api/close', { method: 'POST', body: {} });
  } catch (error) {
    toast(`Could not shut down Navi Pocket: ${error.message}`, 'error');
  }
});
$('#muteButton').addEventListener('click', () => { state.muted = !state.muted; applyVolume(); saveSettingsSoon(); });
$('#volumeBar').addEventListener('input', (event) => { state.volume = Number(event.target.value); if (state.volume > 0) state.muted = false; applyVolume(); saveSettingsSoon(); });
$('#seekBar').addEventListener('input', (event) => {
  if (!state.duration) return;
  const target = (Number(event.target.value) / 1000) * state.duration;
  state.currentTime = target;
  $('#currentTime').textContent = fmtTime(target);
  if (audio.readyState >= 1) audio.currentTime = target;
});
$('#playerStar').addEventListener('click', async () => {
  const song = state.currentSong;
  if (!song) return;
  const next = !song.starred;
  song.starred = next;
  state.queue.forEach((item) => { if (item.id === song.id) item.starred = next; });
  updateNowPlayingUI();
  try { await api('/navi-api/star', { method: 'POST', body: { id: song.id, starred: next } }); toast(next ? 'Added to favourites' : 'Removed from favourites'); }
  catch (error) { song.starred = !next; updateNowPlayingUI(); toast(error.message, 'error'); }
});
$('#playerArtist').addEventListener('click', () => { if (state.playbackKind === 'radio') openDrawer('now'); else openDrawer('artist'); });
$('#playerCover').addEventListener('click', () => openDrawer('now'));
$('#playerTitle').addEventListener('click', () => openDrawer('now'));

if ('mediaSession' in navigator) {
  const handlers = { play: () => audio.play().catch(() => {}), pause: () => audio.pause(), nexttrack: () => nextTrack(false), previoustrack: previousTrack, seekbackward: () => { audio.currentTime = Math.max(0, audio.currentTime - 10); }, seekforward: () => { audio.currentTime = Math.min(state.duration || audio.duration || 0, audio.currentTime + 10); } };
  Object.entries(handlers).forEach(([action, handler]) => {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch (error) { /* not supported */ }
  });
}

document.addEventListener('keydown', (event) => {
  const tag = event.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target.isContentEditable;
  if (event.key === '/' && !typing && !$('.modal-backdrop')) { event.preventDefault(); $('#searchInput').focus(); return; }
  if (event.key === 'Escape') {
    const modal = $('.modal-backdrop'); if (modal) { modal.remove(); return; }
    if (state.drawerOpen) { closeDrawer(); return; }
    if (document.activeElement === $('#searchInput')) $('#searchInput').blur();
  }
  if (typing) return;
  if (event.code === 'Space') { event.preventDefault(); $('#playButton').click(); }
  else if (event.key === 'ArrowRight' && event.shiftKey) nextTrack(false);
  else if (event.key === 'ArrowLeft' && event.shiftKey) previousTrack();
  else if (event.key.toLowerCase() === 's') shuffleQueue();
  else if (event.key.toLowerCase() === 'e') equalizerModal();
  else if (event.key.toLowerCase() === 'l' && state.currentSong) openDrawer('lyrics');
  else if (event.key.toLowerCase() === 'n') openNowPlaying();
});

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function navigate(route) {
  state.route = route;
  renderNav();
  if (location.hash.slice(1) !== encodeRoute(route)) {
    history.replaceState(null, '', route.name === 'recent' ? location.pathname : `#${encodeRoute(route)}`);
  }
  renderRoute();
}

function encodeRoute(route) {
  return Object.entries(route).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
}

function decodeRoute(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (![...params.keys()].length) return { name: 'recent' };
  if (params.get('album')) return { name: 'album', id: params.get('album') };
  if (params.get('artist')) return { name: 'artist', id: params.get('artist') };
  if (params.get('playlist')) return { name: 'playlist', id: params.get('playlist') };
  if (params.get('folder')) return { name: 'folder', id: params.get('folder'), root: params.get('root') === '1' ? '1' : '' };
  if (params.get('folderRoots')) return { name: 'folderRoots' };
  if (params.get('query') !== null) return { name: 'search', q: params.get('query') || '' };
  const name = params.get('name') || 'recent';
  return { name: ['recent', 'albums', 'artists', 'folders', 'playlists', 'radio', 'now'].includes(name) ? name : 'recent' };
}

const NAV_ITEMS = [
  { name: 'recent', label: 'Recently added', iconName: 'home' },
  { name: 'albums', label: 'Albums', iconName: 'library' },
  { name: 'artists', label: 'Album artists', iconName: 'user' },
  { name: 'folders', label: 'Folder view', iconName: 'folder' },
  { name: 'playlists', label: 'Playlists', iconName: 'list' },
  { name: 'radio', label: 'Radio', iconName: 'radio' },
];

function renderNav() {
  const activeName = state.route.name === 'album' ? 'albums' : state.route.name === 'artist' ? 'artists' : ['folder', 'folderRoots'].includes(state.route.name) ? 'folders' : state.route.name === 'playlist' ? 'playlists' : ['recent', 'radio', 'now'].includes(state.route.name) ? state.route.name : '';
  $('#nav').innerHTML = `<div class="nav-label">Your library</div>` + NAV_ITEMS.slice(0, 4).map((item) => `
    <button class="nav-item ${activeName === item.name ? 'active' : ''}" data-nav="${item.name}" title="${item.label}" aria-label="${item.label}">
      ${icon(item.iconName, 18)}<span>${item.label}</span>
    </button>`).join('') + `<div class="nav-label">Listen</div>` + NAV_ITEMS.slice(4).map((item) => `
    <button class="nav-item ${activeName === item.name ? 'active' : ''}" data-nav="${item.name}" title="${item.label}" aria-label="${item.label}">
      ${icon(item.iconName, 18)}<span>${item.label}</span>
    </button>`).join('') + `<button class="nav-item ${activeName === 'now' ? 'active' : ''}" data-nav="now" title="Now playing" aria-label="Now playing">
      ${icon('clock', 18)}<span>Now playing</span><span class="count live-dot" id="navLiveDot"></span>
    </button><div class="nav-label">Discover</div><button class="nav-item" id="navSearch" title="Search library" aria-label="Search library">${icon('search', 18)}<span>Search</span></button>`;
  $$('[data-nav]').forEach((button) => button.addEventListener('click', () => {
    const name = button.dataset.nav;
    if (name === 'now') { openNowPlaying(); return; }
    navigate({ name });
  }));
  $('#navSearch').addEventListener('click', () => $('#searchInput').focus());
  updateNavNowIndicator();
}

function updateNavNowIndicator() {
  const dot = $('#navLiveDot');
  if (!dot) return;
  dot.classList.toggle('hidden', !state.currentSong);
  dot.classList.toggle('live', state.playing);
}

function openNowPlaying() {
  // The Now playing tab in the sidebar is the full-page experience; the
  // footer opens the same unified panel for quick access while browsing.
  openDrawer('now');
}

function showView(html) {
  $('#view').innerHTML = html;
  $('#main').scrollTop = 0;
}

function loadingView(label = 'Loading…') {
  showView(`<div class="loading-pane"><span class="spinner"></span> ${esc(label)}</div>`);
}

function errorView(message) {
  showView(`<div class="notice error" style="margin-top:20px">${esc(message)}</div><div style="margin-top:14px"><button class="button" id="errorRetry">Try again</button></div>`);
  const retry = $('#errorRetry');
  if (retry) retry.addEventListener('click', () => renderRoute());
}

const TRACK_COLUMNS = (song, index) => `
  <div class="track" data-song-id="${esc(song.id)}" data-index="${index}">
    <div class="num"><span class="number">${esc(song.track || index + 1)}</span><button class="play-here" data-play="${index}" aria-label="Play ${esc(song.title)}">${icon('play', 14)}</button></div>
    <div class="tr-cover">${coverMarkup(song.coverArt, 100, '')}</div>
    <div class="track-title"><div class="t">${esc(song.title)}</div><div class="track-sub">${esc(song.artist)}${song.duration ? ` · ${fmtTime(song.duration)}` : ''}</div></div>
    <div class="track-artist"><button class="link-button" data-artist="${esc(song.artistId || '')}" data-artist-name="${esc(song.artist || '')}">${esc(song.artist || '')}</button></div>
    <div class="track-album"><button class="link-button" data-album="${esc(song.albumId || '')}">${esc(song.album || '')}</button></div>
    <div class="track-time">${fmtTime(song.duration)}</div>
    <button class="track-star ${song.starred ? 'starred' : ''}" data-star="${esc(song.id)}" title="Favourite" aria-label="${song.starred ? 'Remove from favourites' : 'Add to favourites'}">${song.starred ? '♥' : '♡'}</button>
    <button class="track-more" data-more="${index}" title="Song actions" aria-label="Actions for ${esc(song.title)}">⋯</button>
  </div>`;

function bindTrackList(root, songs, { onPlay } = {}) {
  $$('.track', root).forEach((row) => {
    const index = Number(row.dataset.index);
    const song = songs[index];
    if (!song) return;
    row.addEventListener('dblclick', (event) => {
      if (event.target.closest('button')) return;
      const play = () => (onPlay ? onPlay(index) : setQueue(songs, index));
      play();
    });
    $$('[data-play]', row).forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); onPlay ? onPlay(index) : setQueue(songs, index); }));
    $$('[data-star]', row).forEach((button) => button.addEventListener('click', async (event) => {
      event.stopPropagation();
      const next = !song.starred;
      song.starred = next;
      button.textContent = next ? '♥' : '♡';
      button.classList.toggle('starred', next);
      state.queue.forEach((item) => { if (item.id === song.id) item.starred = next; });
      if (state.currentSong?.id === song.id) { state.currentSong.starred = next; updateNowPlayingUI(); }
      try { await api('/navi-api/star', { method: 'POST', body: { id: song.id, starred: next } }); }
      catch (error) { song.starred = !next; button.textContent = !next ? '♥' : '♡'; button.classList.toggle('starred', !next); toast(error.message, 'error'); }
    }));
    $$('[data-more]', row).forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); trackMenu(song); }));
    $$('[data-artist]', row).forEach((button) => button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (button.dataset.artist) navigate({ name: 'artist', id: button.dataset.artist });
      else if (button.dataset.artistName) { $('#searchInput').value = button.dataset.artistName; performSearch(button.dataset.artistName, true); }
    }));
    $$('[data-album]', row).forEach((button) => button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (button.dataset.album) navigate({ name: 'album', id: button.dataset.album });
    }));
    row.addEventListener('contextmenu', (event) => { event.preventDefault(); trackMenu(song); });
  });
  // If the currently playing song is in this list, show its highlight.
  if (state.currentSong) $$(`.track[data-song-id="${CSS.escape(state.currentSong.id)}"]`, root).forEach((row) => row.classList.add('current'));
}

function trackMenu(song) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Song actions" style="width:min(420px,100%)">
      <div class="modal-head"><div style="display:flex;align-items:center;gap:10px;min-width:0">${coverMarkup(song.coverArt, 100, 'small')}<div style="min-width:0"><h2 style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(song.title)}</h2><div style="color:var(--muted);font-size:12px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(song.artist)}</div></div></div><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body" style="padding:9px 10px;display:flex;flex-direction:column;gap:2px">
        <button class="list-row" data-action="play"><span style="color:var(--accent)">${icon('play')}</span><span class="info"><span class="title">Play now</span></span></button>
        <button class="list-row" data-action="play-next"><span>${icon('next')}</span><span class="info"><span class="title">Play next</span></span></button>
        <button class="list-row" data-action="queue"><span>${icon('plus')}</span><span class="info"><span class="title">Add to queue</span></span></button>
        <button class="list-row" data-action="playlist"><span>${icon('list')}</span><span class="info"><span class="title">Add to playlist…</span></span></button>
        <button class="list-row" data-action="tabs"><span>${icon('tabs')}</span><span class="info"><span class="title">Bass tabs on Songsterr</span><span class="sub">Search Songsterr for this song</span></span></button>
        <button class="list-row" data-action="artist"><span>${icon('user')}</span><span class="info"><span class="title">Go to artist</span></span></button>
        <button class="list-row" data-action="album"><span>${icon('library')}</span><span class="info"><span class="title">Go to album</span></span></button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  $$('[data-action]', modal).forEach((button) => button.addEventListener('click', async () => {
    const action = button.dataset.action;
    if (action === 'play') { setQueue([song], 0); close(); }
    else if (action === 'play-next') {
      const queue = state.queue.slice();
      if (state.queueIndex < 0) queue.unshift(song);
      else queue.splice(state.queueIndex + 1, 0, song);
      state.queue = queue;
      updateQueueBadge();
      if (state.drawerTab === 'queue') renderQueuePanel();
      toast(`"${song.title}" will play next`); close();
    } else if (action === 'queue') { appendToQueue([song]); close(); }
    else if (action === 'playlist') { close(); addToPlaylistModal(song); }
    else if (action === 'tabs') { close(); openTabsSearch(); }
    else if (action === 'artist') { close(); if (song.artistId) navigate({ name: 'artist', id: song.artistId }); else toast('This song has no artist link'); }
    else if (action === 'album') { close(); if (song.albumId) navigate({ name: 'album', id: song.albumId }); else toast('This song has no album link'); }
  }));
}

// --- Recently added --------------------------------------------------------

async function renderRecent() {
  loadingView('Loading your library…');
  // Recently added albums plus a quick recent-songs list from the album.
  const { albums } = await api('/navi-api/album-list?type=newest&size=28');
  const recent = albums.slice(0, 12);
  let latestSongs = [];
  if (recent[0]) {
    try { const result = await api(albumUrl(recent[0].id)); latestSongs = (result.album.songs || []).slice(0, 10); } catch (error) { /* optional */ }
  }
  if (state.routeSerial === 0) return;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  showView(`
    <div class="hero">
      <div class="hero-art">${recent[0] ? coverMarkup(recent[0].coverArt, 400) : coverMarkup('', 400)}</div>
      <div class="hero-copy">
        <span class="eyebrow">${greeting}</span>
        <h1>Your music, pocket sized.</h1>
        <div class="hero-meta"><span>${esc(state.profile?.name || 'Navidrome')}</span><span>·</span><span>${recent.length ? 'Ready to play' : 'No music yet'}</span></div>
        <div class="hero-actions">
          <button class="button primary" id="playRecent">${icon('shuffle', 16)} Shuffle recent albums</button>
          <button class="button solid" id="refreshRecent">${icon('repeat', 16)} Refresh</button>
        </div>
      </div>
    </div>
    <div class="section-head"><h2>Recently added</h2><button class="button small" id="allRecent">View all ${icon('chevron', 13)}</button></div>
    <div class="album-grid" id="recentGrid">${recent.map(albumCardMarkup).join('') || emptyState('Your library is empty', 'Add some music to Navidrome and it will appear here.')}</div>
    ${latestSongs.length ? `<div class="section" style="margin-top:31px"><div class="section-head"><h2>Fresh from ${esc(recent[0].name)}</h2><button class="button small" id="playLatest">Play album ${icon('play', 12)}</button></div><div class="track-list panel" style="padding:5px 8px" id="latestSongs">${latestSongs.map(TRACK_COLUMNS).join('')}</div></div>` : ''}
  `);
  bindAlbumGrid($('#recentGrid'), recent);
  bindTrackList($('#latestSongs'), latestSongs);
  $('#playRecent').onclick = async () => {
    let songs = [];
    for (const album of recent.slice(0, 4)) {
      try { const result = await api(albumUrl(album.id)); songs.push(...(result.album.songs || [])); } catch (error) { /* skip */ }
    }
    playShuffled(songs);
  };
  $('#refreshRecent').onclick = () => renderRecent();
  $('#allRecent').onclick = () => navigate({ name: 'albums' });
  const latestButton = $('#playLatest');
  if (latestButton) latestButton.onclick = () => setQueue(latestSongs, 0, { shuffle: false });
}

function albumCardMarkup(album) {
  return `<div class="album-card">
    <div class="art">${coverMarkup(album.coverArt, 300)}
      <button class="play-on-art" data-album-play="${esc(album.id)}" title="Play album" aria-label="Play ${esc(album.name)}">${icon('play', 17)}</button>
    </div>
    <div class="name" title="${esc(album.name)}">${esc(album.name)}</div>
    <div class="sub">${esc(album.artist)}${album.year ? ` · ${album.year}` : ''}</div>
  </div>`;
}

function bindAlbumGrid(root, albums) {
  if (!root) return;
  $$('.album-card', root).forEach((card, index) => {
    const album = albums[index];
    if (!album) return;
    $('.art', card).addEventListener('click', () => navigate({ name: 'album', id: album.id }));
    $('.name', card).addEventListener('click', () => navigate({ name: 'album', id: album.id }));
    $('[data-album-play]', card).addEventListener('click', async (event) => {
      event.stopPropagation();
      await playAlbum(album.id);
    });
  });
}

async function playAlbum(albumId, shuffle = false) {
  try {
    const { album } = await api(albumUrl(albumId));
    const songs = album.songs || [];
    if (!songs.length) { toast('This album has no songs'); return; }
    setQueue(songs, 0, { shuffle });
  } catch (error) { toast(error.message, 'error'); }
}

// --- Albums ----------------------------------------------------------------

async function renderAlbums(type = 'alphabeticalByName') {
  loadingView();
  const params = new URLSearchParams({ type, size: '120' });
  const { albums } = await api(`/navi-api/album-list?${params}`);
  showView(`
    ${pageShell('Album library', 'Albums', 'Browse by newest, recently played, most played, or alphabetically.', `<button class="button primary" id="shuffleAlbums">${icon('shuffle', 16)} Shuffle albums</button>`)}
    <div class="chips" id="albumFilters" style="margin-bottom:20px">
      ${[['alphabeticalByName', 'A–Z'], ['newest', 'Recently added'], ['frequent', 'Frequent'], ['recent', 'Recent'], ['starred', 'Favourites'], ['random', 'Random']].map(([value, label]) => `<button data-filter="${value}" class="${type === value ? 'active' : ''}">${label}</button>`).join('')}
    </div>
    <div class="album-grid" id="albumsGrid">${albums.map(albumCardMarkup).join('') || emptyState('No albums found', 'Try another sort, or add music to your server.')}</div>
  `);
  bindAlbumGrid($('#albumsGrid'), albums);
  $$('#albumFilters button').forEach((button) => button.addEventListener('click', () => renderAlbums(button.dataset.filter)));
  $('#shuffleAlbums').onclick = async () => {
    if (!albums.length) return;
    const songs = [];
    // Pull up to 12 albums to avoid hammering the Pi with 120 simultaneous requests.
    for (const album of albums.slice(0, 12)) {
      try { songs.push(...((await api(albumUrl(album.id))).album.songs || [])); } catch (error) { /* skip */ }
    }
    playShuffled(songs);
  };
}

async function renderAlbum(id) {
  loadingView();
  const { album } = await api(albumUrl(id));
  const songs = album.songs || [];
  showView(`
    <div class="hero">
      <div class="hero-art">${coverMarkup(album.coverArt, 500)}</div>
      <div class="hero-copy">
        <span class="eyebrow">Album</span>
        <h1>${esc(album.name)}</h1>
        <div class="hero-meta"><button class="link-button" id="albumArtistLink" style="color:var(--accent-strong);font-weight:600">${esc(album.artist)}</button>${album.year ? `<span>·</span><span>${esc(album.year)}</span>` : ''}<span>·</span><span>${plural(songs.length, 'song')} · ${fmtDuration(album.duration || songs.reduce((sum, song) => sum + (song.duration || 0), 0))}</span>${album.genre ? `<span>·</span><span>${esc(album.genre)}</span>` : ''}</div>
        <div class="hero-actions"><button class="button primary" id="playAlbum">${icon('play', 15)} Play album</button><button class="button solid" id="shuffleAlbum">${icon('shuffle', 15)} Shuffle</button><button class="button" id="queueAlbum">${icon('plus', 15)} Queue</button></div>
      </div>
    </div>
    <div class="track-list panel" id="albumTracks" style="padding:6px 10px">${songs.map(TRACK_COLUMNS).join('')}</div>
  `);
  bindTrackList($('#albumTracks'), songs);
  $('#playAlbum').onclick = () => setQueue(songs, 0, { shuffle: false });
  $('#shuffleAlbum').onclick = () => playShuffled(songs);
  $('#queueAlbum').onclick = () => appendToQueue(songs);
  $('#albumArtistLink').onclick = () => { if (album.artistId) navigate({ name: 'artist', id: album.artistId }); else { $('#searchInput').value = album.artist; performSearch(album.artist, true); } };
}

// --- Album artists ---------------------------------------------------------

async function renderArtists() {
  loadingView('Loading album artists…');
  const { artists } = await api('/navi-api/artists');
  if (!artists.length) { showView(emptyState('No artists found', 'Add music to Navidrome and scan your library.')); return; }
  const groups = new Map();
  artists.forEach((artist) => {
    const letter = initials(artist.name).normalize('NFD').replace(/[^A-Za-z]/g, '') || '#';
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(artist);
  });
  const letters = [...groups.keys()].sort((a, b) => a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b));
  const sorted = letters.flatMap((letter) => groups.get(letter));
  showView(`
    ${pageShell('Album artists', 'Album artists', `${plural(artists.length, 'artist')} in your collection. Tap a name to open their albums.`, `<button class="button primary" id="shuffleArtists">${icon('shuffle', 16)} Shuffle library</button>`)}
    <div class="alpha-bar" id="alphaBar">${letters.map((letter) => `<button data-letter="${letter}">${letter}</button>`).join('')}</div>
    <div id="alphaGroups">
      ${letters.map((letter) => `<div class="alpha-group" id="letter-${letter}"><div class="alpha-letter">${letter}</div><div class="alpha-artists">${groups.get(letter).map((artist) => `<button class="artist-chip" data-artist-id="${esc(artist.id)}">${coverMarkup(artist.coverArt, 80)}<span>${esc(artist.name)}</span></button>`).join('')}</div></div>`).join('')}
    </div>
  `);
  $$('.artist-chip').forEach((button) => button.addEventListener('click', () => navigate({ name: 'artist', id: button.dataset.artistId })));
  $$('#alphaBar button').forEach((button) => {
    button.addEventListener('click', () => {
      $$('#alphaBar button').forEach((item) => item.classList.toggle('active', item === button));
      const group = $(`#letter-${CSS.escape(button.dataset.letter)}`);
      if (group) group.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  });
  $('#shuffleArtists').onclick = async () => {
    try {
      const result = await api('/navi-api/search?q=&songs=250&albums=1&artists=1');
      const songs = (result.songs || []).length ? result.songs : [];
      if (!songs.length) { toast('Could not load your library'); return; }
      playShuffled(songs);
    } catch (error) { toast(error.message, 'error'); }
  };
  // Keep a small state reference for the artist count in the nav.
}

async function renderArtist(id) {
  loadingView();
  const { artist } = await api(`/navi-api/artist?id=${encodeURIComponent(id)}`);
  const albums = artist.albums || [];
  showView(`
    <div class="artist-hero">
      <div class="portrait">${coverMarkup(artist.coverArt, 400)}</div>
      <div>
        <span class="eyebrow">Album artist</span>
        <h1>${esc(artist.name)}</h1>
        <p class="page-sub">${plural(albums.length, 'album')}${albums.length ? ` · ${plural(albums.reduce((sum, album) => sum + (album.songCount || 0), 0), 'track')}` : ''}</p>
        <div class="hero-actions" style="margin-top:16px"><button class="button primary" id="playArtist">${icon('play', 15)} Play artist</button><button class="button solid" id="shuffleArtist">${icon('shuffle', 15)} Shuffle</button></div>
      </div>
    </div>
    <div class="album-grid" id="artistAlbums">${albums.map(albumCardMarkup).join('') || emptyState('No albums for this artist', 'Their music may be filed under a different album artist.')}</div>
  `);
  bindAlbumGrid($('#artistAlbums'), albums);
  const loadArtistSongs = async () => {
    const songs = [];
    for (const album of albums) {
      try { songs.push(...((await api(albumUrl(album.id))).album.songs || [])); } catch (error) { /* skip album */ }
    }
    return songs;
  };
  $('#shuffleArtist').onclick = async () => {
    const songs = await loadArtistSongs();
    if (!songs.length) { toast('No playable songs found'); return; }
    playShuffled(songs);
  };
  $('#playArtist').onclick = async () => {
    const songs = await loadArtistSongs();
    if (!songs.length) { toast('No playable songs found'); return; }
    setQueue(songs, 0, { shuffle: false });
  };
  // Artist-page biography/links (the drawer's Band info tab is for the
  // playing song, so it is not repurposed by browsing an artist card).
  api(`/navi-api/artist-info?artistId=${encodeURIComponent(artist.id)}&name=${encodeURIComponent(artist.name)}`)
    .then((info) => {
      if (state.route.name !== 'artist' || state.route.id !== id) return;
      const container = $('.artist-hero > div:last-child');
      if (!container || container.querySelector('.artist-bio')) return;
      const meta = [info.formed && `Formed ${info.formed}`, info.country, info.genre].filter(Boolean);
      container.insertAdjacentHTML('beforeend', `<p class="artist-bio" style="max-width:720px">${info.bio ? esc(info.bio.slice(0, 620)) + (info.bio.length > 620 ? '…' : '') : ''}</p>${meta.length ? `<p class="source-tags" style="margin:0 0 6px">${esc(meta.join(' · '))}</p>` : ''}${(info.urls || []).length ? `<div class="artist-links">${info.urls.map((link) => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} ↗</a>`).join('')}</div>` : ''}`);
    }).catch(() => {});
}

// --- Folder view -----------------------------------------------------------

async function renderFolderRoots() {
  loadingView();
  let folders = [];
  try { folders = (await api('/navi-api/folders')).folders || []; } catch (error) { folders = []; }
  const { indexes } = await api('/navi-api/indexes');
  // Navidrome exposes a synthetic folder browser through getIndexes/getMusicDirectory.
  // Show each configured music folder as a root and also list their top-level artist folders.
  const roots = folders.length ? folders : [{ id: '__default__', name: 'Music' }];
  let entries = [];
  if (roots.length === 1 && roots[0].id === '__default__') {
    entries = (indexes || []).flatMap((group) => group.artists || []);
  }
  showView(`
    ${pageShell('Music folders', 'Folder view', 'Browse the folders on your server in their original structure.')}
    <div class="chips" id="folderRootChips" style="margin-bottom:18px">${roots.map((folder, index) => `<button data-root="${esc(folder.id)}" class="${index === 0 ? 'active' : ''}">${esc(folder.name)}</button>`).join('')}</div>
    <div id="folderRootView"></div>
  `);
  const draw = (folderId, folderName) => {
    $$('#folderRootChips button').forEach((button) => button.classList.toggle('active', button.dataset.root === folderId));
    if (folderId === '__default__') {
      $('#folderRootView').innerHTML = `<div class="folder-grid">${entries.map((entry) => `<button class="folder-card" data-folder-id="${esc(entry.id)}"><div class="folder-icon">${icon('folder', 21)}</div><div class="info"><div class="name">${esc(entry.name)}</div><div class="sub">Artist folder</div></div>${icon('chevron', 15)}</button>`).join('')}</div>`;
      $$('#folderRootView .folder-card').forEach((button) => button.addEventListener('click', () => navigate({ name: 'folder', id: button.dataset.folderId, root: '1' })));
      return;
    }
    loadingFolder(folderName, folderId);
  };
  const loadingFolder = async (name, id) => {
    $('#folderRootView').innerHTML = `<div class="loading-pane"><span class="spinner"></span> Opening ${esc(name)}…</div>`;
    try {
      const { directory } = await api(`/navi-api/directory?id=${encodeURIComponent(id)}`);
      drawDirectory($('#folderRootView'), directory, id, name);
    } catch (error) { $('#folderRootView').innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
  };
  $$('#folderRootChips button').forEach((button) => {
    button.addEventListener('click', () => {
      const root = roots.find((folder) => folder.id === button.dataset.root);
      if (button.dataset.root === '__default__') draw('__default__', 'Music');
      else loadingFolder(root?.name || 'Music', button.dataset.root);
    });
  });
  // When there are real configured music folders, load the first one straight away.
  if (!(roots.length === 1 && roots[0].id === '__default__')) loadingFolder(roots[0].name, roots[0].id);
  else draw('__default__', 'Music');
}

function drawDirectory(container, directory, rootFolderId, rootName) {
  const entries = directory.entries || [];
  const dirs = entries.filter((entry) => entry.isDir);
  const songs = entries.filter((entry) => !entry.isDir).map((entry) => ({
    id: entry.id, title: entry.title || entry.name, artist: entry.artist || directory.name, album: entry.album || '',
    albumId: entry.albumId || '', artistId: entry.artistId || '', coverArt: entry.coverArt || '', duration: entry.duration || 0,
    track: entry.track || 0, starred: !!entry.starred, year: entry.year || '', path: entry.path || '',
  }));
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:15px;flex-wrap:wrap">
      <div><h2 style="font-size:19px">${esc(directory.name)}</h2><div class="source-tags" style="margin:4px 0 0">${plural(dirs.length, 'folder')} · ${plural(songs.length, 'song')}</div></div>
      <div style="display:flex;gap:7px"><button class="button small" id="folderPlay" ${songs.length ? '' : 'disabled'}>${icon('play', 13)} Play folder</button><button class="button small" id="folderShuffle" ${songs.length ? '' : 'disabled'}>${icon('shuffle', 13)} Shuffle</button></div>
    </div>
    ${dirs.length ? `<div class="folder-grid">${dirs.map((entry) => `<button class="folder-card" data-folder-id="${esc(entry.id)}"><div class="folder-icon">${icon('folder', 21)}</div><div class="info"><div class="name">${esc(entry.name)}</div><div class="sub">Folder</div></div>${icon('chevron', 15)}</button>`).join('')}</div>` : ''}
    ${songs.length ? `<div class="track-list panel" id="folderSongs" style="padding:6px 10px">${songs.map(TRACK_COLUMNS).join('')}</div>` : dirs.length ? '' : `<div class="notice">This folder has no music files.</div>`}
  `;
  $$('.folder-card', container).forEach((button) => button.addEventListener('click', () => navigate({ name: 'folder', id: button.dataset.folderId, root: rootFolderId === directory.id ? '1' : '' })));
  if (songs.length) {
    bindTrackList($('#folderSongs', container), songs);
    $('#folderPlay', container).onclick = () => setQueue(songs, 0, { shuffle: false });
    $('#folderShuffle', container).onclick = () => playShuffled(songs);
  }
}

async function renderFolder(id, rootMarker = '') {
  loadingView();
  const { directory } = await api(`/navi-api/directory?id=${encodeURIComponent(id)}`);
  showView(`
    <div class="breadcrumbs"><button id="crumbRoot">Folder view</button>${directory.parent && directory.parent !== directory.id ? `<span>/</span><button id="crumbParent" data-id="${esc(directory.parent)}">${esc(directory.parent === '0' || directory.parent === '1' ? 'Up' : 'Parent folder')}</button>` : ''}<span>/</span><span>${esc(directory.name)}</span></div>
    <div id="folderContents"></div>
  `);
  drawDirectory($('#folderContents'), directory, rootMarker, directory.name);
  $('#crumbRoot').onclick = () => navigate({ name: 'folderRoots' });
  const parent = $('#crumbParent');
  if (parent) parent.onclick = () => navigate({ name: 'folder', id: parent.dataset.id });
}

// --- Playlists -------------------------------------------------------------

// --- Radio -----------------------------------------------------------------

async function renderRadio() {
  loadingView('Loading radio stations…');
  let response;
  try { response = await api('/navi-api/radios'); } catch (error) { response = { radios: [], error: error.message }; }
  state.radios = response.radios || [];
  const radios = state.radios;
  const currentRadio = state.currentSong?.kind === 'radio' ? state.currentSong.streamUrl : null;
  showView(`
    ${pageShell('Internet radio', 'Radio', `${plural(radios.length, 'station')} from your Navidrome server. Tune in, then open Now playing for live track details, lyrics and controls.`, `<button class="button primary" id="newRadio">${icon('plus', 16)} Add station</button>`)}
    ${response.error ? `<div class="notice" style="margin-bottom:15px">Radio stations are not available on this server: ${esc(response.error)}</div>` : ''}
    ${radios.length ? `<div class="radio-grid" id="radioGrid">${radios.map((radio) => `
      <div class="radio-card ${radio.streamUrl && radio.streamUrl === currentRadio ? 'current' : ''}" data-radio-id="${esc(radio.id)}">
        <div class="art">${coverMarkup(radio.coverArt, 160)}</div>
        <div class="info"><div class="name" title="${esc(radio.name)}">${esc(radio.name)}</div><div class="sub">Live stream${radio.homepageUrl ? ' · has website' : ''}</div></div>
        <button class="radio-play" data-radio-play="${esc(radio.id)}" title="Play ${esc(radio.name)}" aria-label="Play ${esc(radio.name)}">${icon('play', 15)}</button>
        <button class="radio-more" data-radio-menu="${esc(radio.id)}" title="Station actions" aria-label="Actions for ${esc(radio.name)}">⋯</button>
      </div>`).join('')}</div>`
      : emptyState('No radio stations yet', 'Add the stream URL of any online station here; it is stored on your Navidrome server so your other Navidrome clients can use it too.', '<button class="button primary" id="newRadioEmpty">Add your first station</button>')}
    <div class="radio-search">${icon('wifi', 14)} Station names, genres, countries and artwork are looked up online when you play a station. <a href="https://www.radio-browser.info/" target="_blank" rel="noopener noreferrer">Find stations on Radio Browser ↗</a></div>
  `);
  const openAdd = () => radioFormModal();
  $('#newRadio').onclick = openAdd;
  const emptyAdd = $('#newRadioEmpty'); if (emptyAdd) emptyAdd.onclick = openAdd;
  $$('.radio-card').forEach((card, index) => {
    const radio = radios[index];
    card.addEventListener('dblclick', () => playRadio(radio));
  });
  $$('[data-radio-play]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    const radio = radios.find((row) => row.id === button.dataset.radioPlay);
    if (radio) { playRadio(radio); renderRadioCurrentMarker(); }
  }));
  $$('[data-radio-menu]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    const radio = radios.find((row) => row.id === button.dataset.radioMenu);
    if (radio) radioMenu(radio);
  }));
}

function renderRadioCurrentMarker() {
  const current = state.currentSong?.kind === 'radio' ? state.currentSong.streamUrl : null;
  $$('.radio-card').forEach((card) => {
    const radio = state.radios.find((row) => row.id === card.dataset.radioId);
    card.classList.toggle('current', !!radio && !!current && radio.streamUrl === current);
  });
}

function radioFormModal(radio = null) {
  const isEdit = !!radio;
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isEdit ? 'Edit station' : 'Add radio station'}">
      <div class="modal-head"><h2>${isEdit ? 'Edit station' : 'Add radio station'}</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body">
        <label class="field">Station name<input id="radioNameInput" maxlength="160" placeholder="Radio Paradise" value="${esc(radio?.name || '')}" autocomplete="off"></label>
        <label class="field">Stream URL<input id="radioStreamInput" maxlength="1000" placeholder="https://stream.example.com/live" inputmode="url" autocomplete="off" spellcheck="false" value="${esc(radio?.streamUrl || '')}"><span class="help">The live audio URL (MP3, AAC/HE-AAC, Ogg or FLAC are usually supported by Chromium on the Pi).</span></label>
        <label class="field">Homepage URL <span style="font-weight:400;color:var(--faint)">(optional)</span><input id="radioHomeInput" maxlength="1000" placeholder="https://station.example.com" inputmode="url" autocomplete="off" spellcheck="false" value="${esc(radio?.homepageUrl || '')}"><span class="help">Used to fetch artwork, a description and the station's own links.</span></label>
        <div id="radioFormError" class="notice error hidden"></div>
      </div>
      <div class="modal-foot"><button class="button" data-close>Cancel</button><button class="button primary" id="radioSave">${isEdit ? 'Save changes' : 'Add station'}</button></div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });
  const nameInput = $('#radioNameInput', modal); nameInput.focus();
  const submit = async () => {
    const errorBox = $('#radioFormError', modal); errorBox.classList.add('hidden');
    const body = { name: nameInput.value.trim(), streamUrl: $('#radioStreamInput', modal).value.trim(), homepageUrl: $('#radioHomeInput', modal).value.trim() };
    if (!body.name || !body.streamUrl) { errorBox.textContent = 'Station name and stream URL are required.'; errorBox.classList.remove('hidden'); return; }
    if (isEdit) body.id = radio.id;
    const button = $('#radioSave', modal); button.disabled = true;
    try {
      await api(`/navi-api/radios/${isEdit ? 'update' : 'create'}`, { method: 'POST', body });
      close(); toast(isEdit ? 'Station updated' : 'Station added');
      if (state.route.name === 'radio') renderRadio();
    } catch (error) {
      errorBox.textContent = error.message; errorBox.classList.remove('hidden'); button.disabled = false;
    }
  };
  $('#radioSave', modal).onclick = submit;
  $('#radioStreamInput', modal).addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); });
}

function radioMenu(radio) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Station actions" style="width:min(420px,100%)">
      <div class="modal-head"><h2 style="font-size:15px;overflow-wrap:anywhere">${esc(radio.name)}</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body" style="padding:9px 10px;display:flex;flex-direction:column;gap:2px">
        <button class="list-row" data-action="play"><span style="color:var(--accent)">${icon('play')}</span><span class="info"><span class="title">Play station</span></span></button>
        <button class="list-row" data-action="info"><span>${icon('info')}</span><span class="info"><span class="title">Show Now playing &amp; station info</span></span></button>
        <button class="list-row" data-action="tabs"><span>${icon('tabs')}</span><span class="info"><span class="title">Bass tabs on Songsterr</span><span class="sub">Search current/live track</span></span></button>
        <button class="list-row" data-action="edit"><span>${icon('edit')}</span><span class="info"><span class="title">Edit station</span></span></button>
        <button class="list-row" data-action="delete" style="color:var(--red)"><span>${icon('trash')}</span><span class="info"><span class="title">Delete station</span></span></button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });
  $$('[data-action]', modal).forEach((button) => button.addEventListener('click', async () => {
    const action = button.dataset.action;
    if (action === 'play') { close(); playRadio(radio); renderRadioCurrentMarker(); }
    else if (action === 'info') {
      close();
      if (!(state.currentSong?.kind === 'radio' && state.currentSong.streamUrl === radio.streamUrl)) playRadio(radio);
      openDrawer('now');
    } else if (action === 'tabs') {
      close();
      if (state.currentSong?.kind === 'radio' && state.currentSong.streamUrl === radio.streamUrl) openTabsSearch();
      else toast('Play the station and wait for a track to be reported, then tap Bass tabs');
    } else if (action === 'edit') { close(); radioFormModal(radio); }
    else if (action === 'delete') {
      if (!confirm(`Delete station “${radio.name}” from Navidrome?`)) return;
      try {
        await api('/navi-api/radios/delete', { method: 'POST', body: { id: radio.id } });
        close(); toast('Station deleted');
        if (state.route.name === 'radio') renderRadio();
      } catch (error) { toast(error.message, 'error'); }
    }
  }));
}

async function renderPlaylists() {
  loadingView();
  const { playlists } = await api('/navi-api/playlists');
  showView(`
    ${pageShell('Playlists', 'Playlists', `${plural(playlists.length, 'playlist')} on ${state.profile?.name || 'this server'}.`, `<button class="button primary" id="newPlaylist">${icon('plus', 16)} New playlist</button>`)}
    ${playlists.length ? `<div class="list-rows" id="playlistRows">${playlists.map((playlist) => `
      <button class="list-row" data-playlist-id="${esc(playlist.id)}">
        ${coverMarkup(playlist.coverArt, 150, 'small')}
        <div class="info"><div class="title">${esc(playlist.name)}</div><div class="sub">${plural(playlist.songCount, 'song')}${playlist.duration ? ` · ${fmtDuration(playlist.duration)}` : ''}${playlist.comment ? ` · ${esc(playlist.comment)}` : ''}</div></div>
        ${icon('chevron', 17)}
      </button>`).join('')}</div>` : emptyState('No playlists yet', 'Create one here, or from any song’s ⋯ menu.', `<button class="button primary" id="newPlaylistEmpty">Create a playlist</button>`)}
  `);
  const create = () => newPlaylistModal();
  $('#newPlaylist').onclick = create;
  const emptyButton = $('#newPlaylistEmpty'); if (emptyButton) emptyButton.onclick = create;
  $$('[data-playlist-id]').forEach((button) => button.addEventListener('click', () => navigate({ name: 'playlist', id: button.dataset.playlistId })));
}

function newPlaylistModal(songToAdd = null) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="New playlist">
      <div class="modal-head"><h2>New playlist</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body"><label class="field">Playlist name<input id="playlistName" maxlength="120" placeholder="Late night drive" autocomplete="off"></label>${songToAdd ? `<div class="notice" style="font-size:12px">“${esc(songToAdd.title)}” will be added to the new playlist.</div>` : ''}</div>
      <div class="modal-foot"><button class="button" data-close>Cancel</button><button class="button primary" id="createPlaylistSubmit">Create playlist</button></div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  const input = $('#playlistName', modal); input.focus();
  const submit = async () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    $('#createPlaylistSubmit', modal).disabled = true;
    try {
      await api('/navi-api/playlists/create', { method: 'POST', body: { name, songIds: songToAdd ? [songToAdd.id] : [] } });
      close(); toast(`Created “${name}”`);
      if (state.route.name === 'playlists') renderPlaylists();
    } catch (error) { toast(error.message, 'error'); $('#createPlaylistSubmit', modal).disabled = false; }
  };
  $('#createPlaylistSubmit', modal).onclick = submit;
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); });
}

async function addToPlaylistModal(song) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Add to playlist"><div class="modal-head"><h2>Add to playlist</h2><button class="icon" data-close aria-label="Close">×</button></div><div class="modal-body"><div class="loading-pane"><span class="spinner"></span> Loading playlists…</div></div><div class="modal-foot"><button class="button" id="playlistNewInline">${icon('plus', 15)} New playlist</button></div></div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  $('#playlistNewInline', modal).onclick = () => { close(); newPlaylistModal(song); };
  try {
    const { playlists } = await api('/navi-api/playlists');
    const body = $('.modal-body', modal);
    body.innerHTML = playlists.length
      ? `<p class="page-sub" style="font-size:12px;margin:0 0 9px">Add “${esc(song.title)}” to:</p>${playlists.map((playlist) => `<button class="list-row" data-add-to="${esc(playlist.id)}">${icon('list', 17)}<span class="info"><span class="title">${esc(playlist.name)}</span><span class="sub">${plural(playlist.songCount, 'song')}</span></span></button>`).join('')}`
      : emptyState('No playlists yet', 'Create your first playlist for this song.');
    $$('[data-add-to]', body).forEach((button) => button.addEventListener('click', async () => {
      try { await api('/navi-api/playlists/update', { method: 'POST', body: { playlistId: button.dataset.addTo, addSongIds: [song.id] } }); close(); toast('Added to playlist'); }
      catch (error) { toast(error.message, 'error'); }
    }));
  } catch (error) { $('.modal-body', modal).innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
}

async function renderPlaylist(id) {
  loadingView();
  const { playlist } = await api(`/navi-api/playlist?id=${encodeURIComponent(id)}`);
  const songs = playlist.songs || [];
  showView(`
    <div class="hero">
      <div class="hero-art">${coverMarkup(songs[0]?.coverArt || playlist.coverArt || '', 450)}</div>
      <div class="hero-copy">
        <span class="eyebrow">Playlist</span>
        <h1>${esc(playlist.name)}</h1>
        <div class="hero-meta"><span>${plural(songs.length, 'song')}</span><span>·</span><span>${fmtDuration(playlist.duration || songs.reduce((sum, song) => sum + (song.duration || 0), 0))}</span>${playlist.owner ? `<span>·</span><span>by ${esc(playlist.owner)}</span>` : ''}</div>
        ${playlist.comment ? `<p class="page-sub" style="margin-bottom:13px">${esc(playlist.comment)}</p>` : ''}
        <div class="hero-actions"><button class="button primary" id="playPlaylist" ${songs.length ? '' : 'disabled'}>${icon('play', 15)} Play</button><button class="button solid" id="shufflePlaylist" ${songs.length ? '' : 'disabled'}>${icon('shuffle', 15)} Shuffle</button><button class="button" id="addQueuePlaylist" ${songs.length ? '' : 'disabled'}>${icon('plus', 15)} Queue</button><button class="button danger" id="deletePlaylist">Delete</button></div>
      </div>
    </div>
    ${songs.length ? `<div class="track-list panel" id="playlistTracks" style="padding:6px 10px">${songs.map(TRACK_COLUMNS).join('')}</div>` : emptyState('This playlist is empty', 'Use the ⋯ menu on any song to add it here.')}
  `);
  if (songs.length) {
    bindTrackList($('#playlistTracks'), songs);
    $('#playPlaylist').onclick = () => setQueue(songs, 0, { shuffle: false });
    $('#shufflePlaylist').onclick = () => playShuffled(songs);
    $('#addQueuePlaylist').onclick = () => appendToQueue(songs);
    // Allow removing songs from the playlist through the track menu.
    $$('.track', $('#playlistTracks')).forEach((row) => {
      const index = Number(row.dataset.index);
      const more = $('.track-more', row);
      if (!more) return;
      more.title = 'Remove from playlist / actions';
      more.addEventListener('click', (event) => {
        event.stopPropagation();
        const modal = document.createElement('div');
        modal.className = 'modal-backdrop';
        modal.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Playlist track actions" style="width:min(410px,100%)"><div class="modal-head"><h2 style="font-size:15px">${esc(songs[index].title)}</h2><button class="icon" data-close aria-label="Close">×</button></div><div class="modal-body" style="padding:9px 10px;display:flex;flex-direction:column;gap:2px"><button class="list-row" data-remove-track style="color:var(--red)"><span>${icon('close')}</span><span class="info"><span class="title">Remove from playlist</span></span></button></div></div>`;
        document.body.appendChild(modal);
        modal.addEventListener('mousedown', (e) => { if (e.target === modal) modal.remove(); });
        $$('[data-close]', modal).forEach((button) => button.addEventListener('click', () => modal.remove()));
        $('[data-remove-track]', modal).addEventListener('click', async () => {
          modal.remove();
          try { await api('/navi-api/playlists/update', { method: 'POST', body: { playlistId: id, removeSongIndexes: [index] } }); toast('Removed from playlist'); renderPlaylist(id); }
          catch (error) { toast(error.message, 'error'); }
        });
      });
    });
  }
  $('#deletePlaylist').onclick = async () => {
    if (!confirm(`Delete playlist “${playlist.name}”?`)) return;
    try { await api('/navi-api/playlists/delete', { method: 'POST', body: { id } }); toast('Playlist deleted'); navigate({ name: 'playlists' }); }
    catch (error) { toast(error.message, 'error'); }
  };
}

// --- Search ----------------------------------------------------------------

async function performSearch(query, immediate = false) {
  query = (query || '').trim();
  $('#searchClear').classList.toggle('hidden', !query);
  if (!query) {
    clearTimeout(state.searchTimer);
    if (state.route.name === 'search') navigate({ name: 'recent' });
    return;
  }
  history.replaceState(null, '', `#query=${encodeURIComponent(query)}`);
  const run = async () => {
    loadingView(`Searching for “${query}”…`);
    const result = await api(`/navi-api/search?q=${encodeURIComponent(query)}&songs=120&albums=24&artists=12`);
    const radios = result.radios || [];
    const hasResults = result.songs.length || result.albums.length || result.artists.length || radios.length;
    showView(`
      ${pageShell('Search', `“${query}”`, hasResults ? `${plural(result.songs.length, 'song')} · ${plural(result.albums.length, 'album')} · ${plural(result.artists.length, 'artist')}${radios.length ? ` · ${plural(radios.length, 'radio station')}` : ''}` : '', result.songs.length ? `<button class="button primary" id="playSearchSongs">${icon('play', 15)} Play songs</button><button class="button solid" id="shuffleSearchSongs">${icon('shuffle', 15)} Shuffle</button>` : '')}
      ${!hasResults ? emptyState('No matches', 'Try a song title, album, artist or radio station name. Search checks your whole Navidrome library.') : ''}
      ${radios.length ? `<div class="section"><div class="section-head"><h2>Radio stations</h2></div><div class="radio-grid" id="searchRadios">${radios.map((radio) => `<div class="radio-card"><div class="art">${coverMarkup(radio.coverArt, 160)}</div><div class="info"><div class="name">${esc(radio.name)}</div><div class="sub">Live stream</div></div><button class="radio-play" data-radio-play="${esc(radio.id)}" title="Play ${esc(radio.name)}" aria-label="Play ${esc(radio.name)}">${icon('play', 15)}</button></div>`).join('')}</div></div>` : ''}
      ${result.artists.length ? `<div class="section"><div class="section-head"><h2>Artists</h2></div><div class="artist-grid">${result.artists.map((artist) => `<button class="artist-card" data-artist-id="${esc(artist.id)}"><div class="art">${coverMarkup(artist.coverArt, 180)}</div><div class="name">${esc(artist.name)}</div><div class="sub">${plural(artist.albumCount, 'album')}</div></button>`).join('')}</div></div>` : ''}
      ${result.albums.length ? `<div class="section"><div class="section-head"><h2>Albums</h2></div><div class="album-grid" id="searchAlbums">${result.albums.map(albumCardMarkup).join('')}</div></div>` : ''}
      ${result.songs.length ? `<div class="section"><div class="section-head"><h2>Songs</h2></div><div class="track-list panel" id="searchSongs">${result.songs.map(TRACK_COLUMNS).join('')}</div></div>` : ''}
    `);
    $$('#searchRadios [data-radio-play]').forEach((button) => button.addEventListener('click', () => {
      const radio = radios.find((row) => row.id === button.dataset.radioPlay);
      if (radio) playRadio(radio);
    }));
    $$('.artist-card').forEach((button) => button.addEventListener('click', () => navigate({ name: 'artist', id: button.dataset.artistId })));
    bindAlbumGrid($('#searchAlbums'), result.albums);
    if (result.songs.length) {
      bindTrackList($('#searchSongs'), result.songs);
      $('#playSearchSongs').onclick = () => setQueue(result.songs, 0, { shuffle: false });
      $('#shuffleSearchSongs').onclick = () => playShuffled(result.songs);
    }
  };
  clearTimeout(state.searchTimer);
  if (immediate) run();
  else state.searchTimer = setTimeout(run, 300);
}

// ---------------------------------------------------------------------------
// Server connections / onboarding / about
// ---------------------------------------------------------------------------

function showServersModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Server connections">
      <div class="modal-head"><h2>Servers</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body">
        ${state.profiles.length ? `<div class="source-tags" style="margin:0 0 8px">Saved connections</div><div id="profileRows">${state.profiles.map((profile) => `
          <div class="profile-row ${profile.id === state.profile?.id ? 'active' : ''}" data-profile-id="${esc(profile.id)}">
            <button class="info" data-activate="${esc(profile.id)}"><div class="name">${esc(profile.name)}${profile.id === state.profile?.id ? ' · connected' : ''}</div><div class="url">${esc(profile.url)} · ${esc(profile.username)}</div></button>
            <button class="icon small" data-delete-profile="${esc(profile.id)}" title="Remove server" aria-label="Remove ${esc(profile.name)}">×</button>
          </div>`).join('')}</div>` : `<div class="notice" style="margin-bottom:14px">Add your Navidrome (or any Subsonic-compatible) server below. A server on this Pi or on your LAN works just as well as an HTTPS server in the cloud.</div>`}
        <div class="server-form" style="border-top:${state.profiles.length ? '' : '0'};margin-top:${state.profiles.length ? '' : '0'};padding-top:${state.profiles.length ? '' : '0'}">
          <h3>Add or update a server</h3>
          <label class="field">Name <span style="font-weight:400;color:var(--faint)">(optional)</span><input id="serverNameInput" placeholder="Home Navidrome" autocomplete="off"></label>
          <label class="field">Server URL<input id="serverUrlInput" placeholder="http://navidrome.local:4533" inputmode="url" autocomplete="off" spellcheck="false"><span class="help">Works with local addresses like http://192.168.1.20:4533 or web servers like https://music.example.com.</span></label>
          <div class="row"><label class="field">Username<input id="serverUserInput" placeholder="you" autocomplete="username" autocapitalize="off" spellcheck="false"></label><label class="field">Password<input id="serverPasswordInput" type="password" placeholder="••••••••" autocomplete="current-password"></label></div>
          <div id="serverFormError" class="notice error hidden" style="margin-bottom:11px"></div>
          <button class="button primary" id="serverConnectButton" style="width:100%">${icon('user', 16)} Connect</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });

  $$('[data-activate]', modal).forEach((button) => button.addEventListener('click', async () => {
    if (button.dataset.activate === state.profile?.id) { close(); return; }
    try {
      await api('/navi-api/profiles/activate', { method: 'POST', body: { id: button.dataset.activate } });
      close(); toast('Switched server'); await refreshBootstrap(); navigate({ name: 'recent' });
    } catch (error) { toast(error.message, 'error'); }
  }));
  $$('[data-delete-profile]', modal).forEach((button) => button.addEventListener('click', async () => {
    const row = button.closest('.profile-row'); const name = $('.name', row)?.textContent || 'this server';
    if (!confirm(`Remove ${name} from Navi Pocket?`)) return;
    try {
      const result = await api('/navi-api/profiles', { method: 'DELETE', body: { id: button.dataset.deleteProfile } });
      modal.remove(); showServersModal(); if (button.dataset.deleteProfile === state.profile?.id) { await refreshBootstrap(); renderConnectionState(); }
      void result;
    } catch (error) { toast(error.message, 'error'); }
  }));
  const connect = async () => {
    const errorBox = $('#serverFormError', modal); errorBox.classList.add('hidden');
    const body = { name: $('#serverNameInput', modal).value.trim(), url: $('#serverUrlInput', modal).value.trim(), username: $('#serverUserInput', modal).value.trim(), password: $('#serverPasswordInput', modal).value };
    if (!body.url || !body.username) { errorBox.textContent = 'Enter the server URL and username.'; errorBox.classList.remove('hidden'); return; }
    const button = $('#serverConnectButton', modal); button.disabled = true; button.textContent = 'Connecting…';
    try {
      await api('/navi-api/profiles', { method: 'POST', body });
      modal.remove(); await refreshBootstrap(); toast('Connected to your music server');
      navigate({ name: 'recent' });
    } catch (error) {
      errorBox.textContent = error.message; errorBox.classList.remove('hidden');
      button.disabled = false; button.innerHTML = `${icon('user', 16)} Connect`;
    }
  };
  $('#serverConnectButton', modal).onclick = connect;
  $('#serverPasswordInput', modal).addEventListener('keydown', (event) => { if (event.key === 'Enter') connect(); });
  ($('#serverUrlInput', modal)).focus();
}

function themeModal() {
  const themes = [
    { id: 'dark', label: 'Dark', description: 'The original Navi Pocket palette.' },
    { id: 'light', label: 'Light', description: 'Bright surfaces and warm amber accents.' },
    { id: 'raspberry-pi', label: 'Raspberry Pi', description: 'Raspberry pink, berry-dark surfaces.' },
  ];
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Choose a theme">
      <div class="modal-head"><h2>Choose a theme</h2><button class="icon" data-close aria-label="Close">×</button></div>
      <div class="modal-body">
        <p class="page-sub" style="font-size:12.5px;margin:0 0 15px">Pick the look that suits your setup. Your choice is saved on this device.</p>
        <div class="theme-choices" role="radiogroup" aria-label="Color theme">
          ${themes.map((theme) => `<button class="theme-choice ${state.theme === theme.id ? 'selected' : ''}" data-theme-choice="${theme.id}" role="radio" aria-checked="${state.theme === theme.id}">
            <span class="theme-check" aria-hidden="true">✓</span>
            <span class="theme-swatch" aria-hidden="true"><span class="swatch-side"></span><span class="swatch-main"><span class="swatch-bar short"></span><span class="swatch-card"></span><span class="swatch-bar"></span></span></span>
            <span class="theme-name">${theme.label}</span><span class="theme-description">${theme.description}</span>
          </button>`).join('')}
        </div>
      </div>
      <div class="modal-foot"><button class="button primary" data-close>Done</button></div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) close(); });
  $$('[data-theme-choice]', modal).forEach((button) => button.addEventListener('click', () => {
    applyTheme(button.dataset.themeChoice);
    state.settings.theme = state.theme;
    saveSettingsSoon();
    $$('[data-theme-choice]', modal).forEach((choice) => {
      const selected = choice === button;
      choice.classList.toggle('selected', selected);
      choice.setAttribute('aria-checked', String(selected));
    });
  }));
  modal.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const choices = $$('[data-theme-choice]', modal);
    const current = Math.max(0, choices.findIndex((choice) => choice.dataset.themeChoice === state.theme));
    const next = (current + (event.key === 'ArrowRight' ? 1 : choices.length - 1)) % choices.length;
    choices[next].click();
    choices[next].focus();
  });
  $('[data-theme-choice].selected', modal)?.focus();
}

function aboutModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="About Navi Pocket"><div class="modal-head"><h2>About Navi Pocket</h2><button class="icon" data-close aria-label="Close">×</button></div><div class="modal-body" style="color:var(--muted);font-size:13px;line-height:1.65"><div style="display:flex;align-items:center;gap:12px;margin-bottom:13px"><span class="brand-mark" style="width:42px;height:42px">${icon('library', 23)}</span><div><strong style="color:var(--text);font-size:17px">Navi Pocket</strong><div style="font-size:12px">v${esc(state.version)} · arm64 AppImage for Raspberry Pi Trixie</div></div></div><p>A lightweight Navidrome and Subsonic client built for a Raspberry Pi. It includes playlists, album artists, folder browsing, recently added albums, lyrics, band information, shuffle and repeat, a 10-band equalizer, and a one-tap Songsterr bass-tab search for the playing song.</p><p>Your server profile and settings are stored only on this computer, in <span class="mono">~/.config/navi-pocket</span>.</p><p style="margin-bottom:0">Keyboard shortcuts: <span class="mono">/</span> search · <span class="mono">Space</span> play/pause · <span class="mono">Shift+←/→</span> previous/next · <span class="mono">S</span> shuffle · <span class="mono">E</span> equalizer · <span class="mono">L</span> lyrics · <span class="mono">N</span> now playing.</p></div><div class="modal-foot"><button class="button primary" data-close>Close</button></div></div>`;
  document.body.appendChild(modal);
  $$('[data-close]', modal).forEach((button) => button.addEventListener('click', () => modal.remove()));
  modal.addEventListener('mousedown', (event) => { if (event.target === modal) modal.remove(); });
}

function isConnected() { return !!state.profile && !state.serverError; }

function renderConnectionState() {
  const dot = $('.status-dot');
  dot.classList.toggle('online', !!state.profile && !state.serverError);
  dot.classList.toggle('offline', !!state.serverError || (!state.profile && !!state.serverError));
  $('#serverName').textContent = state.profile ? (state.serverError ? `${state.profile.name} · offline` : state.profile.name) : 'Not connected';
  $('#serverPill').title = state.profile ? `${state.profile.url}${state.serverError ? ` — ${state.serverError}` : ''}` : 'Connect a server';
}

function renderWelcome() {
  showView(`
    <div class="hero" style="display:block;padding:35px;min-height:250px">
      <div style="position:relative;z-index:1;max-width:560px">
        <span class="eyebrow">Your music, on your terms</span>
        <h1 style="margin-bottom:11px">Welcome to Navi Pocket.</h1>
        <p class="page-sub" style="font-size:14.5px;margin-bottom:20px">Connect Navidrome (or any Subsonic-compatible server) to browse, stream, and shape your collection. Local server and web server addresses are both supported.</p>
        <button class="button primary" id="welcomeConnect">${icon('user', 16)} Connect a server</button>
      </div>
    </div>
    <div class="section"><div class="section-head"><h2>Pocket-sized, not stripped down</h2></div><div class="artist-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
      ${[['Playlists', 'Create playlists, add tracks, reorder by removing, and shuffle.'], ['Album artists', 'A fast artist index jumping straight to their albums.'], ['Folder view', 'Browse your collection the way it sits on disk.'], ['Recently added', 'See what just landed in your library.'], ['Lyrics & band info', 'Synced LRCLIB lyrics and artist bios from Deezer and TheAudioDB.'], ['Bass tabs', 'One button searches Songsterr for the playing song’s bass tab.']].map(([title, text]) => `<div class="panel" style="padding:17px"><h3>${title}</h3><p class="page-sub" style="font-size:12px;margin-top:6px">${text}</p></div>`).join('')}
    </div></div>
  `);
  $('#welcomeConnect').onclick = () => showServersModal();
}

async function refreshBootstrap() {
  try {
    const data = await api('/navi-api/bootstrap');
    state.name = data.name || state.name; state.version = data.version || state.version;
    state.profiles = data.profiles || []; state.profile = data.profile || null; state.serverInfo = data.serverInfo || null;
    state.serverError = data.serverError || '';
    state.settings = { ...state.settings, ...(data.settings || {}) };
    state.theme = ['dark', 'light', 'raspberry-pi'].includes(state.settings.theme) ? state.settings.theme : 'dark';
    applyTheme(state.theme);
    state.shuffle = !!state.settings.shuffle;
    state.repeat = state.settings.repeat || 'off';
    state.eqEnabled = !!state.settings.eqEnabled;
    state.eqBands = Array.isArray(state.settings.eqBands) && state.settings.eqBands.length === 10 ? state.settings.eqBands.map(Number) : EQ_FREQUENCIES.map(() => 0);
    state.volume = Number.isFinite(Number(state.settings.volume)) ? Number(state.settings.volume) : 0.8;
    state.muted = !!state.settings.muted;
    $('#shuffleButton').classList.toggle('active', state.shuffle);
    $('#repeatButton').classList.toggle('active', state.repeat !== 'off');
    $('#repeatOne').classList.toggle('hidden', state.repeat !== 'one');
    $('#versionLabel').textContent = state.version;
    applyVolume();
  } catch (error) {
    state.serverError = error.message;
  }
  renderConnectionState();
}

async function renderRoute() {
  const serial = ++state.routeSerial;
  if (!isConnected()) {
    if (state.profile && state.serverError) {
      showView(`<div class="notice error" style="margin-top:18px"><div><strong>Could not reach ${esc(state.profile.name)}</strong><br>${esc(state.serverError)}</div></div><div style="margin-top:14px;display:flex;gap:8px"><button class="button primary" id="offlineRetry">Retry</button><button class="button" id="offlineServers">Choose server</button></div>`);
      $('#offlineRetry').onclick = async () => { await refreshBootstrap(); renderRoute(); };
      $('#offlineServers').onclick = () => showServersModal();
    } else renderWelcome();
    return;
  }
  const route = state.route;
  try {
    if (route.name === 'recent') await renderRecent();
    else if (route.name === 'now') { openDrawer('now'); await renderRecent(); }
    else if (route.name === 'albums') await renderAlbums();
    else if (route.name === 'album') await renderAlbum(route.id);
    else if (route.name === 'artists') await renderArtists();
    else if (route.name === 'artist') await renderArtist(route.id);
    else if (route.name === 'folders') await renderFolderRoots();
    else if (route.name === 'folderRoots') await renderFolderRoots();
    else if (route.name === 'folder') await renderFolder(route.id, route.root);
    else if (route.name === 'playlists') await renderPlaylists();
    else if (route.name === 'playlist') await renderPlaylist(route.id);
    else if (route.name === 'radio') await renderRadio();
    else if (route.name === 'search') { $('#searchInput').value = route.q || ''; await performSearch(route.q || '', true); }
    else await renderRecent();
    if (serial !== state.routeSerial) return;
  } catch (error) {
    if (serial !== state.routeSerial) return;
    errorView(error.message || 'Something went wrong');
  }
}

// ---------------------------------------------------------------------------
// Global UI wiring and boot
// ---------------------------------------------------------------------------

$('#brandButton').addEventListener('click', () => { $('#searchInput').value = ''; $('#searchClear').classList.add('hidden'); navigate({ name: 'recent' }); });
$('#searchInput').addEventListener('input', (event) => performSearch(event.target.value));
$('#searchInput').addEventListener('keydown', (event) => { if (event.key === 'Enter') performSearch(event.target.value, true); });
$('#searchClear').addEventListener('click', () => { $('#searchInput').value = ''; $('#searchInput').focus(); performSearch(''); });
$('#serversButton').addEventListener('click', () => showServersModal());
$('#serverPill').addEventListener('click', () => showServersModal());
$('#aboutButton').addEventListener('click', () => aboutModal());
$('#themeTopButton').addEventListener('click', () => themeModal());
$('#queueButton').addEventListener('click', () => { if (state.drawerOpen && state.drawerTab === 'queue') closeDrawer(); else openDrawer('queue'); updateQueueBadge(); });
$('#drawerClose').addEventListener('click', closeDrawer);
$('#scrim').addEventListener('click', closeDrawer);
$$('#drawerTabs button').forEach((button) => button.addEventListener('click', () => {
  state.drawerTab = button.dataset.tab;
  updateDrawerTabs(); updateQueueBadge();
  renderDrawer();
  ensureActiveTabData();
}));
$('#nowPanel').addEventListener('click', (event) => {
  const line = event.target.closest('.lyric-line[data-time]');
  if (line && state.currentSong && state.playbackKind !== 'radio') { audio.currentTime = Number(line.dataset.time); if (audio.paused) audio.play().catch(() => {}); }
});
$('#lyricsPanel').addEventListener('click', (event) => {
  const line = event.target.closest('.lyric-line[data-time]');
  if (line && state.currentSong) { audio.currentTime = Number(line.dataset.time); if (audio.paused) audio.play().catch(() => {}); }
});

window.addEventListener('hashchange', () => {
  const route = decodeRoute(location.hash);
  state.route = route;
  renderNav();
  if (route.name === 'search') $('#searchInput').value = route.q || '';
  renderRoute();
});

document.addEventListener('error', (event) => {
  const img = event.target;
  if (img instanceof HTMLImageElement && img.dataset.coverImg !== undefined) {
    const cover = img.closest('.cover');
    if (cover) {
      cover.querySelectorAll('img').forEach((node) => node.remove());
      cover.insertAdjacentHTML('afterbegin', '<span aria-hidden="true">♪</span>');
    } else img.remove();
  }
}, true);

async function boot() {
  await refreshBootstrap();
  state.route = decodeRoute(location.hash);
  renderNav();
  updateQueueBadge();
  setPlayIcon();
  applyEqGraph();
  renderRoute();
}

boot();
