// Keyboard + pointer input. Held keys are read every frame; one-shot
// actions (restart / pause / mute / start) queue up and are consumed once.
export function createInput(onFirstGesture) {
  const held = new Set();
  const queue = [];
  let pointerX = 0, pointerY = 0, pointerDown = false;
  let gestured = false;

  function gesture() {
    if (!gestured) { gestured = true; if (onFirstGesture) onFirstGesture(); }
  }

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  const ACTIONMAP = { KeyR: 'restart', KeyP: 'pause', KeyM: 'mute', Enter: 'start', Space: 'start' };

  window.addEventListener('keydown', (e) => {
    gesture();
    if (KEYMAP[e.code]) { held.add(KEYMAP[e.code]); e.preventDefault(); }
    if (ACTIONMAP[e.code] && !e.repeat) queue.push(ACTIONMAP[e.code]);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) held.delete(KEYMAP[e.code]);
  });
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('pointermove', (e) => { pointerX = e.clientX; pointerY = e.clientY; });
  window.addEventListener('pointerdown', (e) => {
    gesture();
    pointerX = e.clientX; pointerY = e.clientY; pointerDown = true;
    queue.push('start');
  });
  window.addEventListener('pointerup', () => { pointerDown = false; });

  return {
    held,
    queue,
    consume(action) {
      const i = queue.indexOf(action);
      if (i === -1) return false;
      queue.splice(i, 1);
      return true;
    },
    has(action) { return queue.includes(action); },
    drain() { queue.length = 0; },
    pointer() { return { x: pointerX, y: pointerY, down: pointerDown }; },
  };
}
