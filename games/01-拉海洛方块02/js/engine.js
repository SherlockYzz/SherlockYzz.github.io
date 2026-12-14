/**
 * ❄️ Lahairo Blocks 02 (拉海洛方块·下落重力版) - 核心引擎
 * 严守规范：下落重力系统、左右平移、90°旋转、水平/垂直翻转(大小形状不变)、落点虚影、暂存Hold与全端自适应
 */
(function(window) {
    'use strict';

    // 核心形状库
    const PIECE_SHAPES = [
        { name: 'I', matrix: [[1, 1, 1, 1]], color: '#00f0ff' },
        { name: 'O', matrix: [[1, 1], [1, 1]], color: '#fbbf24' },
        { name: 'T', matrix: [[1, 1, 1], [0, 1, 0]], color: '#a855f7' },
        { name: 'S', matrix: [[0, 1, 1], [1, 1, 0]], color: '#10b981' },
        { name: 'Z', matrix: [[1, 1, 0], [0, 1, 1]], color: '#f43f5e' },
        { name: 'J', matrix: [[1, 0, 0], [1, 1, 1]], color: '#38bdf8' },
        { name: 'L', matrix: [[0, 0, 1], [1, 1, 1]], color: '#f97316' },
        { name: 'C', matrix: [[1, 1], [1, 0]], color: '#ec4899' } // 拉海洛特色小角块
    ];

    class LahairoFallingGame {
        constructor() {
            this.COLS = 10;
            this.ROWS = 20;

            this.board = Array(this.ROWS).fill(null).map(() => Array(this.COLS).fill(null));
            this.score = 0;
            this.highScore = Number(window.SafeStorage.get('lahairo_falling_high_score', 0)) || 0;
            this.linesCleared = 0;
            this.level = 1;
            this.combo = 0;

            this.isGameOver = false;
            this.isPaused = false;
            this.canHold = true;

            // 游戏模式：'standard' (Lv.1, 1.0x) | 'turbo' (Lv.5, 1.5x)
            this.mode = 'standard';
            this.scoreMultiplier = 1;

            this.currentPiece = null;
            this.pieceX = 0;
            this.pieceY = 0;
            this.pieceBag = [];
            this.nextQueue = [];
            this.nextPiece = null;
            this.heldPiece = null;

            // 重力下落定时器
            this.dropInterval = 800; // ms
            this.lastDropTime = 0;
            this.lockDelay = 500;
            this.lockTimer = 0;
            this.lockResetCount = 0;
            this.maxLockResets = 15;
            this.lowestY = 0;

            this.particles = [];
            this.dropTrails = [];
            this.clearBeams = [];
            this.floatingTexts = [];
            this.lockFlashes = [];
            this.shake = { intensity: 0, duration: 0, startTime: 0 };
            this._comboBannerTimer = null;
            this._repeatTimers = new Map();
            this._lastDisplayedScore = 0;

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('lahairo-blocks-02');
            this.highScore = Math.max(
                Number(window.SafeStorage.get('lahairo_falling_high_score', 0)) || 0,
                this.bridge.getHighScore()
            );
            this._pausedByHelp = false;
            this.bridge.bindGame(this);

            this.canvas = document.getElementById('well-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.nextCanvas = document.getElementById('next-canvas');
            this.nextCtx = this.nextCanvas.getContext('2d');
            this.nextSubCanvases = [
                document.getElementById('next-canvas-1'),
                document.getElementById('next-canvas-2')
            ];
            this.nextSubCtxs = this.nextSubCanvases.map(c => c ? c.getContext('2d') : null);
            this.holdCanvas = document.getElementById('hold-canvas');
            this.holdCtx = this.holdCanvas.getContext('2d');

            this._initDPI();
            this._bindEvents();
            this.restart();
            this._startLoop();

            this.bridge.emit('ON_READY', { game: 'lahairo-blocks-02' });
        }

        _initDPI() {
            const dpr = window.devicePixelRatio || 1;
            const wellBox = this.canvas.parentElement;
            const playArea = wellBox?.parentElement;
            let w = 240;
            let h = 480;
            if (playArea) {
                const areaRect = playArea.getBoundingClientRect();
                const sidePanels = playArea.querySelectorAll('.side-panel');
                let sideW = 0;
                sidePanels.forEach(p => { sideW += p.getBoundingClientRect().width; });
                const availW = Math.max(120, areaRect.width - sideW - 24);
                const availH = Math.max(240, Math.min(520, areaRect.height - 4));
                const cellPx = Math.max(10, Math.floor(Math.min(availW / this.COLS, availH / this.ROWS)));
                w = cellPx * this.COLS;
                h = cellPx * this.ROWS;
                wellBox.style.width = `${w}px`;
                wellBox.style.height = `${h}px`;
            } else {
                const rect = this.canvas.getBoundingClientRect();
                w = rect.width > 0 ? rect.width : (this.canvas.clientWidth || 240);
                h = rect.height > 0 ? rect.height : (this.canvas.clientHeight || 480);
            }
            this.canvas.width = w * dpr;
            this.canvas.height = h * dpr;
            this.dpr = dpr;
            this.cellSize = this.canvas.width / this.COLS;

            // 侧边主预览 Canvas DPI
            [this.nextCanvas, this.holdCanvas].forEach(cvs => {
                if (!cvs) return;
                cvs.width = 58 * dpr;
                cvs.height = 52 * dpr;
            });
            // 侧边后续 2 联紧凑预览 Canvas DPI
            this.nextSubCanvases.forEach(cvs => {
                if (!cvs) return;
                cvs.width = 54 * dpr;
                cvs.height = 36 * dpr;
            });

            if (this.nextQueue && this.nextQueue.length > 0) {
                this._renderSidePanels();
            }
        }

        _computeDropInterval(level) {
            if (this.mode === 'turbo') {
                return Math.max(105, 420 - Math.max(0, level - 5) * 42);
            }
            return Math.max(140, 800 - (level - 1) * 65);
        }

        setMode(mode, notify = true) {
            const nextMode = mode === 'turbo' ? 'turbo' : 'standard';
            const changed = this.mode !== nextMode;
            this.mode = nextMode;
            this.scoreMultiplier = nextMode === 'turbo' ? 1.5 : 1;

            document.getElementById('btn-mode-standard')?.classList.toggle('active', nextMode === 'standard');
            document.getElementById('btn-mode-turbo')?.classList.toggle('active', nextMode === 'turbo');
            document.getElementById('score-mult-tag')?.classList.toggle('visible', nextMode === 'turbo');

            if (changed) {
                this.audio.playModeSwitch(nextMode === 'turbo');
                this.restart();
                if (notify) {
                    if (nextMode === 'turbo') {
                        this.bridge.toast('⚡ 极速模式 · 起始 Lv.5 · 积分 1.5x', 'amber', 2200);
                    } else {
                        this.bridge.toast('❄️ 标准模式 · 起始 Lv.1 · 积分 1.0x', 'cyan', 1900);
                    }
                }
            }
        }

        restart() {
            this.board = Array(this.ROWS).fill(null).map(() => Array(this.COLS).fill(null));
            this.score = 0;
            this.linesCleared = 0;
            this.level = this.mode === 'turbo' ? 5 : 1;
            this.combo = 0;
            this.isGameOver = false;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.canHold = true;
            this.heldPiece = null;
            this.particles = [];
            this.dropTrails = [];
            this.clearBeams = [];
            this.floatingTexts = [];
            this.lockFlashes = [];
            this._lastDisplayedScore = 0;
            this._clearAllRepeats();
            clearTimeout(this._comboBannerTimer);
            const banner = document.getElementById('combo-banner');
            if (banner) banner.classList.remove('show', 'tetra', 'combo');
            this.dropInterval = this._computeDropInterval(this.level);
            this.lastDropTime = performance.now();

            this.pieceBag = [];
            this.nextQueue = [];
            this._refillNextQueue();
            this._spawnPiece();
            this._syncHoldVisual();
            this._updateScoreUI();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
            document.getElementById('game-over-modal')?.classList.remove('active');
        }

        pause() {
            if (this.isGameOver || this.isPaused) return;
            this._clearAllRepeats();
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.lastDropTime = performance.now();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
        }

        openHelp() {
            if (this.isGameOver) return;
            this._clearAllRepeats();
            if (!this.isPaused) {
                this.isPaused = true;
                this._pausedByHelp = true;
                this.bridge.emit('PAUSE_STATE', { paused: true });
            }
            document.getElementById('help-modal')?.classList.add('active');
        }

        closeHelp() {
            document.getElementById('help-modal')?.classList.remove('active');
            if (this._pausedByHelp) {
                this._pausedByHelp = false;
                if (!document.getElementById('pause-modal')?.classList.contains('active')) {
                    this.isPaused = false;
                    this.lastDropTime = performance.now();
                    this.bridge.emit('PAUSE_STATE', { paused: false });
                }
            }
        }

        _randomPiece() {
            if (!this.pieceBag || this.pieceBag.length === 0) {
                this.pieceBag = PIECE_SHAPES.map(tmpl => tmpl);
                for (let i = this.pieceBag.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [this.pieceBag[i], this.pieceBag[j]] = [this.pieceBag[j], this.pieceBag[i]];
                }
            }
            const tmpl = this.pieceBag.pop();
            return {
                name: tmpl.name,
                matrix: tmpl.matrix.map(row => [...row]),
                color: tmpl.color
            };
        }

        _refillNextQueue() {
            while (this.nextQueue.length < 3) {
                this.nextQueue.push(this._randomPiece());
            }
            this.nextPiece = this.nextQueue[0];
        }

        _spawnPiece() {
            this._refillNextQueue();
            this.currentPiece = this.nextQueue.shift();
            this._refillNextQueue();
            this.canHold = true;

            const pCols = this.currentPiece.matrix[0].length;
            this.pieceX = Math.floor((this.COLS - pCols) / 2);
            this.pieceY = 0;
            this.lowestY = 0;
            this.lockTimer = 0;
            this.lockResetCount = 0;
            this.lastDropTime = performance.now();

            // 检查开局暴毙 (若一出生就重叠)
            if (!this._isValidPosition(this.currentPiece.matrix, this.pieceX, this.pieceY)) {
                this._gameOver();
            }

            this._syncHoldVisual();
            this._renderSidePanels();
        }

        _syncHoldVisual() {
            this.holdCanvas?.parentElement?.classList.toggle('hold-locked', !this.canHold);
            document.getElementById('btn-hold')?.classList.toggle('hold-used', !this.canHold);
        }

        _tryResetLockTimer() {
            if (this.lockResetCount < this.maxLockResets) {
                this.lockTimer = 0;
                this.lockResetCount++;
            }
        }

        _isValidPosition(matrix, px, py) {
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c]) {
                        const nx = px + c;
                        const ny = py + r;
                        if (nx < 0 || nx >= this.COLS || ny >= this.ROWS) return false;
                        if (ny >= 0 && this.board[ny][nx] !== null) return false;
                    }
                }
            }
            return true;
        }

        /**
         * 左右平移
         */
        move(dir) {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            if (this._isValidPosition(this.currentPiece.matrix, this.pieceX + dir, this.pieceY)) {
                this.pieceX += dir;
                this.audio.playMove();
                this._tryResetLockTimer();
            }
        }

        /**
         * 顺时针 90° 旋转 (改变左右方位，带踢墙与踢地保护)
         */
        rotate() {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            const orig = this.currentPiece.matrix;
            const rows = orig.length;
            const cols = orig[0].length;

            const rotated = Array(cols).fill(null).map((_, c) => 
                Array(rows).fill(null).map((_, r) => orig[rows - 1 - r][c])
            );

            // 踢墙与踢地尝试 (Wall & Floor Kicks)
            const kicks = [
                { x: 0, y: 0 },
                { x: -1, y: 0 },
                { x: 1, y: 0 },
                { x: 0, y: -1 },
                { x: -2, y: 0 },
                { x: 2, y: 0 },
                { x: 0, y: -2 }
            ];
            for (let k of kicks) {
                if (this._isValidPosition(rotated, this.pieceX + k.x, this.pieceY + k.y)) {
                    this.currentPiece.matrix = rotated;
                    this.pieceX += k.x;
                    this.pieceY += k.y;
                    this.audio.playRotate();
                    this._tryResetLockTimer();
                    return;
                }
            }
        }

        /**
         * 水平镜像翻转 (左右翻转，保持大小形状不变)
         */
        flipHorizontal() {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            const flipped = this.currentPiece.matrix.map(row => [...row].reverse());

            const kicks = [
                { x: 0, y: 0 },
                { x: -1, y: 0 },
                { x: 1, y: 0 },
                { x: -2, y: 0 },
                { x: 2, y: 0 }
            ];
            for (let k of kicks) {
                if (this._isValidPosition(flipped, this.pieceX + k.x, this.pieceY + k.y)) {
                    this.currentPiece.matrix = flipped;
                    this.pieceX += k.x;
                    this.pieceY += k.y;
                    this.audio.playFlip();
                    this._tryResetLockTimer();
                    return;
                }
            }
        }

        /**
         * 垂直翻转 (上下翻转，保持大小形状不变，带踢地保护)
         */
        flipVertical() {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            const flipped = [...this.currentPiece.matrix].reverse().map(row => [...row]);

            const kicks = [
                { x: 0, y: 0 },
                { x: 0, y: -1 },
                { x: -1, y: 0 },
                { x: 1, y: 0 },
                { x: 0, y: -2 }
            ];
            for (let k of kicks) {
                if (this._isValidPosition(flipped, this.pieceX + k.x, this.pieceY + k.y)) {
                    this.currentPiece.matrix = flipped;
                    this.pieceX += k.x;
                    this.pieceY += k.y;
                    this.audio.playFlip();
                    this._tryResetLockTimer();
                    return;
                }
            }
        }

        /**
         * 软下落 (向下加速一格)
         */
        softDrop() {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            if (this._isValidPosition(this.currentPiece.matrix, this.pieceX, this.pieceY + 1)) {
                this.pieceY++;
                if (this.pieceY > this.lowestY) {
                    this.lowestY = this.pieceY;
                    this.lockResetCount = 0;
                }
                this.score += Math.max(1, Math.round(1 * this.scoreMultiplier));
                this.audio.playSoftDrop();
                this._updateScoreUI();
                this.lockTimer = 0;
                this.lastDropTime = performance.now();
            } else {
                this._lockPiece(false);
            }
        }

        /**
         * 硬下落 (瞬间击穿到底：带下落残影拖尾、落地火花与微震)
         */
        hardDrop() {
            if (this.isGameOver || this.isPaused || !this.currentPiece) return;
            const startY = this.pieceY;
            let dropDist = 0;
            while (this._isValidPosition(this.currentPiece.matrix, this.pieceX, this.pieceY + 1)) {
                this.pieceY++;
                dropDist++;
            }

            // 生成下落残影拖尾（按列记录起止范围与方块颜色）
            if (dropDist > 0) {
                const matrix = this.currentPiece.matrix;
                for (let c = 0; c < matrix[0].length; c++) {
                    let topR = -1;
                    let botR = -1;
                    for (let r = 0; r < matrix.length; r++) {
                        if (matrix[r][c]) {
                            if (topR === -1) topR = r;
                            botR = r;
                        }
                    }
                    if (topR !== -1) {
                        this.dropTrails.push({
                            col: this.pieceX + c,
                            startRow: startY + topR,
                            endRow: this.pieceY + botR + 1,
                            color: this.currentPiece.color,
                            alpha: 0.62
                        });
                    }
                }
            }

            this.score += Math.round(dropDist * 2 * this.scoreMultiplier);
            this.audio.playDrop();
            this.bridge.vibrate(dropDist > 4 ? 25 : 15);
            this.bridge.shake(4, 140);
            this._createImpactSparks();
            this._lockPiece(true);
        }

        /**
         * 暂存/置换手牌 (Hold)
         */
        hold() {
            if (this.isGameOver || this.isPaused || !this.canHold || !this.currentPiece) return;

            const cur = {
                name: this.currentPiece.name,
                matrix: PIECE_SHAPES.find(s => s.name === this.currentPiece.name).matrix.map(r => [...r]),
                color: this.currentPiece.color
            };

            if (this.heldPiece) {
                const temp = this.heldPiece;
                const pCols = temp.matrix[0].length;
                const nextX = Math.floor((this.COLS - pCols) / 2);
                if (!this._isValidPosition(temp.matrix, nextX, 0)) {
                    this.audio.playRotate();
                    return;
                }
                this.heldPiece = cur;
                this.currentPiece = temp;
                this.pieceX = nextX;
                this.pieceY = 0;
                this.lowestY = 0;
                this.lockTimer = 0;
                this.lockResetCount = 0;
                this.lastDropTime = performance.now();
            } else {
                this.heldPiece = cur;
                this._spawnPiece();
            }

            this.canHold = false;
            this.audio.playHold();
            this._syncHoldVisual();
            this._renderSidePanels();
        }

        /**
         * 计算落点虚影 (Ghost Piece)
         */
        _getGhostY() {
            if (!this.currentPiece) return this.pieceY;
            let gy = this.pieceY;
            while (this._isValidPosition(this.currentPiece.matrix, this.pieceX, gy + 1)) {
                gy++;
            }
            return gy;
        }

        _lockPiece(isHardDrop = false) {
            const matrix = this.currentPiece.matrix;
            const lockedCells = [];
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c]) {
                        const tr = this.pieceY + r;
                        const tc = this.pieceX + c;
                        if (tr >= 0 && tr < this.ROWS && tc >= 0 && tc < this.COLS) {
                            this.board[tr][tc] = this.currentPiece.color;
                            lockedCells.push({ r: tr, c: tc });
                        }
                    }
                }
            }
            if (lockedCells.length > 0) {
                this.lockFlashes.push({ cells: lockedCells, alpha: 0.72 });
            }
            if (!isHardDrop) {
                this.audio.playLock();
            }

            this._checkLineClears();
            this._spawnPiece();
        }

        _checkLineClears() {
            const fullRows = [];
            for (let r = 0; r < this.ROWS; r++) {
                if (this.board[r].every(cell => cell !== null)) {
                    fullRows.push(r);
                }
            }

            if (fullRows.length > 0) {
                this.combo++;
                this.linesCleared += fullRows.length;

                const isTetra = fullRows.length >= 4;
                // 经典打行分 + 连续消行 Combo 奖励 + 4行全清 LAHAIRO CLEAR 巨额奖励 × 模式倍率
                const baseScores = [0, 100, 300, 500, 800];
                const basePts = baseScores[fullRows.length] || 1000;
                const comboBonus = this.combo > 1 ? (this.combo - 1) * 120 : 0;
                const tetraBonus = isTetra ? 600 : 0;
                const gained = Math.round((basePts + comboBonus + tetraBonus) * this.scoreMultiplier);
                this.score += gained;

                const prevLevel = this.level;
                const baseLevel = this.mode === 'turbo' ? 5 : 1;
                this.level = baseLevel + Math.floor(this.linesCleared / 10);
                this.dropInterval = this._computeDropInterval(this.level);
                if (this.level > prevLevel) {
                    this.audio.playLevelUp();
                    this.bridge.toast(`⚡ LEVEL ${this.level} · 重力加速`, 'violet', 1600);
                }

                if (isTetra) {
                    this.audio.playTetraClear();
                    this.bridge.vibrate([25, 30, 35, 30, 45]);
                    this.bridge.shake(9, 260);
                    this.bridge.celebrate('🌟 LAHAIRO CLEAR!', `4行全清 +${gained}`);
                } else {
                    this.audio.playClear(fullRows.length, this.combo);
                    this.bridge.vibrate(this.combo > 1 ? [15, 30, 20] : 15);
                    const shakeInt = Math.min(11, 3.5 + fullRows.length * 1.8 + (this.combo - 1) * 1.4);
                    const shakeDur = Math.min(280, 140 + fullRows.length * 35);
                    this.bridge.shake(shakeInt, shakeDur);
                }

                // 霓虹扫光波 + 粒子飞散
                fullRows.forEach(r => {
                    this.clearBeams.push({
                        row: r,
                        color: isTetra ? '#fbbf24' : (this.combo > 1 ? '#ec4899' : '#00f0ff'),
                        progress: 0,
                        alpha: 1.0
                    });
                    for (let c = 0; c < this.COLS; c++) {
                        this._createCellParticles(c, r, this.board[r][c], isTetra);
                    }
                });

                // 浮动得分跳字 & 连击/全清字样
                const midRow = fullRows[Math.floor(fullRows.length / 2)];
                const midY = midRow * this.cellSize + this.cellSize / 2;
                this._addFloatingText(
                    `+${gained}`,
                    this.canvas.width / 2,
                    midY,
                    isTetra ? '#fbbf24' : (this.combo > 1 ? '#00f0ff' : '#38bdf8'),
                    isTetra ? 22 : 17
                );
                if (isTetra) {
                    this._addFloatingText(
                        'LAHAIRO CLEAR!',
                        this.canvas.width / 2,
                        Math.max(this.cellSize * 2, midY - 26 * this.dpr),
                        '#fbbf24',
                        16
                    );
                } else if (this.combo > 1) {
                    this._addFloatingText(
                        `COMBO x${this.combo}!`,
                        this.canvas.width / 2,
                        Math.max(this.cellSize * 2, midY - 24 * this.dpr),
                        '#ec4899',
                        15
                    );
                }

                // 优雅下落消除：保留未被消除的行，在顶部补全空行 (彻底根除多行并发消除跳行 Bug)
                const newBoard = this.board.filter((_, idx) => !fullRows.includes(idx));
                while (newBoard.length < this.ROWS) {
                    newBoard.unshift(Array(this.COLS).fill(null));
                }
                this.board = newBoard;

                this._showComboBanner(this.combo, fullRows.length);

                this.bridge.emit('ON_COMBO_TRIGGER', {
                    comboCount: this.combo,
                    lines: fullRows.length,
                    isTetra,
                    scoreGained: gained,
                    currentScore: this.score
                });
            } else {
                this.combo = 0;
            }

            this._updateScoreUI();
        }

        _addFloatingText(text, x, y, color = '#00f0ff', fontSize = 17) {
            this.floatingTexts.push({
                text,
                x,
                y,
                alpha: 1,
                vy: -1.3 * this.dpr,
                scale: 0.65,
                targetScale: 1.12,
                fontSize,
                color
            });
        }

        _showComboBanner(combo, lines) {
            const banner = document.getElementById('combo-banner');
            if (!banner) return;
            banner.classList.remove('tetra', 'combo');
            if (lines >= 4) {
                banner.textContent = combo > 1 ? `🌟 LAHAIRO CLEAR! x${combo}` : '🌟 LAHAIRO CLEAR! (4行)';
                banner.classList.add('tetra');
            } else if (combo > 1) {
                banner.textContent = `🔥 COMBO x${combo} (+${lines}行)`;
                banner.classList.add('combo');
            } else {
                banner.textContent = `⚡ CLEAR (+${lines}行)`;
            }
            banner.classList.add('show');
            clearTimeout(this._comboBannerTimer);
            this._comboBannerTimer = setTimeout(() => banner.classList.remove('show'), lines >= 4 ? 1200 : 800);
        }

        triggerShake(intensity = 4, duration = 120) {
            this.bridge.shake(intensity, duration);
        }

        _gameOver() {
            this.isGameOver = true;
            this._clearAllRepeats();
            this.audio.playGameOver();
            this.bridge.vibrate([40, 60, 40]);

            if (this.score > this.highScore) {
                this.highScore = this.score;
                window.SafeStorage.set('lahairo_falling_high_score', this.highScore);
            }
            this._updateScoreUI();

            document.getElementById('final-score-val').textContent = this.score;
            document.getElementById('game-over-modal')?.classList.add('active');

            const overPayload = {
                finalScore: this.score,
                score: this.score,
                highScore: this.highScore,
                current: this.score,
                best: this.highScore
            };
            this.bridge.emit('GAME_OVER', overPayload);
            this.bridge.emit('ON_GAME_OVER', overPayload);
        }

        _updateScoreUI() {
            const scoreEl = document.getElementById('score-val');
            const highEl = document.getElementById('high-score-val');
            const scoreIncreased = this.score > this._lastDisplayedScore;
            this._lastDisplayedScore = this.score;

            if (scoreEl) {
                scoreEl.textContent = this.score;
                if (scoreIncreased) {
                    scoreEl.classList.remove('pop');
                    void scoreEl.offsetWidth;
                    scoreEl.classList.add('pop');
                    setTimeout(() => scoreEl.classList.remove('pop'), 160);
                }
            }
            let isNewHigh = false;
            if (this.score > this.highScore) {
                this.highScore = this.score;
                window.SafeStorage.set('lahairo_falling_high_score', this.highScore);
                isNewHigh = true;
            }
            if (highEl) {
                highEl.textContent = this.highScore;
                if (isNewHigh) {
                    highEl.classList.remove('pop');
                    void highEl.offsetWidth;
                    highEl.classList.add('pop');
                    setTimeout(() => highEl.classList.remove('pop'), 240);
                }
            }
            document.getElementById('level-val').textContent = this.level;
            document.getElementById('lines-val').textContent = this.linesCleared;
            const comboEl = document.getElementById('combo-val');
            const comboPanel = document.getElementById('combo-panel');
            if (comboEl) comboEl.textContent = this.combo > 1 ? `x${this.combo}` : `${this.combo}`;
            if (comboPanel) comboPanel.classList.toggle('hot', this.combo > 1);

            const payload = {
                current: this.score,
                score: this.score,
                best: this.highScore,
                currentScore: this.score,
                highScore: this.highScore,
                level: this.level,
                lines: this.linesCleared,
                mode: this.mode
            };
            this.bridge.emit('SCORE_UPDATE', payload);
            this.bridge.emit('ON_SCORE_UPDATE', payload);
            if (isNewHigh) {
                this.bridge.emit('ON_NEW_HIGH_SCORE', payload);
            }
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._initDPI());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement?.parentElement) {
                this._wellResizeObserver = new ResizeObserver(() => this._initDPI());
                this._wellResizeObserver.observe(this.canvas.parentElement.parentElement);
            }

            // 模式切换按钮 (标准 / 极速)
            document.getElementById('btn-mode-standard')?.addEventListener('click', (e) => { e.currentTarget.blur(); this.setMode('standard', true); });
            document.getElementById('btn-mode-turbo')?.addEventListener('click', (e) => { e.currentTarget.blur(); this.setMode('turbo', true); });

            // 键盘事件支持 (PC/Mac，暂停/帮助弹窗/修饰键时自动避让无冲突)
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const tag = (e.target && e.target.tagName) || '';
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                if (this.isGameOver || this.isPaused) return;
                if (document.getElementById('help-modal')?.classList.contains('active')) return;

                switch (e.code) {
                    case 'ArrowLeft':
                    case 'KeyA':
                        e.preventDefault();
                        this.move(-1);
                        break;
                    case 'ArrowRight':
                    case 'KeyD':
                        e.preventDefault();
                        this.move(1);
                        break;
                    case 'ArrowDown':
                    case 'KeyS':
                        e.preventDefault();
                        this.softDrop();
                        break;
                    case 'Space':
                        e.preventDefault();
                        this.hardDrop();
                        break;
                    case 'ArrowUp':
                    case 'KeyW':
                        e.preventDefault();
                        this.rotate();
                        break;
                    case 'KeyQ':
                    case 'KeyF':
                        e.preventDefault();
                        this.flipHorizontal();
                        break;
                    case 'KeyE':
                    case 'KeyV':
                        e.preventDefault();
                        this.flipVertical();
                        break;
                    case 'KeyC':
                    case 'ShiftLeft':
                    case 'ShiftRight':
                        e.preventDefault();
                        this.hold();
                        break;
                }
            });

            // 触控手柄按钮监听 (移动端/平板，支持左/右/慢降按住连发 DAS/ARR)
            const stopRepeat = (id) => {
                const entry = this._repeatTimers.get(id);
                if (entry) {
                    clearTimeout(entry.delay);
                    clearInterval(entry.interval);
                    this._repeatTimers.delete(id);
                }
            };
            const bindBtn = (id, action, repeatable = false) => {
                const btn = document.getElementById(id);
                if (!btn) return;
                btn.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    action();
                    if (repeatable) {
                        stopRepeat(id);
                        const delay = setTimeout(() => {
                            const interval = setInterval(() => {
                                if (this.isPaused || this.isGameOver) {
                                    stopRepeat(id);
                                    return;
                                }
                                action();
                            }, 58);
                            const curr = this._repeatTimers.get(id);
                            if (curr) curr.interval = interval;
                        }, 170);
                        this._repeatTimers.set(id, { delay, interval: null });
                    }
                });
                if (repeatable) {
                    ['pointerup', 'pointercancel', 'pointerleave'].forEach(evt => {
                        btn.addEventListener(evt, () => stopRepeat(id));
                    });
                }
            };
            window.addEventListener('blur', () => this._clearAllRepeats());

            bindBtn('btn-left', () => this.move(-1), true);
            bindBtn('btn-right', () => this.move(1), true);
            bindBtn('btn-down', () => this.softDrop(), true);
            bindBtn('btn-hard-drop', () => this.hardDrop());
            bindBtn('btn-rotate', () => this.rotate());
            bindBtn('btn-flip-h', () => this.flipHorizontal());
            bindBtn('btn-flip-v', () => this.flipVertical());
            bindBtn('btn-hold', () => this.hold());

            // 按钮事件
            document.getElementById('btn-restart')?.addEventListener('click', (e) => { e.currentTarget.blur(); this.restart(); });
            document.getElementById('btn-mute')?.addEventListener('click', (e) => {
                e.currentTarget.blur();
                const isMuted = this.audio.toggleMute();
                document.getElementById('btn-mute').textContent = isMuted ? '🔇' : '🔊';
            });
            document.getElementById('btn-help')?.addEventListener('click', (e) => { e.currentTarget.blur(); this.openHelp(); });
            document.getElementById('btn-close-help')?.addEventListener('click', () => this.closeHelp());
            document.getElementById('help-modal')?.addEventListener('click', (e) => {
                if (e.target.id === 'help-modal') this.closeHelp();
            });
            document.getElementById('btn-restart-modal')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
        }

        _clearAllRepeats() {
            if (!this._repeatTimers) return;
            this._repeatTimers.forEach(entry => {
                clearTimeout(entry.delay);
                clearInterval(entry.interval);
            });
            this._repeatTimers.clear();
        }

        _createImpactSparks() {
            if (!this.currentPiece) return;
            const matrix = this.currentPiece.matrix;
            const color = this.currentPiece.color || '#00f0ff';

            // 在方块底部每一个接触格边缘喷射落地火花
            for (let c = 0; c < matrix[0].length; c++) {
                let botR = -1;
                for (let r = matrix.length - 1; r >= 0; r--) {
                    if (matrix[r][c]) { botR = r; break; }
                }
                if (botR === -1) continue;
                const cx = (this.pieceX + c + 0.5) * this.cellSize;
                const cy = (this.pieceY + botR + 1) * this.cellSize;
                for (let i = 0; i < 6; i++) {
                    const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
                    const spd = (Math.random() * 4.8 + 1.8) * this.dpr;
                    this.particles.push({
                        x: cx + (Math.random() - 0.5) * this.cellSize * 0.6,
                        y: cy - 2 * this.dpr,
                        vx: Math.cos(angle) * spd,
                        vy: Math.sin(angle) * spd,
                        gravity: 0.18 * this.dpr,
                        size: (Math.random() * 2.5 + 1.6) * this.dpr,
                        color: i % 2 === 0 ? '#ffffff' : color,
                        alpha: 1
                    });
                }
            }
        }

        _createCellParticles(c, r, color, intense = false) {
            const cx = c * this.cellSize + this.cellSize / 2;
            const cy = r * this.cellSize + this.cellSize / 2;
            const count = intense ? 9 : 6;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const spd = (Math.random() * 5.2 + 1.8) * this.dpr;
                this.particles.push({
                    x: cx, y: cy,
                    vx: Math.cos(angle) * spd,
                    vy: Math.sin(angle) * spd,
                    gravity: 0.08 * this.dpr,
                    size: (Math.random() * 3 + 1.8) * this.dpr,
                    color: i % 3 === 0 ? '#ffffff' : (color || '#00f0ff'),
                    alpha: 1
                });
            }
        }

        _startLoop() {
            let lastFrame = performance.now();
            const loop = (time) => {
                const rawDt = Math.max(0, time - lastFrame);
                lastFrame = time;
                const dt = Math.min(50, rawDt);
                const dtScale = dt / 16.6667;

                if (!this.isPaused && !this.isGameOver && this.currentPiece) {
                    const canFall = this._isValidPosition(this.currentPiece.matrix, this.pieceX, this.pieceY + 1);
                    if (canFall) {
                        this.lockTimer = 0;
                        if (time - this.lastDropTime > this.dropInterval) {
                            this.lastDropTime = time;
                            this.pieceY++;
                            if (this.pieceY > this.lowestY) {
                                this.lowestY = this.pieceY;
                                this.lockResetCount = 0;
                            }
                        }
                    } else {
                        this.lockTimer += dt;
                        if (this.lockTimer >= this.lockDelay) {
                            this.lockTimer = 0;
                            this.lastDropTime = time;
                            this._lockPiece(false);
                        }
                    }
                }

                this._render(dtScale);
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        }

        _renderSidePanels() {
            // 渲染 NEXT 3 联队列 (主预览 + 后续 2 块紧凑预览)
            this._renderMiniPiece(this.nextCtx, this.nextQueue[0], 58, 52);
            if (this.nextSubCtxs[0]) {
                this._renderMiniPiece(this.nextSubCtxs[0], this.nextQueue[1], 54, 36);
            }
            if (this.nextSubCtxs[1]) {
                this._renderMiniPiece(this.nextSubCtxs[1], this.nextQueue[2], 54, 36);
            }
            // 渲染 Hold
            this._renderMiniPiece(this.holdCtx, this.heldPiece, 58, 52);
        }

        _renderMiniPiece(ctx, piece, boxW, boxH = boxW) {
            if (!ctx) return;
            ctx.clearRect(0, 0, boxW * this.dpr, boxH * this.dpr);
            if (!piece) return;

            const pCols = piece.matrix[0].length;
            const pRows = piece.matrix.length;
            const bs = Math.max(5, Math.floor(Math.min((boxW - 10) / pCols, (boxH - 8) / pRows)));
            const startX = ((boxW - pCols * bs) / 2) * this.dpr;
            const startY = ((boxH - pRows * bs) / 2) * this.dpr;

            for (let r = 0; r < pRows; r++) {
                for (let c = 0; c < pCols; c++) {
                    if (piece.matrix[r][c]) {
                        this._drawBlock(ctx, startX + c * bs * this.dpr, startY + r * bs * this.dpr, bs * this.dpr, piece.color);
                    }
                }
            }
        }

        _render(dtScale = 1) {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.save();

            // 1. 绘制网格线
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
            this.ctx.lineWidth = 1;
            for (let r = 0; r < this.ROWS; r++) {
                for (let c = 0; c < this.COLS; c++) {
                    this.ctx.strokeRect(c * this.cellSize, r * this.cellSize, this.cellSize, this.cellSize);
                }
            }

            // 1.5 顶部危险警戒线 (当第 0~4 行出现堆积时脉动提醒)
            let isDanger = false;
            for (let r = 0; r < 5 && !isDanger; r++) {
                if (this.board[r].some(cell => cell !== null)) isDanger = true;
            }
            if (isDanger && !this.isGameOver) {
                const dangerPulse = 0.25 + 0.2 * Math.sin(performance.now() * 0.009);
                const dangerY = 4 * this.cellSize;
                this.ctx.save();
                const dGrad = this.ctx.createLinearGradient(0, 0, 0, dangerY);
                dGrad.addColorStop(0, `rgba(244, 63, 94, ${dangerPulse * 0.42})`);
                dGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
                this.ctx.fillStyle = dGrad;
                this.ctx.fillRect(0, 0, this.canvas.width, dangerY);
                this.ctx.strokeStyle = `rgba(244, 63, 94, ${dangerPulse + 0.15})`;
                this.ctx.lineWidth = 1.5 * this.dpr;
                this.ctx.setLineDash([6 * this.dpr, 4 * this.dpr]);
                this.ctx.beginPath();
                this.ctx.moveTo(0, dangerY);
                this.ctx.lineTo(this.canvas.width, dangerY);
                this.ctx.stroke();
                this.ctx.restore();
            }

            // 2. 绘制已固定的方块
            for (let r = 0; r < this.ROWS; r++) {
                for (let c = 0; c < this.COLS; c++) {
                    if (this.board[r][c]) {
                        this._drawBlock(this.ctx, c * this.cellSize, r * this.cellSize, this.cellSize, this.board[r][c]);
                    }
                }
            }

            // 2.2 落子瞬间白色晶光闪耀
            for (let i = this.lockFlashes.length - 1; i >= 0; i--) {
                const lf = this.lockFlashes[i];
                lf.alpha -= 0.075 * dtScale;
                if (lf.alpha <= 0) {
                    this.lockFlashes.splice(i, 1);
                    continue;
                }
                this.ctx.save();
                this.ctx.fillStyle = `rgba(255, 255, 255, ${lf.alpha})`;
                lf.cells.forEach(({ r, c }) => {
                    this.ctx.fillRect(c * this.cellSize + 1.5, r * this.cellSize + 1.5, this.cellSize - 3, this.cellSize - 3);
                });
                this.ctx.restore();
            }

            // 2.5 硬下落霓虹残影拖尾 (Hard Drop Trails)
            for (let i = this.dropTrails.length - 1; i >= 0; i--) {
                const tr = this.dropTrails[i];
                tr.alpha -= 0.055 * dtScale;
                if (tr.alpha <= 0) {
                    this.dropTrails.splice(i, 1);
                    continue;
                }
                const x = tr.col * this.cellSize + 2;
                const y1 = tr.startRow * this.cellSize;
                const y2 = tr.endRow * this.cellSize;
                const grad = this.ctx.createLinearGradient(0, y1, 0, y2);
                grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
                grad.addColorStop(0.75, tr.color);
                grad.addColorStop(1, '#ffffff');
                this.ctx.save();
                this.ctx.globalAlpha = tr.alpha * 0.65;
                this.ctx.fillStyle = grad;
                this.ctx.fillRect(x, y1, this.cellSize - 4, Math.max(2, y2 - y1));
                this.ctx.restore();
            }

            // 3. 绘制落点虚影 (Ghost Piece)
            if (this.currentPiece && !this.isGameOver) {
                const ghostY = this._getGhostY();
                const matrix = this.currentPiece.matrix;
                for (let r = 0; r < matrix.length; r++) {
                    for (let c = 0; c < matrix[0].length; c++) {
                        if (matrix[r][c]) {
                            const gx = (this.pieceX + c) * this.cellSize;
                            const gy = (ghostY + r) * this.cellSize;
                            this._drawGhostBlock(this.ctx, gx, gy, this.cellSize, this.currentPiece.color);
                        }
                    }
                }

                // 4. 绘制当前下落中的方块
                for (let r = 0; r < matrix.length; r++) {
                    for (let c = 0; c < matrix[0].length; c++) {
                        if (matrix[r][c]) {
                            const x = (this.pieceX + c) * this.cellSize;
                            const y = (this.pieceY + r) * this.cellSize;
                            this._drawBlock(this.ctx, x, y, this.cellSize, this.currentPiece.color, true);
                        }
                    }
                }
            }

            // 4.5 消行霓虹扫光波 (Line Clear Neon Sweep)
            for (let i = this.clearBeams.length - 1; i >= 0; i--) {
                const beam = this.clearBeams[i];
                beam.progress = Math.min(1, beam.progress + 0.1 * dtScale);
                beam.alpha -= 0.048 * dtScale;
                if (beam.alpha <= 0) {
                    this.clearBeams.splice(i, 1);
                    continue;
                }
                const cy = beam.row * this.cellSize + this.cellSize / 2;
                const bandH = this.cellSize * (0.3 + 0.7 * beam.alpha);
                this.ctx.save();
                const grad = this.ctx.createLinearGradient(0, cy - bandH / 2, 0, cy + bandH / 2);
                grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
                grad.addColorStop(0.5, beam.color);
                grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
                this.ctx.globalAlpha = beam.alpha * 0.9;
                this.ctx.fillStyle = grad;
                this.ctx.fillRect(0, cy - bandH / 2, this.canvas.width, bandH);

                this.ctx.globalAlpha = beam.alpha;
                this.ctx.fillStyle = '#ffffff';
                this.ctx.shadowColor = beam.color;
                this.ctx.shadowBlur = 16 * this.dpr;
                this.ctx.fillRect(0, cy - 2 * this.dpr, this.canvas.width * beam.progress, 4 * this.dpr);
                this.ctx.restore();
            }

            // 5. 粒子渲染
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * dtScale;
                p.y += p.vy * dtScale;
                p.vy += (p.gravity || 0) * dtScale;
                p.vx *= Math.pow(0.96, dtScale);
                p.alpha -= 0.032 * dtScale;
                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                } else {
                    this.ctx.save();
                    this.ctx.globalAlpha = p.alpha;
                    this.ctx.fillStyle = p.color;
                    this.ctx.shadowColor = p.color;
                    this.ctx.shadowBlur = 8 * this.dpr;
                    this.ctx.beginPath();
                    this.ctx.arc(p.x, p.y, p.size || (3 * this.dpr), 0, Math.PI * 2);
                    this.ctx.fill();
                    this.ctx.restore();
                }
            }

            // 6. 浮动得分跳字渲染
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.y += ft.vy * dtScale;
                ft.vy *= Math.pow(0.97, dtScale);
                if (ft.scale !== undefined && ft.targetScale !== undefined) {
                    ft.scale += (ft.targetScale - ft.scale) * Math.min(1, 0.22 * dtScale);
                }
                ft.alpha -= 0.02 * dtScale;
                if (ft.alpha <= 0) {
                    this.floatingTexts.splice(i, 1);
                } else {
                    this.ctx.save();
                    this.ctx.globalAlpha = Math.min(1, ft.alpha * 1.2);
                    const sc = ft.scale || 1;
                    const fs = Math.round((ft.fontSize || 16) * this.dpr * sc);
                    this.ctx.font = `900 ${fs}px "JetBrains Mono", system-ui, -apple-system, sans-serif`;
                    this.ctx.textAlign = 'center';
                    this.ctx.textBaseline = 'middle';
                    this.ctx.lineWidth = 3.5 * this.dpr;
                    this.ctx.strokeStyle = 'rgba(6, 9, 20, 0.88)';
                    this.ctx.strokeText(ft.text, ft.x, ft.y);
                    this.ctx.fillStyle = ft.color || '#ffea00';
                    this.ctx.shadowColor = ft.color || '#ffea00';
                    this.ctx.shadowBlur = 10 * this.dpr;
                    this.ctx.fillText(ft.text, ft.x, ft.y);
                    this.ctx.restore();
                }
            }

            this.ctx.restore();
        }

        _drawBlock(ctx, x, y, size, color, glow = false) {
            ctx.save();
            const pad = 1.4 * this.dpr;
            if (glow) {
                ctx.shadowColor = color;
                ctx.shadowBlur = 10 * this.dpr;
            }
            ctx.fillStyle = color;
            ctx.beginPath();
            if (ctx.roundRect) {
                ctx.roundRect(x + pad, y + pad, size - pad * 2, size - pad * 2, 3.6 * this.dpr);
            } else {
                ctx.rect(x + pad, y + pad, size - pad * 2, size - pad * 2);
            }
            ctx.fill();

            // 冰原玻璃立体高光渐变
            const sheen = ctx.createLinearGradient(x, y, x, y + size);
            sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
            sheen.addColorStop(0.4, 'rgba(255, 255, 255, 0.04)');
            sheen.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
            ctx.fillStyle = sheen;
            ctx.fill();

            // 顶部晶体高光描边
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
            ctx.lineWidth = 1.1 * this.dpr;
            ctx.stroke();
            ctx.restore();
        }

        _drawGhostBlock(ctx, x, y, size, color) {
            ctx.save();
            const pad = 2 * this.dpr;
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.72;
            ctx.lineWidth = 1.5 * this.dpr;
            ctx.setLineDash([4 * this.dpr, 3 * this.dpr]);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.beginPath();
            if (ctx.roundRect) {
                ctx.roundRect(x + pad, y + pad, size - pad * 2, size - pad * 2, 3 * this.dpr);
            } else {
                ctx.rect(x + pad, y + pad, size - pad * 2, size - pad * 2);
            }
            ctx.stroke();
            ctx.fill();
            ctx.restore();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.LahairoFallingGame = new LahairoFallingGame();
    });

})(window);
