/**
 * SCHOOL ESCAPE ONLINE — game.js
 * Full vanilla JS HTML5 Canvas game
 * Top-down 2D, 2-minute rounds, meme events, teacher AI, collectibles
 */

'use strict';

// ─────────────────────────────────────────────
//  CONSTANTS & CONFIG
// ─────────────────────────────────────────────
const CONFIG = {
  TILE:         40,       // tile size in pixels
  MAP_W:        25,       // map width in tiles
  MAP_H:        20,       // map height in tiles
  ROUND_TIME:   120,      // seconds per round
  PLAYER_SPEED: 180,      // px/s normal
  SPRINT_MULT:  1.8,
  STAMINA_MAX:  100,
  STAMINA_DRAIN: 40,      // per second while sprinting
  STAMINA_REGEN: 20,      // per second while not sprinting
  NUM_TEACHERS: 3,
  NUM_NPCS:     8,
  NUM_COINS:    18,
  EVENT_INTERVAL_MIN: 15, // seconds between events
  EVENT_INTERVAL_MAX: 30,
  EVENT_DURATION: 8,      // seconds an event lasts
  TEACHER_SPEED_BASE: 100,
  COIN_VALUE:   10,
  SCORE_TICK:   2,        // points per second survived
};

// ─────────────────────────────────────────────
//  MAP LAYOUT
//  0=floor, 1=wall, 2=exit, 3=desk, 4=locker
// ─────────────────────────────────────────────
// prettier-ignore
const MAP_TEMPLATE = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
  [1,0,3,3,0,0,1,0,3,3,0,3,3,0,1,0,3,3,0,3,3,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,3,3,0,0,1,0,3,3,0,3,3,0,1,0,3,3,0,3,3,0,0,0,1],
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
  [1,1,0,1,1,1,1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,1,1,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,4,0,0,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,1],
  [1,0,4,0,0,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,4,0,0,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,1],
  [1,0,4,0,0,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,1,0,1,1,1,1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,1,1,0,1],
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
  [1,0,3,3,0,0,1,0,3,3,0,3,3,0,1,0,3,3,0,3,3,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1],
];

// ─────────────────────────────────────────────
//  AUDIO ENGINE (Web Audio API, no files)
// ─────────────────────────────────────────────
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch(e) { this.enabled = false; }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // General tone helper
  _tone(freq, type, duration, vol=0.2, when=0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  // Coin pickup: ascending bling
  coin() {
    this._tone(800, 'sine', 0.08, 0.15);
    this._tone(1200, 'sine', 0.08, 0.12, 0.06);
  }

  // Player caught: descending doom
  caught() {
    for(let i=0;i<5;i++) {
      this._tone(400 - i*60, 'sawtooth', 0.15, 0.2, i*0.1);
    }
  }

  // Event alarm: siren sweep
  alarm() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.linearRampToValueAtTime(900, now+0.3);
    osc.frequency.linearRampToValueAtTime(600, now+0.6);
    osc.frequency.linearRampToValueAtTime(900, now+0.9);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now+1.1);
    osc.start(now); osc.stop(now+1.2);
  }

  // Sprint start: whoosh
  sprint() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate*0.1, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i] = (Math.random()*2-1) * (1 - i/data.length);
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass'; filt.frequency.value = 2000;
    src.buffer = buf; src.connect(filt); filt.connect(gain); gain.connect(this.ctx.destination);
    gain.gain.setValueAtTime(0.15, now);
    src.start(now);
  }

  // Win fanfare
  win() {
    const notes = [523,659,784,1047];
    notes.forEach((f,i) => this._tone(f,'sine',0.2,0.18,i*0.12));
  }

  // Score tick
  tick() { this._tone(440,'sine',0.04,0.05); }

  // Door creak
  door() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.linearRampToValueAtTime(80, now+0.4);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now+0.45);
    osc.start(now); osc.stop(now+0.5);
  }

  // Turbo teacher
  turbo() {
    this._tone(200,'sawtooth',0.1,0.2);
    this._tone(300,'sawtooth',0.1,0.1,0.08);
  }
}

// ─────────────────────────────────────────────
//  PARTICLE SYSTEM
// ─────────────────────────────────────────────
class ParticleSystem {
  constructor() { this.particles = []; }

  emit(x, y, count, config = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (config.speed || 60) * (0.5 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: config.decay || (0.8 + Math.random() * 0.4),
        radius: config.radius || (3 + Math.random() * 4),
        color: config.color || '#39ff14',
        emoji: config.emoji || null,
        fontSize: config.fontSize || 16,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x  += p.vx * dt;
      p.y  += p.vy * dt;
      p.vy += 60 * dt; // gravity
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  draw(ctx) {
    this.particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      if (p.emoji) {
        ctx.font = `${p.fontSize}px serif`;
        ctx.fillText(p.emoji, p.x - p.fontSize / 2, p.y + p.fontSize / 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }
}

// ─────────────────────────────────────────────
//  MEME EVENTS
// ─────────────────────────────────────────────
const MEME_EVENTS = [
  {
    id: 'fireAlarm',
    name: '🚨 FIRE ALARM!',
    desc: 'Everyone panics! Doors randomly open!',
    color: '#ff3300',
    bgTint: 'rgba(255,50,0,0.12)',
    effect: (game) => {
      game.audio.alarm();
      game.shake(8, 600);
      // Open all doors temporarily
      game.doors.forEach(d => { d.open = true; d.openTimer = 6; });
      // Panic NPCs
      game.npcs.forEach(n => { n.panic = true; n.panicTimer = 6; });
    }
  },
  {
    id: 'ohioMode',
    name: '🌀 OHIO MODE',
    desc: 'Reality breaks. Teachers speed up.',
    color: '#ff6a00',
    bgTint: 'rgba(255,106,0,0.15)',
    effect: (game) => {
      game.audio.alarm();
      game.shake(6, 400);
      game.teachers.forEach(t => { t.speedBoost = 1.6; t.speedBoostTimer = CONFIG.EVENT_DURATION; });
    }
  },
  {
    id: 'darknessMode',
    name: '🌑 DARKNESS MODE',
    desc: 'The lights go out. Move carefully.',
    color: '#222',
    bgTint: null,
    effect: (game) => {
      game.audio.door();
      game.shake(4, 300);
      game.darkMode = true;
      game.darkTimer = CONFIG.EVENT_DURATION;
    }
  },
  {
    id: 'turboTeacher',
    name: '⚡ TURBO TEACHER',
    desc: 'One teacher goes supersonic!',
    color: '#ff2d78',
    bgTint: 'rgba(255,45,120,0.12)',
    effect: (game) => {
      game.audio.turbo();
      game.shake(10, 500);
      const t = game.teachers[Math.floor(Math.random() * game.teachers.length)];
      t.turbo = true; t.turboTimer = CONFIG.EVENT_DURATION;
      t.speedBoost = 3.0; t.speedBoostTimer = CONFIG.EVENT_DURATION;
    }
  },
  {
    id: 'lavaFloor',
    name: '🌋 LAVA FLOOR!',
    desc: 'The floor is lava! Keep moving!',
    color: '#ff4500',
    bgTint: 'rgba(255,80,0,0.18)',
    effect: (game) => {
      game.audio.alarm();
      game.shake(6, 400);
      game.lavaFloor = true;
      game.lavaTimer = CONFIG.EVENT_DURATION;
    }
  },
  {
    id: 'reverseControls',
    name: '🔄 REVERSE CONTROLS',
    desc: 'Up is down. Left is right. Good luck.',
    color: '#aa00ff',
    bgTint: 'rgba(170,0,255,0.1)',
    effect: (game) => {
      game.audio.turbo();
      game.shake(5, 300);
      game.reverseControls = true;
      game.reverseTimer = CONFIG.EVENT_DURATION;
    }
  },
];

// ─────────────────────────────────────────────
//  MAIN GAME CLASS
// ─────────────────────────────────────────────
class Game {
  constructor() {
    this.canvas  = document.getElementById('gameCanvas');
    this.ctx     = this.canvas.getContext('2d');
    this.audio   = new AudioEngine();
    this.particles = new ParticleSystem();
    this.state   = 'menu'; // menu | playing | paused | gameover | win
    this.keys    = {};
    this.animId  = null;
    this.lastTime = 0;
    this.bestScore = parseInt(localStorage.getItem('seo_best') || '0');

    // Game state vars
    this.score  = 0;
    this.coins  = 0;
    this.timeLeft = CONFIG.ROUND_TIME;
    this.stamina  = CONFIG.STAMINA_MAX;
    this.isSprinting = false;

    // Map (copy of template + doors)
    this.map = [];
    this.doors = [];
    this.coinObjs = [];
    this.player  = null;
    this.teachers = [];
    this.npcs    = [];

    // Event state
    this.activeEvent = null;
    this.eventTimer  = 0;
    this.nextEventIn = this._randomEventInterval();
    this.darkMode    = false;
    this.darkTimer   = 0;
    this.lavaFloor   = false;
    this.lavaTimer   = 0;
    this.reverseControls = false;
    this.reverseTimer    = 0;
    this.bgTint = null;

    // Camera
    this.camX = 0;
    this.camY = 0;

    // Mobile joystick
    this.joystickActive = false;
    this.joystickDX = 0;
    this.joystickDY = 0;
    this.joystickOriginX = 0;
    this.joystickOriginY = 0;
    this.sprintBtnHeld = false;

    // Score tick timer
    this.scoreTick = 0;
    // Next door toggle timer
    this.doorToggleTimer = 5;

    this._initDOM();
    this._initEvents();
    this._detectMobile();
    this._resize();
  }

  // ─── DOM SETUP ──────────────────────────
  _initDOM() {
    this.bestDisplay  = document.getElementById('bestScoreDisplay');
    this.scoreDisplay = document.getElementById('scoreDisplay');
    this.coinsDisplay = document.getElementById('coinsDisplay');
    this.timerDisplay = document.getElementById('timerDisplay');
    this.staminaBar   = document.getElementById('staminaBar');
    this.eventBanner  = document.getElementById('eventBanner');
    this.bestDisplay.textContent = this.bestScore;
  }

  _initEvents() {
    // Keyboard
    window.addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (e.code === 'Space' || e.code === 'Escape') {
        if (this.state === 'playing') this._pauseGame();
        else if (this.state === 'paused') this._resumeGame();
      }
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });

    // Resize
    window.addEventListener('resize', () => this._resize());

    // Buttons
    document.getElementById('startBtn').addEventListener('click', () => this._startGame());
    document.getElementById('pauseBtn').addEventListener('click', () => this._pauseGame());
    document.getElementById('resumeBtn').addEventListener('click', () => this._resumeGame());
    document.getElementById('restartFromPauseBtn').addEventListener('click', () => this._startGame());
    document.getElementById('menuFromPauseBtn').addEventListener('click', () => this._goMenu());
    document.getElementById('retryBtn').addEventListener('click', () => this._startGame());
    document.getElementById('menuFromGameOverBtn').addEventListener('click', () => this._goMenu());
    document.getElementById('retryWinBtn').addEventListener('click', () => this._startGame());
    document.getElementById('menuFromWinBtn').addEventListener('click', () => this._goMenu());

    // Mobile joystick
    const zone = document.getElementById('joystickZone');
    zone.addEventListener('touchstart', e => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.joystickActive = true;
      this.joystickOriginX = t.clientX;
      this.joystickOriginY = t.clientY;
      this.joystickDX = 0;
      this.joystickDY = 0;
    }, {passive: false});
    zone.addEventListener('touchmove', e => {
      e.preventDefault();
      const t = e.changedTouches[0];
      const dx = t.clientX - this.joystickOriginX;
      const dy = t.clientY - this.joystickOriginY;
      const maxR = 38;
      const len = Math.hypot(dx, dy);
      this.joystickDX = len > maxR ? (dx/len) : dx/maxR;
      this.joystickDY = len > maxR ? (dy/len) : dy/maxR;
      // Update knob
      const knob = document.getElementById('joystickKnob');
      knob.style.transform = `translate(${this.joystickDX*maxR}px,${this.joystickDY*maxR}px)`;
    }, {passive: false});
    zone.addEventListener('touchend', () => {
      this.joystickActive = false;
      this.joystickDX = 0; this.joystickDY = 0;
      const knob = document.getElementById('joystickKnob');
      knob.style.transform = 'translate(0,0)';
    });

    // Sprint button
    const sprintBtn = document.getElementById('sprintBtn');
    sprintBtn.addEventListener('touchstart', e => { e.preventDefault(); this.sprintBtnHeld = true; }, {passive:false});
    sprintBtn.addEventListener('touchend',   () => { this.sprintBtnHeld = false; });

    // Canvas click to start audio
    this.canvas.addEventListener('click', () => this.audio.resume());
  }

  _detectMobile() {
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      document.body.classList.add('is-mobile');
    }
  }

  _resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  // ─── SCREEN MANAGEMENT ──────────────────
  _showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  _goMenu() {
    this.state = 'menu';
    this._stopLoop();
    this._showScreen('startScreen');
    this.bestDisplay.textContent = this.bestScore;
  }

  // ─── GAME INIT ──────────────────────────
  _startGame() {
    this.audio.init();
    this.audio.resume();

    // Reset state
    this.score    = 0;
    this.coins    = 0;
    this.timeLeft = CONFIG.ROUND_TIME;
    this.stamina  = CONFIG.STAMINA_MAX;
    this.scoreTick = 0;
    this.activeEvent = null;
    this.eventTimer  = 0;
    this.nextEventIn = this._randomEventInterval();
    this.darkMode    = false;
    this.lavaFloor   = false;
    this.reverseControls = false;
    this.bgTint = null;
    this.doorToggleTimer = 5 + Math.random()*5;
    this.particles = new ParticleSystem();

    this._buildMap();
    this._spawnPlayer();
    this._spawnTeachers();
    this._spawnNPCs();
    this._spawnCoins();

    this.state = 'playing';
    this._showScreen('gameScreen');
    this._startLoop();
  }

  _buildMap() {
    this.map = MAP_TEMPLATE.map(row => [...row]);
    this.doors = [];

    // Create dynamic doors at certain wall gaps
    const doorPositions = [
      {col:2, row:6}, {col:8, row:6}, {col:13,row:6}, {col:17,row:6},
      {col:2, row:14},{col:8,row:14}, {col:13,row:14},{col:17,row:14},
    ];
    doorPositions.forEach(pos => {
      if (pos.row < this.map.length && pos.col < this.map[0].length) {
        this.doors.push({
          col: pos.col, row: pos.row,
          open: Math.random() > 0.5,
          openTimer: 0,
          toggleCooldown: 3 + Math.random() * 5,
        });
        // Make the map tile a passable floor for these cells
        this.map[pos.row][pos.col] = 0;
      }
    });
  }

  _spawnPlayer() {
    this.player = {
      x: 2 * CONFIG.TILE + CONFIG.TILE/2,
      y: 1 * CONFIG.TILE + CONFIG.TILE/2,
      w: 28, h: 28,
      vx: 0, vy: 0,
      color: '#39ff14',
      facing: 'down',
      walkAnim: 0,
    };
    this._centerCamera();
  }

  _spawnTeachers() {
    this.teachers = [];
    const spawnPoints = [
      {col:22, row:1}, {col:12, row:10}, {col:22, row:18},
    ];
    spawnPoints.forEach((sp, i) => {
      this.teachers.push({
        x: sp.col * CONFIG.TILE + CONFIG.TILE/2,
        y: sp.row * CONFIG.TILE + CONFIG.TILE/2,
        w: 30, h: 30,
        vx: 0, vy: 0,
        color: i===0 ? '#ff2d78' : i===1 ? '#ff6a00' : '#ff0066',
        state: 'patrol',          // patrol | chase
        patrolTarget: null,
        patrolTimer: 0,
        chasePlayer: false,
        speedBoost: 1,
        speedBoostTimer: 0,
        turbo: false,
        turboTimer: 0,
        facing: 'left',
        walkAnim: 0,
        sightRange: 200,
        emoji: i===0 ? '👨‍🏫' : i===1 ? '👩‍🏫' : '🧑‍🏫',
      });
    });
  }

  _spawnNPCs() {
    this.npcs = [];
    const floorCells = this._getFloorCells();
    for (let i = 0; i < CONFIG.NUM_NPCS; i++) {
      const cell = floorCells[Math.floor(Math.random() * floorCells.length)];
      const emojis = ['🧑','👧','👦','🧒','👩','🏃','🤓','😎'];
      this.npcs.push({
        x: cell.col * CONFIG.TILE + CONFIG.TILE/2,
        y: cell.row * CONFIG.TILE + CONFIG.TILE/2,
        w: 22, h: 22,
        vx: 0, vy: 0,
        moveTimer: Math.random() * 2,
        targetX: 0, targetY: 0,
        panic: false,
        panicTimer: 0,
        emoji: emojis[i % emojis.length],
        walkAnim: 0,
        speed: 60 + Math.random()*40,
      });
    }
  }

  _spawnCoins() {
    this.coinObjs = [];
    const floorCells = this._getFloorCells();
    // Shuffle
    for (let i = floorCells.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [floorCells[i], floorCells[j]] = [floorCells[j], floorCells[i]];
    }
    for (let i = 0; i < Math.min(CONFIG.NUM_COINS, floorCells.length); i++) {
      const cell = floorCells[i];
      // Don't spawn near player start
      if (cell.col < 4 && cell.row < 4) continue;
      this.coinObjs.push({
        x: cell.col * CONFIG.TILE + CONFIG.TILE/2,
        y: cell.row * CONFIG.TILE + CONFIG.TILE/2,
        radius: 7,
        collected: false,
        bobOffset: Math.random() * Math.PI * 2,
      });
    }
  }

  _getFloorCells() {
    const cells = [];
    for (let row = 0; row < CONFIG.MAP_H; row++) {
      for (let col = 0; col < CONFIG.MAP_W; col++) {
        if (this.map[row][col] === 0) cells.push({row, col});
      }
    }
    return cells;
  }

  // ─── GAME LOOP ──────────────────────────
  _startLoop() {
    this.lastTime = performance.now();
    const loop = (now) => {
      this.animId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05); // cap at 50ms
      this.lastTime = now;
      if (this.state === 'playing') {
        this._update(dt);
        this._draw();
      }
    };
    this.animId = requestAnimationFrame(loop);
  }

  _stopLoop() {
    if (this.animId) { cancelAnimationFrame(this.animId); this.animId = null; }
  }

  _pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.getElementById('pauseScreen').classList.add('active');
  }
  _resumeGame() {
    if (this.state !== 'paused') return;
    document.getElementById('pauseScreen').classList.remove('active');
    this.lastTime = performance.now();
    this.state = 'playing';
  }

  // ─── UPDATE ─────────────────────────────
  _update(dt) {
    this._updateTimer(dt);
    this._updateEvents(dt);
    this._updatePlayer(dt);
    this._updateTeachers(dt);
    this._updateNPCs(dt);
    this._updateCoins();
    this._updateCamera();
    this._updateDoors(dt);
    this._updateScore(dt);
    this.particles.update(dt);
    this._updateHUD();
  }

  _updateTimer(dt) {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this._gameOver('Time\'s up! The bell rang without you... 😔', '⏰');
    }
  }

  _updateScore(dt) {
    this.scoreTick += dt;
    if (this.scoreTick >= 1) {
      this.score += CONFIG.SCORE_TICK;
      this.scoreTick -= 1;
    }
  }

  _updateEvents(dt) {
    // Count down to next event
    this.nextEventIn -= dt;
    if (this.nextEventIn <= 0) {
      this._triggerRandomEvent();
      this.nextEventIn = this._randomEventInterval();
    }

    // Active event timer
    if (this.activeEvent) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this._endEvent();
      }
    }

    // Special effect timers
    if (this.darkMode)          { this.darkTimer   -= dt; if(this.darkTimer<=0)  { this.darkMode=false; } }
    if (this.lavaFloor)         { this.lavaTimer   -= dt; if(this.lavaTimer<=0)  { this.lavaFloor=false; } }
    if (this.reverseControls)   { this.reverseTimer -= dt; if(this.reverseTimer<=0) { this.reverseControls=false; } }

    // Lava floor damage
    if (this.lavaFloor && !this._playerMoving()) {
      this.score = Math.max(0, this.score - 5 * dt);
    }

    // Teacher speed boosts
    this.teachers.forEach(t => {
      if (t.speedBoostTimer > 0) {
        t.speedBoostTimer -= dt;
        if (t.speedBoostTimer <= 0) { t.speedBoost = 1; t.turbo = false; }
      }
    });
    this.npcs.forEach(n => {
      if (n.panicTimer > 0) { n.panicTimer -= dt; if(n.panicTimer<=0) n.panic=false; }
    });
  }

  _playerMoving() {
    return Math.abs(this.player.vx) > 5 || Math.abs(this.player.vy) > 5;
  }

  _triggerRandomEvent() {
    const evt = MEME_EVENTS[Math.floor(Math.random() * MEME_EVENTS.length)];
    this.activeEvent = evt;
    this.eventTimer  = CONFIG.EVENT_DURATION;
    evt.effect(this);
    this.bgTint = evt.bgTint;
    // Show banner
    this.eventBanner.textContent = evt.name;
    this.eventBanner.style.color = evt.color;
    this.eventBanner.style.textShadow = `0 0 20px ${evt.color}`;
    this.eventBanner.style.opacity = '1';
    setTimeout(() => { this.eventBanner.style.opacity = '0'; }, 3000);
  }

  _endEvent() {
    this.activeEvent = null;
    this.bgTint = null;
    // Reset per-event effects that aren't tracked by separate timers
    this.teachers.forEach(t => { if(!t.turbo) { t.speedBoost=1; } });
  }

  _randomEventInterval() {
    return CONFIG.EVENT_INTERVAL_MIN + Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
  }

  _updatePlayer(dt) {
    const p = this.player;

    // Input
    let dx = 0, dy = 0;

    if (this.joystickActive) {
      dx = this.joystickDX;
      dy = this.joystickDY;
    } else {
      if (this.keys['ArrowLeft']  || this.keys['KeyA']) dx -= 1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) dx += 1;
      if (this.keys['ArrowUp']    || this.keys['KeyW']) dy -= 1;
      if (this.keys['ArrowDown']  || this.keys['KeyS']) dy += 1;
    }

    // Reverse controls event
    if (this.reverseControls) { dx = -dx; dy = -dy; }

    // Normalize diagonal
    const len = Math.hypot(dx, dy);
    if (len > 0) { dx /= len; dy /= len; }

    // Sprint
    const wantSprint = this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.keys['Space'] || this.sprintBtnHeld;
    if (wantSprint && this.stamina > 0 && len > 0) {
      this.isSprinting = true;
      this.stamina -= CONFIG.STAMINA_DRAIN * dt;
      if (this.stamina <= 0) this.stamina = 0;
    } else {
      this.isSprinting = false;
      if (this.stamina < CONFIG.STAMINA_MAX) {
        this.stamina += CONFIG.STAMINA_REGEN * dt;
        if (this.stamina > CONFIG.STAMINA_MAX) this.stamina = CONFIG.STAMINA_MAX;
      }
    }

    const speed = CONFIG.PLAYER_SPEED * (this.isSprinting ? CONFIG.SPRINT_MULT : 1);
    p.vx = dx * speed;
    p.vy = dy * speed;

    // Walk anim
    if (len > 0) {
      p.walkAnim += dt * 8;
      if      (dx >  0.3) p.facing = 'right';
      else if (dx < -0.3) p.facing = 'left';
      else if (dy < -0.3) p.facing = 'up';
      else if (dy >  0.3) p.facing = 'down';
    }

    this._moveEntity(p, dt);

    // Check exit
    const col = Math.floor(p.x / CONFIG.TILE);
    const row = Math.floor(p.y / CONFIG.TILE);
    if (row >= 0 && row < CONFIG.MAP_H && col >= 0 && col < CONFIG.MAP_W) {
      if (this.map[row][col] === 2) {
        this._win();
      }
    }
  }

  _updateTeachers(dt) {
    this.teachers.forEach(t => {
      const speed = CONFIG.TEACHER_SPEED_BASE * (t.speedBoost || 1);

      // Can see player?
      const dist = Math.hypot(t.x - this.player.x, t.y - this.player.y);
      const los  = this._hasLineOfSight(t, this.player);

      if (dist < t.sightRange && (los || t.chasePlayer)) {
        t.state = 'chase';
        t.chasePlayer = true;
        // If turbo and close enough — caught!
        if (dist < 22) { this._caught(t); return; }
      } else if (dist > t.sightRange * 1.5) {
        t.chasePlayer = false;
        t.state = 'patrol';
      }

      let dx = 0, dy = 0;

      if (t.state === 'chase') {
        dx = this.player.x - t.x;
        dy = this.player.y - t.y;
        const d = Math.hypot(dx, dy);
        if (d > 0) { dx/=d; dy/=d; }
      } else {
        // Patrol: random target
        t.patrolTimer -= dt;
        if (!t.patrolTarget || t.patrolTimer <= 0) {
          const cells = this._getFloorCells();
          const cell = cells[Math.floor(Math.random() * cells.length)];
          t.patrolTarget = {
            x: cell.col * CONFIG.TILE + CONFIG.TILE/2,
            y: cell.row * CONFIG.TILE + CONFIG.TILE/2,
          };
          t.patrolTimer = 3 + Math.random() * 4;
        }
        const tdx = t.patrolTarget.x - t.x;
        const tdy = t.patrolTarget.y - t.y;
        const td  = Math.hypot(tdx, tdy);
        if (td > 8) { dx=tdx/td; dy=tdy/td; }
        else t.patrolTimer = 0;
      }

      t.vx = dx * speed;
      t.vy = dy * speed;
      t.walkAnim += dt * 6;
      if      (dx >  0.3) t.facing = 'right';
      else if (dx < -0.3) t.facing = 'left';
      else if (dy < -0.3) t.facing = 'up';
      else if (dy >  0.3) t.facing = 'down';

      this._moveEntity(t, dt);

      // Collision check with player again after move
      if (Math.hypot(t.x - this.player.x, t.y - this.player.y) < 22) {
        this._caught(t);
      }
    });
  }

  _hasLineOfSight(from, to) {
    const steps = 20;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const col = Math.floor(x / CONFIG.TILE);
      const row = Math.floor(y / CONFIG.TILE);
      if (row < 0 || row >= CONFIG.MAP_H || col < 0 || col >= CONFIG.MAP_W) return false;
      const tile = this.map[row][col];
      if (tile === 1 || tile === 3 || tile === 4) {
        // Check if there's a door here that's closed
        const door = this.doors.find(d => d.col===col && d.row===row);
        if (door && !door.open) return false;
        if (!door) return false;
      }
    }
    return true;
  }

  _updateNPCs(dt) {
    this.npcs.forEach(n => {
      n.moveTimer -= dt;
      if (n.panic) {
        // Run random direction fast
        if (n.moveTimer <= 0) {
          const angle = Math.random() * Math.PI * 2;
          n.targetX = n.x + Math.cos(angle) * 120;
          n.targetY = n.y + Math.sin(angle) * 120;
          n.moveTimer = 0.5 + Math.random() * 0.5;
        }
      } else if (n.moveTimer <= 0) {
        const cells = this._getFloorCells();
        const cell  = cells[Math.floor(Math.random() * cells.length)];
        n.targetX = cell.col * CONFIG.TILE + CONFIG.TILE/2;
        n.targetY = cell.row * CONFIG.TILE + CONFIG.TILE/2;
        n.moveTimer = 2 + Math.random() * 4;
      }

      const dx = n.targetX - n.x;
      const dy = n.targetY - n.y;
      const d  = Math.hypot(dx, dy);
      if (d > 6) {
        const spd = n.panic ? n.speed * 2 : n.speed;
        n.vx = (dx/d) * spd;
        n.vy = (dy/d) * spd;
        n.walkAnim += dt * 7;
      } else {
        n.vx = 0; n.vy = 0;
      }

      this._moveEntity(n, dt);
    });
  }

  _updateCoins() {
    const p = this.player;
    this.coinObjs.forEach(c => {
      if (c.collected) return;
      if (Math.hypot(c.x - p.x, c.y - p.y) < 20 + c.radius) {
        c.collected = true;
        this.coins++;
        this.score += CONFIG.COIN_VALUE;
        this.audio.coin();
        this.particles.emit(c.x - this.camX, c.y - this.camY, 8, {
          color: '#ffe600',
          speed: 100,
          decay: 1.2,
          radius: 4,
        });
      }
    });
  }

  _updateCamera() {
    const targetX = this.player.x - this.canvas.width  / 2;
    const targetY = this.player.y - this.canvas.height / 2;
    const mapPxW  = CONFIG.MAP_W * CONFIG.TILE;
    const mapPxH  = CONFIG.MAP_H * CONFIG.TILE;
    this.camX = Math.max(0, Math.min(targetX, mapPxW  - this.canvas.width));
    this.camY = Math.max(0, Math.min(targetY, mapPxH  - this.canvas.height));
    // Smooth follow
    this.camX = this.camX || 0;
    this.camY = this.camY || 0;
  }

  _centerCamera() {
    const targetX = this.player.x - this.canvas.width  / 2;
    const targetY = this.player.y - this.canvas.height / 2;
    const mapPxW  = CONFIG.MAP_W * CONFIG.TILE;
    const mapPxH  = CONFIG.MAP_H * CONFIG.TILE;
    this.camX = Math.max(0, Math.min(targetX, mapPxW  - this.canvas.width));
    this.camY = Math.max(0, Math.min(targetY, mapPxH  - this.canvas.height));
  }

  _updateDoors(dt) {
    this.doorToggleTimer -= dt;
    if (this.doorToggleTimer <= 0) {
      // Toggle a random door
      if (this.doors.length > 0 && !this.activeEvent) {
        const d = this.doors[Math.floor(Math.random() * this.doors.length)];
        d.open = !d.open;
        this.audio.door();
      }
      this.doorToggleTimer = 4 + Math.random() * 6;
    }
    // Open timers for fire alarm
    this.doors.forEach(d => {
      if (d.openTimer > 0) {
        d.openTimer -= dt;
        if (d.openTimer <= 0) d.open = false;
      }
    });
  }

  _updateHUD() {
    this.scoreDisplay.textContent = Math.floor(this.score);
    this.coinsDisplay.textContent = this.coins;

    const mins = Math.floor(this.timeLeft / 60);
    const secs = Math.floor(this.timeLeft % 60);
    this.timerDisplay.textContent = `${mins}:${secs.toString().padStart(2,'0')}`;
    this.timerDisplay.classList.toggle('danger', this.timeLeft < 20);

    const pct = (this.stamina / CONFIG.STAMINA_MAX) * 100;
    this.staminaBar.style.width = pct + '%';
    this.staminaBar.classList.toggle('low', this.stamina < 30);
  }

  // ─── MOVEMENT / COLLISION ────────────────
  _moveEntity(e, dt) {
    const newX = e.x + e.vx * dt;
    const newY = e.y + e.vy * dt;

    if (!this._isBlocked(newX, e.y, e)) e.x = newX;
    if (!this._isBlocked(e.x, newY, e)) e.y = newY;

    // Clamp to map
    const hw = e.w / 2, hh = e.h / 2;
    e.x = Math.max(hw, Math.min(CONFIG.MAP_W * CONFIG.TILE - hw, e.x));
    e.y = Math.max(hh, Math.min(CONFIG.MAP_H * CONFIG.TILE - hh, e.y));
  }

  _isBlocked(x, y, e) {
    const hw = e.w / 2 - 2;
    const hh = e.h / 2 - 2;
    const corners = [
      {x: x - hw, y: y - hh},
      {x: x + hw, y: y - hh},
      {x: x - hw, y: y + hh},
      {x: x + hw, y: y + hh},
    ];
    return corners.some(c => {
      const col = Math.floor(c.x / CONFIG.TILE);
      const row = Math.floor(c.y / CONFIG.TILE);
      if (row < 0 || row >= CONFIG.MAP_H || col < 0 || col >= CONFIG.MAP_W) return true;
      const tile = this.map[row][col];
      if (tile === 1 || tile === 3 || tile === 4) {
        // Door here?
        const door = this.doors.find(d => d.col===col && d.row===row);
        if (door) return !door.open; // blocked if closed
        return true;
      }
      return false;
    });
  }

  // ─── DRAW ───────────────────────────────
  _draw() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const time = performance.now() / 1000;

    ctx.clearRect(0, 0, W, H);

    // BG
    ctx.fillStyle = '#111118';
    ctx.fillRect(0, 0, W, H);

    // World space
    ctx.save();
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    this._drawMap(ctx, time);
    this._drawCoins(ctx, time);
    this._drawNPCs(ctx, time);
    this._drawTeachers(ctx, time);
    this._drawPlayer(ctx, time);

    ctx.restore();

    // Dark mode overlay (canvas space, with flashlight)
    if (this.darkMode) {
      this._drawDarkOverlay(ctx, W, H);
    }

    // BG tint overlay
    if (this.bgTint) {
      ctx.fillStyle = this.bgTint;
      ctx.fillRect(0, 0, W, H);
    }

    // Lava floor animated lines
    if (this.lavaFloor) {
      this._drawLavaOverlay(ctx, W, H, time);
    }

    // Particles (screen space)
    this.particles.draw(ctx);
  }

  _drawMap(ctx, time) {
    const T = CONFIG.TILE;
    // Only draw visible tiles
    const startCol = Math.max(0, Math.floor(this.camX / T) - 1);
    const startRow = Math.max(0, Math.floor(this.camY / T) - 1);
    const endCol   = Math.min(CONFIG.MAP_W, startCol + Math.ceil(this.canvas.width / T) + 2);
    const endRow   = Math.min(CONFIG.MAP_H, startRow + Math.ceil(this.canvas.height / T) + 2);

    for (let row = startRow; row < endRow; row++) {
      for (let col = startCol; col < endCol; col++) {
        const tile = this.map[row][col];
        const px = col * T, py = row * T;

        if (tile === 1) {
          // Wall
          ctx.fillStyle = '#1e1e30';
          ctx.fillRect(px, py, T, T);
          ctx.fillStyle = '#2a2a44';
          ctx.fillRect(px+1, py+1, T-2, T-2);
          // Grid line
          ctx.strokeStyle = 'rgba(100,100,180,0.15)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, T, T);
        } else if (tile === 0) {
          // Floor
          ctx.fillStyle = '#16161f';
          ctx.fillRect(px, py, T, T);
          // Subtle grid
          ctx.strokeStyle = 'rgba(255,255,255,0.03)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(px, py, T, T);
        } else if (tile === 2) {
          // Exit door — glowing green
          const glow = 0.6 + 0.4 * Math.sin(time * 4);
          ctx.fillStyle = '#16161f';
          ctx.fillRect(px, py, T, T);
          const grad = ctx.createRadialGradient(px+T/2, py+T/2, 2, px+T/2, py+T/2, T*0.8);
          grad.addColorStop(0, `rgba(57,255,20,${glow})`);
          grad.addColorStop(1, 'rgba(57,255,20,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(px, py, T, T);
          ctx.fillStyle = `rgba(57,255,20,${0.5+0.3*Math.sin(time*6)})`;
          ctx.font = '22px serif';
          ctx.textAlign = 'center';
          ctx.fillText('🚪', px + T/2, py + T/2 + 8);
        } else if (tile === 3) {
          // Desk
          ctx.fillStyle = '#2a1f12';
          ctx.fillRect(px+2, py+4, T-4, T-8);
          ctx.fillStyle = '#3d2b18';
          ctx.fillRect(px+3, py+5, T-6, T-12);
        } else if (tile === 4) {
          // Locker
          ctx.fillStyle = '#1a2535';
          ctx.fillRect(px+4, py+2, T-8, T-4);
          ctx.strokeStyle = '#2a3f5f';
          ctx.lineWidth = 1;
          ctx.strokeRect(px+4, py+2, T-8, T-4);
          ctx.fillStyle = '#2a3f5f';
          ctx.beginPath();
          ctx.arc(px + T/2, py + T*0.55, 2, 0, Math.PI*2);
          ctx.fill();
        }

        // Check doors on this tile
        const door = this.doors.find(d => d.col===col && d.row===row);
        if (door) {
          if (!door.open) {
            ctx.fillStyle = '#5c3a1e';
            ctx.fillRect(px+6, py, T-12, T);
            ctx.strokeStyle = '#8b5a2b';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(px+6, py, T-12, T);
          } else {
            // Open door indicator
            ctx.fillStyle = 'rgba(139,90,43,0.3)';
            ctx.fillRect(px, py, 6, T);
            ctx.fillRect(px+T-6, py, 6, T);
          }
        }
      }
    }
  }

  _drawCoins(ctx, time) {
    this.coinObjs.forEach(c => {
      if (c.collected) return;
      const bob = Math.sin(time * 3 + c.bobOffset) * 3;
      ctx.save();
      ctx.shadowColor = '#ffe600';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffe600';
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffcc00';
      ctx.beginPath();
      ctx.arc(c.x - 1, c.y + bob - 1, c.radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  _drawPlayer(ctx, time) {
    const p = this.player;
    const bob = Math.sin(p.walkAnim * 1.5) * 2;

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Sprint trail
    if (this.isSprinting) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#39ff14';
      ctx.beginPath();
      ctx.ellipse(0, 4, 10, 5, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Shadow
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, 12, 10, 4, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Body glow (neon)
    ctx.shadowColor = '#39ff14';
    ctx.shadowBlur = this.isSprinting ? 20 : 10;

    // Draw emoji player
    ctx.font = '28px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const flip = p.facing === 'left' ? -1 : 1;
    ctx.scale(flip, 1);
    ctx.fillText('🏃', 0, 0);

    ctx.restore();
  }

  _drawTeachers(ctx, time) {
    this.teachers.forEach(t => {
      const bob = Math.sin(t.walkAnim * 1.2) * 1.5;
      ctx.save();
      ctx.translate(t.x, t.y + bob);

      // Turbo aura
      if (t.turbo) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 15);
        ctx.globalAlpha = pulse * 0.4;
        ctx.fillStyle = '#ff2d78';
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Shadow
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(0, 14, 12, 4, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Glow when chasing
      ctx.shadowColor = t.chasePlayer ? '#ff2d78' : '#ff6a00';
      ctx.shadowBlur  = t.chasePlayer ? 20 : 6;

      ctx.font = '30px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const flip = t.facing === 'left' ? -1 : 1;
      ctx.scale(flip, 1);
      ctx.fillText(t.emoji, 0, 0);

      // "!" when chasing
      if (t.chasePlayer) {
        ctx.scale(flip, 1); // un-flip for text
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = '#ff2d78';
        ctx.shadowColor = '#ff2d78';
        ctx.shadowBlur = 10;
        ctx.fillText('!', 0, -22);
      }

      ctx.restore();
    });
  }

  _drawNPCs(ctx, time) {
    this.npcs.forEach(n => {
      const bob = Math.sin(n.walkAnim * 1.5) * 1.5;
      ctx.save();
      ctx.translate(n.x, n.y + bob);
      ctx.font = '22px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (n.panic) {
        ctx.shadowColor = '#ff6a00';
        ctx.shadowBlur = 8;
      }
      ctx.fillText(n.emoji, 0, 0);
      if (n.panic) {
        ctx.font = '12px serif';
        ctx.fillText('😱', 8, -12);
      }
      ctx.restore();
    });
  }

  _drawDarkOverlay(ctx, W, H) {
    // Flashlight effect — radial gradient from player screen position
    const px = this.player.x - this.camX;
    const py = this.player.y - this.camY;
    const radius = 120;
    const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  _drawLavaOverlay(ctx, W, H, time) {
    ctx.save();
    ctx.globalAlpha = 0.15 + 0.05 * Math.sin(time * 5);
    for (let y = 0; y < H; y += 40) {
      const shift = Math.sin(time * 2 + y * 0.05) * 20;
      const grad = ctx.createLinearGradient(shift, y, shift + W, y + 20);
      grad.addColorStop(0, 'rgba(255,80,0,0)');
      grad.addColorStop(0.5, 'rgba(255,80,0,0.8)');
      grad.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, W, 8);
    }
    ctx.restore();
  }

  // ─── GAME OUTCOMES ──────────────────────
  _caught(teacher) {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    this.audio.caught();
    this.shake(15, 700);
    this.particles.emit(
      this.player.x - this.camX,
      this.player.y - this.camY,
      20,
      { emoji: '😭', speed: 80, decay: 0.5, fontSize: 18 }
    );
    setTimeout(() => this._showGameOver('😭', 'CAUGHT!', `${teacher.emoji} The teacher got you!`), 400);
  }

  _win() {
    if (this.state !== 'playing') return;
    this.state = 'win';
    this.audio.win();
    this.shake(6, 400);
    // Fireworks
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        this.particles.emit(
          Math.random() * this.canvas.width,
          Math.random() * this.canvas.height * 0.6,
          15,
          { emoji: ['🎉','⭐','✨'][Math.floor(Math.random()*3)], speed: 120, decay: 0.4, fontSize: 20 }
        );
      }, i * 150);
    }
    setTimeout(() => this._showWin(), 300);
  }

  _gameOver(reason, icon) {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    this.audio.caught();
    this.shake(12, 600);
    this._showGameOver(icon || '⏰', 'TIME\'S UP!', reason);
  }

  _showGameOver(icon, title, reason) {
    const finalScore = Math.floor(this.score);
    const isNew = finalScore > this.bestScore;
    if (isNew) { this.bestScore = finalScore; localStorage.setItem('seo_best', this.bestScore); }
    document.getElementById('gameOverIcon').textContent = icon;
    document.getElementById('gameOverTitle').textContent = title;
    document.getElementById('gameOverReason').textContent = reason;
    document.getElementById('finalScore').textContent = finalScore;
    document.getElementById('finalCoins').textContent = this.coins;
    document.getElementById('finalBest').textContent = this.bestScore;
    document.getElementById('newRecord').style.display = isNew ? 'block' : 'none';
    document.getElementById('gameOverScreen').classList.add('active');
  }

  _showWin() {
    const finalScore = Math.floor(this.score) + this.coins * 5 + Math.floor(this.timeLeft) * 3;
    const isNew = finalScore > this.bestScore;
    if (isNew) { this.bestScore = finalScore; localStorage.setItem('seo_best', this.bestScore); }
    document.getElementById('winScore').textContent  = finalScore;
    document.getElementById('winCoins').textContent  = this.coins;
    document.getElementById('winTimeLeft').textContent = Math.floor(this.timeLeft) + 's';
    document.getElementById('winNewRecord').style.display = isNew ? 'block' : 'none';
    document.getElementById('winScreen').classList.add('active');
  }

  // ─── SCREEN SHAKE ────────────────────────
  shake(intensity, durationMs) {
    const gameScreen = document.getElementById('gameScreen');
    gameScreen.classList.remove('shake');
    void gameScreen.offsetWidth; // reflow
    gameScreen.style.setProperty('--shake-intensity', `${intensity}px`);
    gameScreen.classList.add('shake');
    setTimeout(() => gameScreen.classList.remove('shake'), durationMs);
  }
}

// ─────────────────────────────────────────────
//  BOOT
// ─────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();

  // Prevent context menu on long-press (mobile)
  window.addEventListener('contextmenu', e => e.preventDefault());

  // Expose globally for debugging
  window._game = game;

  console.log('%c🏫 School Escape Online', 'color:#39ff14;font-size:20px;font-weight:bold');
  console.log('%cLoaded. Have fun!', 'color:#888;font-size:12px');
});
