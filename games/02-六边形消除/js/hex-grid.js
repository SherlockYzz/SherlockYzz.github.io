/**
 * ⬡ Hex FRVR (六边形消除) - 核心引擎
 * 严守规范：61格轴坐标系(Axial q,r,s)、三向常数线消除、动态DPR、防遮挡触控抬升与防暴毙发牌
 */
(function(window) {
    'use strict';

    // 六边形组合块定义 (坐标为相对 Axial 偏移)
    const HEX_SHAPES = [
        // 1. 单格
        { name: 'single', cells: [{q:0, r:0}], color: '#00f0ff' },
        
        // 2. 双格连线 (3 个方向)
        { name: 'line2_q', cells: [{q:0, r:0}, {q:1, r:0}], color: '#38bdf8' },
        { name: 'line2_r', cells: [{q:0, r:0}, {q:0, r:1}], color: '#38bdf8' },
        { name: 'line2_s', cells: [{q:0, r:0}, {q:1, r:-1}], color: '#38bdf8' },

        // 3. 三格连线 (3 个方向)
        { name: 'line3_q', cells: [{q:0, r:0}, {q:1, r:0}, {q:2, r:0}], color: '#818cf8' },
        { name: 'line3_r', cells: [{q:0, r:0}, {q:0, r:1}, {q:0, r:2}], color: '#818cf8' },
        { name: 'line3_s', cells: [{q:0, r:0}, {q:1, r:-1}, {q:2, r:-2}], color: '#818cf8' },

        // 4. 四格连线 (3 个方向)
        { name: 'line4_q', cells: [{q:0, r:0}, {q:1, r:0}, {q:2, r:0}, {q:3, r:0}], color: '#c084fc' },
        { name: 'line4_r', cells: [{q:0, r:0}, {q:0, r:1}, {q:0, r:2}, {q:0, r:3}], color: '#c084fc' },
        { name: 'line4_s', cells: [{q:0, r:0}, {q:1, r:-1}, {q:2, r:-2}, {q:3, r:-3}], color: '#c084fc' },

        // 5. 三角形 3 格
        { name: 'tri_1', cells: [{q:0, r:0}, {q:1, r:0}, {q:0, r:1}], color: '#fbbf24' },
        { name: 'tri_2', cells: [{q:0, r:0}, {q:1, r:0}, {q:1, r:-1}], color: '#fbbf24' },
        { name: 'tri_3', cells: [{q:0, r:0}, {q:0, r:1}, {q:-1, r:1}], color: '#fbbf24' },

        // 6. 菱形 4 格
        { name: 'rhombus_1', cells: [{q:0, r:0}, {q:1, r:0}, {q:0, r:1}, {q:1, r:1}], color: '#f43f5e' },
        { name: 'rhombus_2', cells: [{q:0, r:0}, {q:1, r:0}, {q:1, r:-1}, {q:2, r:-1}], color: '#f43f5e' },

        // 7. 稀有超级花环 7 格
        { name: 'ring7', cells: [
            {q:0, r:0}, {q:1, r:0}, {q:0, r:1}, 
            {q:-1, r:1}, {q:-1, r:0}, {q:0, r:-1}, {q:1, r:-1}
        ], color: '#ec4899' }
    ];

    class HexGame {
        constructor() {
            this.RADIUS = 4; // 边长为 5，网格半径 4 (共 61 格)
            this.grid = new Map(); // key: "q,r" -> color

            this.score = 0;
            this.highScore = Number(window.SafeStorage.get('hex_frvr_high_score', 0)) || 0;
            this.combo = 0;
            this.isGameOver = false;
            this.isPaused = false;
            this._pausedByHelp = false;

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('hex-frvr');
            this.highScore = Math.max(this.highScore, this.bridge.getHighScore());
            this.bridge.bindGame(this);

            this.docks = [null, null, null];
            this.particles = [];
            this.clearBeams = [];
            this.shockwaves = [];
            this.floatingTexts = [];
            this.cellAnims = new Map();
            this.shake = { intensity: 0, duration: 0, startTime: 0 };
            this._comboBannerTimer = null;
            this._lastSnapKey = null;
            this._dragGhostCanvas = null;
            this._lastDisplayedScore = 0;

            // 策略技能：撤销 & 换牌（每局各初始2次，每满600分充能+1，上限3次）
            this.MAX_SKILL_CHARGES = 3;
            this.SKILL_RECHARGE_STEP = 600;
            this.undoCharges = 2;
            this.rerollCharges = 2;
            this.maxScoreReached = 0;
            this.undoHistory = [];

            this.dragState = {
                active: false,
                pointerId: null,
                slotIndex: -1,
                shape: null,
                currX: 0,
                currY: 0,
                isTouch: false,
                liftOffset: 70
            };

            this.canvas = document.getElementById('hex-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.dockElements = [
                document.getElementById('slot-0'),
                document.getElementById('slot-1'),
                document.getElementById('slot-2')
            ];

            this._initDPI();
            this._bindEvents();
            this.restart();
            this._startLoop();

            this.bridge.emit('ON_READY', { game: 'hex-frvr' });
        }

        _initDPI() {
            const container = this.canvas.parentElement;
            const dpr = window.devicePixelRatio || 1;
            let side = 360;
            if (container) {
                const cRect = container.getBoundingClientRect();
                const availW = Math.max(100, cRect.width);
                const availH = Math.max(100, cRect.height - 4);
                side = Math.floor(Math.min(availW, availH, 410));
            } else {
                const rect = this.canvas.getBoundingClientRect();
                side = Math.floor(Math.min(rect.width || 360, rect.height || 360, 410));
            }
            this.canvas.style.width = `${side}px`;
            this.canvas.style.height = `${side}px`;
            this.canvas.width = side * dpr;
            this.canvas.height = side * dpr;
            this.dpr = dpr;

            this.centerX = this.canvas.width / 2;
            this.centerY = this.canvas.height / 2;
            // 61格最大跨度：直径 9 格，自适应半径
            this.hexRadius = (this.canvas.width / 2) / 8.5;
            this.dragState.liftOffset = 70 * dpr; // 动态乘以 DPR 防手指遮挡
            if (this.docks && this.docks.some(d => d !== null)) {
                this._renderDockElements();
            }
        }

        restart() {
            this.grid.clear();
            // 初始化 61 格蜂巢网格
            for (let q = -this.RADIUS; q <= this.RADIUS; q++) {
                const r1 = Math.max(-this.RADIUS, -q - this.RADIUS);
                const r2 = Math.min(this.RADIUS, -q + this.RADIUS);
                for (let r = r1; r <= r2; r++) {
                    this.grid.set(`${q},${r}`, null);
                }
            }

            this.score = 0;
            this.combo = 0;
            this.isGameOver = false;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.particles = [];
            this.clearBeams = [];
            this.shockwaves = [];
            this.floatingTexts = [];
            this.cellAnims.clear();
            this._lastSnapKey = null;
            this._lastDisplayedScore = 0;
            clearTimeout(this._comboBannerTimer);
            document.getElementById('combo-banner')?.classList.remove('show');
            this.undoCharges = 2;
            this.rerollCharges = 2;
            this.maxScoreReached = 0;
            this.undoHistory = [];
            this._cancelDrag();
            this._updateScoreUI();
            this._spawnDocks();
            this._updateSkillUI();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('game-over-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
        }

        pause() {
            if (this.isGameOver || this.isPaused) return;
            this._cancelDrag();
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            this._pausedByHelp = false;
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
        }

        openHelp() {
            if (this.isGameOver) return;
            this._cancelDrag();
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
                    this.bridge.emit('PAUSE_STATE', { paused: false });
                }
            }
        }

        /**
         * 发牌保底算法：第 1 个手牌确保能放入当前蜂巢，残局避免绝杀大牌
         */
        _spawnDocks() {
            let occupiedCount = 0;
            for (let [, color] of this.grid) {
                if (color) occupiedCount++;
            }
            // 棋盘占用超过 25 格时过滤掉超级大花环 ring7，避免猝死
            const candidatePool = occupiedCount > 25
                ? HEX_SHAPES.filter(s => s.name !== 'ring7')
                : HEX_SHAPES;

            for (let i = 0; i < 3; i++) {
                if (i === 0) {
                    const validShapes = candidatePool.filter(s => this._canPlaceAnywhere(s.cells));
                    this.docks[i] = validShapes.length > 0
                        ? validShapes[Math.floor(Math.random() * validShapes.length)]
                        : candidatePool[Math.floor(Math.random() * candidatePool.length)];
                } else {
                    // 后续手牌：70% 概率倾向于可放置形状
                    const validShapes = candidatePool.filter(s => this._canPlaceAnywhere(s.cells));
                    if (validShapes.length > 0 && Math.random() < 0.7) {
                        this.docks[i] = validShapes[Math.floor(Math.random() * validShapes.length)];
                    } else {
                        this.docks[i] = candidatePool[Math.floor(Math.random() * candidatePool.length)];
                    }
                }
            }
            this._renderDockElements(true);
            this._checkGameOver();
        }

        _renderDockElements(animate = false) {
            this.dockElements.forEach((el, idx) => {
                el.innerHTML = '';
                el.classList.remove('deal-in', 'unplaceable');
                const shape = this.docks[idx];
                if (!shape) return;
                if (!this._canPlaceAnywhere(shape.cells)) {
                    el.classList.add('unplaceable');
                }
                if (animate) {
                    el.classList.add('deal-in');
                }

                const pieceCanvas = document.createElement('canvas');
                const slotRect = el.getBoundingClientRect();
                const availSlot = slotRect.height > 0 && slotRect.width > 0
                    ? Math.min(slotRect.height - 4, slotRect.width - 6)
                    : 75;
                const boxSize = Math.max(44, Math.min(75, Math.floor(availSlot)));
                pieceCanvas.width = boxSize * this.dpr;
                pieceCanvas.height = boxSize * this.dpr;
                pieceCanvas.style.width = `${boxSize}px`;
                pieceCanvas.style.height = `${boxSize}px`;

                const pCtx = pieceCanvas.getContext('2d');
                pCtx.scale(this.dpr, this.dpr);

                // 计算手牌形状边界以居中显示
                const previewRadius = Math.max(5.5, 9 * (boxSize / 75));
                let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                shape.cells.forEach(c => {
                    const px = previewRadius * (Math.sqrt(3) * c.q + (Math.sqrt(3) / 2) * c.r);
                    const py = previewRadius * (1.5 * c.r);
                    minX = Math.min(minX, px);
                    maxX = Math.max(maxX, px);
                    minY = Math.min(minY, py);
                    maxY = Math.max(maxY, py);
                });

                const offsetX = (boxSize - (minX + maxX)) / 2;
                const offsetY = (boxSize - (minY + maxY)) / 2;

                shape.cells.forEach(c => {
                    const px = offsetX + previewRadius * (Math.sqrt(3) * c.q + (Math.sqrt(3) / 2) * c.r);
                    const py = offsetY + previewRadius * (1.5 * c.r);
                    this._drawHexagon(pCtx, px, py, previewRadius - 1.2, shape.color, true);
                });

                el.appendChild(pieceCanvas);
            });
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._initDPI());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._initDPI());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            this.dockElements.forEach((slotEl, idx) => {
                slotEl.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    if (this.isGameOver || this.isPaused || this.dragState.active || !this.docks[idx]) return;

                    this.dragState.active = true;
                    this.dragState.pointerId = e.pointerId;
                    this.dragState.slotIndex = idx;
                    this.dragState.shape = this.docks[idx];
                    this.dragState.isTouch = e.pointerType === 'touch';
                    this._lastSnapKey = null;

                    const pt = this._getCanvasPoint(e);
                    this.dragState.currX = pt.x;
                    this.dragState.currY = pt.y - (this.dragState.isTouch ? this.dragState.liftOffset : 0);
                    slotEl.style.opacity = '0.25';
                    this.audio.playPickup();
                    this._createDragGhost(this.dragState.shape, e.clientX, e.clientY, this.dragState.isTouch);
                });
            });

            window.addEventListener('pointermove', (e) => {
                if (!this.dragState.active || this.isPaused || this.isGameOver) return;
                if (this.dragState.pointerId !== null && e.pointerId !== this.dragState.pointerId) return;
                e.preventDefault();
                e.stopPropagation();
                const pt = this._getCanvasPoint(e);
                this.dragState.currX = pt.x;
                this.dragState.currY = pt.y - (this.dragState.isTouch ? this.dragState.liftOffset : 0);
                this._moveDragGhost(e.clientX, e.clientY, this.dragState.isTouch);

                const centerOffset = this._getShapeCenterOffset(this.dragState.shape);
                const anchorX = this.dragState.currX - centerOffset.x * this.hexRadius;
                const anchorY = this.dragState.currY - centerOffset.y * this.hexRadius;
                const targetHex = this._pixelToHex(anchorX, anchorY);
                if (targetHex && this._canPlaceAt(this.dragState.shape.cells, targetHex.q, targetHex.r)) {
                    const key = `${targetHex.q},${targetHex.r}`;
                    if (key !== this._lastSnapKey) {
                        this._lastSnapKey = key;
                        const previewKeys = new Set();
                        this.dragState.shape.cells.forEach(c => previewKeys.add(`${targetHex.q + c.q},${targetHex.r + c.r}`));
                        const predicted = this._findFullAxisLines(previewKeys);
                        this.audio.playSnapTick(predicted.length > 0);
                    }
                } else {
                    this._lastSnapKey = null;
                }
            }, { passive: false });

            window.addEventListener('pointerup', (e) => {
                if (!this.dragState.active) return;
                if (this.dragState.pointerId !== null && e.pointerId !== this.dragState.pointerId) return;
                e.stopPropagation();
                if (this.isPaused || this.isGameOver) {
                    this._cancelDrag();
                    return;
                }
                this._handleDrop();
            });

            window.addEventListener('pointercancel', (e) => {
                if (!this.dragState.active) return;
                if (this.dragState.pointerId !== null && e.pointerId !== this.dragState.pointerId) return;
                e.stopPropagation();
                this._cancelDrag();
            });

            // 策略技能按钮与快捷键 (Z 撤销 / X 换牌)
            document.getElementById('btn-undo')?.addEventListener('click', () => this.undo());
            document.getElementById('btn-reroll')?.addEventListener('click', () => this.rerollDocks());

            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const tag = (e.target && e.target.tagName) || '';
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                if (this.isGameOver || this.isPaused) return;
                if (document.getElementById('help-modal')?.classList.contains('active')) return;

                if (e.code === 'KeyZ') {
                    e.preventDefault();
                    this.undo();
                } else if (e.code === 'KeyX') {
                    e.preventDefault();
                    this.rerollDocks();
                }
            });

            document.getElementById('btn-restart')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-mute')?.addEventListener('click', () => {
                const isMuted = this.audio.toggleMute();
                document.getElementById('btn-mute').textContent = isMuted ? '🔇' : '🔊';
            });
            document.getElementById('btn-help')?.addEventListener('click', () => this.openHelp());
            document.getElementById('btn-close-help')?.addEventListener('click', () => this.closeHelp());
            document.getElementById('help-modal')?.addEventListener('click', (e) => {
                if (e.target.id === 'help-modal') {
                    this.closeHelp();
                }
            });
            document.getElementById('btn-restart-modal')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
        }

        _getCanvasPoint(e) {
            const rect = this.canvas.getBoundingClientRect();
            const w = rect.width || 1;
            const h = rect.height || 1;
            return {
                x: (e.clientX - rect.left) * (this.canvas.width / w),
                y: (e.clientY - rect.top) * (this.canvas.height / h)
            };
        }

        _createDragGhost(shape, clientX, clientY, isTouch) {
            this._removeDragGhost();
            const cssRadius = (this.hexRadius / this.dpr) || 20;
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            shape.cells.forEach(c => {
                const px = cssRadius * (Math.sqrt(3) * c.q + (Math.sqrt(3) / 2) * c.r);
                const py = cssRadius * (1.5 * c.r);
                minX = Math.min(minX, px);
                maxX = Math.max(maxX, px);
                minY = Math.min(minY, py);
                maxY = Math.max(maxY, py);
            });
            const pad = cssRadius + 10;
            const width = Math.ceil((maxX - minX) + pad * 2);
            const height = Math.ceil((maxY - minY) + pad * 2);
            const offsetX = width / 2 - (minX + maxX) / 2;
            const offsetY = height / 2 - (minY + maxY) / 2;

            const ghost = document.createElement('canvas');
            ghost.className = 'hex-drag-ghost';
            ghost.width = Math.ceil(width * this.dpr);
            ghost.height = Math.ceil(height * this.dpr);
            ghost.style.width = `${width}px`;
            ghost.style.height = `${height}px`;
            ghost.dataset.w = String(width);
            ghost.dataset.h = String(height);

            const gCtx = ghost.getContext('2d');
            gCtx.scale(this.dpr, this.dpr);
            shape.cells.forEach(c => {
                const px = offsetX + cssRadius * (Math.sqrt(3) * c.q + (Math.sqrt(3) / 2) * c.r);
                const py = offsetY + cssRadius * (1.5 * c.r);
                this._drawHexagon(gCtx, px, py, cssRadius - 1.5, shape.color, true, true);
            });

            document.body.appendChild(ghost);
            this._dragGhostCanvas = ghost;
            this._moveDragGhost(clientX, clientY, isTouch);
        }

        _moveDragGhost(clientX, clientY, isTouch) {
            const ghost = this._dragGhostCanvas;
            if (!ghost) return;
            const w = Number(ghost.dataset.w) || 0;
            const h = Number(ghost.dataset.h) || 0;
            const liftCss = isTouch ? 70 : 0;
            ghost.style.transform = `translate3d(${(clientX - w / 2).toFixed(1)}px, ${(clientY - liftCss - h / 2).toFixed(1)}px, 0)`;
        }

        _removeDragGhost() {
            if (this._dragGhostCanvas) {
                this._dragGhostCanvas.remove();
                this._dragGhostCanvas = null;
            }
        }

        _cancelDrag() {
            this._removeDragGhost();
            if (this.dragState.slotIndex >= 0 && this.dockElements[this.dragState.slotIndex]) {
                this.dockElements[this.dragState.slotIndex].style.opacity = '1';
            }
            this.dragState.active = false;
            this.dragState.pointerId = null;
            this.dragState.shape = null;
            this.dragState.slotIndex = -1;
            this._lastSnapKey = null;
        }

        _saveUndoSnapshot() {
            this.undoHistory.push({
                gridEntries: Array.from(this.grid.entries()),
                score: this.score,
                combo: this.combo,
                docks: this.docks.map(s => s ? {
                    name: s.name,
                    cells: s.cells.map(c => ({ q: c.q, r: c.r })),
                    color: s.color
                } : null)
            });
            if (this.undoHistory.length > 5) {
                this.undoHistory.shift();
            }
        }

        _checkSkillRecharge() {
            if (this.score <= this.maxScoreReached) return;
            const prevStep = Math.floor(this.maxScoreReached / this.SKILL_RECHARGE_STEP);
            this.maxScoreReached = this.score;
            const nextStep = Math.floor(this.maxScoreReached / this.SKILL_RECHARGE_STEP);
            if (nextStep > prevStep) {
                let undoAdded = 0;
                let rerollAdded = 0;
                for (let s = prevStep; s < nextStep; s++) {
                    if (this.undoCharges < this.MAX_SKILL_CHARGES) {
                        this.undoCharges++;
                        undoAdded++;
                    }
                    if (this.rerollCharges < this.MAX_SKILL_CHARGES) {
                        this.rerollCharges++;
                        rerollAdded++;
                    }
                }
                if (undoAdded > 0 || rerollAdded > 0) {
                    this.audio.playCharge();
                    this.bridge.toast(`⚡ 能量充能！撤销 ${this.undoCharges}/${this.MAX_SKILL_CHARGES} · 换牌 ${this.rerollCharges}/${this.MAX_SKILL_CHARGES}`, 'emerald', 2000);
                }
            }
        }

        undo() {
            if (this.isGameOver || this.isPaused) return;
            if (this.undoCharges <= 0) {
                this.bridge.toast('↩ 撤销次数不足（每满 600 分充能 +1）', 'rose', 1600);
                return;
            }
            if (this.undoHistory.length === 0) {
                this.bridge.toast('↩ 当前没有可撤销的步骤', 'cyan', 1400);
                return;
            }

            this._cancelDrag();
            const snap = this.undoHistory.pop();
            this.grid = new Map(snap.gridEntries);
            this.score = snap.score;
            this.combo = snap.combo;
            this.docks = snap.docks;
            this.undoCharges--;

            this.audio.playUndo();
            this.bridge.vibrate(14);
            this._renderDockElements();
            this._updateScoreUI();
            this._updateSkillUI(false);
            this.bridge.toast(`↩ 已撤销上一步 (剩余 ${this.undoCharges}/${this.MAX_SKILL_CHARGES})`, 'cyan', 1500);
        }

        rerollDocks() {
            if (this.isGameOver || this.isPaused) return;
            if (this.rerollCharges <= 0) {
                this.bridge.toast('🔀 换牌次数不足（每满 600 分充能 +1）', 'rose', 1600);
                return;
            }
            const activeIndices = [];
            for (let i = 0; i < 3; i++) {
                if (this.docks[i] !== null) activeIndices.push(i);
            }
            if (activeIndices.length === 0) return;

            this._cancelDrag();
            this.rerollCharges--;

            let occupiedCount = 0;
            for (let [, color] of this.grid) {
                if (color) occupiedCount++;
            }
            const candidatePool = occupiedCount > 25
                ? HEX_SHAPES.filter(s => s.name !== 'ring7')
                : HEX_SHAPES;
            const validShapes = candidatePool.filter(s => this._canPlaceAnywhere(s.cells));

            activeIndices.forEach((slotIdx, order) => {
                if (order === 0 && validShapes.length > 0) {
                    const altValid = validShapes.filter(s => !this.docks[slotIdx] || s.name !== this.docks[slotIdx].name);
                    const pool = altValid.length > 0 ? altValid : validShapes;
                    this.docks[slotIdx] = pool[Math.floor(Math.random() * pool.length)];
                } else if (validShapes.length > 0 && Math.random() < 0.72) {
                    this.docks[slotIdx] = validShapes[Math.floor(Math.random() * validShapes.length)];
                } else {
                    this.docks[slotIdx] = candidatePool[Math.floor(Math.random() * candidatePool.length)];
                }
            });

            this.audio.playReroll();
            this.bridge.vibrate([12, 20, 12]);
            this._renderDockElements(true);
            this._updateSkillUI(false);
            this.bridge.toast(`🔀 蜂巢换牌完成 (剩余 ${this.rerollCharges}/${this.MAX_SKILL_CHARGES})`, 'violet', 1600);
            this._checkGameOver();
        }

        _updateSkillUI(alertRescue = false) {
            const btnUndo = document.getElementById('btn-undo');
            const btnReroll = document.getElementById('btn-reroll');
            const undoCountEl = document.getElementById('undo-count');
            const rerollCountEl = document.getElementById('reroll-count');
            const fillUndo = document.getElementById('skill-charge-fill-undo');
            const fillReroll = document.getElementById('skill-charge-fill-reroll');

            if (undoCountEl) undoCountEl.textContent = `${this.undoCharges}/${this.MAX_SKILL_CHARGES}`;
            if (rerollCountEl) rerollCountEl.textContent = `${this.rerollCharges}/${this.MAX_SKILL_CHARGES}`;

            if (btnUndo) {
                const canUndo = !this.isGameOver && this.undoCharges > 0 && this.undoHistory.length > 0;
                btnUndo.disabled = !canUndo;
                btnUndo.classList.toggle('skill-alert', alertRescue && canUndo);
            }
            if (btnReroll) {
                const hasUnused = this.docks.some(d => d !== null);
                const canReroll = !this.isGameOver && this.rerollCharges > 0 && hasUnused;
                btnReroll.disabled = !canReroll;
                btnReroll.classList.toggle('skill-alert', alertRescue && canReroll);
            }

            const progressPct = Math.round(((this.maxScoreReached % this.SKILL_RECHARGE_STEP) / this.SKILL_RECHARGE_STEP) * 100);
            if (fillUndo) {
                fillUndo.style.width = `${this.undoCharges >= this.MAX_SKILL_CHARGES ? 100 : progressPct}%`;
            }
            if (fillReroll) {
                fillReroll.style.width = `${this.rerollCharges >= this.MAX_SKILL_CHARGES ? 100 : progressPct}%`;
            }
        }

        _getShapeCenterOffset(shape) {
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            shape.cells.forEach(c => {
                const px = Math.sqrt(3) * c.q + (Math.sqrt(3) / 2) * c.r;
                const py = 1.5 * c.r;
                if (px < minX) minX = px;
                if (px > maxX) maxX = px;
                if (py < minY) minY = py;
                if (py > maxY) maxY = py;
            });
            return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
        }

        _handleDrop() {
            const shape = this.dragState.shape;
            const slotIdx = this.dragState.slotIndex;
            const centerOffset = this._getShapeCenterOffset(shape);
            const anchorX = this.dragState.currX - centerOffset.x * this.hexRadius;
            const anchorY = this.dragState.currY - centerOffset.y * this.hexRadius;
            const targetHex = this._pixelToHex(anchorX, anchorY);

            if (targetHex && this._canPlaceAt(shape.cells, targetHex.q, targetHex.r)) {
                this._saveUndoSnapshot();
                this._removeDragGhost();

                this._placePiece(shape, targetHex.q, targetHex.r);
                this.docks[slotIdx] = null;
                this.dockElements[slotIdx].innerHTML = '';
                this.dockElements[slotIdx].classList.remove('unplaceable', 'deal-in');
                this.dockElements[slotIdx].style.opacity = '1';
                this.audio.playPlace();
                this.bridge.vibrate(10);

                this._checkClears();
                this._checkSkillRecharge();
                this._updateScoreUI();

                if (this.docks.every(d => d === null)) {
                    this._spawnDocks();
                } else {
                    this._refreshDockPlaceableState();
                    this._checkGameOver();
                }
                this._updateSkillUI();
            } else {
                this.audio.playReject();
                this._cancelDrag();
            }

            this.dragState.active = false;
            this.dragState.pointerId = null;
            this.dragState.shape = null;
            this.dragState.slotIndex = -1;
            this._lastSnapKey = null;
        }

        _refreshDockPlaceableState() {
            this.dockElements.forEach((el, idx) => {
                const s = this.docks[idx];
                if (!s) {
                    el.classList.remove('unplaceable');
                    return;
                }
                el.classList.toggle('unplaceable', !this._canPlaceAnywhere(s.cells));
            });
        }

        _hexToPixel(q, r) {
            const x = this.centerX + this.hexRadius * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
            const y = this.centerY + this.hexRadius * (1.5 * r);
            return { x, y };
        }

        /**
         * 经典 Red Blob Games 立方体四舍五入算法 (Cube Rounding)
         */
        _pixelToHex(px, py) {
            const dx = px - this.centerX;
            const dy = py - this.centerY;
            const q = ((Math.sqrt(3) / 3) * dx - (1 / 3) * dy) / this.hexRadius;
            const r = ((2 / 3) * dy) / this.hexRadius;
            const s = -q - r;

            let rq = Math.round(q);
            let rr = Math.round(r);
            let rs = Math.round(s);

            const q_diff = Math.abs(rq - q);
            const r_diff = Math.abs(rr - r);
            const s_diff = Math.abs(rs - s);

            if (q_diff > r_diff && q_diff > s_diff) {
                rq = -rr - rs;
            } else if (r_diff > s_diff) {
                rr = -rq - rs;
            }

            if (this.grid.has(`${rq},${rr}`)) {
                return { q: rq, r: rr };
            }
            return null;
        }

        _canPlaceAt(cells, baseQ, baseR) {
            for (let c of cells) {
                const tq = baseQ + c.q;
                const tr = baseR + c.r;
                const key = `${tq},${tr}`;
                if (!this.grid.has(key)) return false;
                if (this.grid.get(key) !== null) return false;
            }
            return true;
        }

        _canPlaceAnywhere(cells) {
            for (let [key] of this.grid) {
                const [q, r] = key.split(',').map(Number);
                if (this._canPlaceAt(cells, q, r)) return true;
            }
            return false;
        }

        _placePiece(shape, baseQ, baseR) {
            const now = performance.now();
            shape.cells.forEach((c, idx) => {
                const key = `${baseQ + c.q},${baseR + c.r}`;
                this.grid.set(key, shape.color);
                this.cellAnims.set(key, now + idx * 24);
            });
            this.score += shape.cells.length * 10;
        }

        /**
         * 计算三向轴坐标的满行集合 (可选传入预演落子集合用于拖拽“预判高光”)
         */
        _findFullAxisLines(extraKeysSet = null) {
            const lines = [];
            const isFilled = (k) => this.grid.get(k) !== null || (extraKeysSet !== null && extraKeysSet.has(k));

            // 1. 横轴 r = const (按 q 升序排列端点)
            for (let r = -this.RADIUS; r <= this.RADIUS; r++) {
                const keys = [];
                for (let q = -this.RADIUS; q <= this.RADIUS; q++) {
                    const key = `${q},${r}`;
                    if (this.grid.has(key)) keys.push(key);
                }
                if (keys.length > 0 && keys.every(isFilled)) {
                    lines.push({ axis: 'r', keys });
                }
            }

            // 2. 左斜轴 q = const (按 r 升序排列端点)
            for (let q = -this.RADIUS; q <= this.RADIUS; q++) {
                const keys = [];
                for (let r = -this.RADIUS; r <= this.RADIUS; r++) {
                    const key = `${q},${r}`;
                    if (this.grid.has(key)) keys.push(key);
                }
                if (keys.length > 0 && keys.every(isFilled)) {
                    lines.push({ axis: 'q', keys });
                }
            }

            // 3. 右斜轴 s = const (即 q + r = -s，按 q 升序排列端点)
            for (let s = -this.RADIUS; s <= this.RADIUS; s++) {
                const keys = [];
                for (let q = -this.RADIUS; q <= this.RADIUS; q++) {
                    const r = -s - q;
                    const key = `${q},${r}`;
                    if (this.grid.has(key)) keys.push(key);
                }
                if (keys.length > 0 && keys.every(isFilled)) {
                    lines.push({ axis: 's', keys });
                }
            }

            return lines;
        }

        _getLineEndpoints(keys) {
            const first = keys[0].split(',').map(Number);
            const last = keys[keys.length - 1].split(',').map(Number);
            return {
                start: this._hexToPixel(first[0], first[1]),
                end: this._hexToPixel(last[0], last[1])
            };
        }

        /**
         * ⬡ 三向轴坐标满行消除算法 (r=const, q=const, s=const)
         */
        _checkClears() {
            const linesToClear = this._findFullAxisLines(null);

            if (linesToClear.length > 0) {
                this.combo++;
                const bonus = linesToClear.length * 150 * this.combo;
                this.score += bonus;

                this.audio.playClear(linesToClear.length, this.combo);
                this.bridge.vibrate(this.combo > 1 || linesToClear.length > 1 ? [18, 28, 24] : 15);

                // 全息屏幕冲击震动（消除轴线越多/连击越高震感越强）
                const shakeIntensity = Math.min(14, 4.2 + linesToClear.length * 2.5 + (this.combo - 1) * 1.6);
                const shakeDuration = Math.min(340, 150 + linesToClear.length * 42 + (this.combo - 1) * 24);
                this.bridge.shake(shakeIntensity, shakeDuration);

                const axisColors = { r: '#00f0ff', q: '#a855f7', s: '#ec4899' };
                const clearedSet = new Set();
                let sumX = 0, sumY = 0, countPts = 0;

                // 为每条消除轴线生成贯穿激光束
                linesToClear.forEach(lineObj => {
                    const ep = this._getLineEndpoints(lineObj.keys);
                    this.clearBeams.push({
                        x1: ep.start.x,
                        y1: ep.start.y,
                        x2: ep.end.x,
                        y2: ep.end.y,
                        color: this.combo > 1 ? '#fbbf24' : (axisColors[lineObj.axis] || '#a855f7'),
                        progress: 0,
                        alpha: 1.0
                    });
                    lineObj.keys.forEach(key => clearedSet.add(key));
                });

                // 爆裂六角晶体碎片粒子
                clearedSet.forEach(key => {
                    const color = this.grid.get(key);
                    const [q, r] = key.split(',').map(Number);
                    const pt = this._hexToPixel(q, r);
                    sumX += pt.x;
                    sumY += pt.y;
                    countPts++;
                    this._createParticles(pt.x, pt.y, color, linesToClear.length > 1 || this.combo > 1);
                    this.grid.set(key, null);
                });

                const cx = countPts > 0 ? sumX / countPts : this.canvas.width / 2;
                const cy = countPts > 0 ? sumY / countPts : this.canvas.height / 2;

                // 冲击波光环
                this.shockwaves.push({
                    x: cx,
                    y: cy,
                    radius: this.hexRadius * 0.6,
                    maxRadius: this.canvas.width * (linesToClear.length >= 2 ? 0.52 : 0.38),
                    alpha: 0.85,
                    color: this.combo > 1 ? '#ec4899' : '#00f0ff'
                });

                // 得分飘字与连击飘字
                this.floatingTexts.push({
                    text: `+${bonus}`,
                    x: cx,
                    y: cy,
                    alpha: 1.0,
                    vy: -1.3 * this.dpr,
                    scale: 0.65,
                    targetScale: linesToClear.length >= 2 ? 1.22 : 1.06,
                    fontSize: 22,
                    color: linesToClear.length >= 2 ? '#00f0ff' : '#fbbf24'
                });
                if (this.combo > 1) {
                    this.floatingTexts.push({
                        text: `COMBO x${this.combo}!`,
                        x: this.canvas.width / 2,
                        y: Math.max(this.hexRadius * 2.4, cy - 30 * this.dpr),
                        alpha: 1.0,
                        vy: -1.05 * this.dpr,
                        scale: 0.55,
                        targetScale: 1.2,
                        fontSize: 18,
                        color: '#ec4899'
                    });
                }

                this.bridge.emit('ON_COMBO_TRIGGER', {
                    comboCount: this.combo,
                    lines: linesToClear.length,
                    scoreGained: bonus,
                    currentScore: this.score
                });

                this._showComboBanner(this.combo, linesToClear.length);
            } else {
                this.combo = 0;
            }
        }

        triggerShake(intensity = 4, duration = 120) {
            this.bridge.shake(intensity, duration);
        }

        _showComboBanner(combo, lines) {
            const banner = document.getElementById('combo-banner');
            if (!banner) return;
            banner.textContent = combo > 1 ? `🔥 HEX COMBO x${combo} (+${lines}轴)` : `⚡ HEX BLAST (+${lines}轴)`;
            banner.classList.add('show');
            clearTimeout(this._comboBannerTimer);
            this._comboBannerTimer = setTimeout(() => banner.classList.remove('show'), 850);
        }

        _checkGameOver() {
            const remaining = this.docks.filter(s => s !== null);
            if (remaining.length === 0) return;

            const canAnyFit = remaining.some(s => this._canPlaceAnywhere(s.cells));
            if (!canAnyFit) {
                // 若仍持有换牌或撤销策略技能，提醒玩家破局
                const canRescueByReroll = this.rerollCharges > 0;
                const canRescueByUndo = this.undoCharges > 0 && this.undoHistory.length > 0;
                if (canRescueByReroll || canRescueByUndo) {
                    this._updateSkillUI(true);
                    const tip = canRescueByReroll
                        ? '⚠️ 蜂巢锁死！按 X 使用「换牌」化解死局'
                        : '⚠️ 蜂巢锁死！按 Z 使用「撤销」回退一步';
                    this.bridge.toast(tip, 'amber', 2600);
                    this.bridge.vibrate([20, 40, 20]);
                    return;
                }

                this.isGameOver = true;
                this._updateSkillUI(false);
                this.audio.playGameOver();
                this.bridge.vibrate([40, 60, 40]);

                if (this.score > this.highScore) {
                    this.highScore = this.score;
                    window.SafeStorage.set('hex_frvr_high_score', this.highScore);
                }
                this._updateScoreUI();

                const finalScoreEl = document.getElementById('final-score-val');
                if (finalScoreEl) finalScoreEl.textContent = this.score;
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
            } else {
                this._updateSkillUI(false);
            }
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
                    setTimeout(() => scoreEl.classList.remove('pop'), 180);
                }
            }
            let isNewHigh = false;
            if (this.score > this.highScore) {
                this.highScore = this.score;
                window.SafeStorage.set('hex_frvr_high_score', this.highScore);
                isNewHigh = true;
            }
            if (highEl) {
                highEl.textContent = this.highScore;
                if (isNewHigh) {
                    highEl.classList.remove('pop');
                    void highEl.offsetWidth;
                    highEl.classList.add('pop');
                    setTimeout(() => highEl.classList.remove('pop'), 260);
                }
            }

            const comboVal = document.getElementById('combo-val');
            const comboHud = document.getElementById('combo-hud');
            if (comboVal) {
                comboVal.textContent = this.combo > 1 ? `🔥x${this.combo}` : `x${this.combo}`;
            }
            if (comboHud) {
                comboHud.classList.toggle('hot', this.combo > 1);
            }

            const payload = {
                current: this.score,
                score: this.score,
                best: this.highScore,
                currentScore: this.score,
                highScore: this.highScore,
                combo: this.combo
            };
            this.bridge.emit('SCORE_UPDATE', payload);
            this.bridge.emit('ON_SCORE_UPDATE', payload);
            if (isNewHigh) {
                this.bridge.emit('ON_NEW_HIGH_SCORE', payload);
            }
        }

        _createParticles(x, y, color, intense = false) {
            const count = intense ? 11 : 8;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (Math.random() * 6.2 + 2) * this.dpr;
                this.particles.push({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: (Math.random() * 4.2 + 2.2) * this.dpr,
                    color: i % 3 === 0 ? '#ffffff' : (color || '#a855f7'),
                    alpha: 1,
                    isCrystal: i % 2 === 0,
                    rot: Math.random() * Math.PI * 2,
                    vrot: (Math.random() - 0.5) * 0.28
                });
            }
        }

        _startLoop() {
            const loop = () => {
                this._render();
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        }

        _render() {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.save();

            // 1. 绘制 61 格蜂巢底盘与落子弹性动画
            const now = performance.now();
            const hexGap = 1.5 * this.dpr;
            for (let [key, color] of this.grid) {
                const [q, r] = key.split(',').map(Number);
                const pt = this._hexToPixel(q, r);

                if (color) {
                    const startT = this.cellAnims.get(key);
                    if (startT !== undefined) {
                        const elapsed = now - startT;
                        if (elapsed >= 220) {
                            this.cellAnims.delete(key);
                            this._drawHexagon(this.ctx, pt.x, pt.y, this.hexRadius - hexGap, color, true);
                        } else if (elapsed >= 0) {
                            const t = elapsed / 220;
                            const scale = t < 0.55
                                ? 0.65 + (1.09 - 0.65) * (t / 0.55)
                                : 1.09 - 0.09 * ((t - 0.55) / 0.45);
                            this._drawHexagon(this.ctx, pt.x, pt.y, (this.hexRadius - hexGap) * scale, color, true, t < 0.5);
                        } else {
                            this._drawHexagon(this.ctx, pt.x, pt.y, this.hexRadius - hexGap, color, true);
                        }
                    } else {
                        this._drawHexagon(this.ctx, pt.x, pt.y, this.hexRadius - hexGap, color, true);
                    }
                } else {
                    const strokeCol = (q === 0 && r === 0)
                        ? 'rgba(168, 85, 247, 0.28)'
                        : 'rgba(255, 255, 255, 0.075)';
                    this._drawHexagon(this.ctx, pt.x, pt.y, this.hexRadius - hexGap, strokeCol, false);
                }
            }

            // 2. 拖拽时的预览 + 即将消除轴线“预判高光”
            if (this.dragState.active && this.dragState.shape) {
                const centerOffset = this._getShapeCenterOffset(this.dragState.shape);
                const anchorX = this.dragState.currX - centerOffset.x * this.hexRadius;
                const anchorY = this.dragState.currY - centerOffset.y * this.hexRadius;
                const targetHex = this._pixelToHex(anchorX, anchorY);
                if (targetHex && this._canPlaceAt(this.dragState.shape.cells, targetHex.q, targetHex.r)) {
                    // 检测若此刻松手将凑满哪些轴线
                    const previewKeys = new Set();
                    this.dragState.shape.cells.forEach(c => {
                        previewKeys.add(`${targetHex.q + c.q},${targetHex.r + c.r}`);
                    });
                    const predictedLines = this._findFullAxisLines(previewKeys);

                    if (predictedLines.length > 0) {
                        const pulse = 0.55 + 0.35 * Math.sin(performance.now() * 0.012);
                        const highlightCells = new Set();
                        predictedLines.forEach(lineObj => {
                            lineObj.keys.forEach(k => highlightCells.add(k));
                        });

                        // 高亮整条即将消除轴线的每一个六边形格
                        highlightCells.forEach(key => {
                            const [hq, hr] = key.split(',').map(Number);
                            const pt = this._hexToPixel(hq, hr);
                            this._drawHexagonHighlight(this.ctx, pt.x, pt.y, this.hexRadius - 1.2, pulse);
                        });

                        // 沿每条预判消除轴线绘制霓虹能量指引线
                        predictedLines.forEach(lineObj => {
                            const ep = this._getLineEndpoints(lineObj.keys);
                            this.ctx.save();
                            this.ctx.strokeStyle = `rgba(0, 240, 255, ${0.42 + 0.32 * pulse})`;
                            this.ctx.lineWidth = this.hexRadius * 0.42;
                            this.ctx.lineCap = 'round';
                            this.ctx.shadowColor = '#00f0ff';
                            this.ctx.shadowBlur = 18 * this.dpr;
                            this.ctx.beginPath();
                            this.ctx.moveTo(ep.start.x, ep.start.y);
                            this.ctx.lineTo(ep.end.x, ep.end.y);
                            this.ctx.stroke();

                            this.ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * pulse})`;
                            this.ctx.lineWidth = 2.2 * this.dpr;
                            this.ctx.beginPath();
                            this.ctx.moveTo(ep.start.x, ep.start.y);
                            this.ctx.lineTo(ep.end.x, ep.end.y);
                            this.ctx.stroke();
                            this.ctx.restore();
                        });
                    }

                    // 绘制落点吸附虚影
                    this.dragState.shape.cells.forEach(c => {
                        const pt = this._hexToPixel(targetHex.q + c.q, targetHex.r + c.r);
                        const ghostColor = predictedLines.length > 0
                            ? 'rgba(0, 240, 255, 0.55)'
                            : 'rgba(168, 85, 247, 0.44)';
                        this._drawHexagon(this.ctx, pt.x, pt.y, this.hexRadius - hexGap, ghostColor, true, predictedLines.length > 0);
                    });
                }
            }

            // 2.5 三向消除霓虹激光束
            for (let i = this.clearBeams.length - 1; i >= 0; i--) {
                const beam = this.clearBeams[i];
                beam.progress = Math.min(1, beam.progress + 0.095);
                beam.alpha -= 0.042;
                if (beam.alpha <= 0) {
                    this.clearBeams.splice(i, 1);
                    continue;
                }
                const curX2 = beam.x1 + (beam.x2 - beam.x1) * beam.progress;
                const curY2 = beam.y1 + (beam.y2 - beam.y1) * beam.progress;
                this.ctx.save();
                this.ctx.lineCap = 'round';

                // 外层宽霓虹光束
                this.ctx.globalAlpha = beam.alpha * 0.72;
                this.ctx.strokeStyle = beam.color;
                this.ctx.lineWidth = this.hexRadius * (0.45 + 0.75 * beam.alpha);
                this.ctx.shadowColor = beam.color;
                this.ctx.shadowBlur = 22 * this.dpr;
                this.ctx.beginPath();
                this.ctx.moveTo(beam.x1, beam.y1);
                this.ctx.lineTo(beam.x2, beam.y2);
                this.ctx.stroke();

                // 中心扫射白光核心
                this.ctx.globalAlpha = beam.alpha;
                this.ctx.strokeStyle = '#ffffff';
                this.ctx.lineWidth = 4.2 * this.dpr;
                this.ctx.beginPath();
                this.ctx.moveTo(beam.x1, beam.y1);
                this.ctx.lineTo(curX2, curY2);
                this.ctx.stroke();
                this.ctx.restore();
            }

            // 2.6 冲击波光环
            for (let i = this.shockwaves.length - 1; i >= 0; i--) {
                const sw = this.shockwaves[i];
                sw.radius += (sw.maxRadius - sw.radius) * 0.16;
                sw.alpha -= 0.046;
                if (sw.alpha <= 0) {
                    this.shockwaves.splice(i, 1);
                    continue;
                }
                this.ctx.save();
                this.ctx.globalAlpha = sw.alpha;
                this.ctx.strokeStyle = sw.color;
                this.ctx.lineWidth = 3 * this.dpr * sw.alpha;
                this.ctx.shadowColor = sw.color;
                this.ctx.shadowBlur = 14 * this.dpr;
                this.ctx.beginPath();
                this.ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
                this.ctx.stroke();
                this.ctx.restore();
            }

            // 3. 六角晶体碎片粒子渲染
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.vx *= 0.93;
                p.vy *= 0.93;
                p.rot = (p.rot || 0) + (p.vrot || 0);
                p.alpha -= 0.026;

                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                } else {
                    this.ctx.save();
                    this.ctx.globalAlpha = p.alpha;
                    this.ctx.fillStyle = p.color;
                    this.ctx.shadowColor = p.color;
                    this.ctx.shadowBlur = 10 * this.dpr;
                    if (p.isCrystal) {
                        this.ctx.translate(p.x, p.y);
                        this.ctx.rotate(p.rot);
                        this.ctx.beginPath();
                        const r = p.radius * 1.15;
                        for (let k = 0; k < 6; k++) {
                            const ang = (Math.PI / 3) * k;
                            const hx = r * Math.cos(ang);
                            const hy = r * Math.sin(ang);
                            if (k === 0) this.ctx.moveTo(hx, hy);
                            else this.ctx.lineTo(hx, hy);
                        }
                        this.ctx.closePath();
                        this.ctx.fill();
                        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
                        this.ctx.lineWidth = 1;
                        this.ctx.stroke();
                    } else {
                        this.ctx.beginPath();
                        this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                        this.ctx.fill();
                    }
                    this.ctx.restore();
                }
            }

            // 4. 浮动得分跳字渲染
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.y += ft.vy;
                ft.vy *= 0.97;
                if (ft.scale !== undefined && ft.targetScale !== undefined) {
                    ft.scale += (ft.targetScale - ft.scale) * 0.22;
                }
                ft.alpha -= 0.019;
                if (ft.alpha <= 0) {
                    this.floatingTexts.splice(i, 1);
                } else {
                    this.ctx.save();
                    this.ctx.globalAlpha = Math.min(1, ft.alpha * 1.2);
                    const sc = ft.scale || 1;
                    const fs = Math.round((ft.fontSize || 18) * this.dpr * sc);
                    this.ctx.font = `900 ${fs}px "JetBrains Mono", system-ui, -apple-system, sans-serif`;
                    this.ctx.textAlign = 'center';
                    this.ctx.textBaseline = 'middle';
                    this.ctx.lineWidth = 4 * this.dpr;
                    this.ctx.strokeStyle = 'rgba(8, 8, 20, 0.88)';
                    this.ctx.strokeText(ft.text, ft.x, ft.y);
                    this.ctx.fillStyle = ft.color || '#fbbf24';
                    this.ctx.shadowColor = ft.color || '#fbbf24';
                    this.ctx.shadowBlur = 12 * this.dpr;
                    this.ctx.fillText(ft.text, ft.x, ft.y);
                    this.ctx.restore();
                }
            }

            this.ctx.restore();
        }

        _drawHexagonHighlight(ctx, x, y, radius, pulse) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 6;
                const hx = x + radius * Math.cos(angle);
                const hy = y + radius * Math.sin(angle);
                if (i === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fillStyle = `rgba(251, 191, 36, ${0.22 + 0.18 * pulse})`;
            ctx.fill();
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 14 * this.dpr;
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.65 + 0.3 * pulse})`;
            ctx.lineWidth = 2.2 * this.dpr;
            ctx.stroke();
            ctx.restore();
        }

        _drawHexagon(ctx, x, y, radius, color, isFill = true, glow = false) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 6; // Pointy-topped
                const hx = x + radius * Math.cos(angle);
                const hy = y + radius * Math.sin(angle);
                if (i === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();

            const scaleUnit = ctx === this.ctx ? this.dpr : 1;
            if (glow) {
                ctx.shadowColor = color;
                ctx.shadowBlur = 12 * scaleUnit;
            }

            if (isFill) {
                ctx.fillStyle = color;
                ctx.fill();
                // 六角水晶立面高光渐变
                const sheen = ctx.createLinearGradient(x, y - radius, x, y + radius);
                sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
                sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
                sheen.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
                ctx.fillStyle = sheen;
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
                ctx.lineWidth = 1.2 * scaleUnit;
                ctx.stroke();
            } else {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.lineWidth = 1 * scaleUnit;
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.HexGame = new HexGame();
    });

})(window);
