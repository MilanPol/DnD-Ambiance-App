/**
 * soundboard.js — Manages sound buttons: add, edit, delete, play.
 */

import { getAllSounds, saveSound, deleteSound } from './db.js';

let sounds = [];
let activeSoundAudios = [];

const grid = document.getElementById('soundboard-grid');
const addSoundBtn = document.getElementById('add-sound-btn');

const modal = document.getElementById('sound-modal');
const modalTitle = document.getElementById('sound-modal-title');
const labelInput = document.getElementById('sound-label-input');
const colorInput = document.getElementById('sound-color-input');
const fileInput = document.getElementById('sound-file-input');
const fileZone = document.getElementById('sound-file-zone');
const fileName = document.getElementById('sound-file-name');
const saveBtn = document.getElementById('sound-save-btn');
const cancelBtn = document.getElementById('sound-cancel-btn');
const deleteBtn = document.getElementById('sound-delete-btn');
const backdrop = modal.querySelector('.modal-backdrop');

let editingId = null;
let pendingAudioBlob = null;
let pendingAudioName = null;

// ---- Rendering ----

function renderGrid() {
  grid.innerHTML = '';

  if (sounds.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <span class="empty-icon">🔈</span>
        Tap the + button to add sounds
      </div>
    `;
    return;
  }

  sounds.forEach((sound) => {
    const btn = document.createElement('button');
    btn.className = 'sound-btn';
    btn.style.background = sound.color || '#8b5cf6';
    btn.style.boxShadow = `0 4px 15px ${sound.color || '#8b5cf6'}44`;
    btn.textContent = sound.label || 'Sound';
    btn.dataset.id = sound.id;

    // Edit indicator
    const editDot = document.createElement('span');
    editDot.className = 'edit-indicator';
    editDot.textContent = '✏️';
    btn.appendChild(editDot);

    // Tap to play
    btn.addEventListener('click', (e) => {
      if (e.target === editDot) return;
      playSound(sound);
      btn.classList.add('playing');
      setTimeout(() => btn.classList.remove('playing'), 600);
    });

    // Long-press to edit
    let longPressTimer = null;
    btn.addEventListener('pointerdown', (e) => {
      if (e.target === editDot) return;
      longPressTimer = setTimeout(() => {
        openEditModal(sound);
        longPressTimer = null;
      }, 500);
    });
    btn.addEventListener('pointerup', () => clearTimeout(longPressTimer));
    btn.addEventListener('pointerleave', () => clearTimeout(longPressTimer));

    // Edit indicator click
    editDot.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditModal(sound);
    });

    grid.appendChild(btn);
  });
}

// ---- Audio Playback ----

function playSound(sound) {
  if (!sound.audioBlob) return;

  // Haptic feedback
  if (navigator.vibrate) navigator.vibrate(50);

  const url = URL.createObjectURL(sound.audioBlob);
  const audio = new Audio(url);
  audio.volume = 1.0;
  audio.loop = false;

  // Track this audio so we can stop it if needed
  activeSoundAudios.push(audio);

  audio.addEventListener('ended', () => {
    URL.revokeObjectURL(url);
    activeSoundAudios = activeSoundAudios.filter(a => a !== audio);
  });

  audio.play().catch(() => {
    URL.revokeObjectURL(url);
    activeSoundAudios = activeSoundAudios.filter(a => a !== audio);
  });
}

// ---- Modal ----

function openAddModal() {
  editingId = null;
  pendingAudioBlob = null;
  pendingAudioName = null;
  modalTitle.textContent = 'Add Sound';
  labelInput.value = '';
  colorInput.value = '#8b5cf6';
  fileName.textContent = 'Tap to select audio file';
  deleteBtn.classList.add('hidden');
  modal.classList.remove('hidden');
  labelInput.focus();
}

function openEditModal(sound) {
  editingId = sound.id;
  pendingAudioBlob = sound.audioBlob || null;
  pendingAudioName = sound.audioName || null;
  modalTitle.textContent = 'Edit Sound';
  labelInput.value = sound.label || '';
  colorInput.value = sound.color || '#8b5cf6';
  fileName.textContent = sound.audioName || 'Tap to select audio file';
  deleteBtn.classList.remove('hidden');
  modal.classList.remove('hidden');
  labelInput.focus();
}

function closeModal() {
  modal.classList.add('hidden');
  editingId = null;
  pendingAudioBlob = null;
  pendingAudioName = null;
}

async function handleSave() {
  const label = labelInput.value.trim();
  if (!label) {
    labelInput.style.borderColor = 'var(--danger)';
    setTimeout(() => labelInput.style.borderColor = '', 1500);
    return;
  }

  const sound = {
    id: editingId || crypto.randomUUID(),
    label,
    color: colorInput.value,
    audioBlob: pendingAudioBlob,
    audioName: pendingAudioName,
  };

  await saveSound(sound);

  if (editingId) {
    const idx = sounds.findIndex((s) => s.id === editingId);
    if (idx >= 0) sounds[idx] = sound;
  } else {
    sounds.push(sound);
  }

  renderGrid();
  closeModal();
}

async function handleDelete() {
  if (!editingId) return;
  await deleteSound(editingId);
  sounds = sounds.filter((s) => s.id !== editingId);
  renderGrid();
  closeModal();
}

// ---- File Selection ----

function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  pendingAudioBlob = file;
  pendingAudioName = file.name;
  fileName.textContent = file.name;
}

// ---- Init ----

export async function initSoundboard() {
  sounds = await getAllSounds();
  renderGrid();

  // Event listeners
  addSoundBtn.addEventListener('click', openAddModal);
  saveBtn.addEventListener('click', handleSave);
  cancelBtn.addEventListener('click', closeModal);
  deleteBtn.addEventListener('click', handleDelete);
  backdrop.addEventListener('click', closeModal);
  fileInput.addEventListener('change', handleFileSelect);
  fileZone.addEventListener('click', () => fileInput.click());
}
