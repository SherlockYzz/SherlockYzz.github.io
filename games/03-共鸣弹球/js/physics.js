/**
 * ⚡ Resonance Ball (共鸣弹球) - 核心物理引擎
 * 严守规范：微子步防穿墙连续碰撞检测(CCD)、固定时间步长、轨迹反射预测、8声道限流与多端自适应
 */
(function(window) {
    'use strict';

    class ResonanceBallGame {
        constructor() {
            this.COLS = 7;
            this.ROWS = 9;
            this.SUB_STEPS = 3; // 微子步拆分 (CCD 杜绝高速穿墙)

            this.score = 0;
            this.highScore = window.SafeStorage.get('resonance_ball_high_score', 0);
            this.level = 1;
            this.totalBalls = 10;
            this.extraBallsNextTurn = 0;

            this.balls = [];
            this.bricks = [];
            this.powerups = [];
            this.lasers = [];
            this.laserBeams = [];
            this.shockwaves = [];
            this.particles = [];
            this.floatingTexts = [];
            this.hitComboCount = 0;
            this.turnBreakCount = 0;
            this._lastShakeAt = 0;
            this._comboBannerTimer = null;
            this._wasInDanger = false;
            this._launchPulse = 0;
            this.ambientStars = [];
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            this.state = 'AIMING'; // 'AIMING' | 'SHOOTING' | 'RESOLVING' | 'GAMEOVER'
            this.speedMultiplier = 1;

            this.launcherX = 0;
            this.launcherY = 0;
            this.newLauncherX = null;

            this.aimTarget = null; // { x, y }
            this.isAiming = false;
            this._aimPointerId = null;
            this._pausedByHelp = false;
            this._preHelpState = null;
            this._stateBeforePause = null;

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('resonance-ball');
            this.highScore = Math.max(this.highScore, this.bridge.getHighScore());
            this.bridge.bindGame(this);

            this.canvas = document.getElementById('ball-canvas');
            this.ctx = this.canvas.getContext('2d');

            this._initDPI();
            this._bindEvents();
            this.restart();
            this._startLoop();

            this.bridge.emit('ON_READY', { game: 'resonance-ball' });
        }

        _initDPI() {
            const prevW = this.canvas.width;
            const prevH = this.canvas.height;
            const rect = this.canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = rect.width > 0 ? rect.width : (this.canvas.clientWidth || 360);
            const h = rect.height > 0 ? rect.height : (this.canvas.clientHeight || 540);
            const nextW = Math.max(1, Math.round(w * dpr));
            const nextH = Math.max(1, Math.round(h * dpr));
            this.canvas.width = nextW;
            this.canvas.height = nextH;
            this.dpr = dpr;

            this.cellWidth = this.canvas.width / this.COLS;
            this.cellHeight = this.canvas.height / (this.ROWS + 2);
            this.ballRadius = Math.max(4.5 * this.dpr, 5);

            this.launcherY = this.canvas.height - 24 * this.dpr;
            if (this.launcherX === 0 || prevW === 0) {
                this.launcherX = this.canvas.width / 2;
            } else if (prevW > 0 && prevH > 0) {
                const sx = this.canvas.width / prevW;
                const sy = this.canvas.height / prevH;
                this.launcherX = Math.max(this.ballRadius * 2, Math.min(this.canvas.width - this.ballRadius * 2, this.launcherX * sx));
                if (this.newLauncherX !== null) {
                    this.newLauncherX = Math.max(this.ballRadius * 2, Math.min(this.canvas.width - this.ballRadius * 2, this.newLauncherX * sx));
                }
                if (Array.isArray(this.balls)) {
                    this.balls.forEach(b => {
                        b.x *= sx;
                        b.y *= sy;
                        b.vx *= sx;
                        b.vy *= sy;
                        if (b.trail) b.trail = [];
                    });
                }
            }
            this._initAmbientStars();
        }

        _initAmbientStars() {
            const count = this.prefersReducedMotion ? 10 : 24;
            this.ambientStars = [];
            for (let i = 0; i < count; i++) {
                this.ambientStars.push({
                    x: Math.random() * this.canvas.width,
                    y: Math.random() * this.canvas.height,
                    r: (0.8 + Math.random() * 1.4) * this.dpr,
                    vy: (0.12 + Math.random() * 0.25) * this.dpr,
                    phase: Math.random() * Math.PI * 2
                });
            }
        }

        get isPaused() {
            return this.state === 'PAUSED';
        }

        get isGameOver() {
            return this.state === 'GAMEOVER';
        }

        restart() {
            this.level = 1;
            this.score = 0;
            this.totalBalls = 10;
            this.extraBallsNextTurn = 0;
            this.balls = [];
            this.bricks = [];
            this.powerups = [];
            this.lasers = [];
            this.laserBeams = [];
            this.shockwaves = [];
            this.particles = [];
            this.floatingTexts = [];
            this.hitComboCount = 0;
            this.turnBreakCount = 0;
            this.state = 'AIMING';
            this.isAiming = false;
            this._aimPointerId = null;
            this._pausedByHelp = false;
            this._preHelpState = null;
            this._stateBeforePause = null;
            this.speedMultiplier = 1;
            this.launcherX = this.canvas.width / 2;
            this.newLauncherX = null;
            this._wasInDanger = false;
            this._launchPulse = 0;
            clearTimeout(this._comboBannerTimer);
            document.getElementById('combo-banner')?.classList.remove('show');

            const recallBtn = document.getElementById('btn-recall');
            if (recallBtn) recallBtn.style.display = 'none';
            this._syncSpeedBtn();

            this._spawnRow();
            this._spawnRow();
            this._updateScoreUI();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
            document.getElementById('game-over-modal')?.classList.remove('active');
        }

        pause() {
            if (this.state === 'PAUSED' || this.state === 'GAMEOVER') return;
            this.isAiming = false;
            this._aimPointerId = null;
            this._stateBeforePause = this.state;
            this.state = 'PAUSED';
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (this.state !== 'PAUSED') return;
            this.state = this._pausedByHelp
                ? (this._preHelpState || 'AIMING')
                : (this._stateBeforePause || 'AIMING');
            this._pausedByHelp = false;
            this._preHelpState = null;
            this._stateBeforePause = null;
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
        }

        openHelp() {
            if (this.isGameOver || this.state === 'GAMEOVER') return;
            if (!this.isPaused) {
                this.isAiming = false;
                this._aimPointerId = null;
                this._preHelpState = this.state;
                this.state = 'PAUSED';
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
                    this.state = this._preHelpState || 'AIMING';
                    this._preHelpState = null;
                    this.bridge.emit('PAUSE_STATE', { paused: false });
                }
            }
        }

        toggleSpeed() {
            if (this.state === 'PAUSED' || this.state === 'GAMEOVER') return;
            this.speedMultiplier = this.speedMultiplier === 1 ? 2 : (this.speedMultiplier === 2 ? 3 : 1);
            this.audio.playUiTick(560 + this.speedMultiplier * 140);
            this._syncSpeedBtn();
        }

        _syncSpeedBtn() {
            const btn = document.getElementById('btn-speed');
            if (!btn) return;
            btn.classList.remove('speed-2x', 'speed-3x');
            if (this.speedMultiplier === 3) {
                btn.textContent = '3x ⚡';
                btn.classList.add('speed-3x');
            } else if (this.speedMultiplier === 2) {
                btn.textContent = '2x ⏩';
                btn.classList.add('speed-2x');
            } else {
                btn.textContent = '1x ⏩';
            }
        }

        /**
         * 顶部生成新一行砖块与道具（含爆破砖 / 棱镜加分砖 / 激光砖）
         */
        _spawnRow() {
            // 所有砖块、道具、激光节点下移一行
            this.bricks.forEach(b => b.row++);
            this.powerups.forEach(p => p.row++);
            this.lasers.forEach(l => l.row++);

            // 超出底线的非致死道具与激光节点自然清除
            this.powerups = this.powerups.filter(p => p.row < this.ROWS);
            this.lasers = this.lasers.filter(l => l.row < this.ROWS);

            // 检查死线碰撞 (到达或越过底线 ROWS 即游戏结束)
            if (this.bricks.some(b => b.row >= this.ROWS)) {
                this._gameOver();
                return;
            }

            // 新增第 1 行砖块
            const emptyCols = [];
            for (let c = 0; c < this.COLS; c++) {
                emptyCols.push(c);
            }

            // 随机 2~4 个砖块
            const brickCount = Math.floor(Math.random() * 3) + 2;
            let spawnedBomb = false;
            let spawnedPrism = false;
            const bombChance = this.level >= 2 ? Math.min(0.22, 0.10 + this.level * 0.01) : 0;
            const prismChance = this.level >= 2 ? 0.14 : 0;

            for (let i = 0; i < brickCount; i++) {
                if (emptyCols.length === 0) break;
                const colIdx = Math.floor(Math.random() * emptyCols.length);
                const col = emptyCols.splice(colIdx, 1)[0];

                let type = 'normal';
                let hp = this.level + (Math.random() > 0.6 ? this.level : 0);

                if (!spawnedBomb && Math.random() < bombChance) {
                    type = 'bomb';
                    hp = Math.max(2, Math.round(this.level * 0.85));
                    spawnedBomb = true;
                } else if (!spawnedPrism && Math.random() < prismChance) {
                    type = 'prism';
                    hp = Math.max(2, Math.round(this.level * 0.7));
                    spawnedPrism = true;
                }

                this.bricks.push({
                    row: 1,
                    col: col,
                    hp: hp,
                    maxHp: hp,
                    type: type,
                    hitFlash: 0,
                    hitScale: 0
                });
            }

            // 1 个 +1 弹珠收集项
            if (emptyCols.length > 0 && Math.random() > 0.3) {
                const colIdx = Math.floor(Math.random() * emptyCols.length);
                const col = emptyCols.splice(colIdx, 1)[0];
                this.powerups.push({
                    row: 1,
                    col: col,
                    type: 'extra_ball'
                });
            }

            // 波次 >= 2 按概率生成 1 个 ⚡ 激光砖 (H / V)
            if (emptyCols.length > 0 && this.level >= 2 && Math.random() < 0.45) {
                const colIdx = Math.floor(Math.random() * emptyCols.length);
                const col = emptyCols.splice(colIdx, 1)[0];
                this.lasers.push({
                    row: 1,
                    col: col,
                    axis: Math.random() < 0.5 ? 'h' : 'v',
                    triggeredThisTurn: false,
                    activeBalls: new Set(),
                    flash: 0
                });
            }

            this.level++;
            const nowInDanger = this.bricks.some(b => b.row >= this.ROWS - 2);
            if (nowInDanger && !this._wasInDanger) {
                this.audio.playDanger();
            }
            this._wasInDanger = nowInDanger;
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._initDPI());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._initDPI());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            this.canvas.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                if (this.state !== 'AIMING' || this.isAiming) return;

                this.isAiming = true;
                this._aimPointerId = e.pointerId;
                this.aimStart = this._getCanvasPoint(e);
                this.aimTarget = this.aimStart;
            });

            window.addEventListener('pointermove', (e) => {
                if (!this.isAiming || this.state !== 'AIMING') return;
                if (this._aimPointerId !== null && e.pointerId !== this._aimPointerId) return;
                e.stopPropagation();
                this.aimTarget = this._getCanvasPoint(e);
            }, { passive: false });

            window.addEventListener('pointerup', (e) => {
                if (!this.isAiming) return;
                if (this._aimPointerId !== null && e.pointerId !== this._aimPointerId) return;
                e.stopPropagation();
                this.isAiming = false;
                this._aimPointerId = null;
                if (this.state !== 'AIMING') return;
                this._fireBalls();
            });

            window.addEventListener('pointercancel', (e) => {
                if (this._aimPointerId !== null && e.pointerId !== this._aimPointerId) return;
                e.stopPropagation();
                this.isAiming = false;
                this._aimPointerId = null;
            });

            document.getElementById('btn-restart')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-speed')?.addEventListener('click', () => this.toggleSpeed());
            document.getElementById('btn-recall')?.addEventListener('click', () => this.recallBalls());
            document.getElementById('btn-mute')?.addEventListener('click', () => {
                const isMuted = this.audio.toggleMute();
                document.getElementById('btn-mute').textContent = isMuted ? '🔇' : '🔊';
            });
            document.getElementById('btn-help')?.addEventListener('click', () => this.openHelp());
            document.getElementById('btn-close-help')?.addEventListener('click', () => this.closeHelp());
            document.getElementById('help-modal')?.addEventListener('click', (e) => {
                if (e.target.id === 'help-modal') this.closeHelp();
            });
            document.getElementById('btn-restart-modal')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());

            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                if (e.key === 'Enter' && this.state === 'GAMEOVER') {
                    e.preventDefault();
                    this.restart();
                    return;
                }
                if (this.state === 'PAUSED' || this.state === 'GAMEOVER') return;
                if (e.code === 'Space') {
                    e.preventDefault();
                    if (this.state === 'SHOOTING') {
                        this.recallBalls();
                    } else {
                        this.toggleSpeed();
                    }
                } else if (e.key === '1' || e.key === '2' || e.key === '3') {
                    this.speedMultiplier = Number(e.key);
                    this.audio.playUiTick(560 + this.speedMultiplier * 140);
                    this._syncSpeedBtn();
                }
            });
        }

        _getCanvasPoint(e) {
            const rect = this.canvas.getBoundingClientRect();
            return {
                x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
                y: (e.clientY - rect.top) * (this.canvas.height / rect.height)
            };
        }

        /**
         * 计算发射方向 (自适应直瞄与下拉弹弓双模)
         */
        _getAimDirection() {
            if (!this.aimTarget) return null;

            let dx, dy;

            // 如果按下起点且向下拉动 (弹弓蓄力手势)
            if (this.aimStart && this.aimTarget.y > this.aimStart.y + 12 * this.dpr) {
                dx = -(this.aimTarget.x - this.aimStart.x);
                dy = -(this.aimTarget.y - this.aimStart.y);
            } else {
                // 直接指向瞄准手势 (从发射台射向手指/准星方向)
                dx = this.aimTarget.x - this.launcherX;
                dy = this.aimTarget.y - this.launcherY;
            }

            const len = Math.hypot(dx, dy);
            if (len < 6) return null; // 触碰未达到有效滑动阈值

            // 严禁向下发射，必须朝上 (且保证垂直分量至少 -0.15，彻底杜绝无限横跳死循环)
            let nx = dx / len;
            let ny = dy / len;
            if (ny >= -0.15) {
                ny = -0.15;
                nx = (nx >= 0 ? 1 : -1) * Math.sqrt(1 - ny * ny);
            }

            return { nx, ny };
        }

        _fireBalls() {
            const dir = this._getAimDirection();
            if (!dir) return;

            const speed = 12 * this.dpr;
            const vx = dir.nx * speed;
            const vy = dir.ny * speed;

            this.state = 'SHOOTING';
            this.newLauncherX = null;
            this.balls = [];
            this.hitComboCount = 0;
            this.turnBreakCount = 0;
            this._launchPulse = 1.0;
            this.lasers.forEach(l => l.activeBalls.clear());
            this.audio.playLaunch();

            const recallBtn = document.getElementById('btn-recall');
            if (recallBtn) recallBtn.style.display = 'inline-block';

            for (let i = 0; i < this.totalBalls; i++) {
                this.balls.push({
                    x: this.launcherX,
                    y: this.launcherY - this.ballRadius,
                    vx: vx,
                    vy: vy,
                    baseSpeed: speed,
                    active: false,
                    landed: false,
                    hasLeftFloor: false,
                    travelDist: 0,
                    delay: i * 4, // 每 4 帧发射一颗
                    noHitBounces: 0,
                    boosted: false,
                    trail: []
                });
            }
        }

        recallBalls() {
            if (this.state !== 'SHOOTING') return;
            this.audio.playUiTick(460);
            this.balls.forEach(ball => {
                ball.hasLeftFloor = true;
                ball.landed = true;
                ball.active = false;
                ball.vx = 0;
                ball.vy = 0;
            });
            this._endTurn();
        }

        _startLoop() {
            let lastTime = performance.now();
            const loop = (currentTime) => {
                const deltaMs = Math.min(currentTime - lastTime, 50); // 限制单帧最大步长
                lastTime = currentTime;
                const timeScale = deltaMs / 16.667;

                this._update(timeScale);
                this._render(currentTime);
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        }

        _update(timeScale = 1) {
            if (this.state === 'PAUSED' || this.state === 'GAMEOVER') return;

            // 粒子更新
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * timeScale;
                p.y += p.vy * timeScale;
                p.alpha -= (p.decay || 0.03) * timeScale;
                if (p.alpha <= 0) this.particles.splice(i, 1);
            }

            // 冲击波扩散更新
            for (let i = this.shockwaves.length - 1; i >= 0; i--) {
                const sw = this.shockwaves[i];
                sw.radius += (sw.maxRadius - sw.radius) * Math.min(0.24 * timeScale, 0.9);
                sw.alpha -= 0.045 * timeScale;
                if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
            }

            // 激光光束衰减更新
            for (let i = this.laserBeams.length - 1; i >= 0; i--) {
                const lb = this.laserBeams[i];
                lb.alpha -= 0.09 * timeScale;
                if (lb.alpha <= 0) this.laserBeams.splice(i, 1);
            }

            // 激光节点闪烁衰减
            for (const l of this.lasers) {
                if (l.flash > 0) l.flash = Math.max(0, l.flash - 0.08 * timeScale);
            }

            // 砖块受击闪白与弹性微缩放衰减
            for (const b of this.bricks) {
                if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - 0.14 * timeScale);
                if (b.hitScale > 0) b.hitScale = Math.max(0, b.hitScale - 0.16 * timeScale);
            }

            if (this._launchPulse > 0) {
                this._launchPulse = Math.max(0, this._launchPulse - 0.06 * timeScale);
            }

            // 背景星尘漂浮
            if (!this.prefersReducedMotion && this.ambientStars.length > 0) {
                for (const s of this.ambientStars) {
                    s.y += s.vy * timeScale;
                    if (s.y > this.canvas.height) {
                        s.y = -2;
                        s.x = Math.random() * this.canvas.width;
                    }
                }
            }

            // 浮动跳字更新
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.y += ft.vy * timeScale;
                ft.alpha -= 0.024 * timeScale;
                if (ft.alpha <= 0) this.floatingTexts.splice(i, 1);
            }

            if (this.state !== 'SHOOTING') return;

            // 动态子步：确保即使是残局 1.8x 加速球在 3x 倍速或掉帧下，单微步位移也 <= 0.65 * ballRadius，彻底杜绝穿墙
            const maxBallSpeed = 22 * this.dpr;
            const totalDisp = maxBallSpeed * this.speedMultiplier * timeScale;
            const safeSteps = Math.max(
                this.SUB_STEPS * this.speedMultiplier,
                Math.ceil(totalDisp / Math.max(this.ballRadius * 0.65, 2))
            );
            const steps = Math.min(safeSteps, 28);
            const stepFraction = (this.speedMultiplier * timeScale) / steps;

            // 微子步连续物理演算 (动态 CCD)
            for (let step = 0; step < steps; step++) {
                let allLanded = true;

                this.balls.forEach((ball, ballIdx) => {
                    if (ball.delay > 0) {
                        ball.delay -= stepFraction;
                        allLanded = false;
                        return;
                    }
                    if (ball.landed) return;

                    ball.active = true;
                    allLanded = false;

                    const dxStep = ball.vx * stepFraction;
                    const dyStep = ball.vy * stepFraction;
                    ball.x += dxStep;
                    ball.y += dyStep;
                    ball.travelDist = (ball.travelDist || 0) + Math.hypot(dxStep, dyStep);

                    // 采样拖尾坐标（每帧末子步采样，减少数组抖动）
                    if (step === steps - 1 && !this.prefersReducedMotion) {
                        if (!ball.trail) ball.trail = [];
                        ball.trail.push({ x: ball.x, y: ball.y });
                        if (ball.trail.length > 6) ball.trail.shift();
                    }

                    // 防横向水平无限反弹死循环：保持总速率恒定，确保垂直分量不小于 14%
                    const curSpeed = Math.hypot(ball.vx, ball.vy);
                    if (curSpeed > 0.01) {
                        const minVy = curSpeed * 0.14;
                        if (Math.abs(ball.vy) < minVy) {
                            const signY = ball.vy === 0 ? 1 : Math.sign(ball.vy);
                            const signX = ball.vx === 0 ? 1 : Math.sign(ball.vx);
                            ball.vy = signY * minVy;
                            ball.vx = signX * Math.sqrt(Math.max(0, curSpeed * curSpeed - ball.vy * ball.vy));
                        }
                    }

                    // 标记是否已经离开发射台（双保险：高度或飞行距离）
                    if (ball.y < this.launcherY - this.ballRadius * 1.4 || ball.travelDist > this.ballRadius * 2.2) {
                        ball.hasLeftFloor = true;
                    }

                    // 1. 左右墙壁反弹
                    if (ball.x - this.ballRadius <= 0) {
                        ball.x = this.ballRadius;
                        ball.vx = Math.abs(ball.vx);
                        this.audio.playHit(1);
                        this._handleBallWallBounce(ball);
                    } else if (ball.x + this.ballRadius >= this.canvas.width) {
                        ball.x = this.canvas.width - this.ballRadius;
                        ball.vx = -Math.abs(ball.vx);
                        this.audio.playHit(1);
                        this._handleBallWallBounce(ball);
                    }

                    // 2. 顶部天花板反弹
                    if (ball.y - this.ballRadius <= 0) {
                        ball.y = this.ballRadius;
                        ball.vy = Math.abs(ball.vy);
                        this.audio.playHit(1);
                        this._handleBallWallBounce(ball);
                    }

                    // 3. 底部着陆与坐标吸附（含防漏网兜底）
                    if ((ball.hasLeftFloor && ball.vy > 0 && ball.y + this.ballRadius >= this.launcherY) ||
                        ball.y > this.canvas.height + this.ballRadius) {
                        ball.y = this.launcherY;
                        ball.landed = true;
                        ball.active = false;
                        ball.vx = 0;
                        ball.vy = 0;

                        // 第一颗落地球确立下一轮发射台基点
                        if (this.newLauncherX === null) {
                            this.newLauncherX = Math.max(this.ballRadius + 4, Math.min(ball.x, this.canvas.width - this.ballRadius - 4));
                        }
                        return;
                    }

                    // 4. 与道具 (+1 弹珠) 的碰撞检测
                    for (let pIdx = this.powerups.length - 1; pIdx >= 0; pIdx--) {
                        const pup = this.powerups[pIdx];
                        const px = pup.col * this.cellWidth + this.cellWidth / 2;
                        const py = pup.row * this.cellHeight + this.cellHeight / 2;
                        const dist = Math.hypot(ball.x - px, ball.y - py);

                        if (dist < this.ballRadius + 14 * this.dpr) {
                            this.extraBallsNextTurn++;
                            this.audio.playPowerup();
                            this._createSparks(px, py, '#10b981', 10);
                            this._addFloatingText('+1 BALL', px, py, '#10b981', 12);
                            this.powerups.splice(pIdx, 1);
                        }
                    }

                    // 4.5 与 ⚡ 激光砖 (Laser H/V) 穿过触发检测（不反弹、不消耗球）
                    for (let lIdx = 0; lIdx < this.lasers.length; lIdx++) {
                        const laser = this.lasers[lIdx];
                        const lx = laser.col * this.cellWidth + this.cellWidth / 2;
                        const ly = laser.row * this.cellHeight + this.cellHeight / 2;
                        const dist = Math.hypot(ball.x - lx, ball.y - ly);
                        const triggerR = this.ballRadius + Math.min(this.cellWidth, this.cellHeight) * 0.34;

                        if (dist < triggerR) {
                            if (!laser.activeBalls.has(ballIdx)) {
                                laser.activeBalls.add(ballIdx);
                                laser.triggeredThisTurn = true;
                                laser.flash = 1.0;
                                ball.noHitBounces = 0;
                                this._fireLaser(laser);
                            }
                        } else {
                            laser.activeBalls.delete(ballIdx);
                        }
                    }

                    // 5. 与砖块的 AABB 精确碰撞检测 (含圆心陷入砖块内部的最小穿透轴兜底)
                    for (let bIdx = this.bricks.length - 1; bIdx >= 0; bIdx--) {
                        const brick = this.bricks[bIdx];
                        const bx = brick.col * this.cellWidth + 3 * this.dpr;
                        const by = brick.row * this.cellHeight + 3 * this.dpr;
                        const bw = this.cellWidth - 6 * this.dpr;
                        const bh = this.cellHeight - 6 * this.dpr;

                        const closestX = Math.max(bx, Math.min(ball.x, bx + bw));
                        const closestY = Math.max(by, Math.min(ball.y, by + bh));

                        const distX = ball.x - closestX;
                        const distY = ball.y - closestY;
                        const distance = Math.hypot(distX, distY);

                        if (distance < this.ballRadius) {
                            if (distance < 0.0001) {
                                // 圆心位于矩形内部：沿最近边推出，杜绝卡死
                                const penLeft = ball.x - bx;
                                const penRight = (bx + bw) - ball.x;
                                const penTop = ball.y - by;
                                const penBottom = (by + bh) - ball.y;
                                const minPen = Math.min(penLeft, penRight, penTop, penBottom);
                                if (minPen === penLeft) {
                                    ball.x = bx - this.ballRadius;
                                    ball.vx = -Math.abs(ball.vx);
                                } else if (minPen === penRight) {
                                    ball.x = bx + bw + this.ballRadius;
                                    ball.vx = Math.abs(ball.vx);
                                } else if (minPen === penTop) {
                                    ball.y = by - this.ballRadius;
                                    ball.vy = -Math.abs(ball.vy);
                                } else {
                                    ball.y = by + bh + this.ballRadius;
                                    ball.vy = Math.abs(ball.vy);
                                }
                            } else {
                                const nx = distX / distance;
                                const ny = distY / distance;
                                const push = this.ballRadius - distance;
                                ball.x += nx * push;
                                ball.y += ny * push;

                                if (Math.abs(nx) > Math.abs(ny)) {
                                    ball.vx = Math.abs(ball.vx) * Math.sign(nx || -ball.vx);
                                } else {
                                    ball.vy = Math.abs(ball.vy) * Math.sign(ny || -ball.vy);
                                }
                            }

                            ball.noHitBounces = 0;
                            this.hitComboCount = (this.hitComboCount || 0) + 1;
                            this.score += 10;
                            this._damageBrick(brick, 1, 'ball');
                            this._updateScoreUI();
                            break; // 一次子步只处理一个最近砖块
                        }
                    }
                });

                // 本回合所有球都已落地
                if (allLanded && this.balls.length > 0) {
                    this._endTurn();
                    break;
                }
            }
        }

        /**
         * 统一砖块受击与击碎结算（支持普通砖、💥爆破砖连锁、⭐棱镜加分砖）
         */
        _damageBrick(brick, amount, source = 'ball') {
            if (!brick || brick.hp <= 0) return false;
            const cx = brick.col * this.cellWidth + this.cellWidth / 2;
            const cy = brick.row * this.cellHeight + this.cellHeight / 2;

            brick.hp -= amount;
            brick.hitFlash = 1.0;
            brick.hitScale = 1.0;
            if (brick.hp > 0) {
                if (source === 'ball') {
                    this.audio.playHit(this.hitComboCount);
                    this._createSparks(cx, cy, '#38bdf8', 3);
                    this._addFloatingText('+10', cx, cy, '#00f0ff', 12);
                }
                return false;
            }

            // 砖块击碎：先从数组移除，防止爆破连锁死循环
            const idx = this.bricks.indexOf(brick);
            if (idx !== -1) this.bricks.splice(idx, 1);

            this.turnBreakCount++;
            const fromBomb = (source === 'bomb');
            let gained = 60;

            if (brick.type === 'bomb') {
                const add = fromBomb ? 120 : 110;
                gained = 120;
                this.score += add;
                this.audio.playBomb();
                this.bridge.vibrate([25, 25, 35]);
                this._triggerShake(7.5, 220);
                this._createSparks(cx, cy, '#f97316', 18);
                this._createSparks(cx, cy, '#fbbf24', 10);
                this.shockwaves.push({
                    x: cx,
                    y: cy,
                    radius: 8 * this.dpr,
                    maxRadius: this.cellWidth * 1.9,
                    alpha: 1,
                    color: '#f97316'
                });
                this._addFloatingText('💥 BOOM!', cx, cy - 6 * this.dpr, '#fb923c', 16);
                this._showComboBanner('💥 SHOCKWAVE BLAST!');

                // 3×3 范围高额爆破伤害（快照遍历支持安全连锁引爆）
                const blastDmg = Math.max(5, Math.ceil(this.level * 0.9));
                const neighbors = this.bricks.filter(b =>
                    Math.abs(b.row - brick.row) <= 1 && Math.abs(b.col - brick.col) <= 1
                );
                neighbors.forEach(nb => {
                    const ncx = nb.col * this.cellWidth + this.cellWidth / 2;
                    const ncy = nb.row * this.cellHeight + this.cellHeight / 2;
                    this._createSparks(ncx, ncy, '#fb923c', 6);
                    this._damageBrick(nb, blastDmg, 'bomb');
                });
            } else if (brick.type === 'prism') {
                const bonus = 150 + this.level * 25;
                const add = fromBomb ? bonus + 10 : bonus;
                gained = bonus + 10;
                this.score += add;
                this.audio.playPrism();
                this.bridge.vibrate([15, 20, 25]);
                this._triggerShake(4.5, 140);
                ['#fbbf24', '#a855f7', '#00f0ff', '#ec4899'].forEach(col => {
                    this._createSparks(cx, cy, col, 6);
                });
                this._addFloatingText(`⭐ +${gained}`, cx, cy - 6 * this.dpr, '#fde047', 16);
                this._showComboBanner(`⭐ PRISM +${gained}`);
            } else {
                const add = fromBomb ? 60 : 50;
                this.score += add;
                this.audio.playBreak(this.turnBreakCount);
                this.bridge.vibrate(18);
                this._triggerShake(2.6, 90);
                this._createSparks(cx, cy, '#00f0ff', 12);
                if (this.turnBreakCount >= 2) {
                    this._addFloatingText(
                        `+60 · x${this.turnBreakCount}`,
                        cx,
                        cy,
                        this.turnBreakCount >= 5 ? '#f43f5e' : '#fbbf24',
                        14
                    );
                } else {
                    this._addFloatingText('+60', cx, cy, '#fbbf24', 13);
                }
                if (this.turnBreakCount === 3 || this.turnBreakCount === 6 ||
                    (this.turnBreakCount >= 10 && this.turnBreakCount % 5 === 0)) {
                    this._showComboBanner(`🔥 ${this.turnBreakCount}x BREAK COMBO!`);
                }
            }

            this.bridge.emit('ON_COMBO_TRIGGER', {
                scoreGained: gained,
                currentScore: this.score,
                combo: this.hitComboCount,
                breaks: this.turnBreakCount
            });
            return true;
        }

        /**
         * ⚡ 激光砖触发：向整行或整列发射霓虹激光削减耐久
         */
        _fireLaser(laser) {
            const lx = laser.col * this.cellWidth + this.cellWidth / 2;
            const ly = laser.row * this.cellHeight + this.cellHeight / 2;
            const color = laser.axis === 'h' ? '#00f0ff' : '#a855f7';

            this.audio.playLaser();
            this._triggerShake(1.8, 70);
            this._createSparks(lx, ly, color, 6);

            if (laser.axis === 'h') {
                this.laserBeams.push({
                    x1: 0,
                    y1: ly,
                    x2: this.canvas.width,
                    y2: ly,
                    alpha: 1,
                    color
                });
            } else {
                this.laserBeams.push({
                    x1: lx,
                    y1: 0,
                    x2: lx,
                    y2: this.launcherY,
                    alpha: 1,
                    color
                });
            }

            const targets = this.bricks.filter(b =>
                laser.axis === 'h' ? b.row === laser.row : b.col === laser.col
            );
            let laserHit = false;
            targets.forEach(b => {
                if (b.hp <= 0) return;
                this.score += 10;
                laserHit = true;
                this._damageBrick(b, 1, 'laser');
            });
            if (laserHit) {
                this._updateScoreUI();
            }
        }

        _triggerShake(intensity, duration) {
            const now = performance.now();
            if (now - this._lastShakeAt < 75 && intensity < 5) return;
            this._lastShakeAt = now;
            this.bridge.shake(intensity, duration);
        }

        _showComboBanner(text) {
            const el = document.getElementById('combo-banner');
            if (!el) return;
            el.textContent = text;
            el.classList.add('show');
            clearTimeout(this._comboBannerTimer);
            this._comboBannerTimer = setTimeout(() => {
                el.classList.remove('show');
            }, 950);
        }

        _endTurn() {
            this.state = 'AIMING';
            const recallBtn = document.getElementById('btn-recall');
            if (recallBtn) recallBtn.style.display = 'none';

            // 清除本回合被触发过的激光砖，其余重置重叠追踪
            for (let i = this.lasers.length - 1; i >= 0; i--) {
                const l = this.lasers[i];
                if (l.triggeredThisTurn) {
                    const lx = l.col * this.cellWidth + this.cellWidth / 2;
                    const ly = l.row * this.cellHeight + this.cellHeight / 2;
                    this._createSparks(lx, ly, l.axis === 'h' ? '#00f0ff' : '#a855f7', 10);
                    this.lasers.splice(i, 1);
                } else {
                    l.activeBalls.clear();
                }
            }

            if (this.newLauncherX !== null) {
                this.launcherX = this.newLauncherX;
            }
            this.totalBalls += this.extraBallsNextTurn;
            this.extraBallsNextTurn = 0;
            this.balls = [];
            this._spawnRow();
            document.getElementById('ball-count-val').textContent = this.totalBalls;
        }

        /**
         * 残局智能加速：存活小球不足 2 颗且反复弹跳未击中砖块时，速度自动提升 1.8 倍
         */
        _handleBallWallBounce(ball) {
            const activeInAir = this.balls.filter(b => !b.landed && (b.delay <= 0 || b.active)).length;
            if (activeInAir <= 2) {
                ball.noHitBounces = (ball.noHitBounces || 0) + 1;
                if (ball.noHitBounces >= 3 && !ball.boosted) {
                    ball.vx *= 1.8;
                    ball.vy *= 1.8;
                    ball.boosted = true;
                    this._createSparks(ball.x, ball.y, '#fbbf24', 10);
                }
            }
        }

        _gameOver() {
            this.state = 'GAMEOVER';
            this.audio.playGameOver();
            this.bridge.vibrate([40, 60, 40]);
            this.bridge.shake(8, 280);

            if (this.score > this.highScore) {
                this.highScore = this.score;
                window.SafeStorage.set('resonance_ball_high_score', this.highScore);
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
            document.getElementById('score-val').textContent = this.score;
            let isNewHigh = false;
            if (this.score > this.highScore) {
                this.highScore = this.score;
                isNewHigh = true;
                window.SafeStorage.set('resonance_ball_high_score', this.highScore);
            }
            document.getElementById('high-score-val').textContent = this.highScore;
            document.getElementById('ball-count-val').textContent = this.totalBalls;

            const payload = {
                current: this.score,
                best: this.highScore,
                score: this.score,
                currentScore: this.score,
                highScore: this.highScore
            };
            this.bridge.emit('SCORE_UPDATE', payload);
            this.bridge.emit('ON_SCORE_UPDATE', payload);
            if (isNewHigh && this.score > 0) {
                this.bridge.emit('ON_NEW_HIGH_SCORE', payload);
            }
        }

        _addFloatingText(text, x, y, color = '#00f0ff', fontSize = 14) {
            this.floatingTexts.push({
                text,
                x,
                y,
                alpha: 1,
                vy: -1.45 * this.dpr,
                color,
                fontSize
            });
        }

        _createSparks(x, y, color, count = 8) {
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (Math.random() * 4.5 + 1.8) * this.dpr;
                this.particles.push({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    color: color || '#00f0ff',
                    alpha: 1,
                    size: (2 + Math.random() * 2) * this.dpr,
                    decay: 0.025 + Math.random() * 0.02
                });
            }
        }

        _render(now = performance.now()) {
            const ctx = this.ctx;
            ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

            // -1. 冰原全息背景微网格 + 漂浮星尘 + 连击极光边框
            ctx.save();
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.045)';
            ctx.lineWidth = Math.max(1, 0.8 * this.dpr);
            for (let c = 1; c < this.COLS; c++) {
                const gx = Math.round(c * this.cellWidth) + 0.5;
                ctx.beginPath();
                ctx.moveTo(gx, 0);
                ctx.lineTo(gx, this.launcherY);
                ctx.stroke();
            }
            for (let r = 1; r <= this.ROWS; r++) {
                const gy = Math.round(r * this.cellHeight) + 0.5;
                ctx.beginPath();
                ctx.moveTo(0, gy);
                ctx.lineTo(this.canvas.width, gy);
                ctx.stroke();
            }
            for (const s of this.ambientStars) {
                const a = 0.16 + 0.14 * Math.sin(now * 0.002 + s.phase);
                ctx.fillStyle = `rgba(186, 230, 253, ${a.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
                ctx.fill();
            }
            // 连击充能微光边
            if (this.state === 'SHOOTING' && (this.hitComboCount >= 16 || this.turnBreakCount >= 4)) {
                const feverAlpha = Math.min(0.42, 0.16 + (this.turnBreakCount * 0.04));
                ctx.strokeStyle = `rgba(0, 240, 255, ${feverAlpha.toFixed(3)})`;
                ctx.lineWidth = 4 * this.dpr;
                ctx.strokeRect(2 * this.dpr, 2 * this.dpr, this.canvas.width - 4 * this.dpr, this.canvas.height - 4 * this.dpr);
            }
            ctx.restore();

            // 0. 危险预警光带：任意砖块逼近底部最后 2 行 (row >= ROWS - 2)
            const inDanger = this.bricks.some(b => b.row >= this.ROWS - 2);
            const dangerLineY = Math.min(this.ROWS * this.cellHeight, this.launcherY - this.ballRadius - 4 * this.dpr);
            const pulse = this.prefersReducedMotion ? 0.65 : (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.008)));
            if (inDanger) {
                const dangerTop = (this.ROWS - 2) * this.cellHeight;
                const dangerBottom = dangerLineY;
                const grad = ctx.createLinearGradient(0, dangerTop, 0, dangerBottom);
                grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
                grad.addColorStop(0.55, `rgba(244, 63, 94, ${(0.12 * pulse).toFixed(3)})`);
                grad.addColorStop(1, `rgba(244, 63, 94, ${(0.32 * pulse).toFixed(3)})`);
                ctx.fillStyle = grad;
                ctx.fillRect(0, dangerTop, this.canvas.width, dangerBottom - dangerTop);
            }

            // 1. 绘制砖块（普通 / 💥爆破 / ⭐棱镜 + 受击闪白微弹）
            this.bricks.forEach(b => {
                const punch = (b.hitScale || 0) * 1.8 * this.dpr;
                const x = b.col * this.cellWidth + 3 * this.dpr + punch * 0.5;
                const y = b.row * this.cellHeight + 3 * this.dpr + punch * 0.5;
                const w = Math.max(4, this.cellWidth - 6 * this.dpr - punch);
                const h = Math.max(4, this.cellHeight - 6 * this.dpr - punch);
                const r = 6 * this.dpr;

                ctx.save();
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(x, y, w, h, r);
                } else {
                    ctx.rect(x, y, w, h);
                }

                if (b.type === 'bomb') {
                    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
                    grad.addColorStop(0, '#fb923c');
                    grad.addColorStop(0.55, '#f97316');
                    grad.addColorStop(1, '#e11d48');
                    ctx.fillStyle = grad;
                    ctx.shadowColor = '#f97316';
                    ctx.shadowBlur = 10 * this.dpr;
                    ctx.fill();

                    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
                    ctx.lineWidth = 1.6 * this.dpr;
                    ctx.stroke();

                    // 图标 + 耐久数字
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = '#fff';
                    ctx.font = `bold ${Math.round(10 * this.dpr)}px sans-serif`;
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'top';
                    ctx.fillText('💥', x + 4 * this.dpr, y + 3 * this.dpr);

                    ctx.fillStyle = '#fff';
                    ctx.font = `bold ${Math.round(14 * this.dpr)}px monospace`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(b.hp, x + w * 0.56, y + h * 0.56);
                } else if (b.type === 'prism') {
                    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
                    grad.addColorStop(0, '#fde047');
                    grad.addColorStop(0.45, '#ec4899');
                    grad.addColorStop(1, '#a855f7');
                    ctx.fillStyle = grad;
                    ctx.shadowColor = '#fbbf24';
                    ctx.shadowBlur = 12 * this.dpr;
                    ctx.fill();

                    ctx.strokeStyle = '#fef08a';
                    ctx.lineWidth = 1.8 * this.dpr;
                    ctx.stroke();

                    ctx.shadowBlur = 0;
                    ctx.fillStyle = '#fffbeb';
                    ctx.font = `bold ${Math.round(11 * this.dpr)}px sans-serif`;
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'top';
                    ctx.fillText('★', x + 5 * this.dpr, y + 3 * this.dpr);

                    ctx.fillStyle = '#050811';
                    ctx.font = `bold ${Math.round(14 * this.dpr)}px monospace`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(b.hp, x + w * 0.56, y + h * 0.56);
                } else {
                    const ratio = Math.min(b.hp / 20, 1);
                    const color = ratio > 0.6 ? '#f43f5e' : (ratio > 0.3 ? '#fbbf24' : '#00f0ff');
                    ctx.fillStyle = color;
                    ctx.fill();

                    // 顶部微高光条
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
                    ctx.fillRect(x + 4 * this.dpr, y + 2 * this.dpr, Math.max(0, w - 8 * this.dpr), 2.5 * this.dpr);

                    // 砖块耐久数字
                    ctx.fillStyle = '#050811';
                    ctx.font = `bold ${Math.round(14 * this.dpr)}px monospace`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(b.hp, x + w / 2, y + h / 2);
                }

                // 受击白色高频高光叠层
                if (b.hitFlash > 0.04) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${(b.hitFlash * 0.55).toFixed(3)})`;
                    ctx.fill();
                }
                ctx.restore();
            });

            // 1.5 绘制 ⚡ 激光砖 (Laser H / V)
            this.lasers.forEach(l => {
                const cx = l.col * this.cellWidth + this.cellWidth / 2;
                const cy = l.row * this.cellHeight + this.cellHeight / 2;
                const rad = Math.min(this.cellWidth, this.cellHeight) * 0.34;
                const mainColor = l.axis === 'h' ? '#00f0ff' : '#a855f7';

                ctx.save();
                ctx.translate(cx, cy);
                ctx.fillStyle = l.flash > 0.1
                    ? 'rgba(255, 255, 255, 0.35)'
                    : (l.triggeredThisTurn ? 'rgba(0, 240, 255, 0.22)' : 'rgba(13, 21, 38, 0.85)');
                ctx.strokeStyle = l.flash > 0.1 ? '#ffffff' : mainColor;
                ctx.lineWidth = (2 + l.flash * 1.5) * this.dpr;
                ctx.shadowColor = mainColor;
                ctx.shadowBlur = (10 + l.flash * 12) * this.dpr;

                // 菱形全息核心框
                ctx.beginPath();
                ctx.moveTo(0, -rad);
                ctx.lineTo(rad, 0);
                ctx.lineTo(0, rad);
                ctx.lineTo(-rad, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // 方向箭头 + ⚡ 标记
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#ffffff';
                ctx.font = `bold ${Math.round(11 * this.dpr)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(l.axis === 'h' ? '↔⚡' : '↕⚡', 0, 1);
                ctx.restore();
            });

            // 2. 绘制道具 (+1 弹珠)
            this.powerups.forEach(p => {
                const cx = p.col * this.cellWidth + this.cellWidth / 2;
                const cy = p.row * this.cellHeight + this.cellHeight / 2;
                const r = 10 * this.dpr;

                ctx.save();
                ctx.strokeStyle = '#10b981';
                ctx.lineWidth = 2.5 * this.dpr;
                ctx.shadowColor = '#10b981';
                ctx.shadowBlur = 8;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#10b981';
                ctx.font = `bold ${Math.round(11 * this.dpr)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('+1', cx, cy);
                ctx.restore();
            });

            // 2.5 绘制激光光束特效
            this.laserBeams.forEach(lb => {
                ctx.save();
                ctx.globalAlpha = Math.max(0, lb.alpha);
                ctx.strokeStyle = lb.color;
                ctx.lineWidth = (9 * lb.alpha + 2) * this.dpr;
                ctx.shadowColor = lb.color;
                ctx.shadowBlur = 16 * this.dpr;
                ctx.beginPath();
                ctx.moveTo(lb.x1, lb.y1);
                ctx.lineTo(lb.x2, lb.y2);
                ctx.stroke();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = (3 * lb.alpha + 1) * this.dpr;
                ctx.shadowBlur = 0;
                ctx.stroke();
                ctx.restore();
            });

            // 2.6 绘制爆破冲击波光环
            this.shockwaves.forEach(sw => {
                ctx.save();
                ctx.globalAlpha = Math.max(0, sw.alpha);
                ctx.strokeStyle = sw.color;
                ctx.lineWidth = (4 * sw.alpha + 1.5) * this.dpr;
                ctx.shadowColor = sw.color;
                ctx.shadowBlur = 14 * this.dpr;
                ctx.beginPath();
                ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            });

            // 3. 瞄准虚线轨迹与激光射线预判（带流动虚线与反射交点准星）
            if (this.isAiming) {
                const dir = this._getAimDirection();
                if (dir) {
                    ctx.save();
                    ctx.setLineDash([6 * this.dpr, 6 * this.dpr]);
                    if (!this.prefersReducedMotion) {
                        ctx.lineDashOffset = -(now * 0.04 * this.dpr);
                    }
                    ctx.strokeStyle = '#00f0ff';
                    ctx.lineWidth = 2.5 * this.dpr;
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 10 * this.dpr;
                    ctx.beginPath();
                    const originY = this.launcherY - this.ballRadius;
                    ctx.moveTo(this.launcherX, originY);

                    let startX = this.launcherX;
                    let startY = originY;
                    let curDx = dir.nx;
                    let curDy = dir.ny;

                    let tMin = Infinity;
                    let hitWall = 'none';

                    if (curDx < 0) {
                        const t = (this.ballRadius - startX) / curDx;
                        if (t > 0 && t < tMin) { tMin = t; hitWall = 'left'; }
                    } else if (curDx > 0) {
                        const t = (this.canvas.width - this.ballRadius - startX) / curDx;
                        if (t > 0 && t < tMin) { tMin = t; hitWall = 'right'; }
                    }

                    if (curDy < 0) {
                        const t = (this.ballRadius - startY) / curDy;
                        if (t > 0 && t < tMin) { tMin = t; hitWall = 'top'; }
                    }

                    let hitX = null;
                    let hitY = null;
                    if (tMin < Infinity && tMin > 0) {
                        hitX = startX + curDx * tMin;
                        hitY = startY + curDy * tMin;
                        ctx.lineTo(hitX, hitY);

                        let reflDx = curDx;
                        let reflDy = curDy;
                        if (hitWall === 'left' || hitWall === 'right') reflDx = -reflDx;
                        if (hitWall === 'top') reflDy = -reflDy;

                        const reflLen = 150 * this.dpr;
                        ctx.lineTo(hitX + reflDx * reflLen, hitY + reflDy * reflLen);
                    } else {
                        ctx.lineTo(startX + curDx * 300 * this.dpr, startY + curDy * 300 * this.dpr);
                    }

                    ctx.stroke();

                    // 反射准星光环
                    if (hitX !== null && hitY !== null) {
                        ctx.setLineDash([]);
                        ctx.fillStyle = '#e0f2fe';
                        ctx.beginPath();
                        ctx.arc(hitX, hitY, 3.8 * this.dpr, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                }
            }

            // 4. 绘制底线与发射台 (危险时红警脉动)
            ctx.save();
            const lineY = dangerLineY;
            if (inDanger) {
                ctx.strokeStyle = `rgba(244, 63, 94, ${(0.55 + 0.45 * pulse).toFixed(3)})`;
                ctx.lineWidth = (2.5 + pulse) * this.dpr;
                ctx.shadowColor = '#f43f5e';
                ctx.shadowBlur = 12 * this.dpr;
            } else {
                ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
                ctx.lineWidth = 1.2 * this.dpr;
            }
            ctx.beginPath();
            ctx.moveTo(0, lineY);
            ctx.lineTo(this.canvas.width, lineY);
            ctx.stroke();

            if (inDanger) {
                ctx.shadowBlur = 0;
                ctx.fillStyle = `rgba(251, 113, 133, ${(0.65 + 0.35 * pulse).toFixed(3)})`;
                ctx.font = `bold ${Math.round(10 * this.dpr)}px monospace`;
                ctx.textAlign = 'right';
                ctx.textBaseline = 'bottom';
                ctx.fillText('⚠ DANGER LINE', this.canvas.width - 8 * this.dpr, lineY - 4 * this.dpr);
            }
            ctx.restore();

            // 绘制发射台冲击波光环 & 下一回合落点信标
            if (this._launchPulse > 0.02) {
                ctx.save();
                ctx.strokeStyle = `rgba(0, 240, 255, ${(this._launchPulse * 0.7).toFixed(3)})`;
                ctx.lineWidth = 2 * this.dpr;
                const pr = this.ballRadius + (1 - this._launchPulse) * 26 * this.dpr;
                ctx.beginPath();
                ctx.arc(this.launcherX, this.launcherY, pr, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            if (this.state === 'SHOOTING' && this.newLauncherX !== null) {
                ctx.save();
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.75)';
                ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
                ctx.lineWidth = 1.6 * this.dpr;
                ctx.beginPath();
                ctx.arc(this.newLauncherX, this.launcherY, this.ballRadius * 1.35, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }

            // 绘制当前准备发射的球台
            if (this.state === 'AIMING') {
                ctx.save();
                const haloR = this.ballRadius * (1.7 + 0.25 * Math.sin(now * 0.006));
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
                ctx.lineWidth = 1.5 * this.dpr;
                ctx.beginPath();
                ctx.arc(this.launcherX, this.launcherY, haloR, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#00f0ff';
                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 12 * this.dpr;
                ctx.beginPath();
                ctx.arc(this.launcherX, this.launcherY, this.ballRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 5. 绘制飞行中的弹珠 + 能量拖尾 (残局加速球带有金色充能高亮)
            this.balls.forEach(b => {
                if (b.active && !b.landed) {
                    if (b.trail && b.trail.length > 1) {
                        for (let t = 0; t < b.trail.length; t++) {
                            const pt = b.trail[t];
                            const frac = (t + 1) / b.trail.length;
                            ctx.fillStyle = b.boosted
                                ? `rgba(251, 191, 36, ${(frac * 0.35).toFixed(3)})`
                                : `rgba(0, 240, 255, ${(frac * 0.3).toFixed(3)})`;
                            ctx.beginPath();
                            ctx.arc(pt.x, pt.y, this.ballRadius * (0.35 + frac * 0.55), 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                    ctx.save();
                    ctx.fillStyle = b.boosted ? '#fbbf24' : '#f8fafc';
                    ctx.shadowColor = b.boosted ? '#fbbf24' : '#00f0ff';
                    ctx.shadowBlur = (b.boosted ? 14 : 9) * this.dpr;
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, this.ballRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
            });

            // 6. 粒子更新渲染
            this.particles.forEach(p => {
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size || (3 * this.dpr), 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            });

            // 7. 浮动得分跳字渲染
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ctx.save();
                ctx.globalAlpha = Math.max(0, ft.alpha);
                ctx.fillStyle = ft.color;
                ctx.font = `bold ${Math.round((ft.fontSize || 14) * this.dpr)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = ft.color;
                ctx.shadowBlur = 6;
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
            }
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.ResonanceBallGame = new ResonanceBallGame();
    });

})(window);
