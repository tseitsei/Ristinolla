// Ristinolla (Tic-Tac-Toe) Game
// Ääretön peli - uusi peli alkaa kun voittaja löytyy

let HUMAN = 'X';
let AI = 'O';
const EMPTY = '';
const CELL_SIZE = 72;
const WIN_LENGTH = 5;
const INITIAL_BOARD_RADIUS = 20;
const CANDIDATE_RADIUS = 2;
const MIN_BOARD_ZOOM = 0.1;
const MAX_BOARD_ZOOM = 2.5;
const INITIAL_BOARD_ZOOM = 1;

let board = new Map(); // Sparse board: "x,y" -> player
let gameActive = false;
let gameOver = false;
let offsetX = 0;
let offsetY = 0;
let gameStarted = false;
let gameSession = 0;
let renderedBounds = null;
let highlightedAiMove = null;
let winningLine = new Set();
let boardZoom = INITIAL_BOARD_ZOOM;
let keyboardCursor = { x: 0, y: 0 };

// Näytä merkinnän valinta
function showChoiceScreen() {
  const choiceContainer = document.getElementById('choice-container');
  const statusDiv = document.querySelector('.status');
  choiceContainer.style.display = 'inline-flex';
  statusDiv.style.display = 'none';
  updateZoomControlVisibility();
}

// Piilota merkinnän valinta
function hideChoiceScreen() {
  const choiceContainer = document.getElementById('choice-container');
  const statusDiv = document.querySelector('.status');
  choiceContainer.style.display = 'none';
  statusDiv.style.display = 'inline-flex';
  updateZoomControlVisibility();
}

function updateZoomControlVisibility() {
  const isTouchScreen = navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  document.getElementById('zoom-control').hidden = isTouchScreen;
  document.getElementById('info-button').hidden = isTouchScreen;
  document.body.classList.toggle('touch-screen', isTouchScreen);
}

// Aloita peli valitulla merkillä
function startGameWithChoice(playerChoice) {
  HUMAN = playerChoice;
  AI = playerChoice === 'X' ? 'O' : 'X';
  gameStarted = true;
  hideChoiceScreen();
  initGame();
  document.querySelector('.board-stage').focus({ preventScroll: true });
}

function returnToChoiceScreen() {
  gameSession++;
  gameStarted = false;
  gameActive = false;
  gameOver = false;
  board.clear();
  offsetX = 0;
  offsetY = 0;
  keyboardCursor = { x: 0, y: 0 };
  renderedBounds = null;
  highlightedAiMove = null;
  winningLine = new Set();

  const boardStage = document.querySelector('.board-stage');
  boardStage.scrollLeft = 0;
  boardStage.scrollTop = 0;
  renderBoard();
  centerBoardView();
  showChoiceScreen();
}

function scheduleGameTimeout(callback, delay) {
  const gameSessionAtSchedule = gameSession;
  setTimeout(() => {
    if (gameSessionAtSchedule === gameSession) callback();
  }, delay);
}

function centerBoardView() {
  const boardStage = document.querySelector('.board-stage');
  boardStage.scrollLeft = (boardStage.scrollWidth - boardStage.clientWidth) / 2;
  boardStage.scrollTop = (boardStage.scrollHeight - boardStage.clientHeight) / 2;
}

function centerBoardOnPlayedCells() {
  const cells = getUsedCells();
  if (cells.length === 0) return;

  const center = cells.reduce(
    (sum, cell) => ({ x: sum.x + cell.x, y: sum.y + cell.y }),
    { x: 0, y: 0 }
  );
  center.x /= cells.length;
  center.y /= cells.length;

  const boardStage = document.querySelector('.board-stage');
  const boardDiv = document.getElementById('board');
  const boardRect = boardDiv.getBoundingClientRect();
  const stageRect = boardStage.getBoundingClientRect();
  const point = {
    x: boardRect.left + (center.x - renderedBounds.minX + 0.5) * CELL_SIZE * boardZoom,
    y: boardRect.top + (center.y - renderedBounds.minY + 0.5) * CELL_SIZE * boardZoom
  };
  const centerX = stageRect.left + boardStage.clientLeft + boardStage.clientWidth / 2;
  const centerY = stageRect.top + boardStage.clientTop + boardStage.clientHeight / 2;
  boardStage.scrollLeft += point.x - centerX;
  boardStage.scrollTop += point.y - centerY;
}

function getStagePoint(event, boardStage) {
  const rect = boardStage.getBoundingClientRect();
  return {
    x: event.clientX - rect.left - boardStage.clientLeft,
    y: event.clientY - rect.top - boardStage.clientTop
  };
}

function getPinchState(pointers) {
  const [first, second] = Array.from(pointers.values());
  const midpoint = {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2
  };
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    midpoint
  };
}

function zoomBoard(boardStage, scale, anchor, point) {
  const boardDiv = document.getElementById('board');
  const boardLeft = boardDiv.offsetLeft;
  const boardTop = boardDiv.offsetTop;
  boardZoom = Math.max(MIN_BOARD_ZOOM, Math.min(MAX_BOARD_ZOOM, scale));
  boardDiv.style.zoom = boardZoom;
  document.getElementById('board-zoom').value = Math.round(boardZoom * 100);
  boardStage.scrollLeft = boardLeft + anchor.x * boardZoom - point.x;
  boardStage.scrollTop = boardTop + anchor.y * boardZoom - point.y;
}

function setupBoardZoomControl() {
  const boardStage = document.querySelector('.board-stage');
  const zoomControl = document.getElementById('board-zoom');

  const zoomAtCenter = (scale) => {
    const point = {
      x: boardStage.clientWidth / 2,
      y: boardStage.clientHeight / 2
    };
    const boardDiv = document.getElementById('board');
    const anchor = {
      x: (boardStage.scrollLeft + point.x - boardDiv.offsetLeft) / boardZoom,
      y: (boardStage.scrollTop + point.y - boardDiv.offsetTop) / boardZoom
    };
    zoomBoard(boardStage, scale, anchor, point);
  };

  zoomControl.addEventListener('input', () => {
    zoomAtCenter(Number(zoomControl.value) / 100);
  });

  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const isSignChoice = !gameStarted && (key === 'x' || key === 'o');
    const isNewGame = gameStarted && (key === 'n' || event.code === 'KeyN');
    const isCenterBoard = key === 'c' || event.code === 'KeyC';
    const isZoomIn = event.key === '+';
    const isZoomOut = event.key === '-';
    if ((!isSignChoice && !isNewGame && !isCenterBoard && key !== 'r' && !isZoomIn && !isZoomOut) ||
        event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof HTMLInputElement && event.target.type !== 'range') ||
        event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable)) {
      return;
    }

    if (isSignChoice) {
      startGameWithChoice(key.toUpperCase());
      return;
    }

    if (isNewGame) {
      returnToChoiceScreen();
      return;
    }

    if (isCenterBoard) {
      centerBoardOnPlayedCells();
      return;
    }

    if (key === 'r') {
      zoomAtCenter(INITIAL_BOARD_ZOOM);
      return;
    }

    const zoomStep = Number(zoomControl.step);
    zoomAtCenter((Number(zoomControl.value) + (isZoomIn ? zoomStep : -zoomStep)) / 100);
  });
}

function setupShortcutDialog() {
  const infoButton = document.getElementById('info-button');
  const shortcutDialog = document.getElementById('shortcut-dialog');
  const closeButton = document.getElementById('close-shortcut-dialog');
  const showDialog = () => {
    if (!shortcutDialog.open) shortcutDialog.showModal();
  };

  infoButton.addEventListener('click', showDialog);
  closeButton.addEventListener('click', () => shortcutDialog.close());

  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'i' || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof HTMLInputElement && event.target.type !== 'range') ||
        event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable)) {
      return;
    }

    if (shortcutDialog.open) {
      shortcutDialog.close();
    } else {
      showDialog();
    }
  });
}

function setupBoardKeyboardNavigation() {
  const directions = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }
  };
  const boardStage = document.querySelector('.board-stage');

  document.addEventListener('keydown', (event) => {
    const direction = directions[event.key];
    const isPlacementKey = event.key === 'Enter';
    if ((!direction && !isPlacementKey) || event.ctrlKey || event.metaKey || event.altKey ||
        event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable) ||
        document.getElementById('shortcut-dialog').open) {
      return;
    }

    if (isPlacementKey) {
      if (!gameActive || gameOver) return;
      event.preventDefault();
      humanMove(keyboardCursor.x, keyboardCursor.y);
      return;
    }

    event.preventDefault();
    const previousCell = document.querySelector('.cell.keyboard-cursor');
    keyboardCursor = {
      x: keyboardCursor.x + direction.x,
      y: keyboardCursor.y + direction.y
    };

    if (keyboardCursor.x < renderedBounds.minX || keyboardCursor.x > renderedBounds.maxX ||
        keyboardCursor.y < renderedBounds.minY || keyboardCursor.y > renderedBounds.maxY) {
      renderBoard();
    } else {
      previousCell?.classList.remove('keyboard-cursor');
      document.querySelector(
        `.cell[data-x="${keyboardCursor.x}"][data-y="${keyboardCursor.y}"]`
      ).classList.add('keyboard-cursor');
    }

    const cursorCell = document.querySelector('.cell.keyboard-cursor');
    const stageRect = boardStage.getBoundingClientRect();
    const cellRect = cursorCell.getBoundingClientRect();
    const visibleLeft = stageRect.left + boardStage.clientLeft;
    const visibleTop = stageRect.top + boardStage.clientTop;
    const visibleRight = visibleLeft + boardStage.clientWidth;
    const visibleBottom = visibleTop + boardStage.clientHeight;

    if (cellRect.left < visibleLeft) boardStage.scrollLeft += cellRect.left - visibleLeft;
    else if (cellRect.right > visibleRight) boardStage.scrollLeft += cellRect.right - visibleRight;
    if (cellRect.top < visibleTop) boardStage.scrollTop += cellRect.top - visibleTop;
    else if (cellRect.bottom > visibleBottom) boardStage.scrollTop += cellRect.bottom - visibleBottom;
  });
}

function setupBoardTouchControls() {
  const boardStage = document.querySelector('.board-stage');
  const pointers = new Map();
  let pinchStart = null;
  let panPointer = null;
  let panStart = null;
  let gestureMoved = false;
  let suppressClick = false;

  boardStage.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;

    boardStage.setPointerCapture(event.pointerId);
    const point = getStagePoint(event, boardStage);
    pointers.set(event.pointerId, point);

    if (pointers.size === 1) {
      panPointer = event.pointerId;
      panStart = { point, scrollLeft: boardStage.scrollLeft, scrollTop: boardStage.scrollTop };
      gestureMoved = false;
    } else if (pointers.size === 2) {
      const { distance, midpoint } = getPinchState(pointers);
      pinchStart = {
        distance,
        zoom: boardZoom,
        anchor: {
          x: (boardStage.scrollLeft + midpoint.x - document.getElementById('board').offsetLeft) / boardZoom,
          y: (boardStage.scrollTop + midpoint.y - document.getElementById('board').offsetTop) / boardZoom
        }
      };
      gestureMoved = true;
    }
  });

  boardStage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;

    const point = getStagePoint(event, boardStage);
    pointers.set(event.pointerId, point);

    if (pointers.size >= 2 && pinchStart) {
      const { distance, midpoint } = getPinchState(pointers);
      zoomBoard(boardStage, pinchStart.zoom * distance / pinchStart.distance, pinchStart.anchor, midpoint);
      gestureMoved = true;
    } else if (event.pointerId === panPointer && panStart) {
      const deltaX = point.x - panStart.point.x;
      const deltaY = point.y - panStart.point.y;
      if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) gestureMoved = true;
      boardStage.scrollLeft = panStart.scrollLeft - deltaX;
      boardStage.scrollTop = panStart.scrollTop - deltaY;
    }
  });

  const endPointer = (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);

    if (gestureMoved) {
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
    if (pointers.size === 1) {
      const [pointerId, point] = pointers.entries().next().value;
      panPointer = pointerId;
      panStart = { point, scrollLeft: boardStage.scrollLeft, scrollTop: boardStage.scrollTop };
      pinchStart = null;
    } else {
      panPointer = null;
      panStart = null;
      pinchStart = null;
    }
  };

  boardStage.addEventListener('pointerup', endPointer);
  boardStage.addEventListener('pointercancel', endPointer);
  boardStage.addEventListener('click', (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);
}

// Alusta peli
function initGame() {
  gameSession++;
  board.clear();
  gameActive = true;
  gameOver = false;
  offsetX = 0;
  offsetY = 0;
  renderedBounds = null;
  highlightedAiMove = null;
  winningLine = new Set();
  const boardStage = document.querySelector('.board-stage');
  boardStage.scrollLeft = 0;
  boardStage.scrollTop = 0;
  renderBoard();
  centerBoardView();
  updateStatus('Sinun vuorosi', HUMAN);
}

// Palauta solun arvo
function getCell(x, y) {
  const key = `${x},${y}`;
  return board.has(key) ? board.get(key) : EMPTY;
}

// Aseta solun arvo
function setCell(x, y, value) {
  const key = `${x},${y}`;
  if (value === EMPTY) {
    board.delete(key);
  } else {
    board.set(key, value);
  }
}

// Etsi kaikki käytetyt solut
function getUsedCells() {
  return Array.from(board.entries()).map(([key, value]) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y, value };
  });
}

// Etsi pelin rajat
function getBounds() {
  const cells = getUsedCells();
  if (cells.length === 0) {
    return {
      minX: Math.min(-INITIAL_BOARD_RADIUS, keyboardCursor.x),
      maxX: Math.max(INITIAL_BOARD_RADIUS, keyboardCursor.x),
      minY: Math.min(-INITIAL_BOARD_RADIUS, keyboardCursor.y),
      maxY: Math.max(INITIAL_BOARD_RADIUS, keyboardCursor.y)
    };
  }
  
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  
  for (const { x, y } of cells) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  minX = Math.min(minX, keyboardCursor.x);
  maxX = Math.max(maxX, keyboardCursor.x);
  minY = Math.min(minY, keyboardCursor.y);
  maxY = Math.max(maxY, keyboardCursor.y);
  
  // Lisää marginaali
  minX = Math.min(minX - 2, -INITIAL_BOARD_RADIUS);
  maxX = Math.max(maxX + 2, INITIAL_BOARD_RADIUS);
  minY = Math.min(minY - 2, -INITIAL_BOARD_RADIUS);
  maxY = Math.max(maxY + 2, INITIAL_BOARD_RADIUS);
  
  return { minX, maxX, minY, maxY };
}

// Piirretään pelilauta
function renderBoard() {
  const boardDiv = document.getElementById('board');
  const boardStage = document.querySelector('.board-stage');
  boardDiv.innerHTML = '';
  
  const bounds = getBounds();
  const scrollShiftX = renderedBounds
    ? (renderedBounds.minX - bounds.minX) * CELL_SIZE
    : 0;
  const scrollShiftY = renderedBounds
    ? (renderedBounds.minY - bounds.minY) * CELL_SIZE
    : 0;
  
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const value = getCell(x, y);
      if (keyboardCursor.x === x && keyboardCursor.y === y) {
        cell.classList.add('keyboard-cursor');
      }
      cell.textContent = value;
      cell.dataset.x = x;
      cell.dataset.y = y;
      cell.style.left = (x - bounds.minX) * CELL_SIZE + 'px';
      cell.style.top = (y - bounds.minY) * CELL_SIZE + 'px';
      
      if (value === HUMAN) {
        cell.classList.add('x');
      } else if (value === AI) {
        cell.classList.add('o');
      }

      if (highlightedAiMove?.x === x && highlightedAiMove?.y === y) {
        cell.classList.add('ai-last-move');
      }
      if (winningLine.has(`${x},${y}`)) {
        cell.classList.add('winning-cell');
      }
      
      if (value === EMPTY) {
        cell.addEventListener('click', () => humanMove(x, y));
      }
      
      boardDiv.appendChild(cell);
    }
  }
  
  // Aseta board koko
  const width = (bounds.maxX - bounds.minX + 1) * CELL_SIZE;
  const height = (bounds.maxY - bounds.minY + 1) * CELL_SIZE;
  boardDiv.style.width = width + 'px';
  boardDiv.style.height = height + 'px';
  boardStage.scrollLeft += scrollShiftX;
  boardStage.scrollTop += scrollShiftY;
  renderedBounds = bounds;
}

// Ihmisen siirto
function humanMove(x, y) {
  if (!gameActive || gameOver) return;
  if (getCell(x, y) !== EMPTY) return;
  
  highlightedAiMove = null;
  setCell(x, y, HUMAN);
  gameActive = false;
  
  const humanWinningLine = findWinningLine(HUMAN);
  if (humanWinningLine) {
    winningLine = new Set(humanWinningLine.map(({ x, y }) => `${x},${y}`));
    updateStatus('Voitit! 🎉', HUMAN);
    gameOver = true;
    renderBoard();
    scheduleGameTimeout(() => {
      gameStarted = false;
      showChoiceScreen();
    }, 4000);
    return;
  }
  
  renderBoard();
  updateStatus('Tekoälyn vuoro...', AI);
  scheduleGameTimeout(aiMove, 500);
}

// Tekoälyn siirto
function aiMove() {
  if (gameActive || gameOver) return;
  
  const cells = getUsedCells();
  const emptyIndices = getCandidateMoves(cells);
  
  if (emptyIndices.length === 0) return;
  
  let moveCoord = findWinningMove(AI, emptyIndices) ||
                  findWinningMove(HUMAN, emptyIndices);

  if (!moveCoord) {
    let bestScore = -Infinity;
    const bestMoves = [];

    for (const move of emptyIndices) {
      const attackScore = scoreMove(AI, move.x, move.y);
      const defenseScore = scoreMove(HUMAN, move.x, move.y);
      const score = attackScore + defenseScore * 1.1;

      if (score > bestScore) {
        bestScore = score;
        bestMoves.length = 0;
        bestMoves.push(move);
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }

    moveCoord = bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }
  
  setCell(moveCoord.x, moveCoord.y, AI);
  highlightedAiMove = moveCoord;
  gameActive = false;
  
  const aiWinningLine = findWinningLine(AI);
  if (aiWinningLine) {
    winningLine = new Set(aiWinningLine.map(({ x, y }) => `${x},${y}`));
    highlightedAiMove = null;
    updateStatus('Tekoäly voitti! 🤖', AI);
    gameOver = true;
    renderBoard();
    scheduleGameTimeout(() => {
      gameStarted = false;
      showChoiceScreen();
    }, 2000);
    return;
  }
  
  renderBoard();
  gameActive = true;
  updateStatus('Sinun vuorosi', HUMAN);
}

function getCandidateMoves(cells) {
  const emptyIndices = [];
  const checked = new Set();

  for (const { x, y } of cells) {
    for (let dx = -CANDIDATE_RADIUS; dx <= CANDIDATE_RADIUS; dx++) {
      for (let dy = -CANDIDATE_RADIUS; dy <= CANDIDATE_RADIUS; dy++) {
        const nx = x + dx;
        const ny = y + dy;
        const key = `${nx},${ny}`;
        if (!checked.has(key) && getCell(nx, ny) === EMPTY) {
          emptyIndices.push({ x: nx, y: ny });
          checked.add(key);
        }
      }
    }
  }

  return emptyIndices;
}

// Etsi voittava siirto pelaajalle
function findWinningMove(player, emptyIndices) {
  for (const { x, y } of emptyIndices) {
    setCell(x, y, player);
    if (checkWinner(player)) {
      setCell(x, y, EMPTY);
      return { x, y };
    }
    setCell(x, y, EMPTY);
  }
  return null;
}

function scoreMove(player, x, y) {
  setCell(x, y, player);
  let score = 0;

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (dx < 0 || (dx === 0 && dy < 0)) continue;

      let count = 1;
      let openEnds = 0;

      for (const direction of [-1, 1]) {
        let distance = 1;
        while (getCell(x + dx * distance * direction, y + dy * distance * direction) === player) {
          count++;
          distance++;
        }
        if (getCell(x + dx * distance * direction, y + dy * distance * direction) === EMPTY) {
          openEnds++;
        }
      }

      if (count >= WIN_LENGTH) {
        score += 1_000_000;
      } else if (count === 4) {
        score += openEnds === 2 ? 100_000 : openEnds === 1 ? 10_000 : 0;
      } else if (count === 3) {
        score += openEnds === 2 ? 1_000 : openEnds === 1 ? 100 : 0;
      } else if (count === 2) {
        score += openEnds === 2 ? 10 : openEnds === 1 ? 1 : 0;
      }
    }
  }

  setCell(x, y, EMPTY);
  return score;
}

// Etsi viisi peräkkäistä merkkiä voittajalle
function findWinningLine(player) {
  const cells = getUsedCells();

  if (cells.length < WIN_LENGTH) return null;

  const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const cell of cells) {
    if (getCell(cell.x, cell.y) !== player) continue;

    for (const [dx, dy] of directions) {
      const line = [];
      for (let i = 0; i < WIN_LENGTH; i++) {
        const x = cell.x + dx * i;
        const y = cell.y + dy * i;
        if (getCell(x, y) !== player) break;
        line.push({ x, y });
      }
      if (line.length === WIN_LENGTH) return line;
    }
  }

  return null;
}

function checkWinner(player) {
  return findWinningLine(player) !== null;
}

// Tarkista onko lauta täynnä (tässä ei koskaan toteudu äärettömässä laudassa)
function isBoardFull() {
  return false;
}

// Päivitä statusteksti
function updateStatus(message, player) {
  const statusText = document.getElementById('status-text');
  if (statusText) {
    statusText.textContent = message;
  }
}

// Käynnistä peli lataamisen jälkeen
document.addEventListener('DOMContentLoaded', () => {
  const btnX = document.getElementById('btn-x');
  const btnO = document.getElementById('btn-o');
  
  btnX.addEventListener('click', () => startGameWithChoice('X'));
  btnO.addEventListener('click', () => startGameWithChoice('O'));
  
  setupBoardTouchControls();
  setupBoardZoomControl();
  setupBoardKeyboardNavigation();
  setupShortcutDialog();
  renderBoard();
  centerBoardView();
  showChoiceScreen();
});