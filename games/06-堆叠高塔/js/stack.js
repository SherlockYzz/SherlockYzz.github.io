/**
 * 🏰 Stack Tower (堆叠高塔) - 核心游戏引擎
 * 纯原生 Canvas 2.5D 等距透视渲染 + 物理切片切割 + 边缘火花 + 动量掉落碎块
 * 标准/极速双模式 + 历史最高层全息虚线标尺 + 五阶大气天穹跃迁与星空视差
 * 连续连击多层扩充光环 + 升调和弦 + 完整接入 UniversalBridge v2.0
 */
(function(window) {
    'use strict';

    // 五重天穹大气阶段（每 10 层平滑过渡）
    const ATMO_STAGES = [
        { name: '深海蓝', top: [6, 11, 24],  mid: [12, 27, 51],  bot: [18, 42, 74],  accent: '#38bdf8' },
        { name: '极光青', top: [5, 20, 28],  mid: [10, 44, 58],  bot: [15, 66, 78],  accent: '#00f0ff' },
        { name: '星云紫', top: [18, 8, 36],  mid: [38, 17, 68],  bot: [56, 24, 96],  accent: '#a855f7' },
        { name: '晨曦金', top: [30, 15, 36], mid: [62, 28, 46],  bot: [96, 48, 30],  accent: '#fbbf24' },
        { name: '宇宙深空', top: [4, 5, 14],  mid: [11, 13, 36],  bot: [24, 18, 58],  accent: '#ec4899' }
    ];

    const MODE_CFG = {
        standard: {
            label: '标准',
            baseSpeed: 2.4,
            speedStep: 0.05,
            maxSpeed: 5.5,
            pointsPerLayer: 1,
            perfectBonus: 0,
            toast: '🏰 已切换至标准模式 · 经典平稳节奏'
        },
        turbo: {
            label: '⚡ 极速',
            baseSpeed: 3.45,
            speedStep: 0.085,
            maxSpeed: 7.6,
            pointsPerLayer: 2,
            perfectBonus: 1,
            toast: '⚡ 已切换至极速模式 · 高速滑块 · 双倍积分'
        }
    };

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function lerpRgb(c1, c2, t) {
        const r = Math.round(lerp(c1[0], c2[0], t));
        const g = Math.round(lerp(c1[1], c2[1], t));
        const b = Math.round(lerp(c1[2], c2[2], t));
        return `rgb(${r}, ${g}, ${b})`;
    }

    class StackGame {
        constructor() {
            this.canvas = document.getElementById('stack-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.audio = new AudioEngine();
            this.bridge = new UniversalBridge('stack-tower');
            this.bridge.bindGame(this);

            // 基础配置
            this.BLOCK_HEIGHT = 20;
            this.INITIAL_SIZE = 140;
            this.PERFECT_TOLERANCE = 3.5; // 3.5 像素内视为完美对齐

            // 模式状态（持久化）
            const savedMode = window.SafeStorage ? window.SafeStorage.get('stack-tower_mode', 'standard') : 'standard';
            this.mode = MODE_CFG[savedMode] ? savedMode : 'standard';

            // 游戏状态
            this.score = 0;
            this.layer = 0;
            this.highScore = this.bridge.getHighScore();
            this.bestLayer = window.SafeStorage
                ? Number(window.SafeStorage.get('stack-tower_best_layer', 0)) || 0
                : 0;
            this.sessionBestLayer = this.bestLayer;
            this.passedBestLayer = false;
            this._sessionStartBestScore = this.highScore;
            this._gameOverTimer = null;
            this._pausedByHelp = false;
            this.isoScale = 1;
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            this.combo = 0;
            this.isPlaying = false;
            this.isGameOver = false;
            this.isPaused = false;
            this.lastTime = performance.now();
            this.elapsedSec = 0;

            // 摄像机与大气平滑插值进度
            this.cameraY = 0;
            this.targetCameraY = 0;
            this.atmoProgress = 0;

            // 方块列表与特效系统
            this.stack = [];
            this.activeBlock = null;
            this.fallingBlocks = [];
            this.particles = [];
            this.perfectRings = [];
            this.comboTexts = [];
            this.stars = [];

            // 运动参数
            this.speed = MODE_CFG[this.mode].baseSpeed;
            this.direction = 'x'; // 'x' 或 'z'
            this.moveOffset = 0;
            this.moveDirection = 1;

            this._initDOM();
            this._bindEvents();
            this._resizeCanvas();
            this._initStars();
            this._updateModeButton();
            this.reset();

            this.animLoop = this.animLoop.bind(this);
            requestAnimationFrame(this.animLoop);

            this.bridge.emit('ON_READY', { game: 'stack-tower' });
        }

        _initDOM() {
            this.dom = {
                scoreVal: document.getElementById('score-val'),
                highScoreVal: document.getElementById('high-score-val'),
                comboVal: document.getElementById('combo-val'),
                btnMode: document.getElementById('btn-mode'),
                btnMute: document.getElementById('btn-mute'),
                btnRestart: document.getElementById('btn-restart'),
                btnHelp: document.getElementById('btn-help'),
                helpModal: document.getElementById('help-modal'),
                btnCloseHelp: document.getElementById('btn-close-help'),
                gameOverModal: document.getElementById('game-over-modal'),
                finalScoreVal: document.getElementById('final-score-val'),
                finalLayerMeta: document.getElementById('final-layer-meta'),
                btnRetryModal: document.getElementById('btn-retry-modal')
            };

            if (this.dom.highScoreVal) {
                this.dom.highScoreVal.textContent = this.highScore;
            }
        }

        _initStars() {
            this.stars = [];
            const count = 58;
            for (let i = 0; i < count; i++) {
                this.stars.push({
                    nx: Math.random(),
                    ny: Math.random(),
                    size: 0.8 + Math.random() * 1.9,
                    parallax: 0.14 + Math.random() * 0.36,
                    phase: Math.random() * Math.PI * 2,
                    twinkleSpeed: 1.2 + Math.random() * 2.4,
                    baseAlpha: 0.22 + Math.random() * 0.55
                });
            }
        }

        _updateModeButton() {
            if (!this.dom.btnMode) return;
            const cfg = MODE_CFG[this.mode];
            this.dom.btnMode.textContent = cfg.label;
            this.dom.btnMode.classList.toggle('turbo', this.mode === 'turbo');
            this.dom.btnMode.title = this.mode === 'turbo'
                ? '当前：极速模式（点击切换回标准模式）'
                : '当前：标准模式（点击切换至极速模式）';
        }

        toggleMode() {
            this.mode = (this.mode === 'standard') ? 'turbo' : 'standard';
            if (window.SafeStorage) {
                window.SafeStorage.set('stack-tower_mode', this.mode);
            }
            this._updateModeButton();
            const cfg = MODE_CFG[this.mode];
            this.audio.playModeSwitch(this.mode === 'turbo');
            this.bridge.toast(cfg.toast, this.mode === 'turbo' ? 'amber' : 'cyan', 2100);
            this.bridge.vibrate(15);
            this.restart();
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._resizeCanvas());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._resizeCanvas());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            // 点击 / 触摸放置
            const handleAction = (e) => {
                if (e && e.pointerType === 'mouse' && e.button !== 0) return;
                if (e && e.target && (e.target.closest('button') || e.target.closest('.modal-content'))) {
                    return;
                }
                if (this.isPaused || this.isGameOver) return;
                this.placeBlock();
            };

            this.canvas.addEventListener('pointerdown', handleAction);

            // 键盘操作 (空格 / 回车 / 向上键放置)
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const isHelpOpen = this.dom.helpModal?.classList.contains('visible');
                if (e.key === 'Escape') {
                    if (isHelpOpen) {
                        this.showHelp(false);
                        e.preventDefault();
                    }
                    return;
                }
                if (e.key === '?' || e.key === 'h' || e.key === 'H') {
                    if (isHelpOpen) {
                        this.showHelp(false);
                    } else if (!this.isPaused && !this.isGameOver) {
                        this.showHelp(true);
                    }
                    return;
                }
                if (isHelpOpen || this.isPaused) return;
                if (e.code === 'Space' || e.key === ' ' || e.code === 'Enter' || e.code === 'ArrowUp') {
                    if (e.repeat) return;
                    e.preventDefault();
                    if (!this.isGameOver) {
                        this.placeBlock();
                    } else if (!this._gameOverTimer) {
                        this.restart();
                    }
                } else if (e.key === 'r' || e.key === 'R') {
                    this.restart();
                }
            });

            // 按钮事件
            if (this.dom.btnMode) {
                this.dom.btnMode.addEventListener('click', (e) => { e.currentTarget.blur(); this.toggleMode(); });
            }
            if (this.dom.btnMute) {
                this.dom.btnMute.addEventListener('click', (e) => {
                    e.currentTarget.blur();
                    const muted = this.audio.toggleMute();
                    this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
                });
            }
            if (this.dom.btnRestart) this.dom.btnRestart.addEventListener('click', (e) => { e.currentTarget.blur(); this.restart(); });
            if (this.dom.btnHelp) this.dom.btnHelp.addEventListener('click', (e) => { e.currentTarget.blur(); this.showHelp(true); });
            if (this.dom.btnCloseHelp) this.dom.btnCloseHelp.addEventListener('click', () => this.showHelp(false));
            if (this.dom.helpModal) {
                this.dom.helpModal.addEventListener('click', (e) => {
                    if (e.target === this.dom.helpModal) this.showHelp(false);
                });
            }
            if (this.dom.btnRetryModal) this.dom.btnRetryModal.addEventListener('click', () => this.restart());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
        }

        _resizeCanvas() {
            const container = this.canvas.parentElement;
            if (!container) return;
            const w = container.clientWidth;
            const h = container.clientHeight;
            if (!w || !h) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);

            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
            this.canvas.style.width = `${w}px`;
            this.canvas.style.height = `${h}px`;

            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.scale(dpr, dpr);

            this.viewW = w;
            this.viewH = h;
            this.originX = w / 2;
            this.originY = h * 0.72; // 基底偏下方
            // 最大水平跨度为 (INITIAL_SIZE/2 + moveSpan + INITIAL_SIZE/2) * cos(30°) * 2 ≈ 521.35px
            this.isoScale = Math.min(1, Math.max(0.45, (w - 16) / 524));
        }

        reset() {
            clearTimeout(this._gameOverTimer);
            this._gameOverTimer = null;
            this._pausedByHelp = false;
            this._sessionStartBestScore = this.bridge.getHighScore();
            const cfg = MODE_CFG[this.mode];
            this.score = 0;
            this.layer = 0;
            this.combo = 0;
            this.isGameOver = false;
            this.isPaused = false;
            this.sessionBestLayer = this.bestLayer;
            this.passedBestLayer = false;

            this.stack = [];
            this.fallingBlocks = [];
            this.particles = [];
            this.perfectRings = [];
            this.comboTexts = [];
            this.cameraY = 0;
            this.targetCameraY = 0;
            this.atmoProgress = 0;
            this.speed = cfg.baseSpeed;

            // 地基块 (Level 0)
            const baseBlock = {
                x: -this.INITIAL_SIZE / 2,
                z: -this.INITIAL_SIZE / 2,
                y: 0,
                w: this.INITIAL_SIZE,
                d: this.INITIAL_SIZE,
                h: this.BLOCK_HEIGHT,
                hue: 200
            };
            this.stack.push(baseBlock);

            this._spawnNextBlock();
            this._updateHUD();
            this._hideModals();
        }

        _spawnNextBlock() {
            const cfg = MODE_CFG[this.mode];
            const top = this.stack[this.stack.length - 1];
            const nextIdx = this.stack.length;
            this.direction = (nextIdx % 2 === 1) ? 'x' : 'z';

            const hue = (200 + nextIdx * (this.mode === 'turbo' ? 6 : 4)) % 360;
            const moveSpan = this.INITIAL_SIZE * 1.15;

            this.moveOffset = -moveSpan;
            this.moveDirection = 1;
            this.moveSpan = moveSpan;

            this.activeBlock = {
                x: this.direction === 'x' ? top.x + this.moveOffset : top.x,
                z: this.direction === 'z' ? top.z + this.moveOffset : top.z,
                y: nextIdx * this.BLOCK_HEIGHT,
                w: top.w,
                d: top.d,
                h: this.BLOCK_HEIGHT,
                hue: hue
            };

            // 动态速度随模式与层数平稳攀升
            this.speed = Math.min(cfg.baseSpeed + nextIdx * cfg.speedStep, cfg.maxSpeed);
        }

        placeBlock() {
            if (!this.activeBlock || this.isGameOver || this.isPaused) return;

            const cfg = MODE_CFG[this.mode];
            const top = this.stack[this.stack.length - 1];
            const current = this.activeBlock;

            let diff = 0;
            let isPerfect = false;

            if (this.direction === 'x') {
                diff = current.x - top.x;
                if (Math.abs(diff) <= this.PERFECT_TOLERANCE) {
                    diff = 0;
                    current.x = top.x;
                    isPerfect = true;
                }

                const overlap = top.w - Math.abs(diff);

                if (overlap <= 0) {
                    this._triggerGameOver(current);
                    return;
                }

                const sliceW = Math.abs(diff);
                let sliceX = 0;
                let seamX = 0;

                if (diff > 0) {
                    current.w = overlap;
                    sliceX = current.x + overlap;
                    seamX = sliceX;
                } else {
                    sliceX = current.x;
                    current.x = top.x;
                    current.w = overlap;
                    seamX = top.x;
                }

                if (!isPerfect && sliceW > 0) {
                    this._spawnFallingBlock({
                        x: sliceX,
                        z: current.z,
                        y: current.y,
                        w: sliceW,
                        d: current.d,
                        h: current.h,
                        hue: current.hue,
                        vx: diff > 0 ? 1.6 : -1.6,
                        vz: 0,
                        behind: diff < 0
                    });
                    this._spawnSliceSparks('x', seamX, current.y + current.h * 0.5, current.z, current.d, current.hue, diff > 0 ? 1 : -1);
                }
            } else {
                diff = current.z - top.z;
                if (Math.abs(diff) <= this.PERFECT_TOLERANCE) {
                    diff = 0;
                    current.z = top.z;
                    isPerfect = true;
                }

                const overlap = top.d - Math.abs(diff);

                if (overlap <= 0) {
                    this._triggerGameOver(current);
                    return;
                }

                const sliceD = Math.abs(diff);
                let sliceZ = 0;
                let seamZ = 0;

                if (diff > 0) {
                    current.d = overlap;
                    sliceZ = current.z + overlap;
                    seamZ = sliceZ;
                } else {
                    sliceZ = current.z;
                    current.z = top.z;
                    current.d = overlap;
                    seamZ = top.z;
                }

                if (!isPerfect && sliceD > 0) {
                    this._spawnFallingBlock({
                        x: current.x,
                        z: sliceZ,
                        y: current.y,
                        w: current.w,
                        d: sliceD,
                        h: current.h,
                        hue: current.hue,
                        vx: 0,
                        vz: diff > 0 ? 1.6 : -1.6,
                        behind: diff < 0
                    });
                    this._spawnSliceSparks('z', seamZ, current.y + current.h * 0.5, current.x, current.w, current.hue, diff > 0 ? 1 : -1);
                }
            }

            // 处理连击与奖励
            if (isPerfect) {
                this.combo++;
                this.audio.playPerfect(this.combo);
                const label = this.combo >= 3 ? `PERFECT! x${this.combo}` : 'PERFECT!';
                this._addComboText(label, current);
                this._spawnRingParticles(current);
                this._spawnPerfectShockwave(current);
                this.bridge.shake(Math.min(5.5, 2.2 + this.combo * 0.35), 120);
                this.bridge.vibrate(14);

                // 连续 5 次完美，奖励高塔微幅膨胀复原 (最高不超过初始大小)
                if (this.combo >= 5 && this.combo % 3 === 0) {
                    const prevW = current.w;
                    const prevD = current.d;
                    current.w = Math.min(current.w + 6, this.INITIAL_SIZE);
                    current.d = Math.min(current.d + 6, this.INITIAL_SIZE);
                    current.x -= (current.w - prevW) / 2;
                    current.z -= (current.d - prevD) / 2;
                    this.audio.playExpand();
                    this._addComboText('✨ EXPANDED!', { ...current, y: current.y + 18 });
                }
            } else {
                this.combo = 0;
                this.audio.playLand(this.layer);
                this.audio.playSlice();
                this.bridge.shake(1.8, 70);
            }

            // 成功落位（附加瞬态高光闪耀）
            this.stack.push({ ...current, flash: isPerfect ? 1.0 : 0.45 });
            this.layer = this.stack.length - 1;
            const gained = cfg.pointsPerLayer + (isPerfect ? cfg.perfectBonus : 0);
            this.score += gained;

            // 检测是否飞跃历史最高层标尺
            if (this.sessionBestLayer > 0 && !this.passedBestLayer && this.layer > this.sessionBestLayer) {
                this.passedBestLayer = true;
                this.audio.playRecordBreak();
                this._spawnRecordCelebration(current);
                this.bridge.celebrate('🚀 飞跃历史最高层!', `突破第 ${this.sessionBestLayer} 层天际线`);
                this.bridge.shake(5, 200);
            }

            if (this.layer > this.bestLayer) {
                this.bestLayer = this.layer;
                if (window.SafeStorage) {
                    window.SafeStorage.set('stack-tower_best_layer', this.bestLayer);
                }
            }

            let emittedViaRecord = false;
            if (this.score > this.highScore) {
                this.highScore = this.score;
                this.bridge.recordScore(this.highScore);
                emittedViaRecord = true;
            }

            // 摄像机镜头随着高度向上提升
            if (this.layer > 4) {
                this.targetCameraY = (this.layer - 4) * this.BLOCK_HEIGHT;
            }

            this._updateHUD(!emittedViaRecord);
            this._spawnNextBlock();
        }

        _spawnFallingBlock(info) {
            this.fallingBlocks.push({
                x: info.x,
                z: info.z,
                y: info.y,
                w: info.w,
                d: info.d,
                h: info.h,
                hue: info.hue,
                vx: info.vx || 0,
                vy: 0,
                vz: info.vz || 0,
                behind: !!info.behind,
                alpha: 0.9,
                rot: 0,
                vRot: (info.vx > 0 || info.vz < 0 ? 1 : -1) * (0.025 + Math.random() * 0.025)
            });
        }

        _spawnSliceSparks(axis, seamCoord, y, spanStart, spanLen, hue, pushDir) {
            const count = 18;
            for (let i = 0; i < count; i++) {
                const along = spanStart + Math.random() * spanLen;
                const px = axis === 'x' ? seamCoord : along;
                const pz = axis === 'x' ? along : seamCoord;
                const burst = (1.2 + Math.random() * 2.8) * pushDir;
                const jitter = (Math.random() - 0.5) * 1.8;
                this.particles.push({
                    x: px,
                    y: y + (Math.random() - 0.5) * 10,
                    z: pz,
                    vx: axis === 'x' ? burst : jitter,
                    vz: axis === 'z' ? burst : jitter,
                    vy: 1.4 + Math.random() * 2.4,
                    alpha: 1,
                    decay: 0.028 + Math.random() * 0.02,
                    color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#fbbf24' : `hsl(${hue}, 95%, 70%)`),
                    radius: 1.8 + Math.random() * 2.0,
                    spark: true
                });
            }
        }

        _spawnPerfectShockwave(block) {
            // 激发 2~3 层错峰扩充等距全息光环
            const ringCount = this.combo >= 3 ? 3 : 2;
            for (let i = 0; i < ringCount; i++) {
                this.perfectRings.push({
                    x: block.x,
                    z: block.z,
                    y: block.y + block.h,
                    w: block.w,
                    d: block.d,
                    expand: 0,
                    maxExpand: 30 + i * 16 + Math.min(this.combo * 3, 18),
                    speed: 1.45 + i * 0.35,
                    delay: i * 5,
                    alpha: 0.95 - i * 0.12,
                    lineWidth: 2.6 - i * 0.5,
                    color: i === 0 ? '#ffffff' : (i === 1 ? '#00f0ff' : '#fbbf24')
                });
            }
        }

        _spawnRecordCelebration(block) {
            const topY = block.y + block.h;
            const cx = block.x + block.w / 2;
            const cz = block.z + block.d / 2;
            const colors = ['#fbbf24', '#00f0ff', '#a855f7', '#ec4899', '#34d399', '#ffffff'];
            for (let i = 0; i < 36; i++) {
                const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.2;
                const spd = 2.0 + Math.random() * 3.4;
                this.particles.push({
                    x: cx,
                    z: cz,
                    y: topY,
                    vx: Math.cos(angle) * spd,
                    vz: Math.sin(angle) * spd,
                    vy: 2.6 + Math.random() * 3.2,
                    alpha: 1,
                    decay: 0.014 + Math.random() * 0.01,
                    color: colors[i % colors.length],
                    radius: 2.5 + Math.random() * 2.2,
                    spark: true
                });
            }
            this._addComboText('🏆 NEW ALTITUDE!', { ...block, y: block.y + 26 });
        }

        _triggerGameOver(current) {
            this.isGameOver = true;
            this.audio.playGameOver();
            this.bridge.shake(7, 260);
            this.bridge.vibrate([28, 35, 28]);

            this._spawnFallingBlock({
                x: current.x,
                z: current.z,
                y: current.y,
                w: current.w,
                d: current.d,
                h: current.h,
                hue: current.hue,
                vx: this.direction === 'x' ? this.moveDirection * 2 : 0,
                vz: this.direction === 'z' ? this.moveDirection * 2 : 0
            });
            this.activeBlock = null;

            this.bridge.recordScore(this.score);
            const isNewRecord = this.score > this._sessionStartBestScore;
            this.highScore = this.bridge.getHighScore();
            this._notifyScore(this.score, this.highScore);

            const overPayload = {
                score: this.score,
                layer: this.layer,
                mode: this.mode,
                highScore: this.highScore,
                current: this.score,
                best: this.highScore,
                isNewRecord
            };
            this.bridge.emit('GAME_OVER', overPayload);
            this.bridge.emit('ON_GAME_OVER', overPayload);

            clearTimeout(this._gameOverTimer);
            this._gameOverTimer = setTimeout(() => {
                this._gameOverTimer = null;
                if (this.isGameOver) this._showGameOverModal();
            }, 600);
        }

        _notifyScore(score, bestScore) {
            const payload = {
                current: score,
                best: bestScore,
                currentScore: score,
                highScore: bestScore
            };
            this.bridge.emit('SCORE_UPDATE', payload);
            this.bridge.emit('ON_SCORE_UPDATE', payload);
        }

        restart() {
            this.reset();
        }

        pause() {
            if (this.isGameOver) return;
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            this._pausedByHelp = false;
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.lastTime = performance.now();
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            document.getElementById('pause-modal')?.classList.remove('active');
        }

        _spawnRingParticles(block) {
            const count = 18;
            const topY = block.y + block.h;
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 2;
                this.particles.push({
                    x: block.x + block.w / 2 + Math.cos(angle) * (block.w / 2),
                    z: block.z + block.d / 2 + Math.sin(angle) * (block.d / 2),
                    y: topY,
                    vx: Math.cos(angle) * 2.0,
                    vz: Math.sin(angle) * 2.0,
                    vy: 1.5 + Math.random() * 1.2,
                    alpha: 1,
                    decay: 0.02,
                    color: `hsl(${block.hue}, 92%, 68%)`,
                    radius: 2.5
                });
            }
        }

        _addComboText(text, block) {
            this.comboTexts.push({
                text,
                wx: block.x + block.w / 2,
                wy: block.y + block.h + 10,
                wz: block.z + block.d / 2,
                alpha: 1,
                vy: 1.25,
                hue: (block.hue + 40) % 360
            });
        }

        _updateHUD(emitScore = true) {
            if (this.dom.scoreVal) this.dom.scoreVal.textContent = this.score;
            if (this.dom.highScoreVal) this.dom.highScoreVal.textContent = this.highScore;
            if (this.dom.comboVal) {
                this.dom.comboVal.textContent = this.combo > 1 ? `x${this.combo}` : '-';
                if (this.combo > 2) {
                    this.dom.comboVal.classList.add('hot');
                } else {
                    this.dom.comboVal.classList.remove('hot');
                }
            }
            if (emitScore) this._notifyScore(this.score, this.highScore);
        }

        _showGameOverModal() {
            if (this.dom.gameOverModal) {
                if (this.dom.finalScoreVal) this.dom.finalScoreVal.textContent = this.score;
                if (this.dom.finalLayerMeta) {
                    const modeName = this.mode === 'turbo' ? '极速' : '标准';
                    this.dom.finalLayerMeta.textContent = `(${this.layer} 层 · ${modeName})`;
                }
                this.dom.gameOverModal.classList.add('visible');
            }
        }

        _hideModals() {
            if (this.dom.gameOverModal) this.dom.gameOverModal.classList.remove('visible');
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            document.getElementById('pause-modal')?.classList.remove('active');
        }

        showHelp(show) {
            if (!this.dom.helpModal) return;
            if (show) {
                if (!this.isPaused && !this.isGameOver) {
                    this.isPaused = true;
                    this._pausedByHelp = true;
                    this.bridge.emit('PAUSE_STATE', { paused: true });
                }
                this.dom.helpModal.classList.add('visible');
            } else {
                this.dom.helpModal.classList.remove('visible');
                if (this._pausedByHelp) {
                    this._pausedByHelp = false;
                    if (!document.getElementById('pause-modal')?.classList.contains('active')) {
                        this.isPaused = false;
                        this.lastTime = performance.now();
                        this.bridge.emit('PAUSE_STATE', { paused: false });
                    }
                }
            }
        }

        animLoop(currentTime) {
            const now = currentTime || performance.now();
            const deltaMs = Math.min(now - this.lastTime, 50);
            this.lastTime = now;
            const timeScale = deltaMs / 16.667;

            if (!this.isPaused) {
                this.elapsedSec += deltaMs / 1000;
                this._update(timeScale);
            }
            this._render();
            requestAnimationFrame(this.animLoop);
        }

        _update(timeScale = 1) {
            // 平滑镜头缓动与大气阶段插值
            this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, 0.08 * timeScale);
            const targetAtmo = Math.min(ATMO_STAGES.length - 1, this.layer / 10);
            this.atmoProgress += (targetAtmo - this.atmoProgress) * Math.min(1, 0.04 * timeScale);

            // 活动方块振荡运动
            if (this.activeBlock && !this.isGameOver) {
                this.moveOffset += (this.speed * this.moveDirection) * timeScale;
                if (Math.abs(this.moveOffset) > this.moveSpan) {
                    this.moveDirection *= -1;
                    this.moveOffset = Math.sign(this.moveOffset) * this.moveSpan;
                }

                const top = this.stack[this.stack.length - 1];
                if (this.direction === 'x') {
                    this.activeBlock.x = top.x + this.moveOffset;
                    this.activeBlock.z = top.z;
                } else {
                    this.activeBlock.x = top.x;
                    this.activeBlock.z = top.z + this.moveOffset;
                }
            }

            // 衰减刚落位方块的微高光
            for (let i = Math.max(0, this.stack.length - 6); i < this.stack.length; i++) {
                if (this.stack[i].flash > 0) {
                    this.stack[i].flash = Math.max(0, this.stack[i].flash - 0.065 * timeScale);
                }
            }

            // 更新坠落方块物理
            for (let i = this.fallingBlocks.length - 1; i >= 0; i--) {
                const fb = this.fallingBlocks[i];
                fb.vy -= 0.6 * timeScale;
                fb.y += fb.vy * timeScale;
                fb.x += fb.vx * timeScale;
                fb.z += fb.vz * timeScale;
                fb.rot += fb.vRot * timeScale;
                fb.alpha = Math.max(0, (fb.alpha ?? 0.9) - 0.012 * timeScale);

                if (fb.y < this.cameraY - 300 || fb.alpha <= 0.02) {
                    this.fallingBlocks.splice(i, 1);
                }
            }

            // 更新 Perfect 多层扩散光环
            for (let i = this.perfectRings.length - 1; i >= 0; i--) {
                const ring = this.perfectRings[i];
                if (ring.delay > 0) {
                    ring.delay -= timeScale;
                    continue;
                }
                ring.expand += ring.speed * timeScale;
                const progress = ring.expand / ring.maxExpand;
                ring.alpha = Math.max(0, 1 - progress);
                if (progress >= 1) {
                    this.perfectRings.splice(i, 1);
                }
            }

            // 更新粒子
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * timeScale;
                p.z += p.vz * timeScale;
                p.y += p.vy * timeScale;
                p.vy -= (p.spark ? 0.14 : 0.08) * timeScale;
                p.alpha -= (p.decay || 0.02) * timeScale;
                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                }
            }

            // 更新浮动文字
            for (let i = this.comboTexts.length - 1; i >= 0; i--) {
                const ct = this.comboTexts[i];
                ct.wy += ct.vy * timeScale;
                ct.alpha -= 0.015 * timeScale;
                if (ct.alpha <= 0) {
                    this.comboTexts.splice(i, 1);
                }
            }
        }

        _isoProject(x, y, z) {
            const cos30 = 0.866025;
            const sin30 = 0.5;
            const s = this.isoScale || 1;
            const scrX = this.originX + (x - z) * cos30 * s;
            const scrY = this.originY + (x + z) * sin30 * s - (y - this.cameraY) * s;
            return { x: scrX, y: scrY };
        }

        _roundRectPath(ctx, x, y, w, h, r) {
            const rr = Math.min(r, w / 2, h / 2);
            ctx.beginPath();
            ctx.moveTo(x + rr, y);
            ctx.arcTo(x + w, y, x + w, y + h, rr);
            ctx.arcTo(x + w, y + h, x, y + h, rr);
            ctx.arcTo(x, y + h, x, y, rr);
            ctx.arcTo(x, y, x + w, y, rr);
            ctx.closePath();
        }

        _renderAtmosphere(ctx, w, h) {
            const idxA = Math.min(ATMO_STAGES.length - 1, Math.floor(this.atmoProgress));
            const idxB = Math.min(ATMO_STAGES.length - 1, idxA + 1);
            const frac = this.atmoProgress - idxA;
            const stA = ATMO_STAGES[idxA];
            const stB = ATMO_STAGES[idxB];

            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, lerpRgb(stA.top, stB.top, frac));
            grad.addColorStop(0.55, lerpRgb(stA.mid, stB.mid, frac));
            grad.addColorStop(1, lerpRgb(stA.bot, stB.bot, frac));
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            // 视差星空粒子（随高度升高持续流动与闪烁）
            const starBoost = Math.min(1, 0.55 + this.atmoProgress * 0.14);
            for (let i = 0; i < this.stars.length; i++) {
                const s = this.stars[i];
                const sx = s.nx * w;
                const sy = ((s.ny * h + this.cameraY * s.parallax) % h + h) % h;
                const twinkle = 0.6 + 0.4 * Math.sin(this.elapsedSec * s.twinkleSpeed + s.phase);
                ctx.fillStyle = `rgba(226, 244, 255, ${(s.baseAlpha * twinkle * starBoost).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
                ctx.fill();
            }

            // 左上角大气层级微标
            const curStage = ATMO_STAGES[Math.min(ATMO_STAGES.length - 1, Math.floor(this.layer / 10))];
            ctx.save();
            const badgeText = `${curStage.name} · L${this.layer}`;
            ctx.font = '700 11px "JetBrains Mono", Consolas, sans-serif';
            const textW = ctx.measureText(badgeText).width;
            const bx = 10;
            const by = 10;
            ctx.fillStyle = 'rgba(7, 10, 20, 0.58)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1;
            this._roundRectPath(ctx, bx, by, textW + 22, 22, 11);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = curStage.accent;
            ctx.beginPath();
            ctx.arc(bx + 10, by + 11, 3.2, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, bx + 18, by + 11.5);
            ctx.restore();
        }

        _renderBestLayerRuler(ctx, w, h) {
            if (this.sessionBestLayer <= 0) return;
            const rulerWorldY = (this.sessionBestLayer + 1) * this.BLOCK_HEIGHT;
            const screenY = this.originY - (rulerWorldY - this.cameraY) * (this.isoScale || 1);
            if (screenY < -24 || screenY > h + 24) return;

            const passed = this.passedBestLayer;
            const lineColor = passed ? '#10b981' : '#fbbf24';
            const glowColor = passed ? 'rgba(16, 185, 129, 0.45)' : 'rgba(251, 191, 36, 0.45)';

            ctx.save();
            // 横贯画布的全息虚线标尺
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([7, 5]);
            ctx.lineDashOffset = -(this.elapsedSec * 22);
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.moveTo(10, screenY);
            ctx.lineTo(w - 10, screenY);
            ctx.stroke();
            ctx.setLineDash([]);

            // 右侧玻璃态高程标签
            const label = passed ? `✓ PASSED L${this.sessionBestLayer}` : `★ BEST L${this.sessionBestLayer}`;
            ctx.font = '800 11px "JetBrains Mono", Consolas, sans-serif';
            const tw = ctx.measureText(label).width;
            const pw = tw + 16;
            const ph = 20;
            const px = w - pw - 10;
            const py = screenY - ph - 4;

            ctx.shadowBlur = 10;
            ctx.fillStyle = passed ? 'rgba(6, 36, 28, 0.88)' : 'rgba(34, 24, 8, 0.88)';
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 1;
            this._roundRectPath(ctx, px, py, pw, ph, 6);
            ctx.fill();
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.fillStyle = lineColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, px + pw / 2, py + ph / 2 + 0.5);
            ctx.restore();
        }

        _renderPerfectRings(ctx) {
            for (const ring of this.perfectRings) {
                if (ring.delay > 0) continue;
                const e = ring.expand;
                const x = ring.x - e;
                const z = ring.z - e;
                const w = ring.w + e * 2;
                const d = ring.d + e * 2;
                const p0 = this._isoProject(x, ring.y, z);
                const p1 = this._isoProject(x + w, ring.y, z);
                const p2 = this._isoProject(x + w, ring.y, z + d);
                const p3 = this._isoProject(x, ring.y, z + d);

                ctx.save();
                ctx.globalAlpha = ring.alpha;
                ctx.strokeStyle = ring.color;
                ctx.lineWidth = ring.lineWidth;
                ctx.shadowColor = ring.color;
                ctx.shadowBlur = 12;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.lineTo(p3.x, p3.y);
                ctx.closePath();
                ctx.stroke();
                ctx.restore();
            }
        }

        _render() {
            const ctx = this.ctx;
            const w = this.viewW;
            const h = this.viewH;
            if (!w || !h) return;

            ctx.clearRect(0, 0, w, h);

            // 0. 动态五阶大气天穹渐变 + 星空视差背景
            this._renderAtmosphere(ctx, w, h);

            // 1. 历史最高层虚线全息标尺（底层参考线）
            this._renderBestLayerRuler(ctx, w, h);

            // 1.5 绘制位于高塔背侧的坠落碎块（保证等距遮挡关系正确）
            for (const fb of this.fallingBlocks) {
                if (fb.behind) this._drawFallingCuboid(fb);
            }

            // 2. 绘制已堆叠的静态方块 (从底向上绘制，保证深度覆盖)
            for (let i = 0; i < this.stack.length; i++) {
                const blk = this.stack[i];
                if (blk.y + blk.h >= this.cameraY - 220) {
                    this._drawCuboid(blk.x, blk.y, blk.z, blk.w, blk.h, blk.d, blk.hue, 1.0, false, blk.flash || 0);
                }
            }

            // 2.5 连击热燃状态：塔顶边缘泛起极光辉光
            if (this.combo >= 3 && this.stack.length > 0 && !this.isGameOver) {
                const top = this.stack[this.stack.length - 1];
                const pulse = 0.25 + 0.2 * Math.sin(this.elapsedSec * 7);
                const tp0 = this._isoProject(top.x, top.y + top.h, top.z);
                const tp1 = this._isoProject(top.x + top.w, top.y + top.h, top.z);
                const tp2 = this._isoProject(top.x + top.w, top.y + top.h, top.z + top.d);
                const tp3 = this._isoProject(top.x, top.y + top.h, top.z + top.d);
                ctx.save();
                ctx.strokeStyle = this.combo >= 6 ? '#fbbf24' : '#00f0ff';
                ctx.globalAlpha = pulse;
                ctx.lineWidth = 3;
                ctx.shadowColor = ctx.strokeStyle;
                ctx.shadowBlur = 16;
                ctx.beginPath();
                ctx.moveTo(tp0.x, tp0.y);
                ctx.lineTo(tp1.x, tp1.y);
                ctx.lineTo(tp2.x, tp2.y);
                ctx.lineTo(tp3.x, tp3.y);
                ctx.closePath();
                ctx.stroke();
                ctx.restore();
            }

            // 3. Perfect 多层扩充全息光环
            this._renderPerfectRings(ctx);

            // 4. 绘制位于高塔前侧的掉落碎块
            for (const fb of this.fallingBlocks) {
                if (!fb.behind) this._drawFallingCuboid(fb);
            }

            // 5. 绘制当前正在运动的方块（含微拖尾与完美对齐区间轻脉冲）
            if (this.activeBlock && !this.isGameOver) {
                const ab = this.activeBlock;
                const top = this.stack[this.stack.length - 1];
                const distToPerfect = this.direction === 'x'
                    ? Math.abs(ab.x - top.x)
                    : Math.abs(ab.z - top.z);
                const inSweetSpot = distToPerfect <= this.PERFECT_TOLERANCE;

                if (!this.prefersReducedMotion) {
                    const trailOff = -this.moveDirection * Math.min(14, this.speed * 2.4);
                    this._drawCuboid(
                        this.direction === 'x' ? ab.x + trailOff : ab.x,
                        ab.y,
                        this.direction === 'z' ? ab.z + trailOff : ab.z,
                        ab.w, ab.h, ab.d, ab.hue, 0.22, false, 0
                    );
                }
                this._drawCuboid(ab.x, ab.y, ab.z, ab.w, ab.h, ab.d, ab.hue, 1.0, true, inSweetSpot ? 0.35 : 0);
            }

            // 6. 绘制粒子与切割火花
            for (const p of this.particles) {
                const pt = this._isoProject(p.x, p.y, p.z);
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color || '#00f0ff';
                if (p.spark) {
                    ctx.shadowColor = p.color || '#fbbf24';
                    ctx.shadowBlur = 8;
                }
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 7. 绘制浮动连击特效文字
            for (const ct of this.comboTexts) {
                const pos = this._isoProject(ct.wx, ct.wy, ct.wz);
                ctx.save();
                ctx.globalAlpha = Math.max(0, ct.alpha);
                ctx.font = '800 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = `hsl(${ct.hue}, 95%, 68%)`;
                ctx.shadowColor = `hsl(${ct.hue}, 95%, 50%)`;
                ctx.shadowBlur = 12;
                ctx.fillText(ct.text, pos.x, pos.y);
                ctx.restore();
            }
        }

        _drawFallingCuboid(fb) {
            const ctx = this.ctx;
            const center = this._isoProject(fb.x + fb.w / 2, fb.y + fb.h / 2, fb.z + fb.d / 2);
            ctx.save();
            if (!this.prefersReducedMotion && fb.rot) {
                ctx.translate(center.x, center.y);
                ctx.rotate(fb.rot);
                ctx.translate(-center.x, -center.y);
            }
            this._drawCuboid(fb.x, fb.y, fb.z, fb.w, fb.h, fb.d, fb.hue, fb.alpha ?? 0.85, false, 0);
            ctx.restore();
        }

        _drawCuboid(x, y, z, w, h, d, hue, alpha = 1.0, isActive = false, flash = 0) {
            const ctx = this.ctx;
            ctx.save();
            ctx.globalAlpha = alpha;

            const p0 = this._isoProject(x, y + h, z);
            const p1 = this._isoProject(x + w, y + h, z);
            const p2 = this._isoProject(x + w, y + h, z + d);
            const p3 = this._isoProject(x, y + h, z + d);

            const b1 = this._isoProject(x + w, y, z + d);
            const b2 = this._isoProject(x, y, z + d);
            const b3 = this._isoProject(x + w, y, z);

            // 1. 顶面 (最明亮)
            ctx.fillStyle = `hsl(${hue}, 72%, ${Math.min(88, 62 + flash * 26)}%)`;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = isActive ? '#ffffff' : (flash > 0.15 ? '#e0f2fe' : `hsl(${hue}, 82%, 76%)`);
            ctx.lineWidth = isActive ? 1.6 : (flash > 0.15 ? 1.4 : 0.75);
            ctx.stroke();

            // 2. 右侧面
            ctx.fillStyle = `hsl(${hue}, 66%, ${Math.min(72, 48 + flash * 16)}%)`;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(b1.x, b1.y);
            ctx.lineTo(b3.x, b3.y);
            ctx.closePath();
            ctx.fill();

            // 3. 左侧面
            ctx.fillStyle = `hsl(${hue}, 66%, ${Math.min(60, 36 + flash * 14)}%)`;
            ctx.beginPath();
            ctx.moveTo(p3.x, p3.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(b1.x, b1.y);
            ctx.lineTo(b2.x, b2.y);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.game = new StackGame();
    });

})(window);
