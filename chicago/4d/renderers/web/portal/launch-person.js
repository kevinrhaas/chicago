// SPDX-License-Identifier: GPL-3.0-or-later
// T-4540. The town's editor opens over launch Settings. Only this action loads
// the wardrobe, the figure renderer and the signed-in visitor's saved appearance.
import { WebGLRenderer } from 'three';
import { loadVisitorPerson, createVisitorPerson } from '../js/visitor-person.js';
import { createPersonCreator } from '../js/person-creator.js';
import { swatchColour } from '../js/person-settings.js';
import { createPersonPortrait } from '../js/person-portrait.js';
import { createHumanLayer } from '../js/humans.js';
import { COMPLEXION_TINT, EYE_COLOUR } from '../js/human-looks.js';

export async function editCharacter({ year, account, settings, current, tier }) {
  const dataBase = new URL('data/', document.baseURI);
  let storage;
  try { storage = localStorage; } catch { /* storage blocked */ }
  if (!storage && !account) return 'Allow site storage or sign in to keep your character.';
  const saved = await loadVisitorPerson({ dataBase, assetBase: dataBase, storage, account, tier });
  let person, renderer, layer, portrait, editor;
  try {
    if (!current()) return;
    if (!saved.catalog.years.includes(year)) return 'The wardrobe for this year is unavailable. Try another year.';
    // Randomize, reset and undo all edit a disposable copy. Only Save can
    // write the live profile. No account or device writes from this copy.
    person = createVisitorPerson({ catalog: saved.catalog, tier,
      storage: { getItem: () => JSON.stringify(saved.choice), setItem() {} } });
    await person.preparePhotoTemplate();
    if (!current()) return;
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { alpha: true });
      if (context) {
        renderer = new WebGLRenderer({ canvas, context, alpha: true });
        layer = createHumanLayer({ assetBase: dataBase, sceneId: year, tier,
          maxTextureSize: renderer.capabilities.maxTextureSize });
        portrait = createPersonPortrait({ renderer, humans: () => layer, person, lod: tier === 'light' ? 1 : 0 });
      }
    } catch (error) { console.warn('[launch] character preview unavailable', error); }

    let result = 'Changes discarded.';
    const closed = new Promise(resolve => {
      editor = createPersonCreator({ person, year, portrait, skin: swatchColour, tints: COMPLEXION_TINT, eyes: EYE_COLOUR,
        onDone(choice) {
          if (!current()) { result = 'Your session changed. Reopen the editor to try again.'; return; }
          const previous = saved.choice;
          saved.replace(choice);
          if (saved.choice === previous) { result = 'This choice could not be saved.'; return; }
          let kept = false;
          try { kept = JSON.parse(storage?.getItem(saved.catalog.storage_key) ?? 'null')?.saved === saved.choice.saved; } catch { /* blocked */ }
          result = kept ? `Saved for ${year} · ${saved.year(year).outfit.label}` :
            account ? 'Device storage is unavailable. Check your character in town.' : 'Allow site storage to save your character.';
        },
        onClose: resolve });
      // The controller's Back button targets the first open dialog.
      settings.before(editor.dialog);
      settings.inert = true;
      editor.dialog.addEventListener('close', () => editor.close(), { once: true });
      if (!portrait) {
        const message = document.createElement('p');
        message.setAttribute('role', 'status');
        message.textContent = 'Preview unavailable. You can still edit and save your character.';
        editor.dialog.querySelector('.pc-stage').append(message);
      }
      editor.open();
    });
    await closed;
    return result;
  } finally {
    settings.inert = false;
    editor?.dispose();
    // A closing portrait can still be awaiting a texture or a pixel read.
    // Return focus immediately while its last frame retires.
    void (async () => {
      await portrait?.dispose();
      layer?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      await person?.dispose();
      await saved.dispose();
    })().catch(error => console.warn('[launch] closing character preview', error));
  }
}
