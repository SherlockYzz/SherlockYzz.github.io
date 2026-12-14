/**
 * 🎵 Echo Beats (律动共鸣 · 极意音轨) - 核心节拍音游引擎
 * 严守规范：4 轨下落音轨、毫秒级精准判定（PERFECT/GREAT/MISS）、实时频域频谱背景
 * 完整曲目选择大厅 (Song Selection Hub) + 倒计时发令 + 真实乐曲节拍对齐 + 成绩存档持久化
 */
(function(window) {
    'use strict';

    // 4 轨元素音轨配置 (D / F / J / K)
    const LANES = [
        { id: 0, key: 'D', name: 'pyro', color: '#f43f5e', glow: '#fb7185' },
        { id: 1, key: 'F', name: 'hydro', color: '#00f0ff', glow: '#38bdf8' },
        { id: 2, key: 'J', name: 'electro', color: '#c084fc', glow: '#e879f9' },
        { id: 3, key: 'K', name: 'geo', color: '#fbbf24', glow: '#fcd34d' }
    ];

    // 精选主人专属原声与高燃名曲乐库
    const TRACKS = [
        {
            id: 1,
            title: "纸飞机 (Paper Plane)",
            subtitle: "主人专属原创 · 温暖治愈抒情曲",
            src: "audio/song_01_paper_plane.mp3",
            bpm: 74,
            durationSec: 90,
            speed: 400,
            difficulty: "NORMAL ⭐⭐",
            themeColor: "#00f0ff"
        },
        {
            id: 2,
            title: "碎花 (Broken Flower)",
            subtitle: "主人专属原创 · 极意律动狂想",
            src: "audio/song_02_broken_flower.mp3",
            bpm: 172,
            durationSec: 90,
            speed: 480,
            difficulty: "MASTER ⭐⭐⭐⭐",
            themeColor: "#f43f5e"
        },
        {
            id: 3,
            title: "春拟き (春物MAD钢琴伴奏)",
            subtitle: "主人专属经典 · 青春记忆流光",
            src: "audio/song_03_oregairu_piano.mp3",
            bpm: 144,
            durationSec: 90,
            speed: 430,
            difficulty: "HARD ⭐⭐⭐",
            themeColor: "#fbbf24"
        },
        {
            id: 4,
            title: "月声尽，心灯明",
            subtitle: "东方空灵神曲 · 破晓之光",
            src: "audio/song_04_wuthering_moon.mp3",
            bpm: 152,
            durationSec: 90,
            speed: 450,
            difficulty: "EXPERT ⭐⭐⭐⭐",
            themeColor: "#c084fc"
        }
    ];

    const SPEED_OPTIONS = [0.8, 1.0, 1.25, 1.5];
    const RANK_WEIGHT = { '-': 0, 'B': 1, 'A': 2, 'S': 3, 'SS': 4, 'SSS': 5 };

    class EchoBeatsGame {
        constructor() {
            this.canvas = document.getElementById('beats-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.synth = new window.SynthEngine();
            this.bridge = new window.UniversalBridge('echo-beats');
            this.bridge.bindGame(this);

            this.currentTrackIdx = 0;
            this.selectedTrackIdx = 0;
            this.inSongSelect = true; // 默认停留在选歌大厅，绝不强制开局

            // 音符下落流速倍率（持久化）
            const savedSpeed = Number(window.SafeStorage.get('echo-beats_speed_mult', 1.0));
            this.speedMult = SPEED_OPTIONS.includes(savedSpeed) ? savedSpeed : 1.0;

            this.notes = []; // { lane, timeMs, hit, missed }
            this.score = 0;
            this.combo = 0;
            this.maxCombo = 0;
            this.stats = { perfect: 0, great: 0, miss: 0 };

            this.isPlaying = false;
            this.isPaused = false;
            this.isComplete = false;
            this._pausedByHelp = false;
            this._pausedPreviewForCalib = false;
            this._countdownCount = 0;
            this._countdownTimer = null;
            this.songStartTime = 0;
            this.pausedTime = 0;
            this.pausedSongTimeMs = null;
            this._lastEmittedScore = -1;
            this.lastFrameTime = performance.now();

            // 视效与打击
            this.particles = [];
            this.floatingTexts = [];
            this.hitRipples = [];
            this.laneActive = [false, false, false, false];
            this.laneGlow = [0, 0, 0, 0];
            this.shake = { intensity: 0, duration: 0, startTime: 0 };

            // 判定延迟偏移量 (ms) 与校准状态
            this.inputOffsetMs = window.SafeStorage.get('echo-beats_offset_ms', 0);
            this.isCalibrating = false;
            this.calibClicks = [];
            this.calibTaps = [];
            this.calibTimer = null;

            this._loadSavedProgress();
            this._initDOM();
            this._updateSpeedButtons();
            this._bindEvents();
            this._resizeCanvas();
            this._renderSongSelectionHub();
            this._syncHubMeta();

            this.animLoop = this.animLoop.bind(this);
            requestAnimationFrame(this.animLoop);

            this.bridge.emit('ON_READY', { game: 'echo-beats', totalLevels: TRACKS.length });
        }

        pause() {
            if (this.isPlaying && !this.isPaused && !this.isComplete) {
                this.pausedSongTimeMs = this._getCurrentSongTimeMs();
                this.isPaused = true;
                this.pausedTime = performance.now();
                this._resetLanes();
                if (this._countdownTimer) {
                    clearInterval(this._countdownTimer);
                    this._countdownTimer = null;
                }
                this.synth.pauseMusic();
                document.getElementById('pause-modal')?.classList.add('active');
            }
        }

        resume() {
            if (this.isPlaying && this.isPaused && !this.isComplete) {
                const pauseDelta = performance.now() - this.pausedTime;
                this.songStartTime += pauseDelta;
                this.isPaused = false;
                this._pausedByHelp = false;
                this.pausedSongTimeMs = null;
                this.synth.resumeMusic();
                document.getElementById('pause-modal')?.classList.remove('active');
                document.getElementById('help-modal')?.classList.remove('active', 'visible');
                document.getElementById('calibrate-modal')?.classList.remove('active', 'visible');
                if (this._countdownCount >= 0 && this.dom.countdownOverlay?.classList.contains('visible')) {
                    this._runCountdownLoop();
                }
            }
        }

        _resetLanes() {
            for (let i = 0; i < 4; i++) {
                this._setLaneActive(i, false);
            }
        }

        restart() {
            this._startTrack(this.currentTrackIdx);
        }

        switchTrack(idx) {
            if (idx >= TRACKS.length) idx = 0;
            if (idx < 0) idx = TRACKS.length - 1;
            this.selectedTrackIdx = idx;
            this._startCountdownAndPlay(idx);
        }

        _loadSavedProgress() {
            const saved = this.bridge.loadProgress({ track: 0 });
            if (saved && typeof saved.track === 'number' && saved.track >= 0 && saved.track < TRACKS.length) {
                this.currentTrackIdx = saved.track;
                this.selectedTrackIdx = saved.track;
            }
        }

        _initDOM() {
            this.dom = {
                songSelectScreen: document.getElementById('song-select-screen'),
                songListContainer: document.getElementById('song-list-container'),
                btnStartPlay: document.getElementById('btn-start-play'),
                countdownOverlay: document.getElementById('countdown-overlay'),
                countdownNum: document.getElementById('countdown-num'),
                btnOpenSelect: document.getElementById('btn-open-select'),
                hudTrackBtn: document.getElementById('hud-track-btn'),
                btnModalSelect: document.getElementById('btn-modal-select'),
                btnHubMute: document.getElementById('btn-hub-mute'),
                btnHubHelp: document.getElementById('btn-hub-help'),
                btnHubSpeed: document.getElementById('btn-hub-speed'),
                btnSpeed: document.getElementById('btn-speed'),
                trackVal: document.getElementById('track-label-val'),
                comboVal: document.getElementById('combo-val'),
                accVal: document.getElementById('acc-val'),
                scoreVal: document.getElementById('score-val'),
                pads: [
                    document.getElementById('pad-0'),
                    document.getElementById('pad-1'),
                    document.getElementById('pad-2'),
                    document.getElementById('pad-3')
                ],
                btnRestart: document.getElementById('btn-restart'),
                btnMute: document.getElementById('btn-mute'),
                btnHelp: document.getElementById('btn-help'),
                btnCloseHelp: document.getElementById('btn-close-help'),
                btnNextModal: document.getElementById('btn-next-modal'),
                victoryModal: document.getElementById('victory-modal'),
                helpModal: document.getElementById('help-modal'),
                pauseModal: document.getElementById('pause-modal'),
                btnResume: document.getElementById('btn-resume'),
                calibrateModal: document.getElementById('calibrate-modal'),
                btnHubCalibrate: document.getElementById('btn-hub-calibrate'),
                btnCalibrate: document.getElementById('btn-calibrate'),
                btnCalibStart: document.getElementById('btn-calib-start'),
                btnCalibClose: document.getElementById('btn-calib-close'),
                calibProgress: document.getElementById('calib-progress'),
                calibTapArea: document.getElementById('calib-tap-area'),
                currentOffsetVal: document.getElementById('current-offset-val')
            };
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._resizeCanvas());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._resizeCanvas());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            const keyToLane = {
                'd': 0, 'D': 0,
                'f': 1, 'F': 1,
                'j': 2, 'J': 2,
                'k': 3, 'K': 3
            };

            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;

                if (this.isCalibrating) {
                    if (e.key === 'Escape') {
                        this.closeCalibration();
                        e.preventDefault();
                        return;
                    }
                    this.recordCalibrationTap();
                    return;
                }

                const isHelpOpen = this.dom.helpModal?.classList.contains('visible');
                const isCalibOpen = this.dom.calibrateModal?.classList.contains('visible');
                if (e.key === 'Escape') {
                    if (isHelpOpen) {
                        this.showHelp(false);
                        e.preventDefault();
                        return;
                    }
                    if (isCalibOpen) {
                        this.closeCalibration();
                        e.preventDefault();
                        return;
                    }
                }

                if (isHelpOpen || isCalibOpen) {
                    if (e.key === '?' || (isHelpOpen && (e.key === 'h' || e.key === 'H'))) {
                        this.showHelp(false);
                    }
                    return;
                }

                if (this.inSongSelect) {
                    if (e.key === 'c' || e.key === 'C') {
                        this.openCalibration();
                        return;
                    }
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this._startCountdownAndPlay(this.selectedTrackIdx);
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                        this.selectedTrackIdx = (this.selectedTrackIdx + TRACKS.length - 1) % TRACKS.length;
                        this._renderSongSelectionHub();
                    } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                        this.selectedTrackIdx = (this.selectedTrackIdx + 1) % TRACKS.length;
                        this._renderSongSelectionHub();
                    }
                    return;
                }

                if (this.isComplete || this.dom.victoryModal?.classList.contains('visible')) return;

                if (e.key === 'Escape') {
                    if (this.isPaused) {
                        this.resume();
                        e.preventDefault();
                        return;
                    }
                    this._openSongSelectHub();
                    e.preventDefault();
                    return;
                }

                if (this.isPaused) return;

                if (keyToLane[e.key] !== undefined) {
                    e.preventDefault();
                    if (e.repeat) return;
                    const lane = keyToLane[e.key];
                    this._triggerHit(lane);
                    this._setLaneActive(lane, true);
                } else if (e.key === 'r' || e.key === 'R') {
                    this.restart();
                } else if (e.key === 'c' || e.key === 'C') {
                    this.openCalibration();
                } else if (e.key === '?' || e.key === 'h' || e.key === 'H') {
                    this.showHelp(true);
                }
            });

            window.addEventListener('keyup', (e) => {
                if (keyToLane[e.key] !== undefined) {
                    const lane = keyToLane[e.key];
                    this._setLaneActive(lane, false);
                }
            });

            window.addEventListener('blur', () => {
                this._resetLanes();
            });

            // 底部 4 个触控打击垫
            this.dom.pads.forEach((pad, lane) => {
                if (!pad) return;
                const press = (evt) => {
                    evt.preventDefault();
                    evt.stopPropagation();
                    this._triggerHit(lane);
                    this._setLaneActive(lane, true);
                };
                const release = (evt) => {
                    evt.preventDefault();
                    this._setLaneActive(lane, false);
                };
                pad.addEventListener('pointerdown', press);
                pad.addEventListener('pointerup', release);
                pad.addEventListener('pointercancel', release);
                pad.addEventListener('pointerleave', release);
            });

            // 画布直接点击判定对应四分之一象限
            this.canvas.addEventListener('pointerdown', (e) => {
                if (this.inSongSelect) return;
                e.preventDefault();
                e.stopPropagation();
                const rect = this.canvas.getBoundingClientRect();
                const px = (e.clientX - rect.left) * (this.viewW / rect.width);
                const laneW = this.viewW / 4;
                const lane = Math.min(3, Math.max(0, Math.floor(px / laneW)));
                this._triggerHit(lane);
                this._setLaneActive(lane, true);
                setTimeout(() => this._setLaneActive(lane, false), 100);
            });

            // 选歌大厅交互
            if (this.dom.btnStartPlay) {
                this.dom.btnStartPlay.addEventListener('click', () => {
                    this._startCountdownAndPlay(this.selectedTrackIdx);
                });
            }

            if (this.dom.btnOpenSelect) {
                this.dom.btnOpenSelect.addEventListener('click', () => this._openSongSelectHub());
            }

            if (this.dom.hudTrackBtn) {
                this.dom.hudTrackBtn.addEventListener('click', () => this._openSongSelectHub());
            }

            if (this.dom.btnModalSelect) {
                this.dom.btnModalSelect.addEventListener('click', () => this._openSongSelectHub());
            }

            // 静音按键统一代理
            const toggleMute = () => {
                const muted = this.synth.toggleMute();
                if (this.dom.btnMute) this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
                if (this.dom.btnHubMute) this.dom.btnHubMute.textContent = muted ? '🔇' : '🔊';
            };
            if (this.dom.btnMute) this.dom.btnMute.addEventListener('click', toggleMute);
            if (this.dom.btnHubMute) this.dom.btnHubMute.addEventListener('click', toggleMute);

            // 音符下落流速调节按钮
            if (this.dom.btnSpeed) this.dom.btnSpeed.addEventListener('click', () => this.cycleSpeed());
            if (this.dom.btnHubSpeed) this.dom.btnHubSpeed.addEventListener('click', () => this.cycleSpeed());

            if (this.dom.btnHelp) this.dom.btnHelp.addEventListener('click', () => this.showHelp(true));
            if (this.dom.btnHubHelp) this.dom.btnHubHelp.addEventListener('click', () => this.showHelp(true));
            if (this.dom.btnCloseHelp) this.dom.btnCloseHelp.addEventListener('click', () => this.showHelp(false));

            if (this.dom.btnRestart) this.dom.btnRestart.addEventListener('click', () => this.restart());

            if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', () => this.resume());
            if (this.dom.btnHubCalibrate) this.dom.btnHubCalibrate.addEventListener('click', () => this.openCalibration());
            if (this.dom.btnCalibrate) this.dom.btnCalibrate.addEventListener('click', () => this.openCalibration());
            if (this.dom.btnCalibClose) this.dom.btnCalibClose.addEventListener('click', () => this.closeCalibration());
            if (this.dom.btnCalibStart) this.dom.btnCalibStart.addEventListener('click', () => this.startCalibrationSession());
            if (this.dom.calibTapArea) {
                this.dom.calibTapArea.addEventListener('pointerdown', (e) => {
                    e.preventDefault();
                    this.recordCalibrationTap();
                });
            }

            if (this.dom.btnNextModal) {
                this.dom.btnNextModal.addEventListener('click', () => {
                    this._hideModals();
                    this.switchTrack(this.currentTrackIdx + 1);
                });
            }

            // 任意处首击唤醒试听机制 (避让卡片与按钮点击，避免 pointerdown 重建 DOM 吞掉首击)
            const handleFirstGesture = (evt) => {
                if (evt && evt.target && evt.target.closest && evt.target.closest('.song-card, button, a')) {
                    return;
                }
                if (this.inSongSelect && !this.synth.isMusicPlaying && !this.synth.muted) {
                    const track = TRACKS[this.selectedTrackIdx];
                    if (track) {
                        this.synth.playMusic(track.src, track.bpm);
                        this._renderSongSelectionHub();
                    }
                }
            };
            window.addEventListener('pointerdown', handleFirstGesture, { once: true });
        }

        cycleSpeed() {
            const idx = SPEED_OPTIONS.indexOf(this.speedMult);
            this.speedMult = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
            window.SafeStorage.set('echo-beats_speed_mult', this.speedMult);
            this._updateSpeedButtons();
            this.synth.playHit(true, 1);
            const label = this.speedMult === 0.8 ? '新手慢速' : (this.speedMult === 1.0 ? '标准流速' : (this.speedMult === 1.25 ? '进阶高速' : '大佬极速'));
            this.bridge.toast(`⚡ 音符流速: ${this.speedMult}x (${label})`, this.speedMult >= 1.25 ? 'violet' : 'cyan', 1500);
        }

        _updateSpeedButtons() {
            const text = `${this.speedMult}x`;
            [this.dom.btnSpeed, this.dom.btnHubSpeed].forEach(btn => {
                if (!btn) return;
                btn.textContent = text;
                btn.classList.toggle('slow', this.speedMult < 1.0);
                btn.classList.toggle('fast', this.speedMult > 1.0);
            });
        }

        _syncHubMeta() {
            let bestScore = this.bridge.getHighScore();
            let clearedTracks = 0;
            let bestAcc = 0;
            let bestRank = '-';
            TRACKS.forEach(track => {
                const rec = window.SafeStorage.get(`echo_beats_track_${track.id}`, null);
                if (rec && Number(rec.score) > 0) {
                    clearedTracks++;
                    bestScore = Math.max(bestScore, Number(rec.score) || 0);
                    bestAcc = Math.max(bestAcc, Number(rec.acc) || 0);
                    if ((RANK_WEIGHT[rec.rank] || 0) > (RANK_WEIGHT[bestRank] || 0)) {
                        bestRank = rec.rank;
                    }
                }
            });
            this.bridge.updateMeta({
                bestScore: bestScore,
                clearedLevels: clearedTracks,
                totalLevels: TRACKS.length,
                bestAcc: Number(bestAcc.toFixed(1)),
                bestRank: bestRank
            });
        }

        /**
         * 渲染选歌大厅卡片列表
         */
        _renderSongSelectionHub() {
            if (!this.dom.songListContainer) return;
            this.dom.songListContainer.innerHTML = '';

            TRACKS.forEach((track, idx) => {
                const isSelected = (idx === this.selectedTrackIdx);
                const isPlayingThis = (isSelected && this.synth.isMusicPlaying);
                const record = window.SafeStorage.get(`echo_beats_track_${track.id}`, { score: 0, rank: '-', acc: 0 });
                const hasRecord = Number(record.score) > 0;
                const rankColor = (record.rank === 'SSS' || record.rank === 'SS')
                    ? '#fbbf24'
                    : (record.rank === 'S' || record.rank === 'A' ? '#00f0ff' : (record.rank === 'B' ? '#34d399' : '#64748b'));

                const card = document.createElement('div');
                card.className = `song-card ${isSelected ? 'selected' : ''} ${isPlayingThis ? 'playing' : ''}`;
                card.dataset.idx = idx;

                const statusTag = isPlayingThis
                    ? `<span class="playing-pulse-badge">🔊 正在试听原声</span>`
                    : (isSelected
                        ? `<span class="tag-badge" style="background: rgba(236,72,153,0.25); color: #ec4899; border: 1px solid #ec4899;">已选定 (点击试听)</span>`
                        : `<span class="tag-badge" style="opacity: 0.65;">点击挑选试听</span>`);

                card.innerHTML = `
                    <div class="song-card-header">
                        <div>
                            <div class="song-card-title">${track.title}</div>
                            <div class="song-card-subtitle">${track.subtitle}</div>
                        </div>
                        <div style="text-align: right; flex-shrink: 0; margin-left: 8px;">
                            <div style="font-size: 1.15rem; font-weight: 900; color: ${rankColor}; line-height: 1.1;">
                                ${hasRecord && record.rank !== '-' ? record.rank : '--'}
                            </div>
                            <div style="font-size: 0.62rem; color: var(--text-secondary); margin-top: 2px;">
                                ${hasRecord ? '最佳评级' : '待挑战'}
                            </div>
                        </div>
                    </div>
                    <div class="song-card-tags">
                        <span class="tag-badge tag-bpm">BPM ${track.bpm}</span>
                        <span class="tag-badge tag-diff">${track.difficulty}</span>
                        <span class="tag-badge" style="background: rgba(255,255,255,0.08); color: #cbd5e1;">时值 ${track.durationSec}s</span>
                        ${statusTag}
                    </div>
                    <div class="song-card-record">
                        <span>最高得分: <strong>${hasRecord ? record.score : 0}</strong></span>
                        <span>最高准度: <strong>${hasRecord ? `${record.acc}%` : '--'}</strong></span>
                    </div>
                `;

                card.addEventListener('click', () => {
                    const wasSelected = (this.selectedTrackIdx === idx);
                    this.selectedTrackIdx = idx;

                    if (wasSelected && this.synth.isMusicPlaying) {
                        // 再次点击正在试听的卡片：暂停试听
                        this.synth.pauseMusic();
                    } else {
                        // 播放对应原声音轨
                        this.synth.playMusic(
                            track.src,
                            track.bpm,
                            () => {
                                if (this.inSongSelect) {
                                    // 试听结束自动重新播放，维持大厅动感氛围
                                    this.synth.playMusic(track.src, track.bpm);
                                }
                            },
                            () => {
                                if (this.inSongSelect) this._renderSongSelectionHub();
                            }
                        );
                    }
                    this._renderSongSelectionHub();
                });

                this.dom.songListContainer.appendChild(card);
            });
        }

        _openSongSelectHub() {
            clearInterval(this._countdownTimer);
            this._countdownTimer = null;
            clearTimeout(this._victoryTimer);
            this._victoryTimer = null;
            this._pausedByHelp = false;
            this.pausedSongTimeMs = null;
            this._resetLanes();
            if (this.dom.countdownOverlay) this.dom.countdownOverlay.classList.remove('visible');
            this.synth.stopMusic();
            this.isPlaying = false;
            this.isPaused = false;
            this.inSongSelect = true;
            this._hideModals();

            if (this.dom.songSelectScreen) {
                this.dom.songSelectScreen.classList.remove('hidden');
            }
            this._renderSongSelectionHub();
        }

        _startCountdownAndPlay(idx) {
            clearInterval(this._countdownTimer);
            this._countdownTimer = null;
            clearTimeout(this._victoryTimer);
            this._victoryTimer = null;
            this._pausedByHelp = false;
            if (idx < 0) idx = 0;
            if (idx >= TRACKS.length) idx = TRACKS.length - 1;
            this.currentTrackIdx = idx;
            this.selectedTrackIdx = idx;
            const track = TRACKS[idx];

            this.inSongSelect = false;
            if (this.dom.songSelectScreen) {
                this.dom.songSelectScreen.classList.add('hidden');
            }

            this.score = 0;
            this.combo = 0;
            this.maxCombo = 0;
            this.stats = { perfect: 0, great: 0, miss: 0 };
            this.isComplete = false;
            this.isPaused = false;
            this.pausedSongTimeMs = null;
            this._lastEmittedScore = -1;
            this._resetLanes();
            this.particles = [];
            this.floatingTexts = [];
            this.hitRipples = [];
            this.laneGlow = [0, 0, 0, 0];

            // 生成与歌曲真实节拍严格锁定的音乐谱面
            this._generateMusicalChart(track);
            this._resizeCanvas();
            this._updateHUD();
            this._hideModals();

            // 核心：在玩家点击事件上下文中立即播放真实 MP3，彻底杜绝浏览器 Autoplay 拦截！
            this.songStartTime = performance.now();
            this.isPlaying = true;
            this.synth.playMusic(track.src, track.bpm, () => {
                this._handleTrackComplete();
            });

            this.bridge.saveProgress({ track: this.currentTrackIdx });

            // 视觉 3-2-1 倒计时发令覆盖层
            if (this.dom.countdownOverlay && this.dom.countdownNum) {
                this.dom.countdownOverlay.classList.add('visible');
                this._countdownCount = 3;
                this.dom.countdownNum.textContent = this._countdownCount;
                this.synth.playHit(false, 0);
                this._runCountdownLoop();
            }
        }

        _runCountdownLoop() {
            clearInterval(this._countdownTimer);
            this._countdownTimer = setInterval(() => {
                if (this.isPaused || this.isComplete || this.inSongSelect) return;
                this._countdownCount--;
                if (this._countdownCount > 0) {
                    this.dom.countdownNum.textContent = this._countdownCount;
                    this.synth.playHit(false, 3 - this._countdownCount);
                } else if (this._countdownCount === 0) {
                    this.dom.countdownNum.textContent = 'GO!';
                    this.synth.playHit(true, 3);
                } else {
                    clearInterval(this._countdownTimer);
                    this._countdownTimer = null;
                    this.dom.countdownOverlay?.classList.remove('visible');
                }
            }, 380);
        }

        _setLaneActive(lane, active) {
            this.laneActive[lane] = active;
            if (active) {
                this.laneGlow[lane] = 1.0;
            }
            if (this.dom.pads[lane]) {
                if (active) this.dom.pads[lane].classList.add('active');
                else this.dom.pads[lane].classList.remove('active');
            }
        }

        _startTrack(idx) {
            this._startCountdownAndPlay(idx);
        }

        /**
         * 严格依节拍律动与真实 MP3 波形打击点编排谱面
         */
        _generateMusicalChart(track) {
            // 优先加载从真实 MP3 提取的高精度波形鼓点打击谱面
            if (window.RAW_BEATMAPS && window.RAW_BEATMAPS[track.id]) {
                this.notes = window.RAW_BEATMAPS[track.id].map(n => ({
                    lane: n.lane,
                    timeMs: n.timeMs,
                    hit: false,
                    missed: false
                }));
                return;
            }

            this.notes = [];
            const beatSec = 60 / track.bpm;
            const totalBeats = Math.floor(track.durationSec / beatSec);

            // 前 4 拍对应 3-2-1-GO 发令期 (约 1.6~2 秒)，从第 4 拍开始落下击打音符
            let prevLane = 1;
            for (let b = 4; b < totalBeats; b++) {
                const timeMs = b * beatSec * 1000;
                const measure = Math.floor(b / 4);
                const beatInMeasure = b % 4;

                // 1. 前奏区 (0 ~ 4 小节)
                if (measure < 4) {
                    if (beatInMeasure === 0 || beatInMeasure === 2) {
                        const lane = (beatInMeasure === 0) ? 0 : 3;
                        this.notes.push({ lane, timeMs, hit: false, missed: false });
                    }
                }
                // 2. 主歌段 (4 ~ 12 小节)
                else if (measure < 12) {
                    let lane = (prevLane + (b % 3 === 0 ? 2 : 1)) % 4;
                    this.notes.push({ lane, timeMs, hit: false, missed: false });
                    prevLane = lane;

                    if (beatInMeasure === 2) {
                        this.notes.push({
                            lane: (lane + 2) % 4,
                            timeMs: timeMs + (beatSec * 0.5) * 1000,
                            hit: false,
                            missed: false
                        });
                    }
                }
                // 3. 副歌预备 (12 ~ 16 小节)
                else if (measure < 16) {
                    const lane = (b % 4);
                    this.notes.push({ lane, timeMs, hit: false, missed: false });
                    if (b % 2 === 1) {
                        this.notes.push({
                            lane: (3 - lane),
                            timeMs: timeMs + (beatSec * 0.5) * 1000,
                            hit: false,
                            missed: false
                        });
                    }
                }
                // 4. 极意高潮段 (16 小节至结束)
                else {
                    const lane = (b % 2 === 0) ? (b % 4) : ((prevLane + 1) % 4);
                    this.notes.push({ lane, timeMs, hit: false, missed: false });
                    prevLane = lane;

                    if (beatInMeasure === 0 || beatInMeasure === 2) {
                        const oppLane = (lane + 2) % 4;
                        this.notes.push({ lane: oppLane, timeMs, hit: false, missed: false });
                    } else if (beatInMeasure === 3) {
                        this.notes.push({
                            lane: (lane + 1) % 4,
                            timeMs: timeMs + (beatSec * 0.5) * 1000,
                            hit: false,
                            missed: false
                        });
                    }
                }
            }

            this.notes.sort((a, b) => a.timeMs - b.timeMs);
        }

        _triggerHit(lane) {
            if (!this.isPlaying || this.isPaused || this.isComplete) return;

            const currentSongTimeMs = this._getCurrentSongTimeMs();

            let bestNote = null;
            let minDiff = Infinity;

            for (let i = 0; i < this.notes.length; i++) {
                const n = this.notes[i];
                if (n.lane === lane && !n.hit && !n.missed) {
                    const diff = Math.abs(n.timeMs - currentSongTimeMs);
                    if (diff < minDiff) {
                        minDiff = diff;
                        bestNote = n;
                    }
                }
            }

            if (bestNote && minDiff <= 125) {
                bestNote.hit = true;
                const isPerfect = (minDiff <= 45);
                const signedDiff = currentSongTimeMs - bestNote.timeMs;

                if (isPerfect) {
                    this.stats.perfect++;
                    this.combo++;
                    this.score += Math.round(100 * (1 + Math.min(this.combo, 50) * 0.05));
                    this._spawnHitFeedback(lane, 'PERFECT', '#00f0ff');
                    this.synth.playHit(true, lane, this.combo);
                } else {
                    this.stats.great++;
                    this.combo++;
                    this.score += Math.round(60 * (1 + Math.min(this.combo, 50) * 0.03));
                    const timingSub = signedDiff < 0 ? 'EARLY' : 'LATE';
                    this._spawnHitFeedback(lane, 'GREAT', '#fbbf24', timingSub);
                    this.synth.playHit(false, lane, this.combo);
                }

                if (this.combo > this.maxCombo) this.maxCombo = this.combo;
                this.bridge.vibrate(isPerfect ? 16 : 26);
                this._shakeScreen(isPerfect ? 2.6 : 1.6, 75);

                // 连击里程碑 20 / 50 / 100 触发霓虹爆发、音效与轻量震动反馈
                if (this.combo === 20 || this.combo === 50 || this.combo === 100) {
                    const tierLabel = this.combo === 100
                        ? '👑 100 COMBO OVERDRIVE!'
                        : (this.combo === 50 ? '⚡ 50 COMBO FEVER!' : '🔥 20 COMBO!');
                    const tierColor = this.combo === 100 ? '#fbbf24' : (this.combo === 50 ? '#c084fc' : '#00f0ff');
                    this.synth.playMilestone(this.combo);
                    this.floatingTexts.push({
                        text: tierLabel,
                        color: tierColor,
                        x: this.viewW / 2,
                        y: this.viewH * 0.42,
                        vy: -0.9,
                        alpha: 1.0,
                        age: 0,
                        duration: 1.15,
                        fontSize: 22,
                        isMilestone: true
                    });
                    for (let k = 0; k < 4; k++) {
                        this.hitRipples.push({
                            x: (k + 0.5) * (this.viewW / 4),
                            y: this.viewH * 0.88,
                            radius: 10,
                            maxRadius: (this.viewW / 4) * 0.85,
                            alpha: 0.9,
                            color: tierColor
                        });
                    }
                    this.bridge.shake(3.2, 130);
                    this.bridge.vibrate([15, 22, 15]);
                }
            } else {
                this.synth.playHit(false, lane, 0);
            }

            this._updateHUD();
        }

        _getCurrentSongTimeMs() {
            if (this.isPaused && this.pausedSongTimeMs !== null) {
                return this.pausedSongTimeMs;
            }
            const musicTime = this.synth.getMusicTimeMs();
            let rawTime;
            if (musicTime !== null) {
                rawTime = musicTime;
                // 保持 fallback 时钟与真实音频时钟同步，防止切出/卡顿跳变
                this.songStartTime = performance.now() - musicTime;
            } else {
                rawTime = Math.max(0, performance.now() - this.songStartTime);
            }
            return rawTime - (this.inputOffsetMs || 0);
        }

        _spawnHitFeedback(lane, text, color, subText = '') {
            const laneW = this.viewW / 4;
            const cx = lane * laneW + laneW / 2;
            const cy = this.viewH * 0.88;
            const isMiss = (text === 'MISS');

            this.floatingTexts.push({
                text,
                subText,
                color,
                x: cx,
                y: cy - 28,
                vy: isMiss ? -0.9 : -1.5,
                alpha: 1.0,
                age: 0,
                duration: isMiss ? 0.55 : 0.65,
                fontSize: text === 'PERFECT' ? 23 : 20,
                isMilestone: false
            });

            if (!isMiss) {
                this.hitRipples.push({
                    x: cx,
                    y: cy,
                    radius: laneW * 0.16,
                    maxRadius: laneW * (text === 'PERFECT' ? 0.72 : 0.55),
                    alpha: 0.95,
                    color
                });
            }

            const pCount = text === 'PERFECT' ? 16 : (isMiss ? 6 : 11);
            for (let i = 0; i < pCount; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 2.0 + Math.random() * 5.5;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 1.2,
                    color: color,
                    size: 2.5 + Math.random() * 3.5,
                    alpha: 1.0,
                    decay: 0.022 + Math.random() * 0.028
                });
            }
        }

        _shakeScreen(intensity, durationMs) {
            this.shake = {
                intensity,
                duration: durationMs,
                startTime: performance.now()
            };
        }

        _resizeCanvas() {
            const container = this.canvas.parentElement;
            if (!container) return;
            const w = Math.max(160, container.clientWidth);
            const h = Math.max(160, container.clientHeight);
            const dpr = Math.min(window.devicePixelRatio || 1, 2);

            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
            this.canvas.style.width = `${w}px`;
            this.canvas.style.height = `${h}px`;
            this.viewW = w;
            this.viewH = h;

            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        _updateHUD() {
            const track = TRACKS[this.currentTrackIdx];
            if (this.dom.trackVal) {
                this.dom.trackVal.textContent = track.title;
            }
            if (this.dom.comboVal) {
                this.dom.comboVal.textContent = this.combo;
                this.dom.comboVal.style.color = this.combo >= 50 ? '#c084fc' : (this.combo > 20 ? '#fbbf24' : '#00f0ff');
            }
            if (this.dom.accVal) {
                const totalNotes = this.stats.perfect + this.stats.great + this.stats.miss;
                const acc = totalNotes > 0
                    ? (((this.stats.perfect * 100) + (this.stats.great * 65)) / (totalNotes * 100) * 100).toFixed(1)
                    : '100.0';
                this.dom.accVal.textContent = `${acc}%`;
            }
            if (this.dom.scoreVal) {
                this.dom.scoreVal.textContent = this.score;
            }
            if (this.score !== this._lastEmittedScore) {
                this._lastEmittedScore = this.score;
                const best = Math.max(this.score, this.bridge.getHighScore());
                this.bridge.emit('SCORE_UPDATE', {
                    current: this.score,
                    best,
                    score: this.score,
                    highScore: best
                });
            }
        }

        _hideModals() {
            if (this.dom.victoryModal) this.dom.victoryModal.classList.remove('visible');
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('active');
            if (this.dom.calibrateModal) this.dom.calibrateModal.classList.remove('visible');
        }

        openCalibration() {
            if (this.inSongSelect && this.synth.isMusicPlaying) {
                this._pausedPreviewForCalib = true;
                this.synth.pauseMusic();
            } else if (this.isPlaying && !this.isPaused && !this.isComplete) {
                this.pausedSongTimeMs = this._getCurrentSongTimeMs();
                this.isPaused = true;
                this.pausedTime = performance.now();
                this._pausedByCalib = true;
                this._resetLanes();
                if (this._countdownTimer) {
                    clearInterval(this._countdownTimer);
                    this._countdownTimer = null;
                }
                this.synth.pauseMusic();
            }
            if (this.dom.currentOffsetVal) {
                this.dom.currentOffsetVal.textContent = (this.inputOffsetMs >= 0 ? `+${this.inputOffsetMs}` : `${this.inputOffsetMs}`);
            }
            if (this.dom.calibProgress) {
                this.dom.calibProgress.textContent = '准备就绪';
            }
            if (this.dom.calibrateModal) {
                this.dom.calibrateModal.classList.add('visible');
            }
        }

        closeCalibration() {
            if (this.calibTimer) clearTimeout(this.calibTimer);
            if (this._calibFinishTimer) clearTimeout(this._calibFinishTimer);
            this._calibFinishTimer = null;
            this.isCalibrating = false;
            if (this.dom.calibrateModal) {
                this.dom.calibrateModal.classList.remove('visible');
            }
            if (this._pausedPreviewForCalib) {
                this._pausedPreviewForCalib = false;
                if (this.inSongSelect) this.synth.resumeMusic();
            }
            if (this._pausedByCalib) {
                this._pausedByCalib = false;
                if (this.isPlaying && this.isPaused && !this.dom.pauseModal?.classList.contains('active')) {
                    this.resume();
                }
            }
        }

        startCalibrationSession() {
            if (this.calibTimer) clearTimeout(this.calibTimer);
            if (this._calibFinishTimer) clearTimeout(this._calibFinishTimer);
            this._calibFinishTimer = null;
            this.isCalibrating = true;
            this.calibClicks = [];
            this.calibTaps = [];
            let beatCount = 0;
            const totalBeats = 8;
            const intervalMs = 600; // 100 BPM

            if (this.dom.calibProgress) {
                this.dom.calibProgress.textContent = `节拍即将开始...`;
            }

            // 预热 600ms 后打出第一拍
            this.calibTimer = setTimeout(() => {
                if (!this.isCalibrating) return;

                const fireBeat = () => {
                    if (!this.isCalibrating) return;
                    beatCount++;
                    const clickTime = performance.now();
                    this.calibClicks.push(clickTime);

                    // 奏响清脆校准节拍音
                    this.synth.playHit(true, 1);
                    this.bridge.vibrate(15);

                    if (this.dom.calibProgress) {
                        this.dom.calibProgress.textContent = `节拍 [ ${beatCount} / ${totalBeats} ] 敲击!`;
                    }
                    if (this.dom.calibTapArea) {
                        this.dom.calibTapArea.style.borderColor = '#00f0ff';
                        this.dom.calibTapArea.style.background = 'rgba(0, 240, 255, 0.25)';
                        setTimeout(() => {
                            if (this.dom.calibTapArea) {
                                this.dom.calibTapArea.style.borderColor = 'rgba(0, 240, 255, 0.4)';
                                this.dom.calibTapArea.style.background = 'rgba(0, 240, 255, 0.05)';
                            }
                        }, 120);
                    }

                    if (beatCount >= totalBeats) {
                        this._calibFinishTimer = setTimeout(() => {
                            this._calibFinishTimer = null;
                            this.finishCalibrationSession();
                        }, 800);
                    } else {
                        this.calibTimer = setTimeout(fireBeat, intervalMs);
                    }
                };

                fireBeat();
            }, 600);
        }

        recordCalibrationTap() {
            if (!this.isCalibrating) return;
            const tapTime = performance.now();
            this.calibTaps.push(tapTime);

            if (this.dom.calibTapArea) {
                this.dom.calibTapArea.style.transform = 'scale(0.97)';
                setTimeout(() => {
                    if (this.dom.calibTapArea) this.dom.calibTapArea.style.transform = '';
                }, 80);
            }
        }

        finishCalibrationSession() {
            this.isCalibrating = false;
            if (this.calibClicks.length === 0 || this.calibTaps.length === 0) {
                if (this.dom.calibProgress) {
                    this.dom.calibProgress.textContent = '未检测到有效敲击，请重试';
                }
                return;
            }

            const diffs = [];
            for (const tap of this.calibTaps) {
                let closestDist = Infinity;
                let closestDiff = 0;
                for (const click of this.calibClicks) {
                    const diff = tap - click;
                    if (Math.abs(diff) < closestDist && Math.abs(diff) < 400) {
                        closestDist = Math.abs(diff);
                        closestDiff = diff;
                    }
                }
                if (closestDist !== Infinity) {
                    diffs.push(closestDiff);
                }
            }

            if (diffs.length >= 3) {
                diffs.sort((a, b) => a - b);
                const median = Math.round(diffs[diffs.length >> 1]);
                this.inputOffsetMs = median;
                window.SafeStorage.set('echo-beats_offset_ms', this.inputOffsetMs);

                if (this.dom.calibProgress) {
                    this.dom.calibProgress.textContent = `校准完成！建议偏移: ${median >= 0 ? `+${median}` : median} ms`;
                }
                if (this.dom.currentOffsetVal) {
                    this.dom.currentOffsetVal.textContent = (median >= 0 ? `+${median}` : `${median}`);
                }
            } else {
                if (this.dom.calibProgress) {
                    this.dom.calibProgress.textContent = '有效击打数据不足，请重新跟随节奏点击';
                }
            }
        }

        showHelp(show = true) {
            if (!this.dom.helpModal) return;
            if (show) {
                if (this.isPlaying && !this.isPaused && !this.isComplete) {
                    this.pausedSongTimeMs = this._getCurrentSongTimeMs();
                    this.isPaused = true;
                    this.pausedTime = performance.now();
                    this._pausedByHelp = true;
                    this._resetLanes();
                    if (this._countdownTimer) {
                        clearInterval(this._countdownTimer);
                        this._countdownTimer = null;
                    }
                    this.synth.pauseMusic();
                }
                this.dom.helpModal.classList.add('visible');
            } else {
                this.dom.helpModal.classList.remove('visible');
                if (this._pausedByHelp) {
                    this._pausedByHelp = false;
                    if (this.isPaused && !this.dom.pauseModal?.classList.contains('active')) {
                        this.resume();
                    }
                }
            }
        }

        closeHelp() {
            this.showHelp(false);
        }

        _handleTrackComplete() {
            if (this.isComplete) return;
            this.isComplete = true;
            this.isPlaying = false;
            this.synth.stopMusic();

            const track = TRACKS[this.currentTrackIdx];
            const total = this.stats.perfect + this.stats.great + this.stats.miss;
            const acc = total > 0 ? (((this.stats.perfect * 100) + (this.stats.great * 65)) / (total * 100) * 100) : 0;

            let stars = 1;
            let rank = 'B';
            let title = '功德圆满';
            if (acc >= 94 || (this.stats.miss === 0 && acc >= 90)) {
                stars = 3;
                rank = this.stats.miss === 0 ? 'SSS' : 'SS';
                title = '极意破晓';
                this.synth.playFullCombo();
            } else if (acc >= 80) {
                stars = 2;
                rank = 'S';
                title = '声动九霄';
            }

            this.bridge.recordScore(this.score);

            // 保存单曲最佳纪录（分项保留最高分、最高准度与最高评级）
            const prev = window.SafeStorage.get(`echo_beats_track_${track.id}`, { score: 0, rank: '-', acc: 0 });
            const bestTrackScore = Math.max(Number(prev.score) || 0, this.score);
            const bestTrackAcc = Math.max(Number(prev.acc) || 0, acc);
            const bestTrackRank = (RANK_WEIGHT[rank] || 0) >= (RANK_WEIGHT[prev.rank] || 0) ? rank : prev.rank;
            window.SafeStorage.set(`echo_beats_track_${track.id}`, {
                score: bestTrackScore,
                rank: bestTrackRank,
                acc: bestTrackAcc.toFixed(1)
            });
            this._syncHubMeta();

            const payload = {
                track: track.title,
                score: this.score,
                acc: acc.toFixed(1),
                maxCombo: this.maxCombo,
                stars: stars,
                rank: rank,
                totalLevels: TRACKS.length
            };
            this.bridge.emit('LEVEL_COMPLETE', payload);

            const textEl = document.getElementById('victory-stat-text');
            if (textEl) {
                const starStr = '⭐'.repeat(stars);
                textEl.innerHTML = `
                    <div style="font-size: 32px; margin-bottom: 8px; filter: drop-shadow(0 0 12px #fbbf24); letter-spacing: 6px;">${starStr}</div>
                    <div style="font-size: 26px; color: #00f0ff; font-weight: 800; margin-bottom: 4px;">RANK ${rank}</div>
                    <div style="font-size: 14px; color: #fbbf24; font-weight: bold; margin-bottom: 12px;">[ ${title} ]</div>
                    曲目: <strong>${track.title}</strong><br>
                    终局得分: <strong>${this.score}</strong> | 准度: <strong>${acc.toFixed(1)}%</strong><br>
                    最大连击: <strong>${this.maxCombo}</strong> | PERFECT: <strong>${this.stats.perfect}</strong>
                `;
            }

            clearTimeout(this._victoryTimer);
            this._victoryTimer = setTimeout(() => {
                this._victoryTimer = null;
                if (this.isComplete && this.dom.victoryModal) this.dom.victoryModal.classList.add('visible');
            }, 600);
        }

        // 动画渲染主循环
        animLoop(timestamp) {
            const dt = Math.min((timestamp - this.lastFrameTime) / 1000, 0.1);
            this.lastFrameTime = timestamp;

            if (this.isPlaying && !this.isPaused && !this.isComplete) {
                this._updateGameLogic();
            }

            this._render(dt);
            requestAnimationFrame(this.animLoop);
        }

        _updateGameLogic() {
            const songTimeMs = this._getCurrentSongTimeMs();
            const track = TRACKS[this.currentTrackIdx];

            for (let i = 0; i < this.notes.length; i++) {
                const n = this.notes[i];
                if (!n.hit && !n.missed) {
                    if (songTimeMs - n.timeMs > 130) {
                        n.missed = true;
                        this.stats.miss++;
                        this.combo = 0;
                        this._spawnHitFeedback(n.lane, 'MISS', '#f43f5e');
                        this.synth.playMiss();
                        this._updateHUD();
                    }
                }
            }

            if (songTimeMs >= track.durationSec * 1000) {
                this._handleTrackComplete();
            }
        }

        _render(dt) {
            const ctx = this.ctx;
            const w = this.viewW;
            const h = this.viewH;

            ctx.clearRect(0, 0, w, h);

            ctx.save();
            const now = performance.now();
            if (now - this.shake.startTime < this.shake.duration) {
                const progress = (now - this.shake.startTime) / this.shake.duration;
                const curIntensity = this.shake.intensity * (1 - progress);
                const ox = (Math.random() - 0.5) * curIntensity * 2;
                const oy = (Math.random() - 0.5) * curIntensity * 2;
                ctx.translate(ox, oy);
            }

            this._renderAudioSpectrum(ctx, w, h);
            this._renderBeatGrid(ctx, w, h);
            this._renderLanes(ctx, w, h, dt);
            this._renderNotes(ctx, w, h);
            this._renderJudgeLine(ctx, w, h);
            this._renderEffects(ctx, dt);
            this._renderProgressBar(ctx, w);
            this._renderComboBorder(ctx, w, h, now);

            ctx.restore();
        }

        _renderBeatGrid(ctx, w, h) {
            if (!this.isPlaying) return;
            const track = TRACKS[this.currentTrackIdx];
            const songTimeMs = this._getCurrentSongTimeMs();
            const beatMs = (60 / track.bpm) * 1000;
            const speed = track.speed * this.speedMult;
            const judgeY = h * 0.88;
            const visibleMs = (judgeY + 40) / speed * 1000;
            const firstBeat = Math.max(0, Math.floor((songTimeMs - 100) / beatMs));
            const lastBeat = Math.ceil((songTimeMs + visibleMs) / beatMs);

            ctx.save();
            for (let b = firstBeat; b <= lastBeat; b++) {
                const bt = b * beatMs;
                const y = judgeY - ((bt - songTimeMs) / 1000) * speed;
                if (y < 0 || y > h) continue;
                const isMeasure = (b % 4 === 0);
                ctx.strokeStyle = isMeasure ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.045)';
                ctx.lineWidth = isMeasure ? 1.4 : 1;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
                ctx.stroke();
            }
            ctx.restore();
        }

        _renderProgressBar(ctx, w) {
            if (!this.isPlaying && !this.isComplete) return;
            const track = TRACKS[this.currentTrackIdx];
            const songTimeMs = this._getCurrentSongTimeMs();
            const progress = Math.max(0, Math.min(1, songTimeMs / (track.durationSec * 1000)));
            ctx.save();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(0, 0, w, 3);
            ctx.fillStyle = track.themeColor || '#00f0ff';
            ctx.shadowColor = track.themeColor || '#00f0ff';
            ctx.shadowBlur = 8;
            ctx.fillRect(0, 0, w * progress, 3);
            ctx.restore();
        }

        _renderComboBorder(ctx, w, h, now) {
            if (!this.isPlaying || this.combo < 20) return;
            // 20 / 50 / 100 连击触发全轨道霓虹边框柔和呼吸光效（频率 ~1.4Hz，安全舒适）
            const breath = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.0085));
            let color = '#00f0ff';
            let lineW = 3;
            if (this.combo >= 100) {
                color = '#fbbf24';
                lineW = 4.5;
            } else if (this.combo >= 50) {
                color = '#c084fc';
                lineW = 3.8;
            }

            ctx.save();
            ctx.globalAlpha = 0.35 + breath * 0.55;
            ctx.strokeStyle = color;
            ctx.lineWidth = lineW;
            ctx.shadowColor = color;
            ctx.shadowBlur = 16 + breath * 10;
            ctx.strokeRect(lineW * 0.5, lineW * 0.5, w - lineW, h - lineW);
            ctx.restore();
        }

        _renderAudioSpectrum(ctx, w, h) {
            const spectrum = this.synth.getAudioSpectrum();
            if (!spectrum) return;

            const barCount = 28;
            const barWidth = w / barCount;
            const maxH = h * 0.35;

            ctx.save();
            for (let i = 0; i < barCount; i++) {
                const val = spectrum[i % spectrum.length] / 255;
                const barH = val * maxH;
                const x = i * barWidth;
                const y = h - barH;

                const grad = ctx.createLinearGradient(0, y, 0, h);
                grad.addColorStop(0, 'rgba(0, 240, 255, 0.28)');
                grad.addColorStop(1, 'rgba(168, 85, 247, 0.02)');

                ctx.fillStyle = grad;
                ctx.fillRect(x + 1, y, barWidth - 2, barH);
            }
            ctx.restore();
        }

        _renderLanes(ctx, w, h, dt = 0.016) {
            const laneW = w / 4;
            const judgeY = h * 0.88;
            for (let i = 0; i < 4; i++) {
                const x = i * laneW;
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
                ctx.stroke();

                // 更新柔光光柱衰减
                if (this.laneActive[i]) {
                    this.laneGlow[i] = Math.min(1, this.laneGlow[i] + dt * 14);
                } else if (this.laneGlow[i] > 0) {
                    this.laneGlow[i] = Math.max(0, this.laneGlow[i] - dt * 5.2);
                }

                const glow = this.laneGlow[i];
                if (glow > 0.01) {
                    const laneCfg = LANES[i];
                    const beamTop = Math.max(0, judgeY - h * (0.58 + glow * 0.24));

                    ctx.save();
                    // 轨道全宽柔光霓虹光柱
                    const grad = ctx.createLinearGradient(0, beamTop, 0, h);
                    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
                    grad.addColorStop(0.55, laneCfg.color);
                    grad.addColorStop(1, laneCfg.glow);
                    ctx.globalAlpha = glow * 0.28;
                    ctx.fillStyle = grad;
                    ctx.fillRect(x + 1, beamTop, laneW - 2, h - beamTop);

                    // 中心高亮光束脊线
                    const coreW = laneW * 0.26;
                    const coreGrad = ctx.createLinearGradient(0, beamTop + h * 0.14, 0, judgeY);
                    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
                    coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
                    ctx.globalAlpha = glow * 0.45;
                    ctx.fillStyle = coreGrad;
                    ctx.fillRect(x + (laneW - coreW) / 2, beamTop + h * 0.14, coreW, judgeY - (beamTop + h * 0.14));

                    // 判定点霓虹垫光
                    ctx.globalAlpha = glow * 0.9;
                    ctx.fillStyle = laneCfg.glow;
                    ctx.shadowColor = laneCfg.color;
                    ctx.shadowBlur = 16;
                    ctx.fillRect(x + 4, judgeY - 3, laneW - 8, 6);
                    ctx.restore();
                }
            }
        }

        _renderNotes(ctx, w, h) {
            const songTimeMs = this._getCurrentSongTimeMs();
            const track = TRACKS[this.currentTrackIdx];
            const speed = track.speed * this.speedMult;
            const judgeY = h * 0.88;
            const laneW = w / 4;

            // 先收集可见音符，为同时落下的双押/和弦音符绘制发光连线
            const visible = [];
            for (let i = 0; i < this.notes.length; i++) {
                const n = this.notes[i];
                if (n.hit || n.missed) continue;

                const timeDiffSec = (n.timeMs - songTimeMs) / 1000;
                const y = judgeY - timeDiffSec * speed;
                if (y < -40 || y > h + 40) continue;
                visible.push({ n, y, timeDiffSec });
            }

            // 同拍多键连接光条
            ctx.save();
            for (let i = 0; i < visible.length; i++) {
                for (let j = i + 1; j < visible.length; j++) {
                    if (Math.abs(visible[i].n.timeMs - visible[j].n.timeMs) <= 8) {
                        const x1 = (visible[i].n.lane + 0.5) * laneW;
                        const x2 = (visible[j].n.lane + 0.5) * laneW;
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(x1, visible[i].y);
                        ctx.lineTo(x2, visible[j].y);
                        ctx.stroke();
                    }
                }
            }
            ctx.restore();

            for (let i = 0; i < visible.length; i++) {
                const { n, y, timeDiffSec } = visible[i];
                const x = n.lane * laneW + 6;
                const noteW = laneW - 12;
                const noteH = 18;
                const nearJudge = Math.max(0, 1 - Math.abs(timeDiffSec) / 0.25);

                const laneCfg = LANES[n.lane];
                ctx.save();
                ctx.fillStyle = laneCfg.color;
                ctx.shadowColor = laneCfg.glow;
                ctx.shadowBlur = 12 + nearJudge * 10;

                this._roundRectPath(ctx, x, y - noteH / 2, noteW, noteH, 6);
                ctx.fill();

                ctx.fillStyle = `rgba(255, 255, 255, ${(0.65 + nearJudge * 0.3).toFixed(2)})`;
                this._roundRectPath(ctx, x + 4, y - noteH / 2 + 2, noteW - 8, 4, 2);
                ctx.fill();

                ctx.restore();
            }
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

        _renderJudgeLine(ctx, w, h) {
            const judgeY = h * 0.88;
            const track = TRACKS[this.currentTrackIdx];
            const songTimeMs = this._getCurrentSongTimeMs();
            const beatPhase = ((songTimeMs / 1000) * (track.bpm / 60)) % 1;
            const beatPulse = this.isPlaying ? Math.pow(1 - Math.abs(beatPhase), 3) : 0;

            ctx.save();
            ctx.strokeStyle = `rgba(0, 240, 255, ${(0.78 + beatPulse * 0.22).toFixed(3)})`;
            ctx.lineWidth = 3 + beatPulse * 1.5;
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 10 + beatPulse * 10;
            ctx.beginPath();
            ctx.moveTo(0, judgeY);
            ctx.lineTo(w, judgeY);
            ctx.stroke();

            // 4 轨判定靶点
            const laneW = w / 4;
            for (let i = 0; i < 4; i++) {
                const cx = (i + 0.5) * laneW;
                ctx.strokeStyle = LANES[i].color;
                ctx.lineWidth = 1.6;
                ctx.globalAlpha = 0.45 + this.laneGlow[i] * 0.55;
                ctx.beginPath();
                ctx.arc(cx, judgeY, 7 + beatPulse * 2, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        _renderEffects(ctx, dt = 0.016) {
            // 判定线打击涟漪环
            for (let i = this.hitRipples.length - 1; i >= 0; i--) {
                const r = this.hitRipples[i];
                if (!this.isPaused) {
                    r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 14);
                    r.alpha -= dt * 3.4;
                }
                if (r.alpha <= 0) {
                    this.hitRipples.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = Math.max(0, r.alpha);
                ctx.strokeStyle = r.color;
                ctx.lineWidth = 2.4;
                ctx.shadowColor = r.color;
                ctx.shadowBlur = 12;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            const dtScale = dt * 60;
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                if (!this.isPaused) {
                    p.x += p.vx * dtScale;
                    p.y += p.vy * dtScale;
                    p.vy += 0.15 * dtScale;
                    p.alpha -= p.decay * dtScale;
                }
                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = p.alpha;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 弹性缩放判定文字（PERFECT / GREAT / MISS / 连击里程碑）
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const t = this.floatingTexts[i];
                if (!this.isPaused) {
                    t.age = (t.age || 0) + dt;
                    t.y += t.vy * (dt * 60);
                }
                const dur = t.duration || 0.65;
                const progress = (t.age || 0) / dur;
                if (progress >= 1) {
                    this.floatingTexts.splice(i, 1);
                    continue;
                }

                // 弹性过冲曲线：前 18% 快速弹大至 1.34x，随后回弹稳定至 1.0x
                let scale = 1.0;
                if (progress < 0.16) {
                    const k = progress / 0.16;
                    scale = 0.62 + 0.74 * (1 - Math.pow(1 - k, 3));
                } else if (progress < 0.34) {
                    const k = (progress - 0.16) / 0.18;
                    scale = 1.36 - 0.36 * k;
                } else {
                    scale = 1.0;
                }
                const alpha = progress < 0.55 ? 1.0 : Math.max(0, 1 - (progress - 0.55) / 0.45);

                ctx.save();
                ctx.translate(t.x, t.y);
                ctx.scale(scale, scale);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = t.color;
                ctx.font = `900 ${t.fontSize || 22}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = t.color;
                ctx.shadowBlur = t.isMilestone ? 18 : 12;
                ctx.fillText(t.text, 0, 0);
                if (t.subText) {
                    ctx.shadowBlur = 0;
                    ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
                    ctx.fillStyle = t.subText === 'EARLY' ? '#38bdf8' : '#fb7185';
                    ctx.fillText(t.subText, 0, 16);
                }
                ctx.restore();
            }
        }
    }

    window.EchoBeatsGame = EchoBeatsGame;
    window.addEventListener('DOMContentLoaded', () => {
        window.game = new EchoBeatsGame();
    });
})(window);
