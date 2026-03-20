/**
 * main.js — App entry point. Initializes all modules.
 */

import './style.css';
import { initSoundboard } from './soundboard.js';
import { initSessionPlayer } from './session-player.js';

async function init() {
  await Promise.all([
    initSoundboard(),
    initSessionPlayer(),
  ]);

  // Register service worker for PWA
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('/sw.js');
    } catch (e) {
      // SW registration is optional during dev
    }
  }
}

init();
