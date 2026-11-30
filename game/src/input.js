// input.js — keyboard and mouse. Held keys steer and sail; pressed keys
// fire one-shot actions (fire, trade, crew posts, restart). The mouse aims
// the cannons and clicks the sea to set a course. Nothing here knows about
// rendering — it only records what the player did.

export function makeInput() {
  return {
    left: false,
    right: false,
    sailUp: false, // consumed one-shot: raise sail one step
    sailDown: false, // consumed one-shot: lower sail one step
    fire: false, // consumed one-shot: fire a broadside
    trade: false, // consumed one-shot: toggle the trade panel
    crewPost: 0, // 1, 2 or 3 pressed this frame, else 0
    buyKey: '', // goods key pressed: 'r', 's', 'i', 'p' (+shift = sell)
    sellKey: '',
    cannon: false, // buy a cannon at port
    hire: false, // hire crew at port
    repair: false, // repair hull at port
    restart: false,
    start: false, // leave the title screen
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseMoved: false,
    clickX: null, // world click this frame, consumed by main
    clickY: null,
    keys: new Set(),
  };
}

const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyW: 'sailUp',
  KeyS: 'sailDown',
  Space: 'fire',
  KeyT: 'trade',
  KeyR: 'restart',
  Enter: 'start',
  KeyC: 'cannon',
  KeyH: 'hire',
  KeyP: 'repair',
};

export function attachInput(input, canvas, toWorld) {
  const down = (e) => {
    if (e.repeat) return;
    const action = KEYMAP[e.code];
    if (action) {
      if (action === 'sailUp' || action === 'sailDown' || action === 'fire' ||
          action === 'trade' || action === 'restart' || action === 'start' ||
          action === 'cannon' || action === 'hire' || action === 'repair') {
        input[action] = true;
      } else {
        input[action] = true;
      }
      input.keys.add(e.code);
      e.preventDefault();
    }
    if (e.code === 'Digit1') input.crewPost = 1;
    if (e.code === 'Digit2') input.crewPost = 2;
    if (e.code === 'Digit3') input.crewPost = 3;
    // Goods keys: R/S/I/P buy, Shift+R/S/I/P sell. (R alone also restarts
    // only on the end screen; in play it buys rum.)
    if (['KeyR', 'KeyS', 'KeyI', 'KeyP'].includes(e.code)) {
      const letter = e.code.slice(3).toLowerCase();
      if (e.shiftKey) input.sellKey = letter;
      else input.buyKey = letter;
    }
    if (e.code === 'Escape') input.trade = true;
  };
  const up = (e) => {
    const action = KEYMAP[e.code];
    if (action === 'left' || action === 'right') input[action] = false;
    input.keys.delete(e.code);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
    input.mouseMoved = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
    input.mouseDown = true;
    const w = toWorld(input.mouseX, input.mouseY);
    input.clickX = w.x;
    input.clickY = w.y;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Clear every one-shot flag after the frame consumed it.
export function clearOneShots(input) {
  input.sailUp = false;
  input.sailDown = false;
  input.fire = false;
  input.trade = false;
  input.crewPost = 0;
  input.buyKey = '';
  input.sellKey = '';
  input.cannon = false;
  input.hire = false;
  input.repair = false;
  input.restart = false;
  input.start = false;
  input.clickX = null;
  input.clickY = null;
}
