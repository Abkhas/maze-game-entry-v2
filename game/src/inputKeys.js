// inputKeys: everything the player presses. Keyboard moves the diver one cell at a time (arrow keys
// or WASD, buffered so a held key keeps moving), keys 1-4 use the tools, and the mouse clicks a tool
// slot in the hotbar.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

/** Attaches the listeners once; `handlers` carries what each input means to the game. */
export function createInput(canvas, handlers) {
  const state = { moves: [], tools: [], click: null };

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code]) {
      // A small queue so quick taps are never lost between frames.
      if (state.moves.length < 4) state.moves.push(MOVE_KEYS[event.code]);
      event.preventDefault();
      return;
    }
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3' || event.code === 'Digit4') {
      if (state.tools.length < 4) state.tools.push(event.code.slice(-1));
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      handlers.onAdvance?.();
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyR') handlers.onRestart?.();
    if (event.code === 'KeyP') handlers.onPause?.();
  });

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    state.click = { x, y };
  });

  /** Takes the next queued move (one cell), if any. */
  function takeMove() {
    return state.moves.shift() ?? null;
  }

  /** Takes the next queued tool key, if any. */
  function takeTool() {
    return state.tools.shift() ?? null;
  }

  /** Takes the buffered click, if any. */
  function takeClick() {
    const click = state.click;
    state.click = null;
    return click;
  }

  return { takeMove, takeTool, takeClick };
}
