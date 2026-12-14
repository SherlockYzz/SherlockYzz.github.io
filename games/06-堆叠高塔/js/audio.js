/**
 * 🔊 AudioEngine - 堆叠高塔 (Stack Tower) 专用 Web Audio 合成器
 * 12 声道池化 + 连击五声音阶和弦 + 物理切片拟真噪声 + 扩张/切模式音效 + 零外部依赖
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
            this._noiseBuffer = null;

            // 连击升调音阶 (C大调五声音阶循环升阶 C4 ~ C6)
            this.COMBO_NOTES = [
                261.63, // C4
                293.66, // D4
                329.63, // E4
                392.00, // G4
                440.00, // A4
                523.25, // C5
                587.33, // D5
                659.25, // E5
                783.99, // G5
                880.00, // A5
                1046.50 // C6
            ];

            this._bindUnlock();
        }

        _getOrCreateContext() {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) {
                    try { this.ctx = new AudioCtx(); } catch (e) { return null; }
                }
            }
            if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        }

        _getNoiseBuffer(ctx) {
            if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
                return this._noiseBuffer;
            }
            const len = Math.floor(ctx.sampleRate * 0.14);
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                data[i] = Math.random() * 2 - 1;
            }
            this._noiseBuffer = buf;
            return buf;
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
                    try { oldest.stop(); } catch (e) {}
                }
            }
            const voice = {
                active: true,
                stop: () => {
                    try { node.stop(); } catch (e) {}
                    voice.active = false;
                }
            };
            this.activeVoices.push(voice);
            return voice;
        }

        setMuted(muted) {
            this.muted = !!muted;
            if (this.ctx && this.muted) {
                try { this.ctx.suspend().catch(() => {}); } catch (e) {}
            } else if (this.ctx && !this.muted) {
                try { this.ctx.resume().catch(() => {}); } catch (e) {}
            }
        }

        toggleMute() {
            this.setMuted(!this.muted);
            return this.muted;
        }

        /**
         * 普通落盘音效 (沉实木质敲击 + 低频承重感，音高随层数微抬)
         */
        playLand(layer = 0) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const baseFreq = Math.min(480, 320 + layer * 4);
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(baseFreq, now);
            osc.frequency.exponentialRampToValueAtTime(125, now + 0.085);

            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.095);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 完美重合连击升调和弦 (晶莹磬音 + 和弦叠音)
         */
        playPerfect(combo = 1) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const idx = Math.max(0, combo - 1) % this.COMBO_NOTES.length;
            const octaveBoost = combo > this.COMBO_NOTES.length ? 1.25 : 1;
            const freq = Math.min(1480, this.COMBO_NOTES[idx] * octaveBoost);

            const chordOffsets = combo >= 3 ? [1, 1.25, 1.5, 2] : [1, 1.5, 2];
            const vols = [0.2, 0.11, 0.1, 0.065];

            chordOffsets.forEach((mult, i) => {
                const startT = now + i * 0.02;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = i === 0 ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(freq * mult, startT);

                const dur = i === 0 ? 0.36 : 0.28;
                gain.gain.setValueAtTime(vols[i] || 0.06, startT);
                gain.gain.exponentialRampToValueAtTime(0.001, startT + dur);

                osc.connect(gain);
                gain.connect(ctx.destination);

                const voice = this._acquireVoice(osc);
                osc.start(startT);
                osc.stop(startT + dur + 0.02);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 连击满阶扩张复原晶莹琶音
         */
        playExpand() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [440, 554.37, 659.25, 880].forEach((freq, i) => {
                const t = now + i * 0.038;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.14, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.26);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 飞跃历史最高层庆祝琶音
         */
        playRecordBreak() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
            notes.forEach((freq, i) => {
                const t = now + i * 0.058;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.15, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.45);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 边缘切片掉落音 (利落剪切滤波白噪 + 下滑音)
         */
        playSlice() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(190, now + 0.075);

            gain.gain.setValueAtTime(0.11, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.085);
            osc.onended = () => { voice.active = false; };

            const noise = ctx.createBufferSource();
            noise.buffer = this._getNoiseBuffer(ctx);
            const filter = ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.setValueAtTime(1600, now);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.08, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(ctx.destination);
            const vNoise = this._acquireVoice(noise);
            noise.start(now);
            noise.stop(now + 0.07);
            noise.onended = () => { vNoise.active = false; };
        }

        playModeSwitch(isTurbo = false) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(isTurbo ? 520 : 680, now);
            osc.frequency.exponentialRampToValueAtTime(isTurbo ? 920 : 480, now + 0.08);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.095);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 游戏失败音效 (深沉下潜低音)
         */
        playGameOver() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(185, now);
            osc.frequency.exponentialRampToValueAtTime(42, now + 0.42);

            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.46);
            osc.onended = () => { voice.active = false; };
        }
    }

    window.AudioEngine = AudioEngine;
})(window);
