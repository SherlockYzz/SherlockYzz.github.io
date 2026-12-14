/**
 * 🎹 SynthEngine - 09-律动共鸣 真实名曲原声与打击反馈引擎
 * 严正声明：背景音乐 100% 播放用户真实 MP3 原声音轨，绝无任何程序化合成 BGM 杂音！
 *
 * 架构设计规范：
 * 1. 背景音乐：采用纯原生 HTML5 Audio 独立通道（直接输出至系统声卡硬件，严禁调用 createMediaElementSource 劫持，
 *    彻底根除 Chromium/Edge 在 local file:/// 协议下因 CORS 静音的经典漏洞）。
 * 2. 按键反馈：Web Audio API 仅用于按键 (D/F/J/K) 敲击时的极低延迟清脆晶体音效 (PERFECT/GREAT/MISS/MILESTONE/FULL COMBO)。
 * 3. 动态光柱：基于乐曲实时时间戳与 BPM 智能脉冲算法生成霓虹频域律动，绝不干扰音频硬件。
 */
(function(window) {
    'use strict';

    class SynthEngine {
        constructor() {
            this.ctx = null;
            this.muted = false;
            this.isMusicPlaying = false;
            this.currentSrc = '';
            this.bpm = 120;
            this.freqData = new Uint8Array(32);

            // 优先复用 DOM 中的 Audio 标签，确保生命周期与视图层绑定且不被垃圾回收
            this.audioEl = document.getElementById('bgm-player') || new Audio();
            this.audioEl.preload = 'auto';
            this.audioEl.volume = 1.0;
            this.audioEl.muted = false;

            this._bindAudioEvents();
            this._bindUnlock();
        }

        _initContext() {
            if (this.ctx) return this.ctx;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                try {
                    this.ctx = new AudioCtx();
                } catch (e) {
                    return null;
                }
            }
            return this.ctx;
        }

        _bindUnlock() {
            const detach = () => {
                ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
                    window.removeEventListener(evt, unlock);
                });
            };
            const unlock = () => {
                if (this.muted) return;
                const ctx = this._initContext();
                if (!ctx) return;
                if (ctx.state === 'running') {
                    detach();
                } else {
                    ctx.resume().then(() => detach()).catch(() => {});
                }
            };
            ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
                window.addEventListener(evt, unlock, { passive: true });
            });
        }

        _bindAudioEvents() {
            this.audioEl.addEventListener('play', () => {
                this.isMusicPlaying = true;
                if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
                    this.ctx.resume().catch(() => {});
                }
            });

            this.audioEl.addEventListener('playing', () => {
                this.isMusicPlaying = true;
            });

            this.audioEl.addEventListener('pause', () => {
                this.isMusicPlaying = false;
            });

            this.audioEl.addEventListener('ended', () => {
                this.isMusicPlaying = false;
            });

            this.audioEl.addEventListener('error', () => {
                this.isMusicPlaying = false;
            });
        }

        setMuted(muted) {
            this.muted = !!muted;
            if (this.audioEl) {
                this.audioEl.muted = this.muted;
            }
            if (this.ctx) {
                if (this.muted) {
                    try { this.ctx.suspend().catch(() => {}); } catch (e) {}
                } else {
                    try { this.ctx.resume().catch(() => {}); } catch (e) {}
                }
            }
            return this.muted;
        }

        toggleMute() {
            return this.setMuted(!this.muted);
        }

        playMusic(src, bpm = 120, onEnded = null, onStarted = null) {
            this.bpm = bpm;
            if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }

            this.audioEl.volume = 1.0;
            this.audioEl.muted = this.muted;

            const isDifferent = !this.audioEl.src || !this.audioEl.src.endsWith(src);
            if (isDifferent) {
                this.audioEl.src = src;
                this.currentSrc = src;
                this.audioEl.load();
            }

            try {
                this.audioEl.currentTime = 0;
            } catch (err) {}

            const promise = this.audioEl.play();
            if (promise !== undefined) {
                promise.then(() => {
                    this.isMusicPlaying = true;
                    if (typeof onStarted === 'function') onStarted();
                }).catch(() => {
                    this.isMusicPlaying = false;
                    if (typeof onStarted === 'function') onStarted();
                });
            }

            this.audioEl.onended = () => {
                this.isMusicPlaying = false;
                if (typeof onEnded === 'function') onEnded();
            };
        }

        pauseMusic() {
            if (this.audioEl && !this.audioEl.paused) {
                this.audioEl.pause();
            }
            this.isMusicPlaying = false;
        }

        resumeMusic() {
            if (this.audioEl && this.audioEl.paused && this.audioEl.src) {
                if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
                    this.ctx.resume().catch(() => {});
                }
                const p = this.audioEl.play();
                if (p && typeof p.then === 'function') {
                    p.then(() => {
                        this.isMusicPlaying = true;
                    }).catch(() => {
                        this.isMusicPlaying = false;
                    });
                }
            }
        }

        stopMusic() {
            if (this.audioEl) {
                this.audioEl.pause();
                try {
                    this.audioEl.currentTime = 0;
                } catch (e) {}
            }
            this.isMusicPlaying = false;
        }

        getMusicTimeMs() {
            if (this.audioEl && !this.audioEl.paused && this.isMusicPlaying && !isNaN(this.audioEl.currentTime)) {
                return this.audioEl.currentTime * 1000;
            }
            return null;
        }

        getAudioSpectrum() {
            if (this.isMusicPlaying && !this.muted) {
                const nowSec = (this.audioEl && !isNaN(this.audioEl.currentTime) && this.audioEl.currentTime > 0)
                    ? this.audioEl.currentTime
                    : performance.now() / 1000;
                const beat = nowSec * (this.bpm / 60);
                const beatPhase = beat % 1;
                const pulse = Math.pow(1 - beatPhase, 2);

                if (!this.freqData) this.freqData = new Uint8Array(32);
                for (let i = 0; i < this.freqData.length; i++) {
                    const wave = Math.sin(nowSec * 8 + i * 0.4) * 0.3 + 0.7;
                    this.freqData[i] = Math.min(255, Math.floor((pulse * 180 + 40) * wave));
                }
                return this.freqData;
            }
            return null;
        }

        startBGM() {}
        stopBGM() {}

        // 玩家按键敲击反馈音（清脆晶体音 + 高连击柔和八度泛音）
        playHit(isPerfect = true, lane = 0, combo = 0) {
            if (this.muted) return;
            const ctx = this._initContext();
            if (!ctx) return;
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
                return;
            }

            const now = ctx.currentTime;
            const freqs = [523.25, 659.25, 783.99, 1046.50];
            const freq = freqs[lane % freqs.length] * (isPerfect ? 1.0 : 0.94);

            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.075);

            gain.gain.setValueAtTime(isPerfect ? 0.28 : 0.17, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.1);

            if (isPerfect && combo >= 20) {
                const shimmer = ctx.createOscillator();
                const sGain = ctx.createGain();
                shimmer.type = 'sine';
                shimmer.frequency.setValueAtTime(freq * 2, now);
                sGain.gain.setValueAtTime(0.06, now);
                sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
                shimmer.connect(sGain);
                sGain.connect(ctx.destination);
                shimmer.start(now);
                shimmer.stop(now + 0.09);
            }
        }

        playMilestone(combo = 20) {
            if (this.muted) return;
            const ctx = this._initContext();
            if (!ctx || ctx.state === 'suspended') return;
            const now = ctx.currentTime;
            const notes = combo >= 100
                ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
                : (combo >= 50 ? [587.33, 739.99, 880, 1174.66] : [523.25, 659.25, 783.99]);
            notes.forEach((f, idx) => {
                const t = now + idx * 0.04;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, t);
                gain.gain.setValueAtTime(0.14, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t);
                osc.stop(t + 0.26);
            });
        }

        playMiss() {
            if (this.muted) return;
            const ctx = this._initContext();
            if (!ctx || ctx.state === 'suspended') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(125, now);
            osc.frequency.exponentialRampToValueAtTime(68, now + 0.085);

            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.095);
        }

        playFullCombo() {
            if (this.muted) return;
            const ctx = this._initContext();
            if (!ctx || ctx.state === 'suspended') return;

            const now = ctx.currentTime;
            [523.25, 659.25, 783.99, 1046.50, 1318.51].forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(f, now + idx * 0.075);
                gain.gain.setValueAtTime(0.24, now + idx * 0.075);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.35);

                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.075);
                osc.stop(now + idx * 0.075 + 0.38);
            });
        }
    }

    window.SynthEngine = SynthEngine;
})(window);
