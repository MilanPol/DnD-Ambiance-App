/**
 * session-player.js — Manages D&D sessions, scenarios, and background music playback.
 */

import { getAllSessions, saveSession, deleteSession } from './db.js';

let sessions = [];
let currentSessionId = null;
let currentScenarioId = null;
let musicAudio = null;
let isLooping = true;

// DOM refs
const sessionSelect = document.getElementById('session-select');
const addSessionBtn = document.getElementById('add-session-btn');
const scenariosList = document.getElementById('scenarios-list');
const addScenarioBtn = document.getElementById('add-scenario-btn');

// Now playing
const nowPlaying = document.getElementById('now-playing');
const nowPlayingLabel = document.getElementById('now-playing-label');
const nowPlayingTime = document.getElementById('now-playing-time');
const musicProgress = document.getElementById('music-progress');
const musicPlayBtn = document.getElementById('music-play-btn');
const musicPrevBtn = document.getElementById('music-prev-btn');
const musicNextBtn = document.getElementById('music-next-btn');
const musicLoopBtn = document.getElementById('music-loop-btn');
const musicVolume = document.getElementById('music-volume');

// Session modal
const sessionModal = document.getElementById('session-modal');
const sessionModalTitle = document.getElementById('session-modal-title');
const sessionNameInput = document.getElementById('session-name-input');
const sessionSaveBtn = document.getElementById('session-save-btn');
const sessionCancelBtn = document.getElementById('session-cancel-btn');
const sessionDeleteBtn = document.getElementById('session-delete-btn');
const sessionBackdrop = sessionModal.querySelector('.modal-backdrop');

// Scenario modal
const scenarioModal = document.getElementById('scenario-modal');
const scenarioModalTitle = document.getElementById('scenario-modal-title');
const scenarioNameInput = document.getElementById('scenario-name-input');
const scenarioFileInput = document.getElementById('scenario-file-input');
const scenarioFileZone = document.getElementById('scenario-file-zone');
const scenarioFileName = document.getElementById('scenario-file-name');
const scenarioSaveBtn = document.getElementById('scenario-save-btn');
const scenarioCancelBtn = document.getElementById('scenario-cancel-btn');
const scenarioDeleteBtn = document.getElementById('scenario-delete-btn');
const scenarioBackdrop = scenarioModal.querySelector('.modal-backdrop');

let editingSessionId = null;
let editingScenarioId = null;
let pendingScenarioAudioBlob = null;
let pendingScenarioAudioName = null;

// ---- Helpers ----

function getCurrentSession() {
  return sessions.find((s) => s.id === currentSessionId) || null;
}

function getScenarioById(scenarioId) {
  const session = getCurrentSession();
  if (!session) return null;
  return session.scenarios.find((sc) => sc.id === scenarioId) || null;
}

function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ---- Rendering ----

function renderSessionSelect() {
  // Keep first option
  sessionSelect.innerHTML = '<option value="">— Select Session —</option>';
  sessions.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    if (s.id === currentSessionId) opt.selected = true;
    sessionSelect.appendChild(opt);
  });
}

function renderScenarios() {
  const session = getCurrentSession();
  scenariosList.innerHTML = '';

  if (!session) {
    addScenarioBtn.style.display = 'none';
    scenariosList.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🎲</span>
        Select or create a session
      </div>
    `;
    return;
  }

  addScenarioBtn.style.display = '';

  if (session.scenarios.length === 0) {
    scenariosList.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🎶</span>
        Add scenarios with music
      </div>
    `;
    return;
  }

  session.scenarios.forEach((sc) => {
    const item = document.createElement('div');
    item.className = 'scenario-item' + (sc.id === currentScenarioId ? ' active' : '');
    item.innerHTML = `
      <span class="scenario-name">${escapeHtml(sc.name)}</span>
      <button class="scenario-play-btn" title="Play">${sc.id === currentScenarioId && musicAudio && !musicAudio.paused ? '⏸' : '▶'}</button>
      <button class="scenario-edit-btn" title="Edit">✏️</button>
    `;

    const playBtn = item.querySelector('.scenario-play-btn');
    const editBtn = item.querySelector('.scenario-edit-btn');

    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleScenarioPlayback(sc);
    });

    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openScenarioEditModal(sc);
    });

    item.addEventListener('click', () => {
      toggleScenarioPlayback(sc);
    });

    scenariosList.appendChild(item);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---- Music Playback ----

function toggleScenarioPlayback(scenario) {
  if (currentScenarioId === scenario.id && musicAudio) {
    if (musicAudio.paused) {
      musicAudio.play().catch(() => {});
    } else {
      musicAudio.pause();
    }
    renderScenarios();
    updateNowPlaying();
    return;
  }

  playScenarioMusic(scenario);
}

function playScenarioMusic(scenario) {
  stopMusic();

  if (!scenario.audioBlob) return;

  currentScenarioId = scenario.id;
  const url = URL.createObjectURL(scenario.audioBlob);
  musicAudio = new Audio(url);
  musicAudio.volume = musicVolume.value / 100;
  musicAudio.loop = isLooping;

  musicAudio.addEventListener('timeupdate', updateProgressBar);
  musicAudio.addEventListener('ended', () => {
    if (!isLooping) {
      playNextScenario();
    }
  });
  musicAudio.addEventListener('loadedmetadata', updateNowPlaying);

  musicAudio.play().catch(() => {});

  if (navigator.vibrate) navigator.vibrate(30);

  nowPlaying.classList.remove('hidden');
  updateNowPlaying();
  renderScenarios();
}

function stopMusic() {
  if (musicAudio) {
    musicAudio.pause();
    musicAudio.src = '';
    musicAudio = null;
  }
  currentScenarioId = null;
}

function playNextScenario() {
  const session = getCurrentSession();
  if (!session) return;
  const idx = session.scenarios.findIndex((sc) => sc.id === currentScenarioId);
  const next = session.scenarios[(idx + 1) % session.scenarios.length];
  if (next) playScenarioMusic(next);
}

function playPrevScenario() {
  const session = getCurrentSession();
  if (!session) return;
  const idx = session.scenarios.findIndex((sc) => sc.id === currentScenarioId);
  const prev = session.scenarios[(idx - 1 + session.scenarios.length) % session.scenarios.length];
  if (prev) playScenarioMusic(prev);
}

function updateProgressBar() {
  if (!musicAudio || !musicAudio.duration) return;
  musicProgress.value = (musicAudio.currentTime / musicAudio.duration) * 100;
  nowPlayingTime.textContent = `${formatTime(musicAudio.currentTime)} / ${formatTime(musicAudio.duration)}`;
}

function updateNowPlaying() {
  if (!musicAudio || !currentScenarioId) {
    nowPlaying.classList.add('hidden');
    return;
  }

  const scenario = getScenarioById(currentScenarioId);
  nowPlayingLabel.textContent = scenario ? `♫ ${scenario.name}` : 'Playing...';
  musicPlayBtn.textContent = musicAudio.paused ? '▶' : '⏸';
  musicLoopBtn.style.opacity = isLooping ? '1' : '0.4';
}

// ---- Session Modal ----

function openAddSessionModal() {
  editingSessionId = null;
  sessionModalTitle.textContent = 'New Session';
  sessionNameInput.value = '';
  sessionDeleteBtn.classList.add('hidden');
  sessionModal.classList.remove('hidden');
  sessionNameInput.focus();
}

function openEditSessionModal() {
  const session = getCurrentSession();
  if (!session) return;
  editingSessionId = session.id;
  sessionModalTitle.textContent = 'Edit Session';
  sessionNameInput.value = session.name;
  sessionDeleteBtn.classList.remove('hidden');
  sessionModal.classList.remove('hidden');
  sessionNameInput.focus();
}

function closeSessionModal() {
  sessionModal.classList.add('hidden');
  editingSessionId = null;
}

async function handleSessionSave() {
  const name = sessionNameInput.value.trim();
  if (!name) {
    sessionNameInput.style.borderColor = 'var(--danger)';
    setTimeout(() => sessionNameInput.style.borderColor = '', 1500);
    return;
  }

  if (editingSessionId) {
    const session = sessions.find((s) => s.id === editingSessionId);
    if (session) {
      session.name = name;
      await saveSession(session);
    }
  } else {
    const newSession = {
      id: crypto.randomUUID(),
      name,
      scenarios: [],
    };
    await saveSession(newSession);
    sessions.push(newSession);
    currentSessionId = newSession.id;
  }

  renderSessionSelect();
  renderScenarios();
  closeSessionModal();
}

async function handleSessionDelete() {
  if (!editingSessionId) return;
  await deleteSession(editingSessionId);
  sessions = sessions.filter((s) => s.id !== editingSessionId);
  if (currentSessionId === editingSessionId) {
    currentSessionId = null;
    stopMusic();
    nowPlaying.classList.add('hidden');
  }
  renderSessionSelect();
  renderScenarios();
  closeSessionModal();
}

// ---- Scenario Modal ----

function openScenarioAddModal() {
  editingScenarioId = null;
  pendingScenarioAudioBlob = null;
  pendingScenarioAudioName = null;
  scenarioModalTitle.textContent = 'Add Scenario';
  scenarioNameInput.value = '';
  scenarioFileName.textContent = 'Tap to select music file';
  scenarioDeleteBtn.classList.add('hidden');
  scenarioModal.classList.remove('hidden');
  scenarioNameInput.focus();
}

function openScenarioEditModal(scenario) {
  editingScenarioId = scenario.id;
  pendingScenarioAudioBlob = scenario.audioBlob || null;
  pendingScenarioAudioName = scenario.audioName || null;
  scenarioModalTitle.textContent = 'Edit Scenario';
  scenarioNameInput.value = scenario.name || '';
  scenarioFileName.textContent = scenario.audioName || 'Tap to select music file';
  scenarioDeleteBtn.classList.remove('hidden');
  scenarioModal.classList.remove('hidden');
  scenarioNameInput.focus();
}

function closeScenarioModal() {
  scenarioModal.classList.add('hidden');
  editingScenarioId = null;
  pendingScenarioAudioBlob = null;
  pendingScenarioAudioName = null;
}

async function handleScenarioSave() {
  const name = scenarioNameInput.value.trim();
  if (!name) {
    scenarioNameInput.style.borderColor = 'var(--danger)';
    setTimeout(() => scenarioNameInput.style.borderColor = '', 1500);
    return;
  }

  const session = getCurrentSession();
  if (!session) return;

  if (editingScenarioId) {
    const sc = session.scenarios.find((s) => s.id === editingScenarioId);
    if (sc) {
      sc.name = name;
      if (pendingScenarioAudioBlob) {
        sc.audioBlob = pendingScenarioAudioBlob;
        sc.audioName = pendingScenarioAudioName;
      }
    }
  } else {
    session.scenarios.push({
      id: crypto.randomUUID(),
      name,
      audioBlob: pendingScenarioAudioBlob,
      audioName: pendingScenarioAudioName,
    });
  }

  await saveSession(session);
  renderScenarios();
  closeScenarioModal();
}

async function handleScenarioDelete() {
  if (!editingScenarioId) return;
  const session = getCurrentSession();
  if (!session) return;

  if (currentScenarioId === editingScenarioId) {
    stopMusic();
    nowPlaying.classList.add('hidden');
  }

  session.scenarios = session.scenarios.filter((s) => s.id !== editingScenarioId);
  await saveSession(session);
  renderScenarios();
  closeScenarioModal();
}

function handleScenarioFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  pendingScenarioAudioBlob = file;
  pendingScenarioAudioName = file.name;
  scenarioFileName.textContent = file.name;
}

// ---- Init ----

export async function initSessionPlayer() {
  sessions = await getAllSessions();
  renderSessionSelect();
  renderScenarios();

  // Session select
  sessionSelect.addEventListener('change', () => {
    currentSessionId = sessionSelect.value || null;
    renderScenarios();
  });

  // Double-tap session select to edit
  let lastTap = 0;
  sessionSelect.addEventListener('dblclick', () => {
    if (currentSessionId) openEditSessionModal();
  });

  // Add session
  addSessionBtn.addEventListener('click', openAddSessionModal);

  // Add scenario
  addScenarioBtn.addEventListener('click', () => {
    if (currentSessionId) openScenarioAddModal();
  });

  // Session modal events
  sessionSaveBtn.addEventListener('click', handleSessionSave);
  sessionCancelBtn.addEventListener('click', closeSessionModal);
  sessionDeleteBtn.addEventListener('click', handleSessionDelete);
  sessionBackdrop.addEventListener('click', closeSessionModal);

  // Scenario modal events
  scenarioSaveBtn.addEventListener('click', handleScenarioSave);
  scenarioCancelBtn.addEventListener('click', closeScenarioModal);
  scenarioDeleteBtn.addEventListener('click', handleScenarioDelete);
  scenarioBackdrop.addEventListener('click', closeScenarioModal);
  scenarioFileInput.addEventListener('change', handleScenarioFileSelect);
  scenarioFileZone.addEventListener('click', () => scenarioFileInput.click());

  // Playback controls
  musicPlayBtn.addEventListener('click', () => {
    if (!musicAudio) return;
    if (musicAudio.paused) {
      musicAudio.play().catch(() => {});
    } else {
      musicAudio.pause();
    }
    updateNowPlaying();
    renderScenarios();
  });

  musicNextBtn.addEventListener('click', playNextScenario);
  musicPrevBtn.addEventListener('click', playPrevScenario);

  musicLoopBtn.addEventListener('click', () => {
    isLooping = !isLooping;
    if (musicAudio) musicAudio.loop = isLooping;
    musicLoopBtn.style.opacity = isLooping ? '1' : '0.4';
  });

  musicVolume.addEventListener('input', () => {
    if (musicAudio) musicAudio.volume = musicVolume.value / 100;
  });

  musicProgress.addEventListener('input', () => {
    if (musicAudio && musicAudio.duration) {
      musicAudio.currentTime = (musicProgress.value / 100) * musicAudio.duration;
    }
  });
}
