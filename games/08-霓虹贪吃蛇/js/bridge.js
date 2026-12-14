/**
 * 🌉 UniversalBridge v2.0 - 大一统工业级宿主接入桥接器、安全沙盒存储与全息体验增强层
 * 兼容全套网页小游戏（独立运行 / 统一游乐大厅 / Electron 桌宠 / 3D 个人空间 / 博客嵌入）
 */
(function(window, document) {
    'use strict';

    // 1. 安全沙盒存储代理 (解决 Safari 隐私模式 / 跨域 Iframe 下 localStorage 抛错)
    const SafeStorage = {
        _mem: {},
        get(key, fallback = null) {
            try {
                const val = localStorage.getItem(key);
                return val !== null ? JSON.parse(val) : fallback;
            } catch (e) {
                return this._mem[key] !== undefined ? this._mem[key] : fallback;
            }
        },
        set(key, val) {
            try {
                localStorage.setItem(key, JSON.stringify(val));
            } catch (e) {
                this._mem[key] = val;
            }
        },
        remove(key) {
            try {
                localStorage.removeItem(key);
            } catch (e) {
                delete this._mem[key];
            }
        }
    };

    // 2. 指令别名映射表
    const CMD = {
        PAUSE: 'pause', pause: 'pause',
        RESUME: 'resume', resume: 'resume',
        RESTART: 'restart', restart: 'restart',
        SET_MUTE: 'mute', SET_MUTED: 'mute', setMuted: 'mute',
        PING: 'ping', ping: 'ping'
    };

    // 受信任域名白名单 (file:// 的 origin 为 'null')
    const TRUSTED_ORIGINS = new Set([
        'null',
        location.origin,
        'https://sherlockyzz.github.io'
    ]);

    const prefersReducedMotion = () =>
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 3. 注入全游戏共享的轻量全息氛围、Toast、破纪录与微震样式
    function injectEnhancementStyles() {
        if (document.getElementById('ub-v2-styles')) return;
        const style = document.createElement('style');
        style.id = 'ub-v2-styles';
        style.textContent = `
            body::before {
                content: "";
                position: fixed;
                inset: -20%;
                pointer-events: none;
                z-index: 0;
                background:
                    radial-gradient(42% 38% at 18% 15%, rgba(0, 240, 255, 0.09), transparent 70%),
                    radial-gradient(38% 36% at 84% 80%, rgba(168, 85, 247, 0.09), transparent 72%),
                    radial-gradient(30% 30% at 50% 50%, rgba(251, 191, 36, 0.03), transparent 70%);
                opacity: 0.9;
            }
            @media (prefers-reduced-motion: no-preference) {
                body::before {
                    animation: ubAuroraDrift 18s ease-in-out infinite alternate;
                }
                @keyframes ubAuroraDrift {
                    0% { transform: translate3d(-1.5%, -1%, 0) scale(1); }
                    100% { transform: translate3d(1.5%, 1.2%, 0) scale(1.04); }
                }
            }
            .game-viewport {
                position: relative;
                z-index: 1;
                height: 100%;
                height: 100dvh;
            }
            .ub-toast-stack {
                position: fixed;
                top: 58px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 9999;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 8px;
                pointer-events: none;
                width: min(92vw, 380px);
            }
            .ub-toast {
                padding: 8px 16px;
                border-radius: 999px;
                font-family: "JetBrains Mono", Consolas, -apple-system, BlinkMacSystemFont, sans-serif;
                font-size: 0.82rem;
                font-weight: 700;
                letter-spacing: 0.04em;
                color: #f8fafc;
                background: rgba(10, 16, 32, 0.92);
                border: 1px solid rgba(0, 240, 255, 0.48);
                box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 18px rgba(0, 240, 255, 0.25);
                backdrop-filter: blur(12px);
                opacity: 0;
                transform: translateY(-10px) scale(0.95);
                transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
                text-align: center;
                max-width: 100%;
            }
            .ub-toast.show {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
            .ub-toast[data-variant="amber"] {
                border-color: rgba(251, 191, 36, 0.72);
                color: #fef3c7;
                box-shadow: 0 8px 30px rgba(0, 0, 0, 0.6), 0 0 24px rgba(251, 191, 36, 0.38);
                background: linear-gradient(135deg, rgba(30, 24, 10, 0.95), rgba(15, 23, 42, 0.94));
            }
            .ub-toast[data-variant="violet"] {
                border-color: rgba(168, 85, 247, 0.65);
                box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 20px rgba(168, 85, 247, 0.3);
            }
            .ub-toast[data-variant="rose"] {
                border-color: rgba(244, 63, 94, 0.65);
                box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 20px rgba(244, 63, 94, 0.3);
            }
            .ub-toast[data-variant="emerald"] {
                border-color: rgba(16, 185, 129, 0.65);
                box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 20px rgba(16, 185, 129, 0.3);
            }
            .ub-hub-link {
                text-decoration: none;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .ub-flash-ring {
                box-shadow: inset 0 0 0 2px rgba(0, 240, 255, 0.55) !important;
            }
            .ub-spark {
                position: fixed;
                width: 6px;
                height: 6px;
                border-radius: 50%;
                pointer-events: none;
                z-index: 9998;
                transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.65s ease;
            }
        `;
        document.head.appendChild(style);
    }

    // 4. 统一宿主事件与数据通信总线 v2.0
    class UniversalBridge {
        constructor(gameId = 'mini-game') {
            this.gameId = gameId;
            this.callbacks = {};
            this.gameInstance = null;
            this._sessionStartBest = this.getHighScore();
            this._lastCelebrateAt = 0;
            this._hasCelebratedRecord = false;
            this._shakeTimer = null;
            this._shakeRafId = null;
            this._toastStack = null;

            this._initMessageListener();
            this._initVisibilityListener();
            this._initUnifiedShortcuts();

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => this._mountEnhancements(), { once: true });
            } else {
                this._mountEnhancements();
            }
        }

        _mountEnhancements() {
            injectEnhancementStyles();
            this._ensureHubBackButton();
        }

        _ensureHubBackButton() {
            // 仅在独立打开时插入返回大厅入口，避免嵌入游乐大厅或外部宿主 iframe 时重复
            if (window.self !== window.top) return;

            const makeLink = (id) => {
                const link = document.createElement('a');
                link.id = id;
                link.href = '../index.html';
                link.className = 'btn-icon ub-hub-link';
                link.title = '返回游乐大厅 (Home)';
                link.setAttribute('aria-label', '返回游乐大厅');
                link.textContent = '🏠';
                return link;
            };

            const ctrls = document.querySelector('.hud-header .hud-ctrls');
            if (ctrls && !document.getElementById('btn-hub-home')) {
                ctrls.insertBefore(makeLink('btn-hub-home'), ctrls.firstChild);
            }

            // 兼容 09-律动共鸣 的全屏选歌大厅顶部按钮组
            const songHubCtrls = document.querySelector('#song-select-screen .select-header > div:last-child');
            if (songHubCtrls && !document.getElementById('btn-hub-home-select')) {
                songHubCtrls.insertBefore(makeLink('btn-hub-home-select'), songHubCtrls.firstChild);
            }
        }

        _getToastStack() {
            if (this._toastStack && document.body.contains(this._toastStack)) {
                return this._toastStack;
            }
            let stack = document.querySelector('.ub-toast-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.className = 'ub-toast-stack';
                stack.setAttribute('aria-live', 'polite');
                document.body.appendChild(stack);
            }
            this._toastStack = stack;
            return stack;
        }

        bindGame(instance) {
            this.gameInstance = instance;
            this._sessionStartBest = Math.max(this._sessionStartBest, this.getHighScore());
            this._hookInstanceLifecycle(instance);
            this.updateMeta({
                lastPlayed: Date.now()
            });
            const audioObj = instance?.audio || instance?.synth;
            this.emit('READY', {
                gameId: this.gameId,
                version: '2.1',
                muted: !!(audioObj && (audioObj.muted || audioObj.isMuted)),
                paused: !!instance?.isPaused
            });
        }

        /**
         * 轻量透明钩子：自动向宿主（如统一游乐大厅）反向同步暂停与静音状态
         */
        _hookInstanceLifecycle(instance) {
            if (!instance || instance.__ubHooked) return;
            instance.__ubHooked = true;
            const bridge = this;

            if (typeof instance.pause === 'function') {
                const origPause = instance.pause.bind(instance);
                instance.pause = function(...args) {
                    const res = origPause(...args);
                    const paused = !!(instance.isPaused || instance.state === 'PAUSED');
                    bridge.emit('PAUSE_STATE', { paused });
                    return res;
                };
            }
            if (typeof instance.resume === 'function') {
                const origResume = instance.resume.bind(instance);
                instance.resume = function(...args) {
                    const res = origResume(...args);
                    const paused = !!(instance.isPaused || instance.state === 'PAUSED');
                    bridge.emit('PAUSE_STATE', { paused });
                    return res;
                };
            }
            if (typeof instance.restart === 'function') {
                const origRestart = instance.restart.bind(instance);
                instance.restart = function(...args) {
                    const res = origRestart(...args);
                    bridge._sessionStartBest = bridge.getHighScore();
                    bridge._hasCelebratedRecord = false;
                    bridge.emit('PAUSE_STATE', { paused: false });
                    return res;
                };
            }

            const audioObj = instance.audio || instance.synth;
            if (audioObj && !audioObj.__ubHooked) {
                audioObj.__ubHooked = true;
                let muteHookDepth = 0;
                if (typeof audioObj.setMuted === 'function') {
                    const origSetMuted = audioObj.setMuted.bind(audioObj);
                    audioObj.setMuted = function(muted, ...rest) {
                        muteHookDepth++;
                        try {
                            return origSetMuted(muted, ...rest);
                        } finally {
                            muteHookDepth--;
                            if (muteHookDepth === 0) {
                                bridge.emit('MUTE_STATE', { muted: !!muted });
                            }
                        }
                    };
                }
                if (typeof audioObj.toggleMute === 'function') {
                    const origToggle = audioObj.toggleMute.bind(audioObj);
                    audioObj.toggleMute = function(...args) {
                        muteHookDepth++;
                        let res;
                        try {
                            res = origToggle(...args);
                            return res;
                        } finally {
                            muteHookDepth--;
                            if (muteHookDepth === 0) {
                                const muted = typeof res === 'boolean' ? res : !!(audioObj.muted || audioObj.isMuted);
                                bridge.emit('MUTE_STATE', { muted });
                            }
                        }
                    };
                }
            }
        }

        /**
         * 监听宿主 (统一游乐大厅 / Electron 桌宠 / 3D 个人空间 / 博客) 下发的控制指令
         */
        _initMessageListener() {
            window.addEventListener('message', (event) => {
                if (window.parent && window.parent !== window) {
                    if (event.source !== window.parent) return;
                }
                if (event.origin && !TRUSTED_ORIGINS.has(event.origin)) {
                    if (event.origin !== location.origin) return;
                }

                const data = event.data;
                if (!data || typeof data !== 'object') return;
                if (data.target && data.target !== this.gameId && data.target !== 'all') return;

                const cmd = CMD[data.action || data.event || data.cmd];
                const g = this.gameInstance;

                if (cmd === 'mute') {
                    const isMuted = !!(data.payload?.muted ?? data.value);
                    const audioObj = g?.audio || g?.synth;
                    const hookedSetMuted = !!(audioObj?.__ubHooked && typeof audioObj.setMuted === 'function');
                    const hookedToggle = !!(audioObj?.__ubHooked && typeof audioObj.toggleMute === 'function');
                    let emittedByHook = false;
                    if (audioObj) {
                        if (typeof audioObj.setMuted === 'function') {
                            audioObj.setMuted(isMuted);
                            emittedByHook = hookedSetMuted;
                        } else if (typeof audioObj.toggleMute === 'function') {
                            const curMuted = !!(audioObj.muted || audioObj.isMuted);
                            if (curMuted !== isMuted) {
                                audioObj.toggleMute();
                                emittedByHook = hookedToggle;
                            }
                        } else {
                            if ('muted' in audioObj) audioObj.muted = isMuted;
                            if ('isMuted' in audioObj) audioObj.isMuted = isMuted;
                        }
                        const audioCtx = audioObj.ctx;
                        if (isMuted && audioCtx && typeof audioCtx.suspend === 'function') {
                            audioCtx.suspend().catch(() => {});
                        } else if (!isMuted && !document.hidden && audioCtx && typeof audioCtx.resume === 'function') {
                            audioCtx.resume().catch(() => {});
                        }
                    }
                    this._syncMuteButtons(isMuted);
                    if (!emittedByHook) {
                        this.emit('MUTE_STATE', { muted: isMuted });
                    }
                } else if (cmd === 'ping') {
                    this.emit('PONG', { gameId: this.gameId, meta: this.getMeta() });
                } else if (data.action === 'FOCUS' || data.cmd === 'FOCUS') {
                    window.focus();
                    const canvas = document.querySelector('canvas[tabindex], main canvas');
                    if (canvas && typeof canvas.focus === 'function') {
                        try { canvas.focus({ preventScroll: true }); } catch (e) {}
                    }
                } else if (cmd && g && typeof g[cmd] === 'function') {
                    g[cmd]();
                }
            });
        }

        _syncMuteButtons(isMuted) {
            ['btn-mute', 'btn-hub-mute', 'mute-btn'].forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.textContent = isMuted ? '🔇' : '🔊';
            });
        }

        /**
         * 页面可见性切换：切出标签页时自动暂停并挂起音频，切回时恢复音频上下文
         */
        _initVisibilityListener() {
            document.addEventListener('visibilitychange', () => {
                const g = this.gameInstance;
                if (!g) return;
                if (document.hidden) {
                    if (
                        typeof g.pause === 'function' &&
                        !g.isGameOver && !g.isWon && !g.isLost && !g.isComplete &&
                        !g.isPaused && g.state !== 'PAUSED'
                    ) {
                        g.pause();
                    }
                    const audioCtx = (g.audio?.ctx || g.synth?.ctx);
                    if (audioCtx && typeof audioCtx.suspend === 'function') {
                        audioCtx.suspend().catch(() => {});
                    }
                    const mediaEl = g.synth?.audioEl || g.audio?.audioEl;
                    if (mediaEl && !mediaEl.paused && typeof mediaEl.pause === 'function') {
                        try {
                            if (typeof g.synth?.pauseMusic === 'function') {
                                g.synth.pauseMusic();
                            } else {
                                mediaEl.pause();
                            }
                        } catch (e) {}
                    }
                } else {
                    const audioObj = g.audio || g.synth;
                    const isMuted = !!(audioObj && (audioObj.muted || audioObj.isMuted));
                    const audioCtx = audioObj?.ctx;
                    if (!isMuted && audioCtx && typeof audioCtx.resume === 'function') {
                        audioCtx.resume().catch(() => {});
                    }
                }
            });
        }

        /**
         * 检测当前是否存在阻塞性弹窗（兼容 .active / .visible 与原生 <dialog open>）
         */
        _getOpenOverlayModals() {
            const openNative = Array.from(document.querySelectorAll('dialog[open]'));
            const openCustom = Array.from(document.querySelectorAll('.modal-overlay.active, .modal-overlay.visible'));
            return { openNative, openCustom };
        }

        /**
         * 全游戏统一快捷键层（智能感知全部弹窗类型，彻底避免与游戏自有 Esc/弹窗逻辑双触发）
         */
        _initUnifiedShortcuts() {
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
                const tag = (e.target && e.target.tagName) || '';
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

                const g = this.gameInstance;
                const key = e.key;

                // M 键全局切换静音（并自动反向同步宿主状态）
                if (key === 'm' || key === 'M') {
                    if (g?.disableBridgeMuteKey) return;
                    if (this.gameId === 'echo-beats' && document.querySelector('#calibrate-modal.active, #calibrate-modal.visible')) {
                        return;
                    }
                    const audioObj = g?.audio || g?.synth;
                    if (audioObj) {
                        let nextMuted;
                        let emittedByHook = false;
                        if (typeof audioObj.toggleMute === 'function') {
                            emittedByHook = !!audioObj.__ubHooked;
                            const res = audioObj.toggleMute();
                            nextMuted = typeof res === 'boolean' ? res : !!(audioObj.muted || audioObj.isMuted);
                        } else if (typeof audioObj.setMuted === 'function') {
                            emittedByHook = !!audioObj.__ubHooked;
                            nextMuted = !(audioObj.muted || audioObj.isMuted);
                            audioObj.setMuted(nextMuted);
                        }
                        if (typeof nextMuted === 'boolean') {
                            this._syncMuteButtons(nextMuted);
                            if (!emittedByHook) {
                                this.emit('MUTE_STATE', { muted: nextMuted });
                            }
                            this.toast(nextMuted ? '🔇 音效已静音' : '🔊 音效已开启', 'cyan', 1400);
                        }
                    }
                    return;
                }

                // 09-律动共鸣在选歌大厅时，不响应暂停键
                if (this.gameId === 'echo-beats') {
                    const songHub = document.getElementById('song-select-screen');
                    if (songHub && !songHub.classList.contains('hidden') && getComputedStyle(songHub).display !== 'none') {
                        return;
                    }
                }

                const { openNative, openCustom } = this._getOpenOverlayModals();
                const nonPauseOpen = [
                    ...openNative.filter(el => el.id !== 'pause-modal'),
                    ...openCustom.filter(el => el.id !== 'pause-modal')
                ];

                // P 键统一暂停/继续
                if (key === 'p' || key === 'P') {
                    if (!g || g.isGameOver || g.isWon || g.isLost || g.isComplete) return;
                    if (nonPauseOpen.length > 0) return;
                    e.preventDefault();
                    if (g.isPaused || g.state === 'PAUSED') {
                        if (typeof g.resume === 'function') g.resume();
                    } else {
                        if (typeof g.pause === 'function') g.pause();
                    }
                    return;
                }

                // Escape：严格区分「关闭非暂停弹窗」与「切换暂停」，绝不双触发
                if (key === 'Escape') {
                    // 1) 原生 <dialog open> 交给浏览器原生 Esc 处理（含 help/pause/win/gameover），避免二次干扰
                    if (openNative.length > 0) return;

                    const closableModals = nonPauseOpen.filter((modal) =>
                        modal.id === 'help-modal' ||
                        modal.id === 'calibrate-modal' ||
                        modal.id === 'level-modal' ||
                        modal.id === 'level-select-modal'
                    );

                    // 2) 自定义非暂停辅助弹窗（帮助、校准、选关）：仅关闭弹窗并联动恢复，绝不误触结算弹窗
                    if (closableModals.length > 0) {
                        closableModals.forEach((modal) => {
                            if (modal.id === 'calibrate-modal' && typeof g?.closeCalibration === 'function') {
                                g.closeCalibration();
                            } else if (modal.id === 'help-modal') {
                                if (typeof g?.closeHelp === 'function') g.closeHelp();
                                else if (typeof g?.showHelp === 'function') g.showHelp(false);
                                else modal.classList.remove('active', 'visible');
                            } else if (modal.id === 'level-modal' && typeof g?.closeLevelModal === 'function') {
                                g.closeLevelModal();
                            } else if (modal.id === 'level-select-modal' && typeof g?.showLevelSelect === 'function') {
                                g.showLevelSelect(false);
                            } else {
                                modal.classList.remove('active', 'visible');
                            }
                        });
                        // 若游戏内帮助页打开时自动置了 pause 但没开 pause-modal，这里顺手恢复
                        if (
                            g &&
                            (g.isPaused || g.state === 'PAUSED') &&
                            !g.isGameOver && !g.isWon && !g.isLost && !g.isComplete &&
                            !document.querySelector('#pause-modal.active, #pause-modal.visible')
                        ) {
                            if (typeof g.resume === 'function') g.resume();
                        }
                        e.preventDefault();
                        return;
                    }

                    // 结算/胜利弹窗打开时交由游戏自身处理，避免触发暂停
                    if (nonPauseOpen.length > 0) return;

                    // 3) 09-律动共鸣演奏中按 Esc 由其自有逻辑返回选歌大厅
                    if (this.gameId === 'echo-beats') return;

                    // 4) 常规游戏态切换暂停/继续
                    if (g && !g.isGameOver && !g.isWon && !g.isLost && !g.isComplete) {
                        e.preventDefault();
                        if ((g.isPaused || g.state === 'PAUSED') && typeof g.resume === 'function') {
                            g.resume();
                        } else if (!g.isPaused && g.state !== 'PAUSED' && typeof g.pause === 'function') {
                            g.pause();
                        }
                    }
                }
            });
        }

        /**
         * 广播核心游戏事件到宿主，并自动汇总统计元数据
         */
        emit(name, payload = {}) {
            // 自动统计捕获
            this._captureStatsFromEvent(name, payload);

            const message = {
                type: 'GAME_EVENT',
                source: 'mini-game-engine',
                gameId: this.gameId,
                event: name,
                action: name,
                payload: payload,
                timestamp: Date.now()
            };

            if (window.parent && window.parent !== window) {
                let targetOrigin = '*';
                try {
                    if (document.referrer) {
                        const refOrigin = new URL(document.referrer).origin;
                        if (refOrigin && refOrigin !== 'null') {
                            targetOrigin = refOrigin;
                        }
                    }
                } catch (e) {}

                try {
                    window.parent.postMessage(message, targetOrigin);
                } catch (e) {
                    try {
                        window.parent.postMessage(message, '*');
                    } catch (err) {}
                }
            }

            if (this.callbacks[name]) {
                this.callbacks[name].forEach(cb => {
                    try { cb(payload); } catch (err) { console.error(err); }
                });
            }
        }

        _captureStatsFromEvent(name, payload) {
            if (this._suppressNextStatsCapture) {
                this._suppressNextStatsCapture = false;
                return;
            }
            if (!payload || typeof payload !== 'object') return;

            if (name === 'SCORE_UPDATE' || name === 'ON_SCORE_UPDATE') {
                if (payload.scoreType === 'levels' || typeof payload.fillPercent === 'number') {
                    return;
                }
                const score = Number(payload.current ?? payload.score ?? payload.currentScore ?? 0);
                const best = Number(payload.best ?? payload.highScore ?? 0);
                const topVal = Math.max(score, best, this.getHighScore());
                if (topVal > this.getHighScore()) {
                    SafeStorage.set(`${this.gameId}_high_score`, topVal);
                }
                if (score > 0 && this._sessionStartBest > 0 && score > this._sessionStartBest && !this._hasCelebratedRecord) {
                    this._hasCelebratedRecord = true;
                    this.celebrate('🏆 NEW RECORD!', `突破历史纪录 ${score}`);
                }
                if (topVal > 0) {
                    this.updateMeta({ bestScore: topVal, lastScore: score });
                }
            } else if (name === 'GAME_OVER') {
                const meta = this.getMeta();
                const finalScore = Number(payload.score ?? payload.current ?? payload.finalScore ?? 0);
                const best = Math.max(finalScore, meta.bestScore || 0, this.getHighScore());
                if (best > this.getHighScore()) {
                    SafeStorage.set(`${this.gameId}_high_score`, best);
                }
                this.updateMeta({
                    plays: (meta.plays || 0) + 1,
                    bestScore: best,
                    lastScore: finalScore,
                    lastPlayed: Date.now()
                });
                // 下一局重新允许触发破纪录横幅
                this._sessionStartBest = best;
                this._hasCelebratedRecord = false;
            } else if (name === 'LEVEL_COMPLETE') {
                const meta = this.getMeta();
                const total = Number(payload.totalLevels ?? meta.totalLevels ?? 0);
                const explicitCleared = payload.cleared ?? payload.clearedLevels ?? payload.clearedCount;
                const rawLvl = explicitCleared !== undefined
                    ? Number(explicitCleared)
                    : Number(payload.level ?? payload.levelNum ?? 0);
                const boundedCleared = total > 0 ? Math.min(total, rawLvl) : rawLvl;
                this.updateMeta({
                    plays: (meta.plays || 0) + 1,
                    clearedLevels: Math.max(meta.clearedLevels || 0, boundedCleared),
                    totalLevels: total || meta.totalLevels || 0,
                    lastPlayed: Date.now()
                });
            }
        }

        on(eventName, callback) {
            if (!this.callbacks[eventName]) {
                this.callbacks[eventName] = [];
            }
            this.callbacks[eventName].push(callback);
        }

        off(eventName, callback) {
            if (!this.callbacks[eventName]) return;
            if (!callback) {
                delete this.callbacks[eventName];
            } else {
                this.callbacks[eventName] = this.callbacks[eventName].filter(cb => cb !== callback);
            }
        }

        /**
         * 统一分数广播与持久化
         */
        recordScore(score) {
            const numericScore = Number(score);
            const safeScore = Number.isFinite(numericScore) ? numericScore : 0;
            const prevHigh = this.getHighScore();
            const isNewHigh = safeScore > prevHigh;
            if (isNewHigh) {
                SafeStorage.set(`${this.gameId}_high_score`, safeScore);
            }
            const best = Math.max(safeScore, prevHigh);
            const p = {
                current: safeScore,
                best: best,
                score: safeScore,
                highScore: best,
                currentScore: safeScore
            };
            this.updateMeta({ bestScore: best, lastScore: safeScore, lastPlayed: Date.now() });
            this._suppressNextStatsCapture = true;
            this.emit('SCORE_UPDATE', p);
            this._suppressNextStatsCapture = true;
            this.emit('ON_SCORE_UPDATE', p);
            if (isNewHigh) {
                if (safeScore > 0 && this._sessionStartBest > 0 && safeScore > this._sessionStartBest && !this._hasCelebratedRecord) {
                    this._hasCelebratedRecord = true;
                    this.celebrate('🏆 NEW RECORD!', `突破历史纪录 ${safeScore.toLocaleString()}`);
                }
                this.emit('ON_NEW_HIGH_SCORE', p);
            }
            return best;
        }

        getHighScore() {
            return Number(SafeStorage.get(`${this.gameId}_high_score`, 0)) || 0;
        }

        saveProgress(data) {
            SafeStorage.set(`${this.gameId}_progress`, data);
            if (data && typeof data === 'object') {
                const explicitCleared = data.cleared ?? data.clearedCount ?? data.level;
                if (typeof explicitCleared === 'number') {
                    const meta = this.getMeta();
                    const total = Number(data.totalLevels ?? meta.totalLevels ?? 0);
                    const bounded = total > 0 ? Math.min(total, explicitCleared) : explicitCleared;
                    this.updateMeta({
                        clearedLevels: Math.max(meta.clearedLevels || 0, bounded),
                        lastPlayed: Date.now()
                    });
                }
            }
            this.emit('PROGRESS_SAVED', data);
            this.emit('ON_PROGRESS_SAVED', data);
        }

        loadProgress(fallback = {}) {
            return SafeStorage.get(`${this.gameId}_progress`, fallback);
        }

        getMeta() {
            return SafeStorage.get(`${this.gameId}_meta`, {
                plays: 0,
                bestScore: this.getHighScore(),
                clearedLevels: 0,
                totalLevels: 0,
                lastPlayed: 0
            });
        }

        updateMeta(patch) {
            const current = this.getMeta();
            const merged = Object.assign({}, current, patch);
            SafeStorage.set(`${this.gameId}_meta`, merged);
            return merged;
        }

        /**
         * 触觉微震动反馈 (Haptic Vibration API)
         */
        vibrate(pattern = 15) {
            try {
                if ('vibrate' in navigator) {
                    navigator.vibrate(pattern);
                }
            } catch (e) {}
        }

        /**
         * 全息屏幕冲击微震反馈（遵循 prefers-reduced-motion）
         */
        shake(intensity = 6, duration = 200) {
            const target = document.querySelector('.game-viewport');
            if (!target) return;

            if (prefersReducedMotion()) {
                target.classList.add('ub-flash-ring');
                clearTimeout(this._shakeTimer);
                this._shakeTimer = setTimeout(() => target.classList.remove('ub-flash-ring'), 160);
                return;
            }

            if (this._shakeRafId) {
                cancelAnimationFrame(this._shakeRafId);
                this._shakeRafId = null;
            }
            const start = performance.now();
            const step = (now) => {
                const elapsed = now - start;
                if (elapsed >= duration) {
                    target.style.transform = '';
                    this._shakeRafId = null;
                    return;
                }
                const decay = 1 - elapsed / duration;
                const dx = (Math.random() * 2 - 1) * intensity * decay;
                const dy = (Math.random() * 2 - 1) * intensity * decay;
                target.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
                this._shakeRafId = requestAnimationFrame(step);
            };
            this._shakeRafId = requestAnimationFrame(step);
        }

        /**
         * 全息胶囊 Toast 提示
         */
        toast(text, variant = 'cyan', duration = 2000) {
            if (!text || !document.body) return;
            const stack = this._getToastStack();
            while (stack.children.length >= 3) {
                stack.firstElementChild?.remove();
            }
            const el = document.createElement('div');
            el.className = 'ub-toast';
            el.dataset.variant = variant;
            el.textContent = text;
            stack.appendChild(el);

            requestAnimationFrame(() => el.classList.add('show'));
            setTimeout(() => {
                el.classList.remove('show');
                setTimeout(() => el.remove(), 260);
            }, duration);
        }

        /**
         * 破纪录 / 高光时刻全息庆祝横幅 + 轻量霓虹星火
         */
        celebrate(title = '🏆 NEW RECORD!', subtext = '') {
            const now = Date.now();
            if (now - this._lastCelebrateAt < 3500) return;
            this._lastCelebrateAt = now;

            const label = subtext ? `${title} · ${subtext}` : title;
            this.toast(label, 'amber', 2600);
            this.vibrate([20, 30, 35]);

            if (prefersReducedMotion() || !document.body) return;
            const colors = ['#00f0ff', '#fbbf24', '#a855f7', '#ec4899', '#34d399'];
            const cx = window.innerWidth * 0.5;
            const cy = 54;
            for (let i = 0; i < 16; i++) {
                const spark = document.createElement('span');
                spark.className = 'ub-spark';
                spark.style.left = `${cx}px`;
                spark.style.top = `${cy}px`;
                spark.style.background = colors[i % colors.length];
                spark.style.boxShadow = `0 0 8px ${colors[i % colors.length]}`;
                document.body.appendChild(spark);

                const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.3;
                const dist = 42 + Math.random() * 78;
                const tx = Math.cos(angle) * dist;
                const ty = Math.sin(angle) * dist + 18;
                requestAnimationFrame(() => {
                    spark.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(0.2)`;
                    spark.style.opacity = '0';
                });
                setTimeout(() => spark.remove(), 700);
            }
        }
    }

    window.SafeStorage = SafeStorage;
    window.UniversalBridge = UniversalBridge;
})(window, document);
