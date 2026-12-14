/**
 * 🔊 AudioEngine - 单例 Web Audio 合成器 (10 音道限流池化 + 共鸣谐波与冲击音效)
 */
(function(window) {
    'use strict';

    class AudioEngine {
        constructor() {
            this.ctx = null;
            this.isUnlocked = false;
            this.muted = false;
            this.maxVoices = 10;
            this.activeVoices = [];
            this.lastHitTime = 0;
            this.lastLaserTime = 0;
            this.lastBreakTime = 0;
            this._noiseBuffer = null;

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
            const length = Math.floor(ctx.sampleRate * 0.25);
            const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < length; i++) {
                data[i] = Math.random() * 2 - 1;
            }
            this._noiseBuffer = buffer;
            return buffer;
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
                if (oldest?.stop) {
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
         * 弹珠碰撞清脆音 (五声音阶连击递增 + 24ms 限流防刺耳)
         */
        playHit(combo = 1) {
            if (this.muted) return;
            const nowTime = performance.now();
            if (nowTime - this.lastHitTime < 24) return;
            this.lastHitTime = nowTime;

            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state === 'suspended') return;

            const now = ctx.currentTime;
            const scale = [392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51];
            const idx = Math.min(scale.length - 1, Math.max(0, Math.floor((combo - 1) / 2)));
            const detune = ((combo - 1) % 2) * 18;
            const freq = scale[idx] + detune;

            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = combo >= 12 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.048);

            gain.gain.setValueAtTime(0.13, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.055);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 发射弹珠能量脉冲音效
         */
        playLaunch() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(420, now);
            osc.frequency.exponentialRampToValueAtTime(1180, now + 0.09);

            gain.gain.setValueAtTime(0.13, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.1);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 砖块击碎爆裂音 (低频冲击 + 晶莹泛音)
         */
        playBreak(turnBreaks = 1) {
            if (this.muted) return;
            const nowTime = performance.now();
            if (nowTime - this.lastBreakTime < 28) return;
            this.lastBreakTime = nowTime;

            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state === 'suspended') return;

            const now = ctx.currentTime;
            // 低频打击感
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(260 + Math.min(turnBreaks * 18, 160), now);
            osc.frequency.exponentialRampToValueAtTime(68, now + 0.09);

            gain.gain.setValueAtTime(0.19, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const v1 = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.1);
            osc.onended = () => { v1.active = false; };

            // 高频晶碎闪烁
            const chime = ctx.createOscillator();
            const cGain = ctx.createGain();
            chime.type = 'triangle';
            const chimeFreq = Math.min(720 + turnBreaks * 55, 1650);
            chime.frequency.setValueAtTime(chimeFreq, now);
            chime.frequency.exponentialRampToValueAtTime(chimeFreq * 1.25, now + 0.06);

            cGain.gain.setValueAtTime(0.08, now);
            cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

            chime.connect(cGain);
            cGain.connect(ctx.destination);

            const v2 = this._acquireVoice(chime);
            chime.start(now);
            chime.stop(now + 0.075);
            chime.onended = () => { v2.active = false; };
        }

        /**
         * 拾取强化球双音琶音
         */
        playPowerup() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [587.33, 880, 1174.66].forEach((freq, idx) => {
                const t = now + idx * 0.032;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);

                gain.gain.setValueAtTime(0.15, t);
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
         * 💥 爆破砖引爆低频冲击波 + 爆裂噪声
         */
        playBomb() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(170, now);
            osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

            gain.gain.setValueAtTime(0.24, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

            osc.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.32);
            osc.onended = () => { voice.active = false; };

            // 滤波爆裂噪声层
            const noise = ctx.createBufferSource();
            noise.buffer = this._getNoiseBuffer(ctx);
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(950, now);
            filter.frequency.exponentialRampToValueAtTime(180, now + 0.2);

            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.16, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(ctx.destination);

            const vNoise = this._acquireVoice(noise);
            noise.start(now);
            noise.stop(now + 0.23);
            noise.onended = () => { vNoise.active = false; };
        }

        /**
         * ⚡ 激光砖高频扫射音效 (节流防刺耳)
         */
        playLaser() {
            if (this.muted) return;
            const nowTime = performance.now();
            if (nowTime - this.lastLaserTime < 45) return;
            this.lastLaserTime = nowTime;

            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state === 'suspended') return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(1480, now);
            osc.frequency.exponentialRampToValueAtTime(320, now + 0.1);

            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(900, now);

            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);

            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.12);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * ⭐ 棱镜加分砖晶莹和弦音
         */
        playPrism() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            [659.25, 880, 1108.73, 1318.5].forEach((freq, idx) => {
                const t = now + idx * 0.036;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t);

                gain.gain.setValueAtTime(0.15, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

                osc.connect(gain);
                gain.connect(ctx.destination);

                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.2);
                osc.onended = () => { voice.active = false; };
            });
        }

        /**
         * 速度切换 / 召回 UI 反馈音
         */
        playUiTick(pitch = 720) {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state === 'suspended') return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(pitch, now);
            osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.045);
            gain.gain.setValueAtTime(0.09, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.connect(gain);
            gain.connect(ctx.destination);
            const voice = this._acquireVoice(osc);
            osc.start(now);
            osc.stop(now + 0.055);
            osc.onended = () => { voice.active = false; };
        }

        /**
         * 危险防线警告音
         */
        playDanger() {
            if (this.muted) return;
            const ctx = this._getOrCreateContext();
            if (!ctx || ctx.state === 'suspended') return;
            const now = ctx.currentTime;
            [220, 196].forEach((freq, idx) => {
                const t = now + idx * 0.11;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t);
                gain.gain.setValueAtTime(0.11, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
                osc.connect(gain);
                gain.connect(ctx.destination);
                const voice = this._acquireVoice(osc);
                osc.start(t);
                osc.stop(t + 0.11);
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
    }

    window.AudioEngine = AudioEngine;
})(window);
