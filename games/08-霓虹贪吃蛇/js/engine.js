/**
 * Neon Snake (霓虹贪吃蛇) - 核心引擎
 * 15x15 黄金大格 + 蛇头脉冲光翼与霓虹流光蛇身 + 赛博三色随机道具系统 (2X / 减速 / 相位护盾)
 * 穿墙/经典双模式独立最高分 + WASD/方向键即时响应防误触 + 完整接入 UniversalBridge v2.0
 */
(function(window) {
    'use strict';

    const DIRS = {
        up:    { x: 0,  y: -1 },
        down:  { x: 0,  y: 1  },
        left:  { x: -1, y: 0  },
        right: { x: 1,  y: 0  }
    };

    const POWERUP_DEFS = {
        double: {
            kind: 'double',
            icon: '⚡',
            short: '2X',
            name: '双倍芯片',
            color: '#fbbf24',
            glow: 'rgba(251, 191, 36, 0.85)',
            durationMs: 10000,
            toast: '⚡ 双倍芯片激活！10 秒内吃豆得分 ×2',
            variant: 'amber'
        },
        slow: {
            kind: 'slow',
            icon: '❄️',
            short: 'SLOW',
            name: '时空冰晶',
            color: '#38bdf8',
            glow: 'rgba(56, 189, 248, 0.85)',
            durationMs: 8000,
            toast: '❄️ 时空冰晶激活！8 秒内全局缓速',
            variant: 'cyan'
        },
        shield: {
            kind: 'shield',
            icon: '🛡️',
            short: 'SHIELD',
            name: '相位护盾',
            color: '#a855f7',
            glow: 'rgba(168, 85, 247, 0.85)',
            durationMs: 0,
            toast: '🛡️ 相位护盾就绪！可抵挡一次致命碰撞',
            variant: 'violet'
        }
    };

    const POWERUP_LIFETIME_MS = 8000;

    class NeonSnakeGame {
        constructor() {
            this.GRID = 15;
            this.score = 0;
            this.wrapWalls = window.SafeStorage.get('neon_snake_wrap_mode', true);

            // 双模式独立最高分，兼容旧版 neon_snake_high_score
            const legacyHigh = Number(window.SafeStorage.get('neon_snake_high_score', 0)) || 0;
            const storedWrap = window.SafeStorage.get('neon_snake_high_wrap', null);
            const storedClassic = window.SafeStorage.get('neon_snake_high_classic', null);
            this.highScores = {
                wrap: storedWrap !== null ? (Number(storedWrap) || 0) : legacyHigh,
                classic: storedClassic !== null ? (Number(storedClassic) || 0) : 0
            };
            this.highScore = Math.max(legacyHigh, this.highScores.wrap, this.highScores.classic);

            this.combo = 1;
            this.lastEatTime = 0;
            this.eatenCount = 0;

            this.isRunning = false;
            this.isPaused = false;
            this.isGameOver = false;
            this.boosting = false;
            this.pausedAt = 0;

            this.snake = [];
            this.prevSnake = [];
            this.dir = { x: 1, y: 0 };
            this.dirQueue = [];
            this.food = null;
            this.foodSpawnAt = 0;
            this.bonusFood = null; // { x, y, expireAt }
            this.powerup = null;   // { x, y, kind, spawnAt, expireAt }
            this.nextPowerupAt = 0;

            // 激活中的赛博 Buff 状态
            this.buffs = {
                doubleUntil: 0,
                slowUntil: 0,
                shieldCharges: 0,
                phaseUntil: 0 // 护盾触发撞自身时的短暂相位穿体保护期
            };

            this.particles = [];
            this.shockwaves = [];
            this.floatingTexts = [];
            this.shake = { intensity: 0, until: 0 };
            this._lastBuffRenderKey = '';
            this._bannerTimer = null;
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            this.lastStepTime = 0;
            this.rafId = null;

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('neon-snake');

            // 同步总最高分到大厅（在 bindGame 前完成迁移，保证 _sessionStartBest 准确）
            this.highScore = Math.max(this.highScore, this.bridge.getHighScore());
            if (this.highScore > this.bridge.getHighScore()) {
                window.SafeStorage.set('neon-snake_high_score', this.highScore);
                this.bridge.updateMeta({ bestScore: this.highScore });
            }

            this.canvas = document.getElementById('snake-canvas');
            this.ctx = this.canvas.getContext('2d');

            this._initDPI();
            this._bindEvents();
            this._updateModeBtn();
            this.restart();
            this.bridge.bindGame(this);
            this._startLoop();

            this.bridge.emit('ON_READY', { game: 'neon-snake' });
        }

        _currentModeKey() {
            return this.wrapWalls ? 'wrap' : 'classic';
        }

        _getCurrentModeHigh() {
            return this.highScores[this._currentModeKey()] || 0;
        }

        _initDPI() {
            const container = this.canvas.parentElement;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            let side = 360;
            if (container) {
                const rect = container.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    side = Math.floor(Math.min(Math.max(120, rect.width), Math.max(120, rect.height - 4), 420));
                }
            }
            this.canvas.style.width = `${side}px`;
            this.canvas.style.height = `${side}px`;
            this.canvas.width = Math.round(side * dpr);
            this.canvas.height = Math.round(side * dpr);
            this.dpr = dpr;
            this.cellSize = this.canvas.width / this.GRID;
        }

        restart() {
            const mid = Math.floor(this.GRID / 2);
            this.snake = [
                { x: mid,     y: mid },
                { x: mid - 1, y: mid },
                { x: mid - 2, y: mid }
            ];
            this.prevSnake = this.snake.map(s => ({ x: s.x, y: s.y }));
            this.dir = { x: 1, y: 0 };
            this.dirQueue = [];
            this.score = 0;
            this.combo = 1;
            this.lastEatTime = 0;
            this.eatenCount = 0;
            this.isRunning = false;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.isGameOver = false;
            this.boosting = false;
            this.pausedAt = 0;
            this.shake = { intensity: 0, until: 0 };
            clearTimeout(this._bannerTimer);
            document.getElementById('combo-banner')?.classList.remove('show');

            this.bonusFood = null;
            this.powerup = null;
            this.nextPowerupAt = performance.now() + 9000;
            this.buffs = {
                doubleUntil: 0,
                slowUntil: 0,
                shieldCharges: 0,
                phaseUntil: 0
            };

            this.particles = [];
            this.shockwaves = [];
            this.floatingTexts = [];
            this.lastStepTime = performance.now();

            this._spawnFood();
            this._updateScoreUI();
            this._updatePauseUI();
            this._updateBuffBar(performance.now(), true);
            this.bridge.emit('SCORE_UPDATE', {
                current: 0,
                best: this.highScore,
                score: 0,
                highScore: this.highScore
            });
            document.getElementById('game-over-modal')?.classList.remove('active');
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
            document.getElementById('start-hint')?.classList.remove('hidden');
        }

        pause() {
            if (!this.isRunning || this.isGameOver || this.isPaused) return;
            this.boosting = false;
            document.getElementById('help-modal')?.classList.remove('active');
            this._pausedByHelp = false;
            this.isPaused = true;
            this.pausedAt = performance.now();
            this._updatePauseUI();
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (this.isGameOver || !this.isPaused) return;
            const now = performance.now();
            const delta = this.pausedAt > 0 ? (now - this.pausedAt) : 0;
            this.isPaused = false;
            this._pausedByHelp = false;
            this.pausedAt = 0;
            this.lastStepTime = now;

            // 暂停期间顺延所有限时计时器，绝不白白消耗玩家 Buff
            if (delta > 0) {
                if (this.bonusFood) this.bonusFood.expireAt += delta;
                if (this.powerup) {
                    this.powerup.spawnAt += delta;
                    this.powerup.expireAt += delta;
                }
                if (this.nextPowerupAt > 0) this.nextPowerupAt += delta;
                if (this.buffs.doubleUntil > 0) this.buffs.doubleUntil += delta;
                if (this.buffs.slowUntil > 0) this.buffs.slowUntil += delta;
                if (this.buffs.phaseUntil > 0) this.buffs.phaseUntil += delta;
                if (this.lastEatTime > 0) this.lastEatTime += delta;
            }

            this._updatePauseUI();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('help-modal')?.classList.remove('active');
        }

        openHelp() {
            if (this.isGameOver) return;
            this.boosting = false;
            if (this.isRunning && !this.isPaused) {
                this.isPaused = true;
                this.pausedAt = performance.now();
                this._pausedByHelp = true;
                this._updatePauseUI();
                this.bridge.emit('PAUSE_STATE', { paused: true });
            }
            document.getElementById('help-modal')?.classList.add('active');
        }

        closeHelp() {
            document.getElementById('help-modal')?.classList.remove('active');
            if (this._pausedByHelp) {
                this._pausedByHelp = false;
                if (!document.getElementById('pause-modal')?.classList.contains('active')) {
                    this.resume();
                }
            }
        }

        togglePause() {
            if (this.isGameOver) return;
            if (this.isPaused) this.resume();
            else this.pause();
        }

        _updatePauseUI() {
            const btn = document.getElementById('btn-pause-toggle');
            if (btn) btn.textContent = this.isPaused ? '▶' : '⏸';
        }

        _updateModeBtn() {
            const btn = document.getElementById('btn-mode');
            if (btn) {
                btn.textContent = this.wrapWalls ? '穿墙' : '经典';
                btn.classList.toggle('classic', !this.wrapWalls);
                btn.title = this.wrapWalls
                    ? '当前：穿墙模式（点击切为经典撞墙模式）'
                    : '当前：经典模式（点击切为穿墙模式）';
            }
            const bestLabel = document.getElementById('best-label');
            if (bestLabel) {
                bestLabel.textContent = this.wrapWalls ? 'BEST · 穿墙' : 'BEST · 经典';
            }
            this._updateScoreUI();
        }

        _queueDirection(dirName) {
            const next = DIRS[dirName];
            if (!next || this.isGameOver) return;
            if (this.isPaused) this.resume();

            const now = performance.now();
            if (!this.isRunning) {
                this.isRunning = true;
                if (!(next.x === -1 && next.y === 0)) {
                    this.dir = next;
                }
                this.nextPowerupAt = now + 7500;
                this.lastStepTime = now - this._getStepInterval(now);
                document.getElementById('start-hint')?.classList.add('hidden');
                return;
            }

            const lastPlanned = this.dirQueue.length > 0 ? this.dirQueue[this.dirQueue.length - 1] : this.dir;
            if ((lastPlanned.x + next.x === 0 && lastPlanned.y + next.y === 0) ||
                (lastPlanned.x === next.x && lastPlanned.y === next.y)) {
                return;
            }

            if (this.dirQueue.length < 2) {
                this.dirQueue.push(next);
            } else {
                this.dirQueue[1] = next;
            }
            this.audio.playTurn();

            const stepMs = this._getStepInterval(now);
            if (this.dirQueue.length === 1 && (now - this.lastStepTime) >= stepMs * 0.42) {
                this.lastStepTime = now;
                this._step(now);
            }
        }

        _getEmptyCell() {
            const occupied = new Set(this.snake.map(s => `${s.x},${s.y}`));
            if (this.food) occupied.add(`${this.food.x},${this.food.y}`);
            if (this.bonusFood) occupied.add(`${this.bonusFood.x},${this.bonusFood.y}`);
            if (this.powerup) occupied.add(`${this.powerup.x},${this.powerup.y}`);

            const free = [];
            for (let y = 0; y < this.GRID; y++) {
                for (let x = 0; x < this.GRID; x++) {
                    if (!occupied.has(`${x},${y}`)) free.push({ x, y });
                }
            }
            if (!free.length) return null;
            return free[Math.floor(Math.random() * free.length)];
        }

        _spawnFood() {
            this.food = this._getEmptyCell();
            this.foodSpawnAt = performance.now();
            if (!this.food && this.snake.length >= this.GRID * this.GRID && !this.isGameOver) {
                this.bridge.celebrate('🏆 FULL GRID MASTER!', '全盘霓虹蛇王达成');
                this._triggerGameOver();
            }
        }

        _spawnBonusFood() {
            const cell = this._getEmptyCell();
            if (cell) {
                this.bonusFood = { x: cell.x, y: cell.y, expireAt: performance.now() + 8500 };
            }
        }

        _spawnPowerup(now) {
            if (this.powerup) return;
            const cell = this._getEmptyCell();
            if (!cell) return;

            // 如果已拥有护盾，降低再次刷出护盾的概率，提升双倍与冰晶体验
            const pool = this.buffs.shieldCharges > 0
                ? ['double', 'double', 'slow', 'slow', 'shield']
                : ['double', 'slow', 'shield'];
            const kind = pool[Math.floor(Math.random() * pool.length)];

            this.powerup = {
                x: cell.x,
                y: cell.y,
                kind,
                spawnAt: now,
                expireAt: now + POWERUP_LIFETIME_MS
            };
            this.audio.playPowerupSpawn();
            this._spawnShockwave(cell.x, cell.y, POWERUP_DEFS[kind].color);
        }

        _getStepInterval(now = performance.now()) {
            const base = Math.max(105, 165 - Math.floor((this.snake.length - 3) * 1.8));
            let interval = this.boosting ? Math.max(68, Math.floor(base * 0.62)) : base;
            if (now < this.buffs.slowUntil) {
                interval = Math.round(interval * 1.45);
            }
            return interval;
        }

        _consumeShieldRescue(reason, now, head, targetX, targetY) {
            this.buffs.shieldCharges = Math.max(0, this.buffs.shieldCharges - 1);
            this.audio.playShieldBreak();
            this.bridge.shake(7, 220);
            this.bridge.vibrate([22, 28, 22]);
            this._spawnParticles(head.x, head.y, '#a855f7', 28);
            this._spawnParticles(head.x, head.y, '#00f0ff', 14);
            this._spawnShockwave(head.x, head.y, '#a855f7');
            this._updateBuffBar(now, true);

            if (reason === 'wall') {
                // 优先相位折跃到对侧安全格；若目标格上有食物会导致蛇尾不收缩，则需包含蛇尾判定
                const wrappedX = (targetX + this.GRID) % this.GRID;
                const wrappedY = (targetY + this.GRID) % this.GRID;
                const hasFoodAt = (cx, cy) =>
                    (this.food && cx === this.food.x && cy === this.food.y) ||
                    (this.bonusFood && cx === this.bonusFood.x && cy === this.bonusFood.y);
                const bodyNoTail = new Set(this.snake.slice(0, -1).map(s => `${s.x},${s.y}`));
                const bodyFull = new Set(this.snake.map(s => `${s.x},${s.y}`));
                const isOccupied = (cx, cy) => (hasFoodAt(cx, cy) ? bodyFull : bodyNoTail).has(`${cx},${cy}`);

                if (!isOccupied(wrappedX, wrappedY)) {
                    this.bridge.toast('🛡️ 相位护盾破碎！穿墙相位折跃保命', 'violet', 1900);
                    return { nx: wrappedX, ny: wrappedY };
                }
                const altDirs = [
                    { x: -this.dir.y, y: this.dir.x },
                    { x: this.dir.y, y: -this.dir.x }
                ];
                for (const ad of altDirs) {
                    const ax = head.x + ad.x;
                    const ay = head.y + ad.y;
                    if (ax >= 0 && ax < this.GRID && ay >= 0 && ay < this.GRID && !isOccupied(ax, ay)) {
                        this.dir = ad;
                        this.dirQueue = [];
                        this.bridge.toast('🛡️ 相位护盾破碎！紧急折射转向保命', 'violet', 1900);
                        return { nx: ax, ny: ay };
                    }
                }
                this.buffs.phaseUntil = now + 700;
                this.bridge.toast('🛡️ 相位护盾破碎！紧急相位折跃保命', 'violet', 1900);
                return { nx: wrappedX, ny: wrappedY };
            } else {
                // 撞自身：触发相位穿体保护期，丝滑穿越自身不死
                this.buffs.phaseUntil = now + 720;
                this.bridge.toast('🛡️ 相位护盾破碎！已相位穿透蛇身', 'violet', 1900);
                return { nx: targetX, ny: targetY };
            }
        }

        _step(now) {
            if (this.bonusFood && now > this.bonusFood.expireAt) {
                this.bonusFood = null;
            }
            if (this.powerup && now > this.powerup.expireAt) {
                this.powerup = null;
                this.nextPowerupAt = now + 8500 + Math.random() * 4500;
            }
            if (!this.powerup && this.isRunning && now >= this.nextPowerupAt) {
                this._spawnPowerup(now);
            }
            if (this.combo > 1 && now - this.lastEatTime > 4800) {
                this.combo = 1;
                this._updateScoreUI();
            }

            if (this.dirQueue.length > 0) {
                this.dir = this.dirQueue.shift();
            }

            const head = this.snake[0];
            let nx = head.x + this.dir.x;
            let ny = head.y + this.dir.y;

            if (this.wrapWalls) {
                nx = (nx + this.GRID) % this.GRID;
                ny = (ny + this.GRID) % this.GRID;
            } else if (nx < 0 || nx >= this.GRID || ny < 0 || ny >= this.GRID) {
                if (this.buffs.shieldCharges > 0) {
                    const rescued = this._consumeShieldRescue('wall', now, head, nx, ny);
                    nx = rescued.nx;
                    ny = rescued.ny;
                } else {
                    this._triggerGameOver();
                    return;
                }
            }

            const willEatNormal = this.food && nx === this.food.x && ny === this.food.y;
            const willEatBonus = this.bonusFood && nx === this.bonusFood.x && ny === this.bonusFood.y;
            const willEatPowerup = this.powerup && nx === this.powerup.x && ny === this.powerup.y;
            const growing = willEatNormal || willEatBonus;

            // 检查是否撞到自身（若处于相位穿体保护期则允许安全穿过）
            if (now >= this.buffs.phaseUntil) {
                const checkLen = growing ? this.snake.length : this.snake.length - 1;
                let hitSelf = false;
                for (let i = 0; i < checkLen; i++) {
                    if (this.snake[i].x === nx && this.snake[i].y === ny) {
                        hitSelf = true;
                        break;
                    }
                }
                if (hitSelf) {
                    if (this.buffs.shieldCharges > 0) {
                        const rescued = this._consumeShieldRescue('self', now, head, nx, ny);
                        nx = rescued.nx;
                        ny = rescued.ny;
                    } else {
                        this._triggerGameOver();
                        return;
                    }
                }
            }

            this.prevSnake = this.snake.map(s => ({ x: s.x, y: s.y }));
            this.snake.unshift({ x: nx, y: ny });
            if (!growing) {
                this.snake.pop();
            }

            // 冲刺状态尾迹微火花
            if (this.boosting && !this.prefersReducedMotion && this.snake.length > 0) {
                const tail = this.snake[this.snake.length - 1];
                this._spawnParticles(tail.x, tail.y, now < this.buffs.doubleUntil ? '#fbbf24' : '#00f0ff', 3);
            }

            if (willEatNormal) {
                this._onEat(nx, ny, false, now);
            } else if (willEatBonus) {
                this._onEat(nx, ny, true, now);
            }

            if (willEatPowerup) {
                this._onPickupPowerup(now);
            }
        }

        _onPickupPowerup(now) {
            const p = this.powerup;
            if (!p) return;
            const def = POWERUP_DEFS[p.kind];
            this.powerup = null;
            this.nextPowerupAt = now + 10000 + Math.random() * 5000;

            if (p.kind === 'double') {
                this.buffs.doubleUntil = Math.max(now, this.buffs.doubleUntil) + def.durationMs;
                this._showComboBanner('⚡ 2X OVERCLOCK');
            } else if (p.kind === 'slow') {
                this.buffs.slowUntil = Math.max(now, this.buffs.slowUntil) + def.durationMs;
                this._showComboBanner('❄️ TIME FREEZE');
            } else if (p.kind === 'shield') {
                this.buffs.shieldCharges = Math.min(2, this.buffs.shieldCharges + 1);
                this._showComboBanner('🛡️ PHASE SHIELD');
            }

            this.audio.playPowerup(p.kind);
            this._spawnParticles(p.x, p.y, def.color, 26);
            this._spawnShockwave(p.x, p.y, def.color);
            this._spawnFloatingText(p.x, p.y, `${def.icon} ${def.short}`, def.color);
            this.bridge.shake(3.5, 140);
            this.bridge.vibrate(22);
            this.bridge.toast(def.toast, def.variant, 2000);
            this._updateBuffBar(now, true);
        }

        _onEat(gx, gy, isBonus, now) {
            if (now - this.lastEatTime <= 4800 && this.lastEatTime > 0) {
                this.combo = Math.min(8, this.combo + 1);
            } else {
                this.combo = 1;
            }
            this.lastEatTime = now;

            const isDouble = now < this.buffs.doubleUntil;
            const basePoints = isBonus ? 30 : 10;
            const gained = basePoints * this.combo * (isDouble ? 2 : 1);
            this.score += gained;

            if (isBonus) {
                this.bonusFood = null;
                this.audio.playBonus();
                this._spawnParticles(gx, gy, '#fbbf24', 24);
                this._spawnShockwave(gx, gy, '#fbbf24');
                this._spawnFloatingText(gx, gy, `+${gained}`, '#fde047');
                this.bridge.shake(4.2, 150);
                this._showComboBanner(isDouble ? `⚡ 2X OVERDRIVE +${gained}` : `OVERDRIVE +${gained}`);
                this.bridge.emit('ON_COMBO_TRIGGER', { combo: Math.max(2, this.combo) });
            } else {
                this.eatenCount++;
                this.audio.playEat(this.combo);
                this._spawnParticles(gx, gy, isDouble ? '#fbbf24' : '#00f0ff', 16);
                this._spawnFloatingText(gx, gy, `+${gained}`, isDouble ? '#fde047' : '#67e8f9');
                this.bridge.shake(2.0, 80);
                if (this.combo >= 3) {
                    this._showComboBanner(isDouble ? `⚡ 2X COMBO x${this.combo}` : `COMBO x${this.combo}`);
                    this.bridge.emit('ON_COMBO_TRIGGER', { combo: this.combo });
                }
                this._spawnFood();
                if (this.eatenCount % 5 === 0 && !this.bonusFood) {
                    this._spawnBonusFood();
                }
            }

            // 更新当前模式最高分并兼容旧存档总最高分
            const modeKey = this._currentModeKey();
            if (this.score > this.highScores[modeKey]) {
                this.highScores[modeKey] = this.score;
                window.SafeStorage.set(`neon_snake_high_${modeKey}`, this.highScores[modeKey]);
            }
            const overallBest = Math.max(this.highScore, this.highScores.wrap, this.highScores.classic, this.score);
            if (overallBest > this.highScore) {
                this.highScore = overallBest;
                window.SafeStorage.set('neon_snake_high_score', this.highScore);
            }

            this._updateScoreUI();
            this.bridge.recordScore(this.score);
            this.bridge.vibrate(isBonus ? 25 : 10);
        }

        _triggerGameOver() {
            this.isGameOver = true;
            this.isRunning = false;
            this.boosting = false;
            this.audio.playGameOver();
            this.shake = { intensity: 7 * this.dpr, until: performance.now() + 260 };
            this.bridge.shake(8, 260);
            this._spawnParticles(this.snake[0].x, this.snake[0].y, '#ff3388', 28);
            this._spawnShockwave(this.snake[0].x, this.snake[0].y, '#ff3388');

            const finalScore = document.getElementById('final-score-val');
            const finalLen = document.getElementById('final-len-val');
            if (finalScore) finalScore.textContent = String(this.score);
            if (finalLen) finalLen.textContent = String(this.snake.length);

            document.getElementById('game-over-modal')?.classList.add('active');
            const payload = {
                score: this.score,
                best: this.highScore,
                length: this.snake.length,
                mode: this._currentModeKey()
            };
            this.bridge.emit('GAME_OVER', payload);
            this.bridge.emit('ON_GAME_OVER', payload);
            this.bridge.vibrate([30, 40, 30]);
        }

        _updateScoreUI() {
            const s = document.getElementById('score-val');
            const c = document.getElementById('combo-val');
            const h = document.getElementById('high-score-val');
            if (s) s.textContent = String(this.score);
            if (c) c.textContent = `x${this.combo}`;
            if (h) h.textContent = String(this._getCurrentModeHigh());
        }

        _updateBuffBar(now, force = false) {
            const bar = document.getElementById('buff-bar');
            if (!bar) return;

            const items = [];
            if (now < this.buffs.doubleUntil) {
                const sec = ((this.buffs.doubleUntil - now) / 1000).toFixed(1);
                items.push({ cls: 'double', text: `⚡ 2X ${sec}s` });
            }
            if (now < this.buffs.slowUntil) {
                const sec = ((this.buffs.slowUntil - now) / 1000).toFixed(1);
                items.push({ cls: 'slow', text: `❄️ 缓速 ${sec}s` });
            }
            if (this.buffs.shieldCharges > 0) {
                items.push({ cls: 'shield', text: `🛡️ 护盾 ×${this.buffs.shieldCharges}` });
            }

            const key = items.map(i => i.text).join('|');
            if (!force && key === this._lastBuffRenderKey) return;
            this._lastBuffRenderKey = key;

            bar.innerHTML = items.map(i => `<span class="buff-badge ${i.cls}">${i.text}</span>`).join('');
        }

        _showComboBanner(text) {
            const el = document.getElementById('combo-banner');
            if (!el) return;
            el.textContent = text;
            el.classList.add('show');
            clearTimeout(this._bannerTimer);
            this._bannerTimer = setTimeout(() => el.classList.remove('show'), 950);
        }

        _spawnParticles(gx, gy, color, count) {
            const cx = (gx + 0.5) * this.cellSize;
            const cy = (gy + 0.5) * this.cellSize;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (1.3 + Math.random() * 3.8) * this.dpr;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    life: 1,
                    size: (2.4 + Math.random() * 3.0) * this.dpr,
                    color
                });
            }
        }

        _spawnShockwave(gx, gy, color) {
            this.shockwaves.push({
                x: (gx + 0.5) * this.cellSize,
                y: (gy + 0.5) * this.cellSize,
                radius: this.cellSize * 0.25,
                maxRadius: this.cellSize * 1.9,
                alpha: 0.95,
                color
            });
        }

        _spawnFloatingText(gx, gy, text, color) {
            this.floatingTexts.push({
                x: (gx + 0.5) * this.cellSize,
                y: (gy + 0.35) * this.cellSize,
                text,
                color,
                alpha: 1,
                vy: -1.1 * this.dpr
            });
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._initDPI());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._initDPI());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            const helpModal = document.getElementById('help-modal');
            const openHelp = () => this.openHelp();
            const closeHelp = () => this.closeHelp();

            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const isHelpOpen = helpModal?.classList.contains('active');
                if (e.key === 'Escape' && isHelpOpen) {
                    closeHelp();
                    e.preventDefault();
                    return;
                }
                if (e.key === '?') {
                    if (isHelpOpen) closeHelp();
                    else openHelp();
                    return;
                }
                if (isHelpOpen) return;

                const codeMap = {
                    ArrowUp: 'up',    KeyW: 'up',
                    ArrowDown: 'down',KeyS: 'down',
                    ArrowLeft: 'left',KeyA: 'left',
                    ArrowRight: 'right', KeyD: 'right'
                };
                const keyMap = {
                    w: 'up', W: 'up', s: 'down', S: 'down',
                    a: 'left', A: 'left', d: 'right', D: 'right'
                };
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
                    this.boosting = true;
                    return;
                }
                if (e.code === 'Space') {
                    e.preventDefault();
                    if (!e.repeat) {
                        if (this.isGameOver) this.restart();
                        else this.togglePause();
                    }
                    return;
                }
                if (e.key === 'Enter' && this.isGameOver) {
                    e.preventDefault();
                    this.restart();
                    return;
                }
                if (e.key === 'r' || e.key === 'R') {
                    if (!e.repeat) this.restart();
                    return;
                }
                const dirName = codeMap[e.code] || keyMap[e.key];
                if (dirName) {
                    e.preventDefault();
                    if (e.repeat) return;
                    this._queueDirection(dirName);
                }
            });

            window.addEventListener('keyup', (e) => {
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
                    this.boosting = false;
                }
            });

            window.addEventListener('blur', () => {
                this.boosting = false;
            });

            // 棋盘滑动手势（跟踪独立 pointerId 防止多指误判）
            let swipeStart = null;
            this.canvas.addEventListener('pointerdown', (e) => {
                this.canvas.focus();
                swipeStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
            });
            window.addEventListener('pointerup', (e) => {
                if (!swipeStart || swipeStart.id !== e.pointerId) return;
                const dx = e.clientX - swipeStart.x;
                const dy = e.clientY - swipeStart.y;
                swipeStart = null;
                if (Math.hypot(dx, dy) < 20) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                    this._queueDirection(dx > 0 ? 'right' : 'left');
                } else {
                    this._queueDirection(dy > 0 ? 'down' : 'up');
                }
            });
            window.addEventListener('pointercancel', (e) => {
                if (swipeStart && swipeStart.id === e.pointerId) swipeStart = null;
            });

            // 底部虚拟方向键
            document.querySelectorAll('.dpad-btn[data-dir]').forEach(btn => {
                btn.addEventListener('pointerdown', (e) => {
                    e.preventDefault();
                    this.canvas.focus();
                    this._queueDirection(btn.dataset.dir);
                });
            });

            document.getElementById('btn-pause-toggle')?.addEventListener('click', () => this.togglePause());
            document.getElementById('btn-mode')?.addEventListener('click', () => {
                this.wrapWalls = !this.wrapWalls;
                window.SafeStorage.set('neon_snake_wrap_mode', this.wrapWalls);
                this._updateModeBtn();
                this.audio.playClick();
                this.restart();
                const modeBest = this._getCurrentModeHigh();
                this.bridge.toast(
                    this.wrapWalls
                        ? `🌀 已切至穿墙模式 · 最高分 ${modeBest}`
                        : `🧱 已切至经典模式 · 最高分 ${modeBest}`,
                    this.wrapWalls ? 'emerald' : 'rose',
                    1800
                );
            });
            document.getElementById('btn-restart')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-restart-modal')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
            document.getElementById('btn-mute')?.addEventListener('click', () => {
                const muted = this.audio.toggleMute();
                const btn = document.getElementById('btn-mute');
                if (btn) btn.textContent = muted ? '🔇' : '🔊';
            });
            document.getElementById('btn-help')?.addEventListener('click', openHelp);
            document.getElementById('btn-close-help')?.addEventListener('click', closeHelp);
            helpModal?.addEventListener('click', (e) => {
                if (e.target.id === 'help-modal') closeHelp();
            });
        }

        _startLoop() {
            let lastFrame = performance.now();
            const loop = (now) => {
                const dt = Math.min(50, Math.max(0, now - lastFrame));
                lastFrame = now;
                const dtScale = dt / 16.6667;

                if (this.isRunning && !this.isPaused && !this.isGameOver) {
                    if (now - this.lastStepTime >= this._getStepInterval(now)) {
                        this.lastStepTime = now;
                        this._step(now);
                    }
                    this._updateBuffBar(now);
                }
                this._render(now, dtScale);
                this.rafId = requestAnimationFrame(loop);
            };
            this.rafId = requestAnimationFrame(loop);
        }

        _render(now, dtScale = 1) {
            const ctx = this.ctx;
            const w = this.canvas.width;
            const h = this.canvas.height;
            const cs = this.cellSize;

            ctx.save();
            if (now < this.shake.until) {
                const dx = (Math.random() - 0.5) * this.shake.intensity;
                const dy = (Math.random() - 0.5) * this.shake.intensity;
                ctx.translate(dx, dy);
            }

            // 棋盘底色 + 微弱交替棋盘格
            ctx.fillStyle = '#08101c';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
            for (let y = 0; y < this.GRID; y++) {
                for (let x = 0; x < this.GRID; x++) {
                    if ((x + y) % 2 === 1) {
                        ctx.fillRect(x * cs, y * cs, cs, cs);
                    }
                }
            }

            // 减速冰晶全屏冷光边缘氛围
            if (now < this.buffs.slowUntil) {
                const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
                grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
                grad.addColorStop(1, 'rgba(56, 189, 248, 0.14)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, w, h);
            }

            // 蛇头所在行与列的微光对齐参考带
            if (this.snake.length > 0) {
                const head = this.snake[0];
                const guideColor = now < this.buffs.doubleUntil
                    ? 'rgba(251, 191, 36, 0.06)'
                    : 'rgba(0, 240, 255, 0.048)';
                ctx.fillStyle = guideColor;
                ctx.fillRect(0, head.y * cs, w, cs);
                ctx.fillRect(head.x * cs, 0, cs, h);
            }

            // 网格线
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.075)';
            ctx.lineWidth = Math.max(1, this.dpr * 0.7);
            for (let i = 1; i < this.GRID; i++) {
                const p = Math.floor(i * cs) + 0.5;
                ctx.beginPath();
                ctx.moveTo(p, 0); ctx.lineTo(p, h);
                ctx.moveTo(0, p); ctx.lineTo(w, p);
                ctx.stroke();
            }

            // 经典模式下绘制警示霓虹边框
            if (!this.wrapWalls) {
                ctx.strokeStyle = 'rgba(244, 63, 94, 0.6)';
                ctx.lineWidth = 3 * this.dpr;
                ctx.strokeRect(1.5 * this.dpr, 1.5 * this.dpr, w - 3 * this.dpr, h - 3 * this.dpr);
            }

            // 双倍芯片 / 高连击极光边晕
            if (now < this.buffs.doubleUntil) {
                const p = 0.28 + 0.14 * Math.sin(now * 0.008);
                ctx.strokeStyle = `rgba(251, 191, 36, ${p.toFixed(3)})`;
                ctx.lineWidth = 3.5 * this.dpr;
                ctx.strokeRect(2 * this.dpr, 2 * this.dpr, w - 4 * this.dpr, h - 4 * this.dpr);
            } else if (this.combo >= 4 && this.isRunning) {
                const p = 0.22 + 0.12 * Math.sin(now * 0.009);
                ctx.strokeStyle = `rgba(0, 240, 255, ${p.toFixed(3)})`;
                ctx.lineWidth = 3 * this.dpr;
                ctx.strokeRect(2 * this.dpr, 2 * this.dpr, w - 4 * this.dpr, h - 4 * this.dpr);
            }

            // 绘制能量豆（含刷出微弹缩放，严格钳制半径防负值）
            if (this.food) {
                const spawnPop = Math.max(0, Math.min(1, (now - (this.foodSpawnAt || 0)) / 180));
                const popEase = spawnPop < 1 ? (0.4 + 0.6 * Math.sin(spawnPop * Math.PI * 0.65)) : 1;
                const pulse = Math.max(0.35, (0.88 + Math.sin(now * 0.008) * 0.12) * popEase);
                const fx = (this.food.x + 0.5) * cs;
                const fy = (this.food.y + 0.5) * cs;
                ctx.save();
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
                ctx.lineWidth = 1.8 * this.dpr;
                ctx.beginPath();
                ctx.arc(fx, fy, cs * 0.45 * pulse, 0, Math.PI * 2);
                ctx.stroke();

                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 16 * this.dpr;
                ctx.fillStyle = '#00f0ff';
                ctx.beginPath();
                ctx.arc(fx, fy, cs * 0.37 * pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(fx, fy, cs * 0.15 * pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 绘制限时金色超频核
            if (this.bonusFood) {
                const remain = Math.max(0, (this.bonusFood.expireAt - now) / 8500);
                const pulse = 0.9 + Math.sin(now * 0.014) * 0.1;
                const bx = (this.bonusFood.x + 0.5) * cs;
                const by = (this.bonusFood.y + 0.5) * cs;
                ctx.save();
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 18 * this.dpr;
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.arc(bx, by, cs * 0.4 * pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#fef08a';
                ctx.lineWidth = 2.2 * this.dpr;
                ctx.beginPath();
                ctx.arc(bx, by, cs * 0.47, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
                ctx.stroke();
                ctx.restore();
            }

            // 绘制限时赛博道具（发光芯片 + 图标 + 8 秒倒计时环）
            if (this.powerup) {
                const def = POWERUP_DEFS[this.powerup.kind];
                const remain = Math.max(0, (this.powerup.expireAt - now) / POWERUP_LIFETIME_MS);
                const pulse = 0.92 + Math.sin(now * 0.012) * 0.08;
                const px = (this.powerup.x + 0.5) * cs;
                const py = (this.powerup.y + 0.5) * cs;
                ctx.save();
                ctx.shadowColor = def.glow;
                ctx.shadowBlur = 18 * this.dpr;
                ctx.fillStyle = 'rgba(10, 18, 34, 0.92)';
                ctx.beginPath();
                ctx.arc(px, py, cs * 0.43 * pulse, 0, Math.PI * 2);
                ctx.fill();

                // 倒计时环
                ctx.strokeStyle = def.color;
                ctx.lineWidth = 2.6 * this.dpr;
                ctx.beginPath();
                ctx.arc(px, py, cs * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
                ctx.stroke();

                // 中心发光图标
                ctx.shadowBlur = 0;
                ctx.font = `${Math.round(cs * 0.48)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(def.icon, px, py + this.dpr);
                ctx.restore();
            }

            // 绘制霓虹流光蛇身 + 蛇头脉冲光翼
            this._renderSnake(ctx, now, cs);

            // 绘制扩张冲击波环
            for (let i = this.shockwaves.length - 1; i >= 0; i--) {
                const sw = this.shockwaves[i];
                if (!this.isPaused) {
                    sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, 0.16 * dtScale);
                    sw.alpha -= 0.045 * dtScale;
                }
                if (sw.alpha <= 0) {
                    this.shockwaves.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = sw.alpha;
                ctx.strokeStyle = sw.color;
                ctx.lineWidth = 2.4 * this.dpr;
                ctx.shadowColor = sw.color;
                ctx.shadowBlur = 12 * this.dpr;
                ctx.beginPath();
                ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // 粒子特效
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                if (!this.isPaused) {
                    p.x += p.vx * dtScale;
                    p.y += p.vy * dtScale;
                    p.vx *= Math.pow(0.94, dtScale);
                    p.vy *= Math.pow(0.94, dtScale);
                    p.life -= 0.04 * dtScale;
                }
                if (p.life <= 0) {
                    this.particles.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = p.life;
                ctx.fillStyle = p.color;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 6 * this.dpr;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 浮动得分跳字
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                if (!this.isPaused) {
                    ft.y += ft.vy * dtScale;
                    ft.alpha -= 0.028 * dtScale;
                }
                if (ft.alpha <= 0) {
                    this.floatingTexts.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = Math.max(0, ft.alpha);
                ctx.font = `800 ${Math.round(13 * this.dpr)}px "JetBrains Mono", Consolas, monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = ft.color;
                ctx.shadowColor = ft.color;
                ctx.shadowBlur = 8 * this.dpr;
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
            }

            ctx.restore();
        }

        _getVisualSegments(now) {
            const len = this.snake.length;
            if (!this.isRunning || this.isPaused || this.isGameOver || this.prefersReducedMotion || !this.prevSnake || this.prevSnake.length === 0) {
                return this.snake;
            }
            const stepMs = this._getStepInterval(now);
            const t = Math.max(0, Math.min(1, (now - this.lastStepTime) / stepMs));
            const smooth = [];
            for (let i = 0; i < len; i++) {
                const cur = this.snake[i];
                const prev = this.prevSnake[Math.min(i, this.prevSnake.length - 1)];
                const dx = cur.x - prev.x;
                const dy = cur.y - prev.y;
                if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                    smooth.push({ x: cur.x, y: cur.y });
                } else {
                    smooth.push({ x: prev.x + dx * t, y: prev.y + dy * t });
                }
            }
            return smooth;
        }

        _renderSnake(ctx, now, cs) {
            const visSnake = this._getVisualSegments(now);
            const len = visSnake.length;
            if (!len) return;
            const isDouble = now < this.buffs.doubleUntil;
            const isSlow = now < this.buffs.slowUntil;
            const isPhasing = now < this.buffs.phaseUntil;
            const hasShield = this.buffs.shieldCharges > 0;
            const flowPhase = now * 0.0055;

            ctx.save();
            if (isPhasing) {
                ctx.globalAlpha = 0.55 + Math.sin(now * 0.03) * 0.25;
            }

            // 先绘制相邻节段之间的流光连接体，让蛇身如光带般顺滑连贯
            for (let i = len - 1; i > 0; i--) {
                const a = visSnake[i];
                const b = visSnake[i - 1];
                if (Math.hypot(a.x - b.x, a.y - b.y) > 1.6) continue; // 穿墙折跃处不连线
                const ratio = len > 1 ? 1 - i / (len - 1) : 1;
                const hue = isDouble
                    ? (38 + ratio * 18)
                    : (isSlow ? (190 + ratio * 22) : (158 + ratio * 46 + Math.sin(flowPhase - i * 0.45) * 14));
                const ax = (a.x + 0.5) * cs;
                const ay = (a.y + 0.5) * cs;
                const bx = (b.x + 0.5) * cs;
                const by = (b.y + 0.5) * cs;
                ctx.strokeStyle = `hsla(${hue}, 92%, ${42 + ratio * 18}%, 0.78)`;
                ctx.lineWidth = cs * (0.58 + ratio * 0.14);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(ax, ay);
                ctx.lineTo(bx, by);
                ctx.stroke();
            }

            // 绘制蛇身节段（尾 -> 头）
            for (let i = len - 1; i >= 0; i--) {
                const seg = visSnake[i];
                const ratio = len > 1 ? 1 - i / (len - 1) : 1;
                const pad = cs * (i === 0 ? 0.05 : (0.1 + (1 - ratio) * 0.06));
                const x = seg.x * cs + pad;
                const y = seg.y * cs + pad;
                const size = cs - pad * 2;
                const r = Math.min(size * 0.36, 8 * this.dpr);
                const wave = 0.5 + 0.5 * Math.sin(flowPhase - i * 0.55);

                ctx.save();
                if (i === 0) {
                    const cx = seg.x * cs + cs * 0.5;
                    const cy = seg.y * cs + cs * 0.5;
                    const angle = Math.atan2(this.dir.y, this.dir.x);

                    // 蛇头脉冲光翼（能量尾翼随行进方向展开，冲刺时扩展更耀眼）
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(angle);
                    const wingBoost = this.boosting ? 1.2 : 1.0;
                    const wingPulse = (0.86 + Math.sin(now * 0.015) * 0.16) * wingBoost;
                    const wingColor = isDouble ? '#fbbf24' : (isSlow ? '#38bdf8' : '#00f0ff');
                    ctx.fillStyle = wingColor;
                    ctx.shadowColor = wingColor;
                    ctx.shadowBlur = (this.boosting ? 18 : 12) * this.dpr;
                    ctx.globalAlpha = this.boosting ? 0.85 : 0.65;

                    // 左光翼
                    ctx.beginPath();
                    ctx.moveTo(cs * 0.08, -cs * 0.36);
                    ctx.lineTo(-cs * 0.36 * wingPulse, -cs * 0.62 * wingPulse);
                    ctx.lineTo(-cs * 0.24, -cs * 0.24);
                    ctx.closePath();
                    ctx.fill();

                    // 右光翼
                    ctx.beginPath();
                    ctx.moveTo(cs * 0.08, cs * 0.36);
                    ctx.lineTo(-cs * 0.36 * wingPulse, cs * 0.62 * wingPulse);
                    ctx.lineTo(-cs * 0.24, cs * 0.24);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();

                    // 蛇头主体
                    ctx.fillStyle = isDouble ? '#fcd34d' : (isSlow ? '#7dd3fc' : '#22e3f5');
                    ctx.shadowColor = isDouble ? '#fbbf24' : '#00f0ff';
                    ctx.shadowBlur = 16 * this.dpr;
                    this._roundRect(ctx, x, y, size, size, r);
                    ctx.fill();

                    // 蛇头相位护盾能量罩
                    if (hasShield) {
                        ctx.strokeStyle = '#c084fc';
                        ctx.lineWidth = 2.2 * this.dpr;
                        ctx.shadowColor = '#a855f7';
                        ctx.shadowBlur = 14 * this.dpr;
                        ctx.beginPath();
                        ctx.arc(cx, cy, cs * (0.56 + Math.sin(now * 0.012) * 0.04), 0, Math.PI * 2);
                        ctx.stroke();
                    }

                    // 蛇头眼睛
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = '#050811';
                    const er = Math.max(2.2, cs * 0.1);
                    const offF = cs * 0.19;
                    const offS = cs * 0.17;
                    const e1x = cx + this.dir.x * offF - this.dir.y * offS;
                    const e1y = cy + this.dir.y * offF + this.dir.x * offS;
                    const e2x = cx + this.dir.x * offF + this.dir.y * offS;
                    const e2y = cy + this.dir.y * offF - this.dir.x * offS;
                    ctx.beginPath(); ctx.arc(e1x, e1y, er, 0, Math.PI * 2); ctx.fill();
                    ctx.beginPath(); ctx.arc(e2x, e2y, er, 0, Math.PI * 2); ctx.fill();
                } else {
                    const hue = isDouble
                        ? (36 + ratio * 20)
                        : (isSlow ? (192 + ratio * 22) : (158 + ratio * 48 + Math.sin(flowPhase - i * 0.45) * 14));
                    const light = 42 + ratio * 16 + wave * 9;
                    ctx.fillStyle = `hsl(${hue}, 92%, ${light}%)`;
                    ctx.shadowColor = `hsla(${hue}, 92%, 58%, 0.45)`;
                    ctx.shadowBlur = 7 * this.dpr;
                    this._roundRect(ctx, x, y, size, size, r);
                    ctx.fill();

                    // 蛇身中央流光能量脊点
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = `rgba(255, 255, 255, ${(0.18 + wave * 0.25).toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(seg.x * cs + cs * 0.5, seg.y * cs + cs * 0.5, cs * 0.12, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            ctx.restore();
        }

        _roundRect(ctx, x, y, w, h, r) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.neonSnakeGame = new NeonSnakeGame();
    });
})(window);
