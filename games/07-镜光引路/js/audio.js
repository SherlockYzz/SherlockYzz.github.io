/**
 * 🔊 AudioEngine - 镜光引路 (Laser Optics) 专用 Web Audio 合成器
 * 8 声道池化 + 机械转镜齿轮音 + 晶核高能共振和弦 + 零外部静态依赖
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
                try { this.ctx.suspend().catch(() => {}); } catch(e) {}
            } else if (this.ctx && !this.muted) {
                try { this.ctx.resume().catch(() => {}); } catch(e) {}
            }
        }

        toggleMute() {
            this.setMuted(!this.muted);
            return this.muted;
        }

        /**
         * 机械反光镜旋转齿轮咔哒音 + 晶体折射泛音
         */
        playRotate() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(680, now);
            osc.frequency.exponentialRampToValueAtTime(190, now + 0.05);

            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.06);
            osc.onended = () => { voice.active = false; };

            // 玻璃镜面清脆泛音
            const chime = ctx.createOscillator();
            const cGain = ctx.createGain();
            chime.type = 'sine';
            chime.frequency.setValueAtTime(1180, now);
            chime.frequency.exponentialRampToValueAtTime(880, now + 0.045);
            cGain.gain.setValueAtTime(0.055, now);
            cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            chime.connect(cGain);
            cGain.connect(ctx.destination);
            const v2 = this._acquireVoice(chime);
            chime.start(now);
            chime.stop(now + 0.055);
            chime.onended = () => { v2.active = false; };
        }

        /**
         * 晶核失能柔和降调提示音
         */
        playTargetOff() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state !== 'running') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.exponentialRampToValueAtTime(260, now + 0.11);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.13);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 晶核被激光贯通充能音
         */
        playTargetHit(index = 0) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const freqs = [659.25, 783.99, 880.00, 1046.50]; // E5, G5, A5, C6
            const freq = freqs[index % freqs.length];

            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.15);

            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.28);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 提示脉冲轻铃音
         */
        playHint() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [783.99, 1046.50].forEach((freq, idx) => {
                const t = now + idx * 0.07;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.13, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.24);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 全域共鸣通关和大三和弦
         */
        playVictory() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const chord = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
            chord.forEach((freq, idx) => {
                const t = now + idx * 0.09;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);

                gain.gain.setValueAtTime(0.16, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

                osc.connect(gain);
                gain.connect(ctx.destination);

                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.55);
                osc.onended = () => { voice.active = false; };
            });
        }
    }

    window.AudioEngine = AudioEngine;
})(window);
