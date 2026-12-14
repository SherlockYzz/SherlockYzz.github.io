/**
 * 🧊 Lahairo Blocks (拉海洛方块) - 核心引擎
 * 严守规范：8x8 几何网格、不可旋转、防遮挡触控抬升、动态 DPR 映射、微振动与防死局发牌保底
 */
(function(window) {
    'use strict';

    // 经典几何形状库 (不可旋转)
    const SHAPES = [
        // 单点与线段
        { name: 'dot', matrix: [[1]], color: '#00f0ff' },
        { name: 'line2_h', matrix: [[1, 1]], color: '#38bdf8' },
        { name: 'line2_v', matrix: [[1], [1]], color: '#38bdf8' },
        { name: 'line3_h', matrix: [[1, 1, 1]], color: '#00f0ff' },
        { name: 'line3_v', matrix: [[1], [1], [1]], color: '#00f0ff' },
        { name: 'line4_h', matrix: [[1, 1, 1, 1]], color: '#818cf8' },
        { name: 'line4_v', matrix: [[1], [1], [1], [1]], color: '#818cf8' },
        { name: 'line5_h', matrix: [[1, 1, 1, 1, 1]], color: '#c084fc' },
        { name: 'line5_v', matrix: [[1], [1], [1], [1], [1]], color: '#c084fc' },
        
        // 正方矩阵
        { name: 'square2', matrix: [[1, 1], [1, 1]], color: '#fbbf24' },
        { name: 'square3', matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], color: '#f59e0b' },
        
        // L 形与反 L 形
        { name: 'L2_1', matrix: [[1, 0], [1, 1]], color: '#f43f5e' },
        { name: 'L2_2', matrix: [[0, 1], [1, 1]], color: '#f43f5e' },
        { name: 'L2_3', matrix: [[1, 1], [1, 0]], color: '#f43f5e' },
        { name: 'L2_4', matrix: [[1, 1], [0, 1]], color: '#f43f5e' },
        { name: 'L3_1', matrix: [[1, 0, 0], [1, 0, 0], [1, 1, 1]], color: '#ec4899' },
        { name: 'L3_2', matrix: [[0, 0, 1], [0, 0, 1], [1, 1, 1]], color: '#ec4899' },
        { name: 'L3_3', matrix: [[1, 1, 1], [1, 0, 0], [1, 0, 0]], color: '#ec4899' },
        { name: 'L3_4', matrix: [[1, 1, 1], [0, 0, 1], [0, 0, 1]], color: '#ec4899' },
        
        // T 形与十字
        { name: 'T1', matrix: [[1, 1, 1], [0, 1, 0]], color: '#a855f7' },
        { name: 'T2', matrix: [[0, 1, 0], [1, 1, 1]], color: '#a855f7' },
        { name: 'T3', matrix: [[1, 0], [1, 1], [1, 0]], color: '#a855f7' },
        { name: 'T4', matrix: [[0, 1], [1, 1], [0, 1]], color: '#a855f7' }
    ];

    class LahairoGame {
        constructor() {
            this.GRID_SIZE = 8;
            this.board = Array(8).fill(null).map(() => Array(8).fill(null));
            
            this.score = 0;
            this.highScore = Number(window.SafeStorage.get('lahairo_high_score', 0)) || 0;
            this.combo = 0;
            this.isGameOver = false;
            this.isPaused = false;

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('lahairo-blocks');
            this.highScore = Math.max(
                Number(window.SafeStorage.get('lahairo_high_score', 0)) || 0,
                this.bridge.getHighScore()
            );
            this._pausedByHelp = false;
            this.bridge.bindGame(this);

            // 视口屏幕震颤状态
            this.shake = { intensity: 0, duration: 0, startTime: 0 };

            // 策略技能状态：撤销(初始2/上限3/消除每500分+1) & 量子换牌(初始2)
            this.MAX_UNDO_CHARGES = 3;
            this.UNDO_RECHARGE_STEP = 500;
            this.undoCharges = 2;
            this.rerollCharges = 2;
            this.clearScoreEarned = 0;
            this.maxClearScoreReached = 0;
            this.undoHistory = [];

            // 候选手牌
            this.docks = [null, null, null];
            
            // 粒子、扫描激光波、冲击波、落子弹性动画与悬浮文字系统
            this.particles = [];
            this.clearBeams = [];
            this.shockwaves = [];
            this.floatingTexts = [];
            this.cellAnims = new Map();
            this._comboBannerTimer = null;
            this._lastSnapKey = null;
            this._dragGhostCanvas = null;
            this._lastDisplayedScore = 0;
            
            // 拖拽状态
            this.dragState = {
                active: false,
                pointerId: null,
                slotIndex: -1,
                piece: null,
                startX: 0,
                startY: 0,
                currX: 0,
                currY: 0,
                isTouch: false,
                liftOffset: 70 // 手机防遮挡上移像素
            };

            this.canvas = document.getElementById('board-canvas');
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

            this.bridge.emit('ON_READY', { game: 'lahairo-blocks' });
        }

        _initDPI() {
            const container = this.canvas.parentElement;
            const dpr = window.devicePixelRatio || 1;
            let side = 360;
            if (container) {
                const cRect = container.getBoundingClientRect();
                const availW = Math.max(100, cRect.width);
                const availH = Math.max(100, cRect.height - 4);
                side = Math.floor(Math.min(availW, availH, 400));
            } else {
                const rect = this.canvas.getBoundingClientRect();
                side = Math.floor(Math.min(rect.width || 360, rect.height || 360, 400));
            }
            this.canvas.style.width = `${side}px`;
            this.canvas.style.height = `${side}px`;
            this.canvas.width = side * dpr;
            this.canvas.height = side * dpr;
            this.dpr = dpr;
            this.cellSize = this.canvas.width / this.GRID_SIZE;
            this.dragState.liftOffset = 70 * dpr; // 动态乘以 DPR 防手指遮挡
            if (this.docks && this.docks.some(d => d !== null)) {
                this._renderDockElements();
            }
        }

        restart() {
            this.board = Array(8).fill(null).map(() => Array(8).fill(null));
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
            this.clearScoreEarned = 0;
            this.maxClearScoreReached = 0;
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
         * 发牌保底算法 (Fair Spawner) - 确保至少 1 个手牌在当前盘面有处可放
         */
        _spawnDocks() {
            const availableSpaces = this._getAvailablePlacements();
            
            for (let i = 0; i < 3; i++) {
                if (i === 0 && availableSpaces.length > 0) {
                    // 第一个槽位保底刷出有合法位置的形状
                    const validShapes = SHAPES.filter(s => this._canPlaceAnywhere(s.matrix));
                    this.docks[i] = validShapes.length > 0
                        ? validShapes[Math.floor(Math.random() * validShapes.length)]
                        : SHAPES[Math.floor(Math.random() * SHAPES.length)];
                } else {
                    this.docks[i] = SHAPES[Math.floor(Math.random() * SHAPES.length)];
                }
            }
            this._renderDockElements(true);
            this._checkGameOver();
        }

        _renderDockElements(animate = false) {
            this.dockElements.forEach((el, idx) => {
                el.innerHTML = '';
                el.classList.remove('deal-in', 'unplaceable');
                const piece = this.docks[idx];
                if (!piece) return;

                if (!this._canPlaceAnywhere(piece.matrix)) {
                    el.classList.add('unplaceable');
                }
                if (animate) {
                    el.classList.add('deal-in');
                }

                const pieceCanvas = document.createElement('canvas');
                const pCols = piece.matrix[0].length;
                const pRows = piece.matrix.length;
                const maxDim = Math.max(pCols, pRows);
                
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
                const bs = (boxSize - 10) / maxDim;
                const startX = (boxSize - pCols * bs) / 2;
                const startY = (boxSize - pRows * bs) / 2;

                for (let r = 0; r < pRows; r++) {
                    for (let c = 0; c < pCols; c++) {
                        if (piece.matrix[r][c]) {
                            this._drawRoundedRect(
                                pCtx, 
                                startX + c * bs + 1, 
                                startY + r * bs + 1, 
                                bs - 2, 
                                bs - 2, 
                                4, 
                                piece.color,
                                true
                            );
                        }
                    }
                }
                el.appendChild(pieceCanvas);
            });
        }

        _bindEvents() {
            window.addEventListener('resize', () => {
                this._initDPI();
            });
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => {
                    this._initDPI();
                });
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            // 绑定手牌槽位 Pointerdown
            this.dockElements.forEach((slotEl, idx) => {
                slotEl.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    if (this.isGameOver || this.isPaused || this.dragState.active || !this.docks[idx]) return;

                    this.dragState.active = true;
                    this.dragState.pointerId = e.pointerId;
                    this.dragState.slotIndex = idx;
                    this.dragState.piece = this.docks[idx];
                    this.dragState.isTouch = e.pointerType === 'touch';
                    this._lastSnapKey = null;

                    const pt = this._getCanvasPoint(e);
                    this.dragState.currX = pt.x;
                    this.dragState.currY = pt.y - (this.dragState.isTouch ? this.dragState.liftOffset : 0);
                    
                    slotEl.style.opacity = '0.25';
                    this.audio.playPickup();
                    this._createDragGhost(this.dragState.piece, e.clientX, e.clientY, this.dragState.isTouch);
                });
            });

            // 全局移动监听 (带防遮挡与事件穿透隔离)
            window.addEventListener('pointermove', (e) => {
                if (!this.dragState.active || this.isPaused || this.isGameOver) return;
                if (this.dragState.pointerId !== null && e.pointerId !== this.dragState.pointerId) return;
                e.preventDefault();
                e.stopPropagation();
                const pt = this._getCanvasPoint(e);
                this.dragState.currX = pt.x;
                this.dragState.currY = pt.y - (this.dragState.isTouch ? this.dragState.liftOffset : 0);
                this._moveDragGhost(e.clientX, e.clientY, this.dragState.isTouch);

                const snap = this._getSnapTarget();
                if (snap && this._canPlaceAt(this.dragState.piece.matrix, snap.row, snap.col)) {
                    const key = `${snap.row},${snap.col}`;
                    if (key !== this._lastSnapKey) {
                        this._lastSnapKey = key;
                        const { previewRows, previewCols } = this._getPredictedClearLines(this.dragState.piece.matrix, snap.row, snap.col);
                        this.audio.playSnapTick(previewRows.size > 0 || previewCols.size > 0);
                    }
                } else {
                    this._lastSnapKey = null;
                }
            }, { passive: false });

            // 松手放置监听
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

            // ⚠️ 终极防线：pointercancel 异常中断回弹保护
            window.addEventListener('pointercancel', (e) => {
                if (!this.dragState.active) return;
                if (this.dragState.pointerId !== null && e.pointerId !== this.dragState.pointerId) return;
                e.stopPropagation();
                this._cancelDrag();
            });

            // 技能按钮与快捷键 (Z 撤销 / X 量子换牌)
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

            // 按钮事件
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

        _createDragGhost(piece, clientX, clientY, isTouch) {
            this._removeDragGhost();
            const pCols = piece.matrix[0].length;
            const pRows = piece.matrix.length;
            const cssCell = (this.cellSize / this.dpr) || 42;
            const width = Math.ceil(pCols * cssCell);
            const height = Math.ceil(pRows * cssCell);

            const ghost = document.createElement('canvas');
            ghost.className = 'drag-ghost-canvas';
            ghost.width = Math.ceil(width * this.dpr);
            ghost.height = Math.ceil(height * this.dpr);
            ghost.style.width = `${width}px`;
            ghost.style.height = `${height}px`;
            ghost.dataset.w = String(width);
            ghost.dataset.h = String(height);

            const gCtx = ghost.getContext('2d');
            gCtx.scale(this.dpr, this.dpr);
            for (let r = 0; r < pRows; r++) {
                for (let c = 0; c < pCols; c++) {
                    if (piece.matrix[r][c]) {
                        this._drawRoundedRect(gCtx, c * cssCell + 2, r * cssCell + 2, cssCell - 4, cssCell - 4, 6, piece.color, true, true);
                    }
                }
            }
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
            const tx = clientX - w / 2;
            const ty = clientY - liftCss - h / 2;
            ghost.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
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
            this.dragState.piece = null;
            this.dragState.slotIndex = -1;
            this._lastSnapKey = null;
        }

        _saveUndoSnapshot() {
            this.undoHistory.push({
                board: this.board.map(row => [...row]),
                score: this.score,
                combo: this.combo,
                clearScoreEarned: this.clearScoreEarned,
                docks: this.docks.map(p => p ? {
                    name: p.name,
                    matrix: p.matrix.map(r => [...r]),
                    color: p.color
                } : null)
            });
            if (this.undoHistory.length > 5) {
                this.undoHistory.shift();
            }
        }

        undo() {
            if (this.isGameOver || this.isPaused) return;
            if (this.undoCharges <= 0) {
                this.bridge.toast('↩ 撤销次数不足（消除累计每 500 分充能 +1）', 'rose', 1700);
                return;
            }
            if (this.undoHistory.length === 0) {
                this.bridge.toast('↩ 当前没有可撤销的步骤', 'cyan', 1400);
                return;
            }

            this._cancelDrag();
            const snap = this.undoHistory.pop();
            this.board = snap.board;
            this.score = snap.score;
            this.combo = snap.combo;
            this.clearScoreEarned = snap.clearScoreEarned;
            this.docks = snap.docks;
            this.undoCharges--;

            this.audio.playUndo();
            this.bridge.vibrate(14);
            this._renderDockElements();
            this._updateScoreUI();
            this._updateSkillUI();
            this.bridge.toast(`↩ 已撤销上一步 (剩余 ${this.undoCharges}/${this.MAX_UNDO_CHARGES})`, 'cyan', 1500);
        }

        rerollDocks() {
            if (this.isGameOver || this.isPaused) return;
            if (this.rerollCharges <= 0) {
                this.bridge.toast('🔀 量子换牌次数已用完', 'rose', 1500);
                return;
            }
            const activeIndices = [];
            for (let i = 0; i < 3; i++) {
                if (this.docks[i] !== null) activeIndices.push(i);
            }
            if (activeIndices.length === 0) return;

            this._cancelDrag();
            this.rerollCharges--;

            const validShapes = SHAPES.filter(s => this._canPlaceAnywhere(s.matrix));
            activeIndices.forEach((slotIdx, order) => {
                if (order === 0 && validShapes.length > 0) {
                    // 至少保证首张重抽手牌可在当前盘面落位
                    const altValid = validShapes.filter(s => !this.docks[slotIdx] || s.name !== this.docks[slotIdx].name);
                    const pool = altValid.length > 0 ? altValid : validShapes;
                    this.docks[slotIdx] = pool[Math.floor(Math.random() * pool.length)];
                } else {
                    const pool = validShapes.length > 0 && Math.random() < 0.65 ? validShapes : SHAPES;
                    this.docks[slotIdx] = pool[Math.floor(Math.random() * pool.length)];
                }
            });

            this.audio.playReroll();
            this.bridge.vibrate([12, 20, 12]);
            this._renderDockElements(true);
            this._updateSkillUI();
            this.bridge.toast(`🔀 量子换牌完成 (剩余 ${this.rerollCharges} 次)`, 'violet', 1600);
            this._checkGameOver();
        }

        _updateSkillUI(alertRescue = false) {
            const btnUndo = document.getElementById('btn-undo');
            const btnReroll = document.getElementById('btn-reroll');
            const undoCountEl = document.getElementById('undo-count');
            const rerollCountEl = document.getElementById('reroll-count');
            const chargeFill = document.getElementById('undo-charge-fill');

            if (undoCountEl) undoCountEl.textContent = `${this.undoCharges}/${this.MAX_UNDO_CHARGES}`;
            if (rerollCountEl) rerollCountEl.textContent = `${this.rerollCharges}`;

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
            if (chargeFill) {
                const pct = this.undoCharges >= this.MAX_UNDO_CHARGES
                    ? 100
                    : Math.round(((this.maxClearScoreReached % this.UNDO_RECHARGE_STEP) / this.UNDO_RECHARGE_STEP) * 100);
                chargeFill.style.width = `${pct}%`;
            }
        }

        _handleDrop() {
            const piece = this.dragState.piece;
            const slotIdx = this.dragState.slotIndex;
            const snap = this._getSnapTarget();

            if (snap && this._canPlaceAt(piece.matrix, snap.row, snap.col)) {
                // 保存落子前完整快照供撤销使用
                this._saveUndoSnapshot();
                this._removeDragGhost();

                // 合法放置
                this._placePiece(piece, snap.row, snap.col);
                this.docks[slotIdx] = null;
                this.dockElements[slotIdx].innerHTML = '';
                this.dockElements[slotIdx].classList.remove('unplaceable', 'deal-in');
                this.dockElements[slotIdx].style.opacity = '1';
                this.audio.playPlace();
                this.bridge.vibrate(10);

                // 执行消除检查
                this._checkClears();

                // 若 3 个手牌全放空，刷新下一轮
                if (this.docks.every(d => d === null)) {
                    this._spawnDocks();
                } else {
                    this._refreshDockPlaceableState();
                    this._checkGameOver();
                }
                this._updateSkillUI();
            } else {
                // 放下失败，弹回原位
                this.audio.playReject();
                this._cancelDrag();
            }

            this.dragState.active = false;
            this.dragState.pointerId = null;
            this.dragState.piece = null;
            this.dragState.slotIndex = -1;
            this._lastSnapKey = null;
        }

        _refreshDockPlaceableState() {
            this.dockElements.forEach((el, idx) => {
                const p = this.docks[idx];
                if (!p) {
                    el.classList.remove('unplaceable');
                    return;
                }
                el.classList.toggle('unplaceable', !this._canPlaceAnywhere(p.matrix));
            });
        }

        _getSnapTarget() {
            if (!this.dragState.piece) return null;
            const piece = this.dragState.piece;
            const pCols = piece.matrix[0].length;
            const pRows = piece.matrix.length;

            const gridX = this.dragState.currX - (pCols * this.cellSize) / 2;
            const gridY = this.dragState.currY - (pRows * this.cellSize) / 2;

            const col = Math.round(gridX / this.cellSize);
            const row = Math.round(gridY / this.cellSize);

            if (row >= 0 && row + pRows <= this.GRID_SIZE && col >= 0 && col + pCols <= this.GRID_SIZE) {
                return { row, col };
            }
            return null;
        }

        _canPlaceAt(matrix, startRow, startCol) {
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c]) {
                        const tr = startRow + r;
                        const tc = startCol + c;
                        if (tr < 0 || tr >= this.GRID_SIZE || tc < 0 || tc >= this.GRID_SIZE) return false;
                        if (this.board[tr][tc] !== null) return false;
                    }
                }
            }
            return true;
        }

        _canPlaceAnywhere(matrix) {
            for (let r = 0; r <= this.GRID_SIZE - matrix.length; r++) {
                for (let c = 0; c <= this.GRID_SIZE - matrix[0].length; c++) {
                    if (this._canPlaceAt(matrix, r, c)) return true;
                }
            }
            return false;
        }

        _getAvailablePlacements() {
            const list = [];
            for (let r = 0; r < this.GRID_SIZE; r++) {
                for (let c = 0; c < this.GRID_SIZE; c++) {
                    if (this.board[r][c] === null) list.push({ r, c });
                }
            }
            return list;
        }

        _placePiece(piece, startRow, startCol) {
            let cellsCount = 0;
            const now = performance.now();
            for (let r = 0; r < piece.matrix.length; r++) {
                for (let c = 0; c < piece.matrix[0].length; c++) {
                    if (piece.matrix[r][c]) {
                        const tr = startRow + r;
                        const tc = startCol + c;
                        this.board[tr][tc] = piece.color;
                        this.cellAnims.set(`${tr},${tc}`, now + cellsCount * 22);
                        cellsCount++;
                    }
                }
            }
            this.score += cellsCount * 10;
            this._updateScoreUI();
        }

        /**
         * 行列满格消除与多米诺连击判定
         */
        _checkClears() {
            const fullRows = [];
            const fullCols = [];

            // 检查行
            for (let r = 0; r < this.GRID_SIZE; r++) {
                if (this.board[r].every(cell => cell !== null)) {
                    fullRows.push(r);
                }
            }
            // 检查列
            for (let c = 0; c < this.GRID_SIZE; c++) {
                let full = true;
                for (let r = 0; r < this.GRID_SIZE; r++) {
                    if (this.board[r][c] === null) { full = false; break; }
                }
                if (full) fullCols.push(c);
            }

            const totalLines = fullRows.length + fullCols.length;

            if (totalLines > 0) {
                this.combo++;
                const bonus = totalLines * 100 * this.combo;
                this.score += bonus;

                // 消除累计积分每满 500 分充能 1 次撤销（上限 3 次，防撤销刷充能）
                const prevSteps = Math.floor(this.maxClearScoreReached / this.UNDO_RECHARGE_STEP);
                this.clearScoreEarned += bonus;
                if (this.clearScoreEarned > this.maxClearScoreReached) {
                    this.maxClearScoreReached = this.clearScoreEarned;
                    const newSteps = Math.floor(this.maxClearScoreReached / this.UNDO_RECHARGE_STEP);
                    if (newSteps > prevSteps) {
                        let added = 0;
                        for (let s = prevSteps; s < newSteps; s++) {
                            if (this.undoCharges < this.MAX_UNDO_CHARGES) {
                                this.undoCharges++;
                                added++;
                            }
                        }
                        if (added > 0) {
                            this.audio.playCharge();
                            this.bridge.toast(`↩ 撤销充能 +${added} (${this.undoCharges}/${this.MAX_UNDO_CHARGES})`, 'emerald', 1800);
                        }
                    }
                }

                this._updateScoreUI();

                // 调用 UniversalBridge 全息屏幕冲击震动（多行/连击越强震感越强）
                const shakeIntensity = Math.min(13, 4 + totalLines * 2.4 + (this.combo - 1) * 1.6);
                const shakeDuration = Math.min(320, 140 + totalLines * 42 + (this.combo - 1) * 24);
                this.bridge.shake(shakeIntensity, shakeDuration);

                // 计算消除中心点，用于得分飘字与冲击波
                const centerX = fullCols.length > 0
                    ? (fullCols.reduce((a, b) => a + b, 0) / fullCols.length + 0.5) * this.cellSize
                    : this.canvas.width / 2;
                const centerY = fullRows.length > 0
                    ? (fullRows.reduce((a, b) => a + b, 0) / fullRows.length + 0.5) * this.cellSize
                    : this.canvas.height / 2;

                // 棋盘得分飘字动画
                this.floatingTexts.push({
                    text: `+${bonus}`,
                    x: centerX,
                    y: centerY,
                    alpha: 1.0,
                    vy: -1.35 * this.dpr,
                    scale: 0.65,
                    targetScale: totalLines >= 2 ? 1.25 : 1.05,
                    fontSize: 22,
                    color: totalLines >= 2 ? '#00f0ff' : '#fbbf24'
                });
                if (this.combo > 1) {
                    this.floatingTexts.push({
                        text: `COMBO x${this.combo}!`,
                        x: this.canvas.width / 2,
                        y: Math.max(this.cellSize * 1.4, centerY - 30 * this.dpr),
                        alpha: 1.0,
                        vy: -1.05 * this.dpr,
                        scale: 0.55,
                        targetScale: 1.2,
                        fontSize: 18,
                        color: '#ff3388'
                    });
                }

                // 冲击光环波纹
                this.shockwaves.push({
                    x: centerX,
                    y: centerY,
                    radius: this.cellSize * 0.4,
                    maxRadius: this.canvas.width * (totalLines >= 2 ? 0.68 : 0.48),
                    alpha: 0.85,
                    color: this.combo > 1 ? '#ec4899' : '#00f0ff'
                });

                // 播放阶梯音阶与触觉震动
                this.audio.playClear(totalLines, this.combo);
                this.bridge.vibrate(this.combo > 1 ? [15, 30, 20] : 15);

                // 生成高光扫描激光波 + 粒子爆炸
                fullRows.forEach(r => {
                    this.clearBeams.push({
                        type: 'row',
                        index: r,
                        color: this.combo > 1 ? '#fbbf24' : '#00f0ff',
                        progress: 0,
                        alpha: 1.0
                    });
                    for (let c = 0; c < this.GRID_SIZE; c++) {
                        this._createParticles(c * this.cellSize + this.cellSize / 2, r * this.cellSize + this.cellSize / 2, this.board[r][c], true);
                        this.board[r][c] = null;
                    }
                });
                fullCols.forEach(c => {
                    this.clearBeams.push({
                        type: 'col',
                        index: c,
                        color: this.combo > 1 ? '#ec4899' : '#a855f7',
                        progress: 0,
                        alpha: 1.0
                    });
                    for (let r = 0; r < this.GRID_SIZE; r++) {
                        if (this.board[r][c]) {
                            this._createParticles(c * this.cellSize + this.cellSize / 2, r * this.cellSize + this.cellSize / 2, this.board[r][c], true);
                            this.board[r][c] = null;
                        }
                    }
                });

                // 广播连击事件给宿主 (桌宠喝彩/主页互动)
                this.bridge.emit('ON_COMBO_TRIGGER', {
                    comboCount: this.combo,
                    lines: totalLines,
                    scoreGained: bonus,
                    currentScore: this.score
                });

                this._showComboBanner(this.combo, totalLines);
            } else {
                this.combo = 0;
            }
        }

        _showComboBanner(combo, lines) {
            const banner = document.getElementById('combo-banner');
            if (!banner) return;
            banner.textContent = combo > 1 ? `🔥 COMBO x${combo} (+${lines}行)` : `⚡ CLEAR (+${lines}行)`;
            banner.classList.add('show');
            clearTimeout(this._comboBannerTimer);
            this._comboBannerTimer = setTimeout(() => {
                banner.classList.remove('show');
            }, 850);
        }

        triggerShake(intensity = 4, duration = 120) {
            this.bridge.shake(intensity, duration);
        }

        _checkGameOver() {
            // 校验手牌中是否仍有至少一个方块能在当前盘面放下
            const remaining = this.docks.filter(p => p !== null);
            if (remaining.length === 0) return;

            const canAnyFit = remaining.some(p => this._canPlaceAnywhere(p.matrix));
            if (!canAnyFit) {
                // 若玩家仍持有量子换牌或可撤销步数，提醒其使用策略技能绝境求生
                const canRescueByReroll = this.rerollCharges > 0;
                const canRescueByUndo = this.undoCharges > 0 && this.undoHistory.length > 0;
                if (canRescueByReroll || canRescueByUndo) {
                    this._updateSkillUI(true);
                    const tip = canRescueByReroll
                        ? '⚠️ 空间锁死！按 X 使用「量子换牌」绝境破局'
                        : '⚠️ 空间锁死！按 Z 使用「撤销」回退一步';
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
                    window.SafeStorage.set('lahairo_high_score', this.highScore);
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
                window.SafeStorage.set('lahairo_high_score', this.highScore);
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

            const payload = {
                current: this.score,
                score: this.score,
                best: this.highScore,
                currentScore: this.score,
                highScore: this.highScore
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
                const speed = (Math.random() * 6.5 + 2.2) * this.dpr;
                this.particles.push({
                    x: x,
                    y: y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: (Math.random() * 3.8 + 1.8) * this.dpr,
                    color: i % 3 === 0 ? '#ffffff' : (color || '#00f0ff'),
                    alpha: 1,
                    shape: i % 2 === 0 ? 'shard' : 'dot',
                    rot: Math.random() * Math.PI * 2,
                    vrot: (Math.random() - 0.5) * 0.32
                });
            }
        }

        _getPredictedClearLines(matrix, startRow, startCol) {
            const previewRows = new Set();
            const previewCols = new Set();
            const placedSet = new Set();
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c]) {
                        placedSet.add(`${startRow + r},${startCol + c}`);
                    }
                }
            }
            for (let r = 0; r < this.GRID_SIZE; r++) {
                let full = true;
                for (let c = 0; c < this.GRID_SIZE; c++) {
                    if (this.board[r][c] === null && !placedSet.has(`${r},${c}`)) {
                        full = false;
                        break;
                    }
                }
                if (full) previewRows.add(r);
            }
            for (let c = 0; c < this.GRID_SIZE; c++) {
                let full = true;
                for (let r = 0; r < this.GRID_SIZE; r++) {
                    if (this.board[r][c] === null && !placedSet.has(`${r},${c}`)) {
                        full = false;
                        break;
                    }
                }
                if (full) previewCols.add(c);
            }
            return { previewRows, previewCols };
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

            // 1. 绘制 8x8 网格背景与晶核落子动画
            const now = performance.now();
            const pad = 2 * this.dpr;
            const rad = 6 * this.dpr;
            for (let r = 0; r < this.GRID_SIZE; r++) {
                for (let c = 0; c < this.GRID_SIZE; c++) {
                    const x = c * this.cellSize;
                    const y = r * this.cellSize;
                    
                    // 默认底盘单元格
                    this._drawRoundedRect(this.ctx, x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, rad, 'rgba(255, 255, 255, 0.055)', false);

                    // 已有固定方块（带弹性弹出微动效）
                    if (this.board[r][c]) {
                        const animKey = `${r},${c}`;
                        const startT = this.cellAnims.get(animKey);
                        if (startT !== undefined) {
                            const elapsed = now - startT;
                            if (elapsed >= 220) {
                                this.cellAnims.delete(animKey);
                                this._drawRoundedRect(this.ctx, x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, rad, this.board[r][c], true);
                            } else if (elapsed >= 0) {
                                const t = elapsed / 220;
                                // 弹性回弹曲线 (0.68 -> 1.08 -> 1.0)
                                const scale = t < 0.55
                                    ? 0.68 + (1.08 - 0.68) * (t / 0.55)
                                    : 1.08 - 0.08 * ((t - 0.55) / 0.45);
                                const cx = x + this.cellSize / 2;
                                const cy = y + this.cellSize / 2;
                                this.ctx.save();
                                this.ctx.translate(cx, cy);
                                this.ctx.scale(scale, scale);
                                this._drawRoundedRect(
                                    this.ctx,
                                    -this.cellSize / 2 + pad,
                                    -this.cellSize / 2 + pad,
                                    this.cellSize - pad * 2,
                                    this.cellSize - pad * 2,
                                    rad,
                                    this.board[r][c],
                                    true,
                                    t < 0.5
                                );
                                this.ctx.restore();
                            } else {
                                this._drawRoundedRect(this.ctx, x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, rad, this.board[r][c], true);
                            }
                        } else {
                            this._drawRoundedRect(this.ctx, x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, rad, this.board[r][c], true);
                        }
                    }
                }
            }

            // 2. 绘制拖拽时的吸附高亮预览 (Ghost Preview + 即将消除行列预判高光)
            if (this.dragState.active && this.dragState.piece) {
                const snap = this._getSnapTarget();
                if (snap && this._canPlaceAt(this.dragState.piece.matrix, snap.row, snap.col)) {
                    const matrix = this.dragState.piece.matrix;
                    const { previewRows, previewCols } = this._getPredictedClearLines(matrix, snap.row, snap.col);

                    if (previewRows.size > 0 || previewCols.size > 0) {
                        const pulse = 0.28 + 0.16 * Math.sin(now * 0.012);
                        this.ctx.save();
                        previewRows.forEach(r => {
                            const y = r * this.cellSize;
                            this.ctx.fillStyle = `rgba(0, 240, 255, ${pulse})`;
                            this.ctx.fillRect(0, y + pad * 0.5, this.canvas.width, this.cellSize - pad);
                            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
                            this.ctx.lineWidth = 2 * this.dpr;
                            this.ctx.strokeRect(pad, y + pad, this.canvas.width - pad * 2, this.cellSize - pad * 2);
                        });
                        previewCols.forEach(c => {
                            const x = c * this.cellSize;
                            this.ctx.fillStyle = `rgba(0, 240, 255, ${pulse})`;
                            this.ctx.fillRect(x + pad * 0.5, 0, this.cellSize - pad, this.canvas.height);
                            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
                            this.ctx.lineWidth = 2 * this.dpr;
                            this.ctx.strokeRect(x + pad, pad, this.cellSize - pad * 2, this.canvas.height - pad * 2);
                        });
                        this.ctx.restore();
                    }

                    for (let r = 0; r < matrix.length; r++) {
                        for (let c = 0; c < matrix[0].length; c++) {
                            if (matrix[r][c]) {
                                const tr = snap.row + r;
                                const tc = snap.col + c;
                                this._drawRoundedRect(
                                    this.ctx,
                                    tc * this.cellSize + pad,
                                    tr * this.cellSize + pad,
                                    this.cellSize - pad * 2,
                                    this.cellSize - pad * 2,
                                    rad,
                                    'rgba(0, 240, 255, 0.42)',
                                    true
                                );
                            }
                        }
                    }
                }
            }

            // 3.5 高光扫描激光波 (Clear Laser Beams)
            for (let i = this.clearBeams.length - 1; i >= 0; i--) {
                const beam = this.clearBeams[i];
                beam.progress = Math.min(1, beam.progress + 0.085);
                beam.alpha -= 0.042;
                if (beam.alpha <= 0) {
                    this.clearBeams.splice(i, 1);
                    continue;
                }
                this.ctx.save();
                if (beam.type === 'row') {
                    const cy = beam.index * this.cellSize + this.cellSize / 2;
                    const bandH = this.cellSize * (0.28 + 0.72 * beam.alpha);
                    const grad = this.ctx.createLinearGradient(0, cy - bandH / 2, 0, cy + bandH / 2);
                    grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
                    grad.addColorStop(0.5, beam.color);
                    grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
                    this.ctx.globalAlpha = beam.alpha * 0.85;
                    this.ctx.fillStyle = grad;
                    this.ctx.fillRect(0, cy - bandH / 2, this.canvas.width, bandH);

                    // 中心极亮扫描核心光束
                    const sweepX = beam.progress * this.canvas.width;
                    this.ctx.globalAlpha = beam.alpha;
                    this.ctx.fillStyle = '#ffffff';
                    this.ctx.shadowColor = beam.color;
                    this.ctx.shadowBlur = 18 * this.dpr;
                    this.ctx.fillRect(0, cy - 2.2 * this.dpr, sweepX, 4.4 * this.dpr);
                } else {
                    const cx = beam.index * this.cellSize + this.cellSize / 2;
                    const bandW = this.cellSize * (0.28 + 0.72 * beam.alpha);
                    const grad = this.ctx.createLinearGradient(cx - bandW / 2, 0, cx + bandW / 2, 0);
                    grad.addColorStop(0, 'rgba(168, 85, 247, 0)');
                    grad.addColorStop(0.5, beam.color);
                    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
                    this.ctx.globalAlpha = beam.alpha * 0.85;
                    this.ctx.fillStyle = grad;
                    this.ctx.fillRect(cx - bandW / 2, 0, bandW, this.canvas.height);

                    const sweepY = beam.progress * this.canvas.height;
                    this.ctx.globalAlpha = beam.alpha;
                    this.ctx.fillStyle = '#ffffff';
                    this.ctx.shadowColor = beam.color;
                    this.ctx.shadowBlur = 18 * this.dpr;
                    this.ctx.fillRect(cx - 2.2 * this.dpr, 0, 4.4 * this.dpr, sweepY);
                }
                this.ctx.restore();
            }

            // 3.6 冲击波光环
            for (let i = this.shockwaves.length - 1; i >= 0; i--) {
                const sw = this.shockwaves[i];
                sw.radius += (sw.maxRadius - sw.radius) * 0.16;
                sw.alpha -= 0.045;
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

            // 4. 渲染与更新冲击粒子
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
                    if (p.shape === 'shard') {
                        this.ctx.translate(p.x, p.y);
                        this.ctx.rotate(p.rot);
                        const s = p.radius * 1.45;
                        this.ctx.fillRect(-s / 2, -s / 2, s, s);
                    } else {
                        this.ctx.beginPath();
                        this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                        this.ctx.fill();
                    }
                    this.ctx.restore();
                }
            }

            // 5. 绘制棋盘得分飘字动画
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
                    const fs = Math.round((ft.fontSize || 22) * this.dpr * sc);
                    this.ctx.font = `900 ${fs}px "JetBrains Mono", -apple-system, sans-serif`;
                    this.ctx.textAlign = 'center';
                    this.ctx.textBaseline = 'middle';
                    this.ctx.lineWidth = 4 * this.dpr;
                    this.ctx.strokeStyle = 'rgba(7, 10, 19, 0.85)';
                    this.ctx.strokeText(ft.text, ft.x, ft.y);
                    this.ctx.fillStyle = ft.color;
                    this.ctx.shadowColor = ft.color;
                    this.ctx.shadowBlur = 12 * this.dpr;
                    this.ctx.fillText(ft.text, ft.x, ft.y);
                    this.ctx.restore();
                }
            }

            this.ctx.restore();
        }

        _drawRoundedRect(ctx, x, y, width, height, radius, color, isFill = true, glow = false) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x + radius, y);
            ctx.lineTo(x + width - radius, y);
            ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
            ctx.lineTo(x + width, y + height - radius);
            ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
            ctx.lineTo(x + radius, y + height);
            ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
            ctx.lineTo(x, y + radius);
            ctx.quadraticCurveTo(x, y, x + radius, y);
            ctx.closePath();

            const scaleUnit = ctx === this.ctx ? this.dpr : 1;
            if (glow) {
                ctx.shadowColor = color;
                ctx.shadowBlur = 14 * scaleUnit;
            }

            if (isFill) {
                ctx.fillStyle = color;
                ctx.fill();
                // 晶格顶部高光渐变，增强冰原玻璃质感
                const sheen = ctx.createLinearGradient(x, y, x, y + height);
                sheen.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
                sheen.addColorStop(0.38, 'rgba(255, 255, 255, 0.04)');
                sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
                ctx.fillStyle = sheen;
                ctx.fill();
                // 顶部晶核高光细线
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.lineWidth = 1.3 * scaleUnit;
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

    // 页面加载自动实例化并暴露到全局
    window.addEventListener('DOMContentLoaded', () => {
        window.LahairoGame = new LahairoGame();
    });

})(window);
