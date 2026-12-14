/**
 * 🎵 Neon Snake - 纯 WebAudio 赛博合成音效引擎
 * 零外部音频依赖，支持首触解锁、静音同步、连击音阶爬升与丰富交互音效
 */
(function(window) {
    'use strict';

    class AudioEngine {
        constructor() {
            this.ctx = null;
            this.muted = false;
            this.isUnlocked = false;
            this._lastTurnAt = 0;
            this._bindUnlock();
        }

        _bindUnlock() {
            const detach = () => {
                ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
                    window.removeEventListener(evt, unlockHandler);
                });
            };
            const unlockHandler = () => {
                if (this.muted) return;
                const ctx = this._ensureCtx();
                if (!ctx) return;
                if (ctx.state === 'running') {
                    this.isUnlocked = true;
                    detach();
                } else {
                    ctx.resume().then(() => {
                        this.isUnlocked = true;
                        detach();
                    }).catch(() => {});
                }
            };
            ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
                window.addEventListener(evt, unlockHandler, { passive: true });
            });
        }

        _ensureCtx() {
            if (this.muted) return null;
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return null;
                try { this.ctx = new AudioCtx(); } catch (e) { return null; }
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        }

        setMuted(muted) {
            this.muted = !!muted;
            if (this.ctx && this.muted) {
                try { this.ctx.suspend().catch(() => {}); } catch (e) {}
            } else if (this.ctx && !this.muted) {
                try { this.ctx.resume().catch(() => {}); } catch (e) {}
            }
            return this.muted;
        }

        toggleMute() {
            return this.setMuted(!this.muted);
        }

        _tone(freq, duration, type = 'sine', vol = 0.14, delay = 0, slideTo = null) {
            const ctx = this._ensureCtx();
            if (!ctx || ctx.state === 'suspended') return;
            const now = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            if (slideTo) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
            }
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + duration + 0.02);
        }

        /** 轻柔转向反馈（节流防连按杂音） */
        playTurn() {
            if (this.muted) return;
            const now = performance.now();
            if (now - this._lastTurnAt < 55) return;
            this._lastTurnAt = now;
            this._tone(340, 0.032, 'sine', 0.045, 0, 440);
        }

        /** 吃普通能量豆（音高随连击爬升，高连击附加泛音和声） */
        playEat(combo = 1) {
            if (this.muted) return;
            const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
            const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
            this._tone(base, 0.11, 'triangle', 0.16, 0, base * 1.25);
            this._tone(base * 1.5, 0.09, 'sine', 0.085, 0.028);
            if (combo >= 4) {
                this._tone(base * 2, 0.12, 'sine', 0.06, 0.055);
            }
        }

        /** 吃金色超频核（清脆三和弦） */
        playBonus() {
            if (this.muted) return;
            this._tone(659.25, 0.12, 'triangle', 0.16, 0);
            this._tone(880.00, 0.14, 'triangle', 0.16, 0.055);
            this._tone(1318.5, 0.24, 'sine', 0.18, 0.11);
        }

        /** 道具刷新晶莹提示 */
        playPowerupSpawn() {
            if (this.muted) return;
            this._tone(740, 0.08, 'sine', 0.065, 0, 1108.73);
        }

        /** 拾取赛博道具（科技上升琶音） */
        playPowerup(kind = 'double') {
            if (this.muted) return;
            if (kind === 'slow') {
                this._tone(880, 0.12, 'sine', 0.14, 0, 587.33);
                this._tone(523.25, 0.18, 'triangle', 0.14, 0.08, 392);
            } else if (kind === 'shield') {
                this._tone(440, 0.1, 'triangle', 0.15, 0);
                this._tone(659.25, 0.12, 'triangle', 0.15, 0.05);
                this._tone(987.77, 0.2, 'sine', 0.16, 0.11);
            } else {
                this._tone(587.33, 0.09, 'sawtooth', 0.09, 0);
                this._tone(880, 0.11, 'triangle', 0.15, 0.05);
                this._tone(1174.66, 0.18, 'sine', 0.16, 0.1);
            }
        }

        /** 相位护盾破碎保命音效 */
        playShieldBreak() {
            if (this.muted) return;
            this._tone(920, 0.09, 'sawtooth', 0.14, 0, 320);
            this._tone(540, 0.18, 'triangle', 0.15, 0.05, 180);
            this._tone(1240, 0.12, 'sine', 0.1, 0.02, 760);
        }

        /** 撞击游戏结束 */
        playGameOver() {
            if (this.muted) return;
            this._tone(240, 0.22, 'sawtooth', 0.14, 0, 110);
            this._tone(140, 0.32, 'sawtooth', 0.12, 0.16, 58);
        }

        /** 切换模式轻提示 */
        playClick() {
            if (this.muted) return;
            this._tone(620, 0.06, 'sine', 0.09, 0, 780);
        }
    }

    window.AudioEngine = AudioEngine;
})(window);
