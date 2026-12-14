/**
 * 🔊 AudioEngine - 单例 Web Audio 合成器 (8 音道限流池化 + 手势自解锁)
 * 纯算法生成波形，零外部音频资源依赖
 */
(function(window) {
    'use strict';

    class AudioEngine {
        constructor() {
            this.ctx = null;
            this.isUnlocked = false;
            this.muted = false;
            this.maxVoices = 12;
            this.activeVoices = [];
            this._lastTickAt = 0;

            this.CHORD_SCALE = [
                261.63, 293.66, 329.63, 349.23, 392.00, 
                440.00, 493.88, 523.25, 587.33, 659.25, 
                698.46, 783.99, 880.00, 1046.50
            ];

            this._bindUnlock();
        }

        _getOrCreateContext() {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) this.ctx = new AudioCtx();
            }
            if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        }

        _bindUnlock() {
            const detach = () => {
                ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
                    window.removeEventListener(evt, unlockHandler);
                });
            };
            const unlockHandler = () => {
                if (this.muted) return;
                const ctx = this._getOrCreateContext();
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
                window.addEventListener(evt, unlockHandler, { passive: true, once: false });
            });
        }

        _acquireVoice(node) {
            this.activeVoices = this.activeVoices.filter(v => v.active);
            if (this.activeVoices.length >= this.maxVoices) {
                const oldest = this.activeVoices.shift();
                if (oldest && oldest.stop) {
                    try { oldest.stop(); } catch(e) {}
                }
            }
            const voice = { active: true, stop: () => {
                try { node.stop(); } catch(e) {}
                voice.active = false;
            }};
            this.activeVoices.push(voice);
            return voice;
        }

        setMuted(muted) {
            this.muted = !!muted;
            if (this.ctx && this.muted) {
                try { this.ctx.suspend(); } catch(e) {}
            } else if (this.ctx && !this.muted) {
                try { this.ctx.resume(); } catch(e) {}
            }
        }

        toggleMute() {
            this.setMuted(!this.muted);
            return this.muted;
        }

        playPickup() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state !== 'running') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(460, now);
            osc.frequency.exponentialRampToValueAtTime(690, now + 0.055);
            gain.gain.setValueAtTime(0.095, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.065);
            osc.onended = () => { voice.active = false; };
        }

        playSnapTick(willClear = false) {
            if (this.muted) return;
            const nowMs = performance.now();
            if (nowMs - this._lastTickAt < 45) return;
            this._lastTickAt = nowMs;

            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state !== 'running') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(willClear ? 932.33 : 554.37, now);
            osc.frequency.exponentialRampToValueAtTime(willClear ? 1318.51 : 466.16, now + 0.032);
            gain.gain.setValueAtTime(willClear ? 0.065 : 0.035, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.04);
            osc.onended = () => { voice.active = false; };
        }

        playReject() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state !== 'running') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(220, now);
            osc.frequency.exponentialRampToValueAtTime(125, now + 0.08);
            gain.gain.setValueAtTime(0.09, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.09);
            osc.onended = () => { voice.active = false; };
        }

        playPlace() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(380, now);
            osc.frequency.exponentialRampToValueAtTime(175, now + 0.085);

            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.095);
            osc.onended = () => { voice.active = false; };

            // 蜂巢晶格清脆泛音
            const hi = ctx.createOscillator();
            const hiGain = ctx.createGain();
            hi.type = 'triangle';
            hi.frequency.setValueAtTime(840, now);
            hi.frequency.exponentialRampToValueAtTime(560, now + 0.036);
            hiGain.gain.setValueAtTime(0.07, now);
            hiGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            hi.connect(hiGain);
            hiGain.connect(ctx.destination);
            const v2 = this._acquireVoice(hi);
            hi.start(now);
            hi.stop(now + 0.045);
            hi.onended = () => { v2.active = false; };
        }

        /**
         * 动态五声音阶升调消除音效 (C4 -> E4 -> G4 -> C5 -> E5 -> G5 -> C6)
         * 达成连击或多行消除时激发出空灵大三和弦琶音
         */
        playClear(lines = 1, combo = 1) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            // C大调五声升阶音列 (C4 -> E4 -> G4 -> C5 -> E5 -> G5 -> C6)
            const PENTATONIC_CHORDS = [
                261.63, // C4
                329.63, // E4
                392.00, // G4
                523.25, // C5
                659.25, // E5
                783.99, // G5
                1046.50 // C6
            ];

            const baseIdx = (Math.max(1, combo) - 1) % PENTATONIC_CHORDS.length;
            const baseFreq = PENTATONIC_CHORDS[baseIdx];

            let notes = [baseFreq];
            if (combo >= 2 || lines >= 2) {
                const next1 = PENTATONIC_CHORDS[(baseIdx + 1) % PENTATONIC_CHORDS.length];
                const next2 = PENTATONIC_CHORDS[(baseIdx + 2) % PENTATONIC_CHORDS.length];
                notes = [baseFreq, next1, next2];
                if (combo >= 4 || lines >= 3) {
                    notes.push(baseFreq * 2);
                }
            }

            notes.forEach((freq, idx) => {
                const t = ctx.currentTime + idx * 0.055;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = combo > 2 ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(freq, t);

                const dur = 0.25 + lines * 0.05;
                gain.gain.setValueAtTime(0.2, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

                osc.connect(gain);
                gain.connect(ctx.destination);

                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + dur + 0.02);
                osc.onended = () => { voice.active = false; };
            });
        }

        playGameOver() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [392.00, 349.23, 293.66, 261.63].forEach((freq, idx) => {
                const t = now + idx * 0.12;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(freq, t);

                gain.gain.setValueAtTime(0.12, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

                osc.connect(gain);
                gain.connect(ctx.destination);

                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.28);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 撤销时光回溯音效
         */
        playUndo() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [523.25, 392.00, 329.63].forEach((freq, idx) => {
                const t = now + idx * 0.045;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.14, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.13);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 蜂巢换牌音效
         */
        playReroll() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [349.23, 440.00, 587.33, 880.00].forEach((freq, idx) => {
                const t = now + idx * 0.038;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.13, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.12);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 600 分充能提示音
         */
        playCharge() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [523.25, 659.25, 1046.50].forEach((freq, idx) => {
                const t = now + idx * 0.05;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.12, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.17);
                osc.onended = () => { voice.active = false; };
            });
        }
    }

    window.AudioEngine = AudioEngine;
})(window);
