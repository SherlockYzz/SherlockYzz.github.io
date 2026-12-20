
// 提前声明全局音频/模式共享状态，彻底杜绝 TDZ 初始化顺序报错
let isBgmPlaying = false;
const bgmAudio = document.getElementById('global-bgm-audio');
document.body.dataset.visualMode = '0';

// ================= 1. 实时时钟 HUD =================
function updateClock() {
    const clockEl = document.getElementById('clock-display');
    if (!clockEl) return;
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    clockEl.textContent = `CST ${hours}:${minutes}:${seconds}`;
}
setInterval(updateClock, 1000);
updateClock();

// ================= 2. 终端打字机轮播效果 =================
const typewriterPhrases = [
    "按 1–6 切换三维场景，拖动旋转 / 长按聚能，按 ~ 打开终端。",
    "focus: Software Engineering · AI Agents · Three.js / WebGL · Graphics",
    "「我们生而眺望，自星海尽处回响。」  // El Psy Congroo."
];
let phraseIdx = 0;
let charIdx = 0;
let isDeleting = false;
const twTarget = document.getElementById('typewriter-target');

function typeLoop() {
    if (document.hidden) {
        setTimeout(typeLoop, 1000);
        return;
    }
    const currentPhrase = typewriterPhrases[phraseIdx];
    if (isDeleting) {
        twTarget.textContent = currentPhrase.substring(0, charIdx - 1);
        charIdx--;
    } else {
        twTarget.textContent = currentPhrase.substring(0, charIdx + 1);
        charIdx++;
    }

    let typeSpeed = isDeleting ? 25 : 50;
    if (!isDeleting && charIdx === currentPhrase.length) {
        typeSpeed = 2400;
        isDeleting = true;
    } else if (isDeleting && charIdx === 0) {
        isDeleting = false;
        phraseIdx = (phraseIdx + 1) % typewriterPhrases.length;
        typeSpeed = 380;
    }
    setTimeout(typeLoop, typeSpeed);
}
setTimeout(typeLoop, 600);

// ================= 3. 原生 WEB AUDIO 合成器 + 实时频谱可视化 =================
let audioCtx = null;
let isAudioPlaying = false;
let masterGain = null;
let synthOscs = [];
let analyser = null;
let audioDataArray = null;
let bgmMediaSource = null;
let bgmMediaSourceFailed = false;

function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    audioDataArray = new Uint8Array(analyser.frequencyBinCount);

    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.08, audioCtx.currentTime);

    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
}

function attachBgmAnalyser() {
    if (bgmMediaSource || bgmMediaSourceFailed) return;
    // 移动端直接走原生 <audio> 音频管线，避免 iOS Safari / 微信 / Android WebView 下
    // createMediaElementSource 与 AudioContext 挂起或 Range 寻址冲突导致静音与卡顿
    const isMobileAudioEnv = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth <= 1024);
    if (isMobileAudioEnv) {
        bgmMediaSourceFailed = true;
        return;
    }
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    try {
        initAudio();
        const bgmEl = document.getElementById('global-bgm-audio');
        if (!bgmEl || !audioCtx || !analyser) return;
        bgmMediaSource = audioCtx.createMediaElementSource(bgmEl);
        bgmMediaSource.connect(analyser);
    } catch (err) {
        bgmMediaSourceFailed = true;
        console.warn('[Audio] MediaElementSource fallback to pulse:', err);
    }
}

// 萌系二次元 / 科技风音效发生器 (短促二次元灵动提示音)
function playUiBeep(freq = 880, duration = 0.04, type = 'sine') {
    if (!isAudioPlaying || !audioCtx) return;
    try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.045, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (e) {}
}

// 萌系连续和弦琶音
function playChime(freqs = [659, 880, 1318], interval = 0.06) {
    if (!isAudioPlaying || !audioCtx) return;
    freqs.forEach((f, i) => {
        setTimeout(() => playUiBeep(f, 0.12, 'sine'), i * interval * 1000);
    });
}

function toggleAmbientAudio() {
    initAudio();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const btn = document.getElementById('audio-toggle-btn');
    const label = document.getElementById('audio-btn-label');

    if (!isAudioPlaying && isBgmPlaying) {
        togglePlayPause();
        return;
    }
    if (!isAudioPlaying) {
        const isMobileCheck = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768;
        if (!isMobileCheck) {
            const freqs = [130.81, 155.56, 196.00, 233.08, 293.66, 392.00];
            synthOscs = freqs.map((freq, i) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                const filter = audioCtx.createBiquadFilter();

                osc.type = i % 2 === 0 ? 'sine' : 'triangle';
                osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(500, audioCtx.currentTime);

                gain.gain.setValueAtTime(0.012, audioCtx.currentTime);

                osc.connect(filter);
                filter.connect(gain);
                gain.connect(masterGain);
                osc.start();
                return { osc, gain };
            });
        }

        isAudioPlaying = true;
        if (btn) btn.classList.add('active');
        if (label) label.textContent = 'ON';
        playChime([523, 659, 784, 1046]);

        // 若音乐盒尚未开播，联动起播音乐盒
        if (bgmAudio && !isBgmPlaying) {
            safeExecutePlay();
        }
    } else {
        synthOscs.forEach(o => {
            try {
                o.gain.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.4);
                o.osc.stop(audioCtx.currentTime + 0.4);
            } catch(e) {}
        });
        synthOscs = [];
        isAudioPlaying = false;
        if (btn) btn.classList.remove('active');
        if (label) label.textContent = 'OFF';

        // 联动暂停音乐盒
        if (bgmAudio && isBgmPlaying) {
            togglePlayPause();
        }
    }
}

document.getElementById('audio-toggle-btn').addEventListener('click', toggleAmbientAudio);

// 绘制实时音频频谱可视化
const spectrumCanvas = document.getElementById('audio-spectrum');
const sCtx = spectrumCanvas.getContext('2d');
let spectrumIdle = false, spectrumAt = -Infinity;
function renderSpectrum(time = 0) {
    requestAnimationFrame(renderSpectrum);
    if (time - spectrumAt < 32 || document.hidden) return;
    const hasLiveBgm = (typeof isBgmPlaying !== 'undefined' && isBgmPlaying);
    if (spectrumIdle && !hasLiveBgm && !isAudioPlaying) return;
    spectrumAt = time;
    spectrumIdle = !hasLiveBgm && !isAudioPlaying;
    sCtx.clearRect(0, 0, 38, 14);

    if (!isAudioPlaying && !hasLiveBgm) {
        // 待机平息呼吸线
        sCtx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        for (let i = 0; i < 6; i++) {
            sCtx.fillRect(i * 6 + 2, 6, 3, 2);
        }
        return;
    }

    const hasAnalyserData = Boolean(analyser && audioDataArray);
    if (hasAnalyserData) {
        analyser.getByteFrequencyData(audioDataArray);
    }
    const barCount = 6;
    const step = hasAnalyserData ? Math.floor(audioDataArray.length / barCount) : 1;
    const nowT = performance.now() * 0.006;
    for (let i = 0; i < barCount; i++) {
        let val = hasAnalyserData ? (audioDataArray[i * step] || 0) : 0;
        if (val === 0 && hasLiveBgm) {
            val = 80 + Math.sin(nowT + i * 0.9) * 65;
        }
        const h = Math.max(2, (val / 255) * 12);
        sCtx.fillStyle = i % 2 === 0 ? '#00f0ff' : '#ff758c';
        sCtx.fillRect(i * 6 + 2, 14 - h, 3, h);
    }
}
renderSpectrum();

document.querySelectorAll('a, button, .interactive-card').forEach(el => {
    el.addEventListener('mouseenter', () => playUiBeep(1174, 0.03));
    el.addEventListener('click', () => playUiBeep(1567, 0.05));
});

// ================= 4. 二次元桌宠精灵表引擎 (ChatGPT Pets v2 · 飞行雪绒 & 若曦 双角色活体渲染) =================
const companionWidget = document.getElementById('companion-widget');
const companionBubble = document.getElementById('companion-bubble');
const companionBubbleText = document.getElementById('companion-bubble-text');
const companionHintPill = document.getElementById('companion-hint-pill');
const companionCharTag = document.getElementById('companion-character-tag');
const petStage = document.getElementById('companion-avatar');
const petCanvas = document.getElementById('pet-sprite-canvas');
const petResonanceRing = document.getElementById('pet-resonance-ring');
const switchBtnHint = document.getElementById('companion-switch-btn-hint');
const switchBtnBubble = document.getElementById('companion-switch-btn-bubble');

// 双角色定义 (与二次元桌宠项目 pet_manifest.json 及精灵表规范 100% 同源)
const PET_CHARACTERS = {
    aemeath: {
        id: 'aemeath',
        name: '飞行雪绒 · 爱弥斯',
        speakerTag: '爱弥斯',
        switchTarget: 'ruoxi',
        switchBtnText: '切换',
        preview: 'assets/aemeath_preview.png',
        atlas: 'assets/aemeath_spritesheet_v2_transparent.webp',
        atlasFallback: 'assets/aemeath_spritesheet_v2_transparent.png',
        ringBg: 'radial-gradient(ellipse at center, rgba(0, 240, 255, 0.45) 0%, rgba(255, 117, 140, 0.25) 50%, transparent 75%)',
        phrases: [
            "嘿，同步率满格，抓到你啦！",
            "这页的数据流很安静，我在听哦。",
            "要不要一起折架纸飞机，飞去星海？",
            "哼哼，电子幽灵可不会被轻易甩掉。",
            "飞行雪绒电台，今天也正常营业！",
            "代码写累的话，就歇一小会儿吧。",
            "只要你还能看见我，我就不算走失。",
            "别戳太快呀，信号要晃晕啦！",
            "这片星光不错，很适合慢慢逛。",
            "旅途愉快，记得常回来看看我。"
        ]
    },
    ruoxi: {
        id: 'ruoxi',
        name: '白发灵狐 · 若曦',
        speakerTag: '若曦',
        switchTarget: 'aemeath',
        switchBtnText: '切换',
        preview: 'assets/ruoxi_preview.png',
        atlas: 'assets/ruoxi_pets_v2_atlas.webp',
        atlasFallback: 'assets/ruoxi_pets_v2_atlas.png',
        sleepStrip: 'assets/ruoxi_sleep.png',
        ringBg: 'radial-gradient(ellipse at center, rgba(255, 117, 140, 0.45) 0%, rgba(168, 85, 247, 0.25) 50%, transparent 75%)',
        phrases: [
            "嗯……我在呢，主人。",
            "脚步声一响，耳朵就先竖起来了。",
            "才没有在等你……只是刚好没睡着。",
            "夜深了，别把眼睛看累了。",
            "(抱紧尾巴) 有点困了，我靠一会儿。",
            "写完这一段，就去倒杯温水吧。",
            "哼，再戳耳朵，我可要躲起来了。",
            "有我在，这间屋子不会太冷清的。",
            "做得不错。(尾巴轻轻晃了一下)",
            "慢慢来，我就在角落陪着你。"
        ]
    }
};

// 标准 ChatGPT Pets v2 动画轨道定义 (1536x2288, 8x11 grid, 192x208 cell)
const PET_ANIMATIONS = {
    'idle':          { label: '待机呼吸', row: 0, startCol: 0, frames: 6, durations: [280, 110, 110, 140, 140, 340], loop: true },
    'running-right': { label: '向右奔跑', row: 1, startCol: 0, frames: 8, durations: [110, 110, 110, 110, 110, 110, 110, 190], loop: true },
    'running-left':  { label: '向左奔跑', row: 2, startCol: 0, frames: 8, durations: [110, 110, 110, 110, 110, 110, 110, 190], loop: true },
    'waving':        { label: '挥手问候', row: 3, startCol: 0, frames: 4, durations: [140, 140, 140, 300], loop: false, returnTo: 'idle' },
    'jumping':       { label: '蓄力欢跳', row: 4, startCol: 0, frames: 5, durations: [150, 150, 150, 150, 300], loop: false, returnTo: 'idle' },
    'failed':        { label: '悬空扑腾', row: 5, startCol: 0, frames: 8, durations: [160, 160, 160, 160, 160, 160, 160, 320], loop: true },
    'waiting':       { label: '等待确认', row: 6, startCol: 0, frames: 6, durations: [170, 170, 170, 170, 170, 340], loop: true },
    'running':       { label: '专注奔跑', row: 7, startCol: 0, frames: 6, durations: [120, 120, 120, 120, 120, 240], loop: true },
    'review':        { label: '好奇张望', row: 8, startCol: 0, frames: 6, durations: [200, 200, 200, 200, 200, 380], loop: false, returnTo: 'idle' },
    'look-row-9':    { label: '视线 0-157.5', row: 9, startCol: 0, frames: 8, durations: [120, 120, 120, 120, 120, 120, 120, 120], loop: false, kind: 'look' },
    'look-row-10':   { label: '视线 180-337.5', row: 10, startCol: 0, frames: 8, durations: [120, 120, 120, 120, 120, 120, 120, 120], loop: false, kind: 'look' }
};

class WebSpritePetEngine {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas ? canvas.getContext('2d') : null;
        this.cw = 192;
        this.ch = 208;
        this.cols = 8;
        this.rows = 11;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        // 默认初始看板娘恒定为「飞行雪绒 · 爱弥斯」
        this.currentCharId = 'aemeath';
        try { localStorage.removeItem('sherlock_pet_char'); } catch(e) {}

        this.atlasImg = null;
        this.isLoaded = false;
        this.imgCache = new Map();

        this.state = {
            anim: 'idle',
            frame: 0,
            elapsed: 0,
            lastTick: performance.now(),
            onDone: null
        };

        this.lookResumeTimer = null;
        this.previewImg = null;

        this.initCanvasSize();
        this.loadCharacter(this.currentCharId, true);
        this.startAnimationLoop();
        this.bindGazeTracking();
        this.preloadAll();
    }

    initCanvasSize() {
        if (!this.canvas) return;
        const dpr = this.dpr;
        this.canvas.width = 192 * dpr;
        this.canvas.height = 208 * dpr;
        if (this.ctx) {
            this.ctx.imageSmoothingEnabled = true;
            this.ctx.imageSmoothingQuality = 'high';
        }
    }

    preloadAll() {
        // 首屏绝不并发预载未选中角色的数兆图集（杜绝抢占带宽），延迟至页面完全加载且空闲时静默缓存
        if (navigator.connection?.saveData) return;
    const idleHandler = () => {
            const ruoxiCfg = PET_CHARACTERS.ruoxi;
            if (ruoxiCfg && !this.imgCache.has(ruoxiCfg.atlas)) {
                const img = new Image();
                img.fetchPriority = 'low';
                img.onload = () => this.imgCache.set(ruoxiCfg.atlas, img);
                img.src = ruoxiCfg.atlas;
            }
        };
        const queueIdle = () => {
            if ('requestIdleCallback' in window) {
                requestIdleCallback(idleHandler, { timeout: 10000 });
            } else {
                setTimeout(idleHandler, 10000);
            }
        };
        if (document.readyState === 'complete') {
            queueIdle();
        } else {
            window.addEventListener('load', () => setTimeout(queueIdle, 8500), { once: true });
        }
    }

    updateUiText(charCfg) {
        if (companionCharTag) companionCharTag.textContent = charCfg.speakerTag;
        if (switchBtnHint) switchBtnHint.textContent = charCfg.switchBtnText;
        if (switchBtnBubble) switchBtnBubble.textContent = charCfg.switchBtnText;
        if (petResonanceRing && charCfg.ringBg) petResonanceRing.style.background = charCfg.ringBg;
    }

    loadCharacter(charId, isInitial = false) {
        const charCfg = PET_CHARACTERS[charId] || PET_CHARACTERS.aemeath;
        this.currentCharId = charCfg.id;
        this.updateUiText(charCfg);

        // 1. 若内存已有该角色图集，0ms 瞬间无缝切换
        if (this.imgCache.has(charCfg.atlas)) {
            this.atlasImg = this.imgCache.get(charCfg.atlas);
            this.isLoaded = true;
            if (!isInitial) {
                this.setAnim('jumping');
                playUiBeep(1350, 0.08);
            } else {
                this.setAnim('idle', null, true);
            }
            return;
        }

        // 2. 若图集仍在加载，立刻用首屏轻量 preview(35KB) 瞬间直出画面，绝不卡在载入中，实现 0ms 秒出桌宠！
        const pImg = this.imgCache.get(charCfg.preview) || new Image();
        this.previewImg = pImg;
        const drawPreview = () => {
            this.draw();
        };
        if (pImg.complete && pImg.naturalWidth) {
            this.imgCache.set(charCfg.preview, pImg);
            drawPreview();
        } else {
            pImg.onload = () => {
                this.imgCache.set(charCfg.preview, pImg);
                drawPreview();
            };
            if (!pImg.src) pImg.src = charCfg.preview;
        }

        if (!isInitial) {
            playUiBeep(1200, 0.06);
        }

        // 3. 后台加载完整动作图集：首屏初次加载绝不阻塞 load 事件，确保标签页转圈瞬间停止！
        const onAtlasReady = (loadedImg) => {
            this.imgCache.set(charCfg.atlas, loadedImg);
            if (this.currentCharId === charCfg.id) {
                this.atlasImg = loadedImg;
                this.isLoaded = true;
                this.setAnim('idle', null, true);
            }
        };

        const startAtlasDownload = () => {
            const img = new Image();
            img.onload = () => onAtlasReady(img);
            img.onerror = () => {
                if (charCfg.atlasFallback && charCfg.atlasFallback !== charCfg.atlas) {
                    const fallbackImg = new Image();
                    fallbackImg.onload = () => onAtlasReady(fallbackImg);
                    fallbackImg.src = charCfg.atlasFallback;
                }
            };
            img.src = charCfg.atlas;
        };

        if (isInitial && document.readyState !== 'complete') {
            window.addEventListener('load', () => {
                setTimeout(startAtlasDownload, 100);
            }, { once: true });
        } else {
            startAtlasDownload();
        }
    }

    toggleCharacter() {
        const cur = PET_CHARACTERS[this.currentCharId] || PET_CHARACTERS.aemeath;
        const nextId = cur.switchTarget || 'aemeath';
        compPhraseIdx = -1;
        this.loadCharacter(nextId, false);
        if (typeof showCompanionSpeech === 'function') showCompanionSpeech();
    }

    setAnim(name, onDone = null, force = false) {
        if (!PET_ANIMATIONS[name]) return;
        if (this.state.anim === name && !force) return;
        this.state.anim = name;
        this.state.frame = 0;
        this.state.elapsed = 0;
        this.state.onDone = onDone;
        this.draw();
    }

    startAnimationLoop() {
        const tick = (now) => {
            this.step(now);
            requestAnimationFrame(tick);
        };
        this.state.lastTick = performance.now();
        requestAnimationFrame(tick);
    }

    step(now) {
        if (document.hidden) {
            this.state.lastTick = now;
            return;
        }
        const dt = Math.min(now - this.state.lastTick, 100);
        this.state.lastTick = now;

        if (!this.ctx || !this.canvas) return;

        // 若图集尚未加载完成，持续保障首屏 preview 渲染，绝不闪烁留白
        if (!this.isLoaded || !this.atlasImg) {
            this.draw();
            return;
        }

        const animCfg = PET_ANIMATIONS[this.state.anim];
        if (!animCfg) return;

        if (animCfg.kind !== 'look') {
            const dur = animCfg.durations[Math.min(this.state.frame, animCfg.durations.length - 1)] || 120;
            this.state.elapsed += dt;
            if (this.state.elapsed >= dur) {
                this.state.elapsed -= dur;
                if (this.state.elapsed > dur) this.state.elapsed = 0;

                if (this.state.frame < animCfg.frames - 1) {
                    this.state.frame++;
                } else if (animCfg.loop) {
                    this.state.frame = 0;
                } else {
                    const cb = this.state.onDone;
                    this.state.onDone = null;
                    if (cb) {
                        cb();
                    } else if (animCfg.returnTo) {
                        this.setAnim(animCfg.returnTo);
                    } else {
                        this.setAnim('idle');
                    }
                }
            }
        }

        this.draw();
    }

    draw() {
        if (!this.ctx || !this.canvas) return;
        const pw = this.canvas.width;
        const ph = this.canvas.height;

        // 核心保障：若完整图集尚未载入，立即绘制首屏轻量 preview (35KB)，首屏 50ms 绝不空白！
        if (!this.isLoaded || !this.atlasImg) {
            if (this.previewImg && (this.previewImg.complete || this.previewImg.naturalWidth)) {
                this.ctx.clearRect(0, 0, pw, ph);
                this.ctx.drawImage(this.previewImg, 0, 0, pw, ph);
            }
            return;
        }

        const ctx = this.ctx;
        const animCfg = PET_ANIMATIONS[this.state.anim] || PET_ANIMATIONS['idle'];
        const col = (animCfg.startCol || 0) + this.state.frame;
        const sx = col * this.cw;
        const sy = animCfg.row * this.ch;

        ctx.clearRect(0, 0, pw, ph);
        ctx.drawImage(
            this.atlasImg,
            sx, sy, this.cw, this.ch,
            0, 0, pw, ph
        );
    }

    bindGazeTracking() {
        window.addEventListener('mousemove', (e) => {
            if (!this.isLoaded || !this.canvas) return;
            if (isDraggingPet) return;
            // 一次性非循环动作执行期间（如跳跃、挥手）不被视线追踪打断
            const curAnim = this.state.anim;
            if (['jumping', 'waving'].includes(curAnim)) return;

            const rect = this.canvas.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height * 0.42;
            const dx = e.clientX - cx;
            const dy = e.clientY - cy;
            const dist = Math.hypot(dx, dy);

            if (dist > 380) {
                if (curAnim === 'look-row-9' || curAnim === 'look-row-10') {
                    this.setAnim('idle');
                }
                return;
            }

            // 16 方向角度计算 (以正上方为 0 度，顺时针方向)
            const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
            const idx = Math.round(deg / 22.5) % 16;
            const targetLane = idx < 8 ? 'look-row-9' : 'look-row-10';
            const targetFrame = idx < 8 ? idx : idx - 8;

            if (this.state.anim !== targetLane || this.state.frame !== targetFrame) {
                this.state.anim = targetLane;
                this.state.frame = targetFrame;
                this.state.elapsed = 0;
                this.state.onDone = null;
            }

            // 鼠标静止 2.2 秒后轻柔恢复待机呼吸
            if (this.lookResumeTimer) clearTimeout(this.lookResumeTimer);
            this.lookResumeTimer = setTimeout(() => {
                if (this.state.anim === 'look-row-9' || this.state.anim === 'look-row-10') {
                    this.setAnim('idle');
                }
            }, 2200);
        });
    }
}

const petEngine = new WebSpritePetEngine(petCanvas);

// 切换角色按钮事件
if (switchBtnHint) {
    switchBtnHint.addEventListener('click', (e) => {
        e.stopPropagation();
        petEngine.toggleCharacter();
    });
}
if (switchBtnBubble) {
    switchBtnBubble.addEventListener('click', (e) => {
        e.stopPropagation();
        petEngine.toggleCharacter();
    });
}

// ================= 传讯台词气泡系统 (微型灵动 · 动态时长 · 点击即消 · 滚动避让) =================
let compPhraseIdx = -1;
let bubbleTimer = null;

let bubbleScrollStartY = 0;
function dismissCompanionSpeech() {
    if (!companionBubble || companionBubble.style.display === 'none') return;
    if (bubbleTimer) {
        clearTimeout(bubbleTimer);
        bubbleTimer = null;
    }
    companionBubble.style.opacity = '0';
    setTimeout(() => {
        companionBubble.style.display = 'none';
        if (companionHintPill) companionHintPill.classList.remove('hidden');
    }, 220);
}

function showCompanionSpeech() {
    if (!companionBubble) return;
    const curChar = PET_CHARACTERS[petEngine.currentCharId] || PET_CHARACTERS.aemeath;
    const phrases = curChar.phrases;
    compPhraseIdx = (compPhraseIdx + 1) % phrases.length;
    const text = phrases[compPhraseIdx];
    if (companionBubbleText) companionBubbleText.textContent = text;

    bubbleScrollStartY = window.scrollY || window.pageYOffset || 0;
    if (companionHintPill) companionHintPill.classList.add('hidden');
    companionBubble.style.display = 'block';
    companionBubble.style.opacity = '1';

    if (bubbleTimer) clearTimeout(bubbleTimer);
    // 动态时长公式：根据字数计算（2.2s ~ 3.5s），读完即隐，彻底消除 8s 大常驻遮挡
    const duration = Math.min(3500, Math.max(2200, text.length * 120));
    bubbleTimer = setTimeout(() => {
        dismissCompanionSpeech();
    }, duration);
}

// 🌟 点击气泡任意非切换区域即刻消散 (Tap to Dismiss，防遮挡最直接手段)
if (companionBubble) {
    companionBubble.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('#companion-switch-btn-bubble')) return;
        e.stopPropagation();
        dismissCompanionSpeech();
    });
}

// 🌟 页面滚动避让协议：用户滑动屏幕翻阅正文（>20px）时气泡立即平滑隐退，将视觉空间 100% 归还给正文
window.addEventListener('scroll', () => {
    if (companionBubble && companionBubble.style.display !== 'none') {
        const curY = window.scrollY || window.pageYOffset || 0;
        if (Math.abs(curY - bubbleScrollStartY) > 20) {
            dismissCompanionSpeech();
        }
    }
}, { passive: true });

if (companionHintPill) {
    companionHintPill.addEventListener('click', (e) => {
        if (e.target === switchBtnHint || e.target.closest('#companion-switch-btn-hint')) return;
        e.stopPropagation();
        if (petStage) petStage.click();
    });
}

// ================= 全屏自由拖拽 & 左右奔跑状态机 (与若曦桌宠100%同源) =================
let isDraggingPet = false;
let petDragStartX = 0;
let petDragStartY = 0;
let petInitialLeft = 0;
let petInitialTop = 0;
let hasMovedPet = false;
let lastMoveClientX = 0;
let lastMoveClientY = 0;
let moveAnimDebounceTimer = null;

let lastPetClickTime = 0;
function handlePetClick(e) {
    const now = Date.now();
    if (now - lastPetClickTime < 350) return;
    lastPetClickTime = now;

    if (e && e.preventDefault) e.preventDefault();
    petEngine.setAnim('jumping');
    if (petStage) petStage.style.transform = 'scale(1.15) translateY(-8px)';
    showCompanionSpeech();

    if (typeof triggerSakuraBurst === 'function') {
        triggerSakuraBurst();
    }
    playChime([880, 1174, 1567]);

    setTimeout(() => {
        if (!isDraggingPet) {
            if (petStage) petStage.style.transform = 'scale(1) translateY(0)';
        }
    }, 1200);
}

if (companionWidget && petStage) {
    // Pointer Down
    petStage.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        isDraggingPet = true;
        hasMovedPet = false;
        petDragStartX = e.clientX;
        petDragStartY = e.clientY;
        lastMoveClientX = e.clientX;
        lastMoveClientY = e.clientY;

        const rect = companionWidget.getBoundingClientRect();
        petInitialLeft = rect.left;
        petInitialTop = rect.top;

        // 解除定位限制，固定到绝对视口坐标
        companionWidget.classList.add('is-positioned');
        companionWidget.style.setProperty('left', petInitialLeft + 'px', 'important');
        companionWidget.style.setProperty('top', petInitialTop + 'px', 'important');
        companionWidget.style.setProperty('bottom', 'auto', 'important');
        companionWidget.style.setProperty('right', 'auto', 'important');

        try { petStage.setPointerCapture(e.pointerId); } catch(err) {}
    });

    // Pointer Move (左右拖拽奔跑 + 悬空提溜扑腾)
    petStage.addEventListener('pointermove', (e) => {
        if (!isDraggingPet) return;
        const totalDx = e.clientX - petDragStartX;
        const totalDy = e.clientY - petDragStartY;

        if (!hasMovedPet && Math.hypot(totalDx, totalDy) > 5) {
            hasMovedPet = true;
            companionWidget.classList.add('is-dragging');
        }

        if (hasMovedPet) {
            // 核心算法：实时计算瞬时水平位移速度 stepDx
            const stepDx = e.clientX - lastMoveClientX;
            lastMoveClientX = e.clientX;
            lastMoveClientY = e.clientY;

            if (stepDx < -1.5) {
                // 向左拉拽 -> 触发向左奔跑动画
                petEngine.setAnim('running-left');
            } else if (stepDx > 1.5) {
                // 向右拉拽 -> 触发向右奔跑动画
                petEngine.setAnim('running-right');
            } else {
                // 瞬时水平位移停顿（如垂直提溜或悬空悬停），轻微延迟后切入受阻挣扎扑腾动作
                if (!moveAnimDebounceTimer) {
                    moveAnimDebounceTimer = setTimeout(() => {
                        moveAnimDebounceTimer = null;
                        if (isDraggingPet && hasMovedPet) {
                            petEngine.setAnim('failed');
                        }
                    }, 140);
                }
            }

            // 视口安全边界限制
            const margin = 8;
            const maxLeft = window.innerWidth - companionWidget.offsetWidth - margin;
            const maxTop = window.innerHeight - companionWidget.offsetHeight - margin;
            const newLeft = Math.max(margin, Math.min(maxLeft, petInitialLeft + totalDx));
            const newTop = Math.max(margin, Math.min(maxTop, petInitialTop + totalDy));

            companionWidget.style.setProperty('left', newLeft + 'px', 'important');
            companionWidget.style.setProperty('top', newTop + 'px', 'important');
        }
    });

    // Pointer Up
    petStage.addEventListener('pointerup', (e) => {
        if (!isDraggingPet) return;
        isDraggingPet = false;
        companionWidget.classList.remove('is-dragging');
        if (moveAnimDebounceTimer) {
            clearTimeout(moveAnimDebounceTimer);
            moveAnimDebounceTimer = null;
        }
        try { petStage.releasePointerCapture(e.pointerId); } catch(err) {}

        if (hasMovedPet) {
            // 放置桌宠：恢复优雅待机呼吸
            petEngine.setAnim('idle', null, true);
            if (petStage) petStage.style.transform = 'scale(1) translateY(0)';
            playUiBeep(1100, 0.05);
        } else {
            handlePetClick(e);
        }
    });

    petStage.addEventListener('click', (e) => {
        if (hasMovedPet) return;
        handlePetClick(e);
    });

    petStage.addEventListener('pointercancel', () => {
        isDraggingPet = false;
        companionWidget.classList.remove('is-dragging');
        petEngine.setAnim('idle', null, true);
    });

    // 桌面端鼠标移入移出友好问候
    petStage.addEventListener('mouseenter', () => {
        if (!isDraggingPet && petEngine.state.anim === 'idle') {
            petEngine.setAnim('waving');
        }
    });
    petStage.addEventListener('mouseleave', () => {
        if (!isDraggingPet && (petEngine.state.anim === 'waving' || petEngine.state.anim === 'review')) {
            petEngine.setAnim('idle');
        }
    });
}

// ================= 闲置自主生命力 (每 18~28 秒随机活动) =================
let ambientPetTimer = null;
function scheduleAmbientAction() {
    const delay = 18000 + Math.random() * 10000;
    ambientPetTimer = setTimeout(() => {
        if (!isDraggingPet && petEngine.state.anim === 'idle') {
            const r = Math.random();
            if (r < 0.5) {
                petEngine.setAnim('review');
            } else {
                petEngine.setAnim('waving');
            }
            setTimeout(() => {
                if (!isDraggingPet && (petEngine.state.anim === 'review' || petEngine.state.anim === 'waving')) {
                    petEngine.setAnim('idle');
                }
                scheduleAmbientAction();
            }, 2400);
        } else {
            scheduleAmbientAction();
        }
    }, delay);
}
scheduleAmbientAction();

// ================= 5. 交互式黑客终端控制台 HUD =================
const termModal = document.getElementById('terminal-modal');
const termBody = document.getElementById('term-body');
const termInput = document.getElementById('term-input');

function openTerminal() {
    termModal.classList.add('open');
    termInput.focus();
    playUiBeep(1400, 0.06);
}

function closeTerminal() {
    termModal.classList.remove('open');
    playUiBeep(700, 0.05);
}

const termTriggerBtn = document.getElementById('terminal-trigger-btn');
if (termTriggerBtn) termTriggerBtn.addEventListener('click', openTerminal);
const heroTermBtn = document.getElementById('hero-terminal-btn');
if (heroTermBtn) heroTermBtn.addEventListener('click', openTerminal);

const termCloseDot = document.getElementById('term-close-dot');
if (termCloseDot) termCloseDot.addEventListener('click', closeTerminal);
const termCloseBtn = document.getElementById('term-close-btn');
if (termCloseBtn) termCloseBtn.addEventListener('click', closeTerminal);

// 彻底解决手机端点击进入终端后无法退出的问题：点击遮罩背景即可立刻退出
if (termModal) {
    termModal.addEventListener('click', (e) => {
        if (e.target === termModal) closeTerminal();
    });
}

window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('scene-focus')) return;
    if (e.key === '`' || e.key === '~') {
        e.preventDefault();
        termModal.classList.contains('open') ? closeTerminal() : openTerminal();
    } else if (e.key === 'Escape') {
        if (termModal.classList.contains('open')) closeTerminal();
    }
});

function appendTermLine(text, styleClass = '') {
    const div = document.createElement('div');
    div.className = 'term-line-output ' + styleClass;
    div.textContent = text;
    termBody.appendChild(div);
    termBody.scrollTop = termBody.scrollHeight;
}

const terminalCommands = {
    arcade: () => {
        appendTermLine('[ARCADE] Launching Arcade Time station...', 'cyan');
        const card = document.getElementById('arcade-bento-card');
        if (card) card.scrollIntoView({ behavior: 'smooth' });
        if (typeof arcadeGameManager !== 'undefined') arcadeGameManager.launchGame(arcadeGameManager.currentIndex);
    },
    help: () => {
        appendTermLine('Available commands:', 'gold');
        appendTermLine('  anime        - Show anime character matrix & Live2D pipeline');
        appendTermLine('  sakura       - Trigger Sakura Cyber particle stream');
        appendTermLine('  waifu / pet  - Poke companion & trigger anime quote');
        appendTermLine('  projects     - List primary engineering works');
        appendTermLine('  skills       - Display core technical capabilities');
        appendTermLine('  exploring    - View research focuses and future pathways');
        appendTermLine('  about        - About SherlockYzz (interests, life & creed)');
        appendTermLine('  mode <0-5>   - Switch 3D scene (0:Core, 1:Grid, 2:Knot, 3:Matrix, 4:Warp, 5:Aemeath)');
        appendTermLine('  sound        - Toggle ambient Web Audio synthesizer');
        appendTermLine('  stats        - Show browser telemetry & FPS');
        appendTermLine('  contact      - Display communication endpoints');
        appendTermLine('  clear        - Clear console output');
        appendTermLine('  exit         - Close this terminal modal');
    },
    anime: () => {
        appendTermLine('  (\\__/)   CYBER ANIME & GRAPHICS PROFILE', 'sakura');
        appendTermLine('  (>.<)    ACGN 300+ · Hyouka / Steins;Gate / Frieren / K-ON!', 'sakura');
        appendTermLine('  c(\")(\")  Rendering: Live2D Cubism · Three.js VRM · 73f Sprite', 'sakura');
        appendTermLine('「在推理的伏线与帧间节奏里，留住打动人心的瞬间。」', 'cyan');
    },
    sakura: () => {
        triggerSenbonzakuraBurst();
        appendTermLine('🌸 SENBONZAKURA BURST // 樱花落下来了。', 'sakura');
    },
    waifu: () => {
        showCompanionSpeech();
        playChime([880, 1174, 1567]);
        const speechText = companionBubbleText ? companionBubbleText.textContent.trim() : (companionBubble ? companionBubble.textContent.trim() : '');
        appendTermLine('Companion: ' + speechText, 'sakura');
    },
    pet: () => {
        terminalCommands.waifu();
    },
    about: () => {
        appendTermLine('SherlockYzz (折木柯南) // 河南大学软件学院在读', 'cyan');
        appendTermLine('Focus: AI Agents, Software Engineering, Computer Graphics & Web 3D Interaction.');
        appendTermLine('Interests: ACGN (300+), Classical Poetry & Deduction, Bamboo Flute, Violin, MAD, Table Tennis & Swimming.', 'sakura');
        appendTermLine('「我们生而眺望，自星海尽处回响。」  El Psy Congroo.', 'gold');
    },
    exploring: () => {
        appendTermLine('[Currently Learning & Exploration]:', 'gold');
        appendTermLine('  1. CS Foundations (Algorithms & Data Structures, OS, Computer Networks)', 'cyan');
        appendTermLine('  2. ML / DL & Multimodal AI (Math Foundations, Diffusion & Attention)', 'green');
        appendTermLine('  3. Computer Graphics (WebGL2/GLSL, Three.js, Blender PBR, Real-time Opt)', 'cyan');
        appendTermLine('  4. AI Agents & Creative Tech (AI Manga Pipeline, Indie Game Dev, HCI)', 'sakura');
    },
    projects: () => {
        appendTermLine('01. AI Anime Desktop Pet v8.1.0 (Electron · Live2D + Three.js VRM + 73f Sprite · JS Worker)', 'sakura');
        appendTermLine('02. Tianqing Nihuo v10.0.0 (Three.js 3D Porcelain · Blender PBR · Live Pottery · XERJ)', 'green');
        appendTermLine('03. QuYin 3D Instrument Workshop V10.0 (8 PBR · 6 Halls · 143 Anchors / 264 Samples · AI MIR)', 'cyan');
        appendTermLine('04. Cyber-Hajimi Bilibili Agent v2.2.0 (Antigravity Sidecar · REST/SSE · JSON Schema · WBI)', 'cyan');
        appendTermLine('05. HENU Final Review (Co-maintained · Upstream: jry21223/HENU-Final-Review · 47 Courses)', 'gold');
        appendTermLine('06. Plants vs. Zombies Clean Architecture (Python/Pygame · DIP · JSON Data-Driven) [Private Project]', 'dim');
        appendTermLine('07. Huaxia Suishi Festivals (C++17 Pixels · Canvas 2D Particles · Web Audio) [Private Archive]', 'dim');
        appendTermLine('08. Kaifeng Scenic Mini-Program (Map/Route Testing · Dify Cloud/Local RAG Eval) [Team Private]', 'dim');
        appendTermLine('09. ODE Study Notes (LaTeX · Offline MathJax · Proofs & Operator Method) [Private Archive]', 'dim');
        appendTermLine('10. 3D Interactive Portfolio (Per-Scene WebGL2 Worker · Torus Knots · Range BGM) [Live]', 'sakura');
    },
    skills: () => {
        appendTermLine('[Languages]    : C / C++, JavaScript / TypeScript, Python, Java', 'cyan');
        appendTermLine('[3D & Visuals] : Three.js, WebGL / GLSL, Blender PBR, Live2D, VRM, Web Audio', 'sakura');
        appendTermLine('[AI & Data]    : AI Agent, RAG, ONNX Runtime, TensorFlow.js, JSON Schema', 'cyan');
        appendTermLine('[AI Dev Tools] : Codex (GPT), Antigravity (Gemini), Claude Code (Opus / Fable)', 'cyan');
        appendTermLine('[Web & Tools]  : HTML5/CSS3, Vue, uni-app, Electron, Node.js, Spring, Git/Actions, PWA', 'green');
    },
    stats: () => {
        const liveFps = fpsEl ? fpsEl.textContent : '60.0';
        const engineTag = window.__WEBGL_COSMOS__?.active ? (window.__WEBGL_COSMOS__.threaded ? 'WebGL2 Worker' : 'WebGL2 Main') : 'Canvas 2D';
        appendTermLine(`Resolution : ${window.innerWidth} x ${window.innerHeight} (DPR: ${window.devicePixelRatio})`, 'dim');
        appendTermLine(`Telemetry  : ${liveFps} FPS · Renderer: ${engineTag} · AudioContext: ${audioCtx ? audioCtx.state : 'idle'}`, 'cyan');
        appendTermLine(`Active Mode: ${currentMode} · Companion: ${petEngine.currentCharId}`, 'sakura');
    },
    sound: () => {
        toggleAmbientAudio();
        appendTermLine('Ambient synthesizer toggled. Current: ' + (isAudioPlaying ? 'ON' : 'OFF'), 'cyan');
    },
    matrix: () => {
        switchVisualMode(3);
        appendTermLine('Switched to Mode 3: MATRIX CASCADE', 'green');
    },
    contact: () => {
        appendTermLine('QQ       : 38524908', 'cyan');
        appendTermLine('Bilibili : UID 1497345954 (https://space.bilibili.com/1497345954)', 'sakura');
        appendTermLine('Bangumi  : https://bangumi.tv/user/sherlockyzz', 'sakura');
        appendTermLine('GitHub   : https://github.com/SherlockYzz', 'cyan');
        appendTermLine('Email    : 38524908@qq.com', 'dim');
    },
    clear: () => {
        termBody.innerHTML = '';
    },
    exit: () => {
        closeTerminal();
    }
};

termInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const val = termInput.value.trim();
        if (!val) return;
        appendTermLine('sherlock@core:~$ ' + val, 'dim');
        termInput.value = '';

        const parts = val.split(' ');
        const cmd = parts[0].toLowerCase();
        const arg = parts[1];

        if (cmd === 'mode') {
            const m = parseInt(arg, 10);
            if (!isNaN(m) && m >= 0 && m <= 5) {
                switchVisualMode(m);
                appendTermLine(`Switched background mode to ${m}`, 'green');
            } else {
                appendTermLine('Usage: mode <0|1|2|3|4|5>', 'gold');
            }
        } else if (terminalCommands[cmd]) {
            try {
                terminalCommands[cmd]();
            } catch (err) {
                appendTermLine(`Execution error: ${err.message}`, 'sakura');
                console.error('Terminal command execution error:', err);
            }
        } else {
            appendTermLine(`command not found: ${cmd}. Type 'help' for valid commands.`, 'gold');
        }
    }
});

// ================= 6. 3D 多模式动力学视效引擎 (粒子与樱花共生、引力聚能、光刃流体) =================
const canvas = document.getElementById('viewport-canvas');
const ctx = canvas.getContext('2d');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');

let width = 0, height = 0, dpr = 1;
let currentMode = 0; // 0: Core, 1: Grid, 2: Ribbon, 3: Matrix, 4: Warp, 5: Aemeath (所有模式皆有常驻三维樱花与粒子)

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    fxCanvas.width = width * dpr;
    fxCanvas.height = height * dpr;
    fxCtx.scale(dpr, dpr);
}
window.addEventListener('resize', resizeCanvas, { passive: true });
resizeCanvas();

// 视口相机震颤动力学 (Screen Shake)
let screenShake = 0;

// 鼠标姿态与遥测（支持鼠标视差 + 按住拖拽 3D 视角惯性旋转）
let mouseX = width * 0.5, mouseY = height * 0.5;
let prevMouseX = width * 0.5, prevMouseY = height * 0.5;
let mouseSpeedX = 0, mouseSpeedY = 0;
let targetRotX = 0.2, targetRotY = 0.3;
let dragOffsetRotX = 0, dragOffsetRotY = 0;
let dragVelX = 0, dragVelY = 0;
let canDragOrbit = false;
let rotX = 0.2, rotY = 0.3;

// 长按引力坍缩奇点与超新星蓄力状态
let isPointerDown = false;
let pointerDownTime = 0;
let pointerDownX = width * 0.5, pointerDownY = height * 0.5;
let chargeRatio = 0;

// 粒子动力学对象池
let shockwaves = [];
let sparks = [];
let mouseTrail = []; // 光标流体霓虹光刃轨迹

const coordsEl = document.getElementById('telemetry-coords');
const fpsEl = document.getElementById('telemetry-fps');
let frameCounter = 0, lastFpsUpdate = performance.now();

// 原生 Web Audio 互动音效发生器（仅在用户主动启用音频且 AudioContext 运行时触发，与场景切换完全解耦）
function playSciFiAudio(freq, duration, type = 'sine', isBoom = false) {
    if (!isAudioPlaying || !audioCtx || audioCtx.state !== 'running') return;
    try {
        const actx = audioCtx;
        const osc = actx.createOscillator();
        const gain = actx.createGain();
        osc.type = type;

        if (isBoom) {
            osc.frequency.setValueAtTime(freq, actx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(35, actx.currentTime + duration);
            gain.gain.setValueAtTime(0.25, actx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + duration);
        } else {
            osc.frequency.setValueAtTime(freq, actx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.35, actx.currentTime + duration);
            gain.gain.setValueAtTime(0.12, actx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + duration);
        }

        osc.connect(gain);
        gain.connect(actx.destination);
        osc.start();
        osc.stop(actx.currentTime + duration);
    } catch (e) {
        // 静默忽略
    }
}

// Reconcile layout, pointer input and both renderers in CSS pixels.
const stageEl = document.getElementById('scene-stage');
// Torus knots. Precompute the parametric curve, surface normal N and T × N.
const knotSwitch = document.getElementById('knot-switch');
const windings = [[2,3],[2,5],[3,4],[3,5]];
let windingIndex = 0;
function sampleKnot([p,q]) {
    const count = 48 * q, points = [], arcs = [];
    for (let i=0; i<count; ++i) {
        const u = 2*Math.PI*i/count;
        const a = Math.cos(p*u), b = Math.sin(p*u), c = Math.cos(q*u), s = Math.sin(q*u);
        const r = 2+c, speed = Math.hypot(p*r,q);
        const e = p*r/speed, f = q/speed;
        points.push({
            x:r*a, y:r*b, z:s,
            nx:c*a, ny:c*b, nz:s,
            bx:s*e*a-f*b, by:s*e*b+f*a, bz:-c*e,
            u, px:0, py:0, depth:0, ax:0, ay:0, dx:0, dy:0, mx:0, my:0
        });
        if (!(i%6)) arcs.push(i);
    }
    points.push(points[0]);
    return {points,arcs,count,p,q};
}
const knots = windings.map(sampleKnot);
knotSwitch.addEventListener('click', () => {
    windingIndex = (windingIndex+1)%knots.length;
    const {p,q} = knots[windingIndex];
    knotSwitch.querySelector('b').textContent = `T(${p},${q})`;
    knotSwitch.querySelector('code').textContent = `r = 2 + cos(${q}t)`;
    if (bgPauseReasons.size) mainRenderLoop(performance.now(),true);
});
function renderKnot(ctx,cx,cy,span,t,bass) {
    const {points:A,arcs,count,p,q} = knots[windingIndex];
    const {cos,sin,PI} = Math, tau = PI*2;
    const yaw = rotY+.28*sin(t*.57), pitch = rotX+.22*cos(t*.68);
    const roll = t*.185-.48, sa=sin(yaw), ca=cos(yaw), sb=sin(pitch), cb=cos(pitch), sc=sin(roll), cc=cos(roll);
    const xx=ca*cc-sa*sb*sc, xy=-cb*sc, xz=sa*cc+ca*sb*sc;
    const yx=ca*sc+sa*sb*cc, yy=cb*cc, yz=sa*sc-ca*sb*cc;
    const scale = span*(.103+.007*bass-.026*chargeRatio);
    const wire = scale*(q===3?.37:.235)*(1+.24*bass);
    const twist = .68*t;
    ctx.save();
    ctx.translate(cx,cy);
    ctx.lineJoin='round';
    // Instrument dial marked in radians.
    const dial = scale*3.78;
    ctx.beginPath();
    for(let i=0;i<120;i++){
        const x=cos(tau*i/120),y=sin(tau*i/120),r=dial-(i%10 ? 2 : 8);
        ctx.moveTo(x*r,y*r);ctx.lineTo(x*dial,y*dial);
    }
    ctx.lineWidth=1;ctx.strokeStyle='#afedff65';ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,dial+4,0,tau);
    ctx.strokeStyle='#6ce6ff25';ctx.stroke();
    // Transform each frame once. All longitudinal strands reuse the projected basis.
    for (let i=0;i<count;i++) {
        const a=A[i];
        a.depth=cb*(ca*a.z-sa*a.x)+sb*a.y;
        const f=1/(1-a.depth*.062), r=wire*f;
        a.px=(xx*a.x+xy*a.y+xz*a.z)*scale*f;
        a.py=(yx*a.x+yy*a.y+yz*a.z)*scale*f;
        const h=cos(a.u*p+twist),j=sin(a.u*p+twist);
        const ax=(xx*a.nx+xy*a.ny+xz*a.nz)*r,ay=(yx*a.nx+yy*a.ny+yz*a.nz)*r;
        const bx=(xx*a.bx+xy*a.by+xz*a.bz)*r,by=(yx*a.bx+yy*a.by+yz*a.bz)*r;
        a.ax=ax*h+bx*j; a.ay=ay*h+by*j;
        a.dx=bx*h-ax*j; a.dy=by*h-ay*j;
    }
    ctx.beginPath();
    for (const a of A) ctx.lineTo(a.px,a.py);
    ctx.lineWidth=wire*2.6;
    ctx.strokeStyle='#6245e324';ctx.stroke();
    ctx.lineWidth=wire*1.8;ctx.strokeStyle='#387ae532';ctx.stroke();
    // Depth-sort short arcs so crossings alternate over and under.
    arcs.sort((i,j)=>A[i+3].depth-A[j+3].depth);
    const head = Math.max(t,0)*.096%1;
    const spectrum=ctx.createLinearGradient(-dial*.85,-dial*.5,dial*.85,dial*.5);
    spectrum.addColorStop(0,'#5cfff1');
    spectrum.addColorStop(.26,'#74ceff');
    spectrum.addColorStop(.54,'#b997ff');
    spectrum.addColorStop(.78,'#ff87db');
    spectrum.addColorStop(1,'#ffce91');
    const n = span<410 ? 9:12;
    for (const i of arcs) {
        const mid = A[i+3], z=mid.depth;
        const hue=240+38*mid.px/dial+18*mid.py/dial;
        const energy=Math.max(0,1-((head-(i+3)/count+1)%1)*14);

        // A dark interior separates the two sheets at each crossing.
        ctx.globalAlpha=.88;
        ctx.lineCap='butt';
        ctx.beginPath();
        for (let j=i;j<=i+6;++j) ctx.lineTo(A[j].px,A[j].py);
        ctx.lineWidth=wire*1.88*(1+z*.062);
        ctx.strokeStyle=`hsl(${hue} 68% ${14+z*3}%)`;ctx.stroke();
        ctx.lineCap='round';
        const base=spectrum;
        const bright='#fff3ff';
        ctx.lineWidth=.8;
        ctx.globalAlpha=.73+.101*z;
        ctx.strokeStyle=spectrum;
        ctx.beginPath();
        for(let j=i;j<i+6;j+=2){
            const a=A[j];
            ctx.moveTo(a.px+a.ax,a.py+a.ay);
            for(let k=1;k<=14;k++){
                const x=cos(k*tau/14),y=sin(k*tau/14);
                ctx.lineTo(a.px+a.ax*x+a.dx*y,a.py+a.ay*x+a.dy*y);
            }
        }
        ctx.stroke();
        for(let k=0;k<n;k++) {
            const angle=tau*k/n, x=cos(angle),y=sin(angle);
            ctx.globalAlpha=Math.min(1,.77+z*.12+energy*.45);
            ctx.strokeStyle= k===0 ? '#ffefb3' : k%3 ? base:bright;
            ctx.lineWidth=(k%3 ? 1.05:1.4)+energy;
            ctx.beginPath();
            for(let j=i;j<=i+6;j++){
                const a=A[j];
                ctx.lineTo(a.px+a.ax*x+a.dx*y,a.py+a.ay*x+a.dy*y);
            }
            ctx.stroke();
        }
    }
    ctx.globalCompositeOperation='lighter';
    // Five flowing luminous beads move continuously along the parametric torus-knot path.
    for(let k=0;k<5;k++){
        const index=((head+k/5)%1)*count, a=A[Math.floor(index)], b=A[Math.floor(index)+1], f=index%1;
        const x=a.px+f*(b.px-a.px),y=a.py+f*(b.py-a.py);
        const r=k===0?4.3:(k%2?2.9:2.2);
        ctx.globalAlpha=.86+.052*a.depth;
        const glow=ctx.createRadialGradient(x,y,0,x,y,r*5);
        glow.addColorStop(0,'#fffbe6');glow.addColorStop(.24,k===0?'#ffa46eb0':(k%2?'#69ffff95':'#ff9ad890'));glow.addColorStop(1,'#554aff00');
        ctx.fillStyle=glow;ctx.fillRect(x-r*5,y-r*5,r*10,r*10);
        ctx.fillStyle='#fff';
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
        if(!k){
            ctx.strokeStyle='#ffdeac';ctx.lineWidth=1.2;
            ctx.beginPath();ctx.arc(x,y,r*2.6,0,tau);ctx.stroke();
            ctx.shadowBlur=4;ctx.shadowColor='#131125';ctx.font='bold 11px Consolas,monospace';
            if(span>425){
                const offset=x>dial*.65?-70:14;
                ctx.globalCompositeOperation='source-over';
                ctx.fillStyle='#0e1029d9';ctx.fillRect(x+offset-3,y-22,62,16);
                ctx.fillStyle='#fff5ce';ctx.fillText('t = '+(2*head).toFixed(2)+'π',x+offset,y-10);
                ctx.globalCompositeOperation='lighter';
            }
        }
    }
    ctx.restore();
}


const inkToggle = document.getElementById('echo-ink');
const echoLayer = document.getElementById('echo');
function prepareArt() {
    document.body.classList.add('has-bay');
    if (echoLayer.firstElementChild || document.getElementById('echo-src')) return;
    const script = document.createElement('script');
    script.id = 'echo-src';
    script.src = 'assets/aemeath-art.js?v=v5';
    script.onerror = () => script.remove();
    document.head.append(script);
}
for (const btn of document.querySelectorAll('[data-mode="5"]')) {
    btn.addEventListener('pointerenter', prepareArt, {once:true});
    btn.addEventListener('focus', prepareArt, {once:true});
}
if (location.hash === '#aemeath') prepareArt();
else if (!navigator.connection?.saveData) {
    window.addEventListener('load', () => setTimeout(prepareArt, 1800), {once:true});
}
let gestureId = null, movedOrbit = false;
// Top-layer view reuses the live stage, including focus management and Escape.
const sceneView=document.createElement('dialog');
sceneView.id='scene-view';
sceneView.setAttribute('aria-label','放大互动场景');
document.body.append(sceneView);
const zoomKey=document.getElementById('zoom-stage');
const anchor=document.createElement('div');
anchor.style.gridArea='stage';
zoomKey.addEventListener('click',()=>{
    if(sceneView.open){ sceneView.close(); return; }
    anchor.style.height=stageEl.offsetHeight+'px';
    stageEl.replaceWith(anchor);
    sceneView.append(stageEl);
    document.body.classList.add('scene-focus');
    sceneView.showModal();
    zoomKey.setAttribute('aria-label','退出放大');
    zoomKey.title='退出放大 (Esc)';
    measureScene();
});
sceneView.addEventListener('close',()=>{
    document.body.classList.remove('scene-focus');
    anchor.replaceWith(stageEl);
    zoomKey.setAttribute('aria-label','放大场景');
    zoomKey.title='放大场景';
    zoomKey.focus({preventScroll:true});
    measureScene();
});
function measureScene() {
    const r = stageEl.getBoundingClientRect();
    const progress = sceneView.open?0:Math.max(0,Math.min(1,window.scrollY/Math.max(1,r.height)));
    const span = Math.min(r.width*1.16,(r.height-22)*1.25);
    window.sceneFrame = {
        x:r.left+r.width/2,
        y:sceneView.open?r.top+(r.height-22)/2:(r.top+window.scrollY+(r.height-22)*.5)*(1-progress) + progress*innerHeight*.49,
        span:Math.max(180,span)*(1+.3*progress)
    };
    if(document.body.classList.contains("fx-paused")) window.__WEBGL_COSMOS__?.renderStill?.();
}
measureScene();
new ResizeObserver(measureScene).observe(stageEl);
window.addEventListener('scroll',measureScene,{passive:true});
window.addEventListener('resize',measureScene);
inkToggle.addEventListener('click',()=>{
    const wire=echoLayer.classList.toggle('is-source');
    inkToggle.setAttribute('aria-pressed',String(wire));
    if(!wire) {
        for(const a of echoLayer.querySelector('svg')?.getAnimations({subtree:true}) || []) {
            if(a.effect?.getTiming?.().duration===5200) a.currentTime=5200;
        }
    }
    inkToggle.textContent=wire?'✦　返回彩色':'⟨ / ⟩　查看线稿';
});
const replayKey=document.getElementById('echo-replay');
replayKey.addEventListener('click',()=>{
    echoLayer.classList.remove('is-source');
    inkToggle.textContent='⟨ / ⟩　查看线稿';
    inkToggle.setAttribute('aria-pressed','false');
    for(const a of echoLayer.querySelector('svg')?.getAnimations({subtree:true}) || []){
        a.currentTime=0;
        if(a.playState!=='running') a.play();
    }
});
function endOrbit() {
    isPointerDown=canDragOrbit=movedOrbit=false;
    gestureId=null;
    chargeRatio=0;
    stageEl.classList.remove('dragging');
}
window.addEventListener('pointercancel',endOrbit);
window.addEventListener('blur',endOrbit);
stageEl.addEventListener('contextmenu',e=>{ if(e.pointerType==='touch') e.preventDefault() });
window.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || (gestureId!==null && gestureId!==e.pointerId)) return;
    mouseX = e.clientX;
    mouseY = e.clientY;
    mouseScreenX = e.clientX;
    mouseScreenY = e.clientY;
    if (coordsEl) coordsEl.textContent = `[${Math.round(e.clientX)}, ${Math.round(e.clientY)}]`;

    const rawDx = e.clientX - prevMouseX;
    const rawDy = e.clientY - prevMouseY;
    mouseSpeedX = rawDx * 0.45;
    mouseSpeedY = rawDy * 0.45;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;

    const nx = (e.clientX / width - 0.5) * 2;
    const ny = (e.clientY / height - 0.5) * 2;
    if (isPointerDown && canDragOrbit) {
        if(Math.hypot(e.clientX-pointerDownX,e.clientY-pointerDownY)>7){
            movedOrbit=true;
            chargeRatio=0;
        }
        const dxRot = rawDx / window.sceneFrame.span * 4.5;
        const dyRot = rawDy / window.sceneFrame.span * 3.2;
        dragOffsetRotY += dxRot;
        dragOffsetRotX = Math.max(-1.1, Math.min(1.1, dragOffsetRotX + dyRot));
        dragVelY = Math.max(-.08,Math.min(.08,dxRot * .38));
        dragVelX = Math.max(-.08,Math.min(.08,dyRot * .38));
    }
    targetRotY = nx * 0.48 + dragOffsetRotY;
    targetRotX = -ny * 0.36 + 0.15 + dragOffsetRotX;

    // 记录平滑光刃拖尾节点 (附带高精时间戳，支持静止后渐隐消散)
    mouseTrail.push({
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
        speed: Math.hypot(mouseSpeedX, mouseSpeedY)
    });
    if (mouseTrail.length > 45) mouseTrail.shift();

    // 快速划动喷射星尘火花
    if (Math.hypot(mouseSpeedX, mouseSpeedY) > 8 && Math.random() > 0.4) {
        sparks.push({
            x: e.clientX,
            y: e.clientY,
            vx: (Math.random() - 0.5) * 3 - mouseSpeedX * 0.2,
            vy: (Math.random() - 0.5) * 3 - mouseSpeedY * 0.2 - 0.5,
            life: 1.0,
            size: Math.random() * 3 + 1.5,
            color: Math.random() > 0.5 ? '#00f0ff' : '#ff758c'
        });
    }
});

// iOS 兼容陀螺仪权限申请与体感跟踪 (Gyroscope Hardware Sensor)
let gyroActive = false;
function initDeviceOrientation() {
    if (gyroActive) return;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(permissionState => {
            if (permissionState === 'granted') {
                attachOrientation();
            }
        }).catch(() => {});
    } else if (window.DeviceOrientationEvent) {
        attachOrientation();
    }
}
function attachOrientation() {
    gyroActive = true;
    window.addEventListener('deviceorientation', (e) => {
        if (e.gamma !== null && e.beta !== null) {
            const tiltX = Math.max(-45, Math.min(45, e.gamma)) / 45;
            const tiltY = Math.max(-45, Math.min(45, e.beta - 45)) / 45;
            targetRotY = tiltX * 0.45 + dragOffsetRotY;
            targetRotX = tiltY * 0.35 + 0.15 + dragOffsetRotX;
        }
    }, { passive: true });
}
window.addEventListener('touchstart', initDeviceOrientation, { once: true });
window.addEventListener('click', initDeviceOrientation, { once: true });

// 飞行雪绒联动天气彩蛋：点击爱弥斯，触发全景落樱星云爆发
function triggerSakuraBurst() {
    for (let i = 0; i < sakuraPetals.length; i++) {
        const p = sakuraPetals[i];
        const angle = Math.random() * Math.PI * 2;
        const spd = 7 + Math.random() * 11;
        p.blastVx = Math.cos(angle) * spd;
        p.blastVy = Math.sin(angle) * spd - 2.5;
        p.rotPitch += 0.8;
        p.rotYaw += 0.6;
    }
    screenShake = Math.max(screenShake, 3.8);
    if (typeof spawnBlastSparks === 'function') {
        spawnBlastSparks(window.innerWidth - 60, window.innerHeight - 60, 28, true);
    }
}

// 原生 Web Audio 动漫剧场版级空灵琶音与重低音共鸣发生器 (千本樱·终域爆发专用)
function playSakuraBurstAudio() {
    try {
        initAudio();
        const actx = audioCtx;
        if (!actx) return;
        if (actx.state === 'suspended') actx.resume();

        const now = actx.currentTime;
        // 1. 空灵璀璨八度琶音: C5, E5, G5, B5, C6, E6, G6
        const freqs = [523.25, 659.25, 783.99, 987.77, 1046.50, 1318.51, 1567.98];
        freqs.forEach((freq, idx) => {
            const osc = actx.createOscillator();
            const gain = actx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.05);
            gain.gain.setValueAtTime(0.001, now + idx * 0.05);
            gain.gain.exponentialRampToValueAtTime(0.2, now + idx * 0.05 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.5);
            osc.connect(gain);
            gain.connect(actx.destination);
            osc.start(now + idx * 0.05);
            osc.stop(now + idx * 0.05 + 0.55);
        });

        // 2. 震撼深沉的次低频引力下潜脉冲 (110Hz -> 32Hz)
        const subOsc = actx.createOscillator();
        const subGain = actx.createGain();
        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(110, now);
        subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.65);
        subGain.gain.setValueAtTime(0.25, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        subOsc.connect(subGain);
        subGain.connect(actx.destination);
        subOsc.start(now);
        subOsc.stop(now + 0.75);
    } catch (e) {}
}

// ================= 【千本樱·终域爆发】全屏超维粒子风暴核心大招 =================
let sakuraBurstTimer = 0;
function triggerSenbonzakuraBurst(e) {
    const heroBtn = document.getElementById('hero-sakura-btn');

    // 计算爆发中心点（优先点击坐标，否则取按钮中心）
    let originX = width * 0.5;
    let originY = height * 0.45;
    if (e && typeof e.clientX === 'number' && typeof e.clientY === 'number') {
        originX = e.clientX;
        originY = e.clientY;
    } else if (heroBtn) {
        const r = heroBtn.getBoundingClientRect();
        originX = r.left + r.width * 0.5;
        originY = r.top + r.height * 0.5;
    }

    // 1. 播放震撼空灵赛博琶音与引力共振
    playSakuraBurstAudio();

    // 2. 全景相机高能震颤
    screenShake = 16.0;
    if (window.__WEBGL_COSMOS__ && window.__WEBGL_COSMOS__.active) {
        window.__WEBGL_COSMOS__.triggerShockwave(originX, originY, 1.85);
    }

    // 3. 释放双重超能量子光环（高光粉樱环 + 赛博青光环）
    shockwaves.push({
        x: originX,
        y: originY,
        radius: 25,
        maxRadius: Math.max(width, height) * 1.5,
        opacity: 1.0,
        colorMain: 'rgba(255, 117, 140, ',
        colorHalo: 'rgba(255, 255, 255, ',
        power: 110,
        isSupernova: true
    });
    shockwaves.push({
        x: originX,
        y: originY,
        radius: 10,
        maxRadius: Math.max(width, height) * 1.25,
        opacity: 0.9,
        colorMain: 'rgba(0, 240, 255, ',
        colorHalo: 'rgba(168, 85, 247, ',
        power: 85,
        isSupernova: true
    });

    // 4. 喷涌高亮发光星尘粒子
    if (typeof spawnBlastSparks === 'function') {
        spawnBlastSparks(originX, originY, 150, true);
    }

    // 5. 千本樱星系螺旋大喷涌与切向暴风
    sakuraBurstTimer = 260; // 持续约 4.3 秒高能散华状态
    for (let i = 0; i < sakuraPetals.length; i++) {
        const p = sakuraPetals[i];
        const petalScreenX = p.x + width * 0.5;
        const petalScreenY = p.y + height * 0.5;
        const dx = petalScreenX - originX;
        const dy = petalScreenY - originY;
        const dist = Math.hypot(dx, dy) || 1;
        const angle = Math.atan2(dy, dx);

        // 强劲径向暴风速度 + 奇偶切向旋涡风暴
        const blastPower = 32 + Math.random() * 38;
        const spinSign = (i % 2 === 0) ? 1 : -1;
        const tangentPower = spinSign * (18 + Math.random() * 22);

        p.blastVx = Math.cos(angle) * blastPower - Math.sin(angle) * tangentPower;
        p.blastVy = Math.sin(angle) * blastPower + Math.cos(angle) * tangentPower;
        p.blastVz = (Math.random() - 0.5) * 50;

        p.rotPitch += (Math.random() - 0.5) * 5;
        p.rotYaw += (Math.random() - 0.5) * 5;
        p.rotRoll += (Math.random() - 0.5) * 5;
    }

    // 6. 联动飞行雪绒活体桌宠 (跳跃欢呼 + 弹出专属彩蛋名句)
    if (typeof setCompanionState === 'function') {
        setCompanionState('jump');
    }
    const petStage = document.getElementById('companion-avatar');
    if (petStage) {
        petStage.style.transform = 'scale(1.18) translateY(-8px)';
        setTimeout(() => {
            petStage.style.transform = 'scale(1) translateY(0)';
            if (typeof setCompanionState === 'function') setCompanionState('idle');
        }, 1300);
    }
    const compBubble = document.getElementById('companion-bubble');
    const compBubbleText = document.getElementById('companion-bubble-text');
    const compHintPill = document.getElementById('companion-hint-pill');
    if (compBubble && compBubbleText) {
        if (compHintPill) compHintPill.classList.add('hidden');
        compBubbleText.textContent = '「看，樱花落下来了。」';
        compBubble.style.display = 'block';
        compBubble.style.opacity = '1';
        setTimeout(() => {
            compBubble.style.opacity = '0';
            setTimeout(() => {
                compBubble.style.display = 'none';
                if (compHintPill) compHintPill.classList.remove('hidden');
            }, 250);
        }, 2800);
    }

    // 7. 按钮流光状态反馈与冷却保护
    if (heroBtn) {
        heroBtn.classList.add('sakura-bursting');
        heroBtn.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;"><span class="burst-sparkle">✨</span> 散华共鸣中...</span>';

        setTimeout(() => {
            heroBtn.classList.remove('sakura-bursting');
            heroBtn.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;"><svg class="cyber-svg-icon icon-sakura" viewBox="0 0 24 24"><path d="M12 3c-1.5 3.5-4 4.5-4 6.5a4 4 0 0 0 8 0c0-2-2.5-3-4-6.5z"/><path d="M5.5 8.5c3 1.5 4 4 3 6-1.5 2.5-4.5 1.5-6 .5-1.5-1 .5-4.5 3-6.5z"/><path d="M7 19c1.5-3 4-3.5 5.5-2 2 1.5 1.5 4.5.5 6-1 1.5-4.5.5-6-4z"/><path d="M17 19c-1.5-3-4-3.5-5.5-2-2 1.5-1.5 4.5-.5 6 1 1.5 4.5.5 6-4z"/><path d="M18.5 8.5c-3 1.5-4 4-3 6 1.5 2.5 4.5 1.5 6 .5 1.5-1-.5-4.5-3-6.5z"/><circle cx="12" cy="12" r="1.5"/></svg> 樱花散华</span>';
        }, 4200);
    }
}

// 喷射爆炸星尘
function spawnBlastSparks(x, y, count = 36, isSuper = false) {
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const spd = (isSuper ? 6 + Math.random() * 9 : 3 + Math.random() * 6);
        sparks.push({
            x: x,
            y: y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 1.0,
            size: isSuper ? Math.random() * 4.5 + 2 : Math.random() * 3 + 1.5,
            color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#00f0ff' : '#ff758c')
        });
    }
}

// 鼠标按下：触发点击冲击波，并开启引力坍缩蓄力 + 背景 3D 拖拽旋转
window.addEventListener('pointerdown', (e) => {
    if(!e.isPrimary || e.button!==0 || gestureId!==null || document.body.classList.contains('fx-paused')) return;
    canDragOrbit = !(e.target && e.target.closest && e.target.closest('button, a, input, summary, details, .hero-capsule-music-box, .music-card-modal, .anime-companion-widget, .terminal-modal, .arcade-modal, .bento-card, .tech-stack-card'));
    if(!canDragOrbit || (e.pointerType==='touch' && !stageEl.contains(e.target))) return;
    gestureId=e.pointerId;
    isPointerDown=true; movedOrbit=false;
    dragVelX=dragVelY=0;
    prevMouseX=mouseX=e.clientX; prevMouseY=mouseY=e.clientY;
    if(stageEl.contains(e.target)){
        stageEl.setPointerCapture(e.pointerId);
        stageEl.classList.add('dragging');
    }
    pointerDownTime = performance.now();
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    chargeRatio = 0;

    // 触发高亮双重核爆光环
    shockwaves.push({
        x: e.clientX,
        y: e.clientY,
        radius: 15,
        maxRadius: Math.max(width, height) * 0.5,
        opacity: 1.0,
        colorMain: 'rgba(0, 240, 255, ',
        colorHalo: 'rgba(255, 117, 140, ',
        power: 28,
        isSupernova: false
    });

    // 画面强烈物理震颤
    screenShake = Math.max(screenShake, 1.3);
    if (window.__WEBGL_COSMOS__ && window.__WEBGL_COSMOS__.active) {
        window.__WEBGL_COSMOS__.triggerShockwave(e.clientX, e.clientY, 0.85);
    }

    // 喷射36颗高初速辐射星尘
    spawnBlastSparks(e.clientX, e.clientY, 36, false);

    // 播放清脆科幻脉冲音效
    playSciFiAudio(580, 0.12, 'sine', false);
});

        // 鼠标松开：若蓄力达到引力奇点，则引爆【全屏超新星樱花散华大爆炸】！
window.addEventListener('pointerup', (e) => {
    if(gestureId!==e.pointerId) return;
    const holdTime = performance.now() - pointerDownTime;
    if (isPointerDown && !movedOrbit && holdTime > 300) {
        screenShake = 14.0;
        shockwaves.push({
            x: e.clientX,
            y: e.clientY,
            radius: 20,
            maxRadius: Math.max(width, height) * 0.95,
            opacity: 1.0,
            colorMain: 'rgba(255, 255, 255, ',
            colorHalo: 'rgba(255, 117, 140, ',
            power: 80, // 超强散华爆退力
            isSupernova: true
        });

        // 将汇聚在鼠标周围的花瓣狂暴炸向四面八方
        for (let j = 0; j < sakuraPetals.length; j++) {
            const p = sakuraPetals[j];
            const bDx = (p.x + width * 0.5) - e.clientX;
            const bDy = (p.y + height * 0.5) - e.clientY;
            const bDist = Math.hypot(bDx, bDy);
            if (bDist < 600) {
                const blastPower = (1 - bDist / 600) * 45;
                p.blastVx += (bDx / (bDist || 1)) * blastPower;
                p.blastVy += (bDy / (bDist || 1)) * blastPower;
                p.rotPitch += (Math.random() - 0.5) * 2;
                p.rotYaw += (Math.random() - 0.5) * 2;
            }
        }

        spawnBlastSparks(e.clientX, e.clientY, 80, true);
        playSciFiAudio(220, 0.45, 'triangle', true);
        if (window.__WEBGL_COSMOS__ && window.__WEBGL_COSMOS__.active) {
            window.__WEBGL_COSMOS__.triggerShockwave(e.clientX, e.clientY, 1.6);
        }
    }
    endOrbit();
    chargeRatio = 0;
});

        // ================= 3D 视觉模式切换总控制器 (彻底修复 12345 切换 + 全站主题色联动) =================
let previousMode = 0;
function switchVisualMode(modeIndex,silent=false) {
    if (currentMode !== 4) {
        previousMode = currentMode;
    }
    currentMode = modeIndex;
    if (modeIndex===5) prepareArt();
    document.body.dataset.visualMode = String(modeIndex);
    if(modeIndex===5 && echoLayer.classList.contains('is-source')) inkToggle.click();

    // 1. 同步更新所有顶部模式切换坞与备用按钮的激活态
    document.querySelectorAll('.dock-mode-btn, .mode-opt').forEach((btn) => {
        const m = parseInt(btn.getAttribute('data-mode'), 10);
        btn.setAttribute('aria-pressed',String(m===modeIndex));
        if (m === modeIndex) btn.classList.add('selected');
        else btn.classList.remove('selected');
    });

    // 2. 模式切换声效与小幅相机呼吸 + 同步 WebGL2 着色器模式平滑融合与时空跃迁冲击波
    if (window.__WEBGL_COSMOS__ && window.__WEBGL_COSMOS__.active) {
        window.__WEBGL_COSMOS__.setMode(modeIndex);
        if(!silent && !bgPauseReasons.size) window.__WEBGL_COSMOS__.triggerShockwave(window.sceneFrame.x, window.sceneFrame.y, .65);
    }
    if (!silent) playSciFiAudio(600 + modeIndex * 140, 0.08, 'sine', false);
    if (bgPauseReasons.size>0) mainRenderLoop(performance.now(),true);
}

// 全局绑定模式按钮点击事件 (覆盖 .dock-mode-btn 和 .mode-opt)
document.querySelectorAll('.dock-mode-btn, .mode-opt').forEach((btn) => {
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const m = parseInt(btn.getAttribute('data-mode'), 10);
        if (!isNaN(m)) switchVisualMode(m);
    });
});

const heroSakuraToggle = document.getElementById('hero-sakura-btn');
if (heroSakuraToggle) {
    heroSakuraToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerSenbonzakuraBurst(e);
    });
}

// 键盘 1-6 键位全局毫秒级监听
window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const termEl = document.getElementById('terminal-modal');
    if (termEl && termEl.classList.contains('open')) return;

    if (document.body.classList.contains('arcade-active')) return;
    if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        e.preventDefault();
        const m = parseInt(e.key, 10) - 1;
        switchVisualMode(m);
    }
});

// ---------- 1. 量子引力粒子云模型 (Core Particles · 设备自适应密度) ----------
const isAdaptiveCompact = (typeof window !== 'undefined' && window.innerWidth <= 768) || (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
const CORE_PARTICLE_COUNT = isAdaptiveCompact ? 380 : 650;
const coreParticles = [];
for (let i = 0; i < CORE_PARTICLE_COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    const radius = 90 + Math.pow(Math.random(), 2.2) * 380;
    coreParticles.push({
        x: radius * Math.sin(phi) * Math.cos(theta),
        y: radius * Math.sin(phi) * Math.sin(theta),
        z: radius * Math.cos(phi),
        baseRadius: radius,
        angle: theta,
        speed: (0.002 + Math.random() * 0.004) * (Math.random() > 0.5 ? 1 : -1),
        size: 1 + Math.random() * 2.4,
        colorType: Math.random(),
        blastVx: 0,
        blastVy: 0,
        blastVz: 0
    });
}

// ---------- 2. 矩阵数字雨模型 (双层景深 + 鼠标扰动) ----------
const matrixCols = Math.floor(window.innerWidth / 20) + 10;
const matrixDrops = [];
const matrixFarDrops = [];
for (let i = 0; i < matrixCols; i++) {
    matrixDrops[i] = Math.floor(Math.random() * -50);
    matrixFarDrops[i] = Math.floor(Math.random() * -40);
}
window.addEventListener('resize',()=>{
    const columns=Math.ceil(innerWidth/20)+10;
    while(matrixDrops.length<columns)matrixDrops.push(Math.floor(Math.random()*-50));
    while(matrixFarDrops.length<columns)matrixFarDrops.push(Math.floor(Math.random()*-40));
    matrixDrops.length=columns;
    matrixFarDrops.length=columns;
    if(bgPauseReasons.size>0)mainRenderLoop(performance.now(),true);
});
const matrixChars = Array.from('0123456789ABCDEFSHERLOCKAGENT01アイウエオカキクケコサシスセソタチツテト🌸✨⚡');

// ---------- 3. 全局常驻三维赛博樱花散华引擎（离屏高清透光花瓣 Sprite + 三层景深纵深） ----------
const sakuraSprites = (() => {
    const variants = [
        { core: '#fff5f8', mid: '#ff9eb5', edge: '#ff5c8a', stroke: 'rgba(255, 224, 236, 0.92)', glow: 'rgba(255, 117, 140, 0.45)', vein: 'rgba(255, 255, 255, 0.48)' }, // 0: softPink
        { core: '#ffffff', mid: '#ffe6f0', edge: '#ffb8d0', stroke: 'rgba(255, 255, 255, 0.95)', glow: 'rgba(255, 196, 220, 0.50)', vein: 'rgba(255, 160, 190, 0.35)' }, // 1: luminousWhite
        { core: '#ffd1dc', mid: '#ff6b98', edge: '#e11d48', stroke: 'rgba(255, 190, 210, 0.90)', glow: 'rgba(244, 63, 94, 0.45)', vein: 'rgba(255, 235, 240, 0.38)' },  // 2: deepSakura
        { core: '#e6ffff', mid: '#5eead4', edge: '#00f0ff', stroke: 'rgba(224, 255, 255, 0.95)', glow: 'rgba(0, 240, 255, 0.52)', vein: 'rgba(255, 255, 255, 0.45)' },   // 3: cyberCyan
        { core: '#fffbeb', mid: '#fde047', edge: '#ff758c', stroke: 'rgba(255, 245, 200, 0.98)', glow: 'rgba(251, 191, 36, 0.58)', vein: 'rgba(255, 255, 255, 0.58)' }   // 4: goldBurst
    ];
    return variants.map((cfg) => {
        const off = document.createElement('canvas');
        off.width = 72;
        off.height = 72;
        const octx = off.getContext('2d');
        if (!octx) return off;

        octx.translate(36, 36);

        // 外圈柔和光晕（预烘焙至贴图，运行时零 shadowBlur 开销）
        const halo = octx.createRadialGradient(0, 0, 4, 0, 0, 34);
        halo.addColorStop(0, cfg.glow);
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        octx.fillStyle = halo;
        octx.beginPath();
        octx.arc(0, 0, 34, 0, Math.PI * 2);
        octx.fill();

        // 饱满双曲率二次元花瓣轮廓（带优雅顶角缺口）
        const s = 17;
        octx.beginPath();
        octx.moveTo(0, -s * 1.15);
        octx.bezierCurveTo(-s * 1.05, -s * 0.45, -s * 1.28, s * 0.65, -s * 0.36, s * 1.25);
        octx.lineTo(0, s * 0.88);
        octx.lineTo(s * 0.36, s * 1.25);
        octx.bezierCurveTo(s * 1.28, s * 0.65, s * 1.05, -s * 0.45, 0, -s * 1.15);
        octx.closePath();

        const fillGrad = octx.createRadialGradient(0, -s * 0.35, 1, 0, s * 0.25, s * 1.35);
        fillGrad.addColorStop(0, cfg.core);
        fillGrad.addColorStop(0.55, cfg.mid);
        fillGrad.addColorStop(1, cfg.edge);
        octx.fillStyle = fillGrad;
        octx.fill();

        octx.lineWidth = 1.2;
        octx.strokeStyle = cfg.stroke;
        octx.stroke();

        // 花脉微光细节
        octx.beginPath();
        octx.moveTo(0, -s * 0.9);
        octx.quadraticCurveTo(-s * 0.08, 0, 0, s * 0.72);
        octx.moveTo(0, -s * 0.3);
        octx.quadraticCurveTo(-s * 0.32, s * 0.15, -s * 0.28, s * 0.62);
        octx.moveTo(0, -s * 0.3);
        octx.quadraticCurveTo(s * 0.32, s * 0.15, s * 0.28, s * 0.62);
        octx.strokeStyle = cfg.vein;
        octx.lineWidth = 0.8;
        octx.stroke();

        return off;
    });
})();

const SAKURA_COUNT = isAdaptiveCompact ? 70 : 145;
const sakuraPetals = [];
for (let i = 0; i < SAKURA_COUNT; i++) {
    const layerRoll = Math.random();
    let depthLayer = 1; // 0: 近景大花瓣, 1: 中景主力, 2: 远景飘絮
    let zVal = (Math.random() - 0.5) * 440;
    let petalSize = 8.0 + Math.random() * 6.0;
    if (layerRoll < 0.15) {
        depthLayer = 0;
        zVal = -430 + Math.random() * 190;
        petalSize = 13.0 + Math.random() * 8.0;
    } else if (layerRoll > 0.70) {
        depthLayer = 2;
        zVal = 200 + Math.random() * 280;
        petalSize = 5.5 + Math.random() * 3.5;
    }

    const hueRoll = Math.random();
    let spriteIdx = 0;
    if (hueRoll > 0.84) spriteIdx = 3;      // 16% 冰青赛博荧光樱
    else if (hueRoll > 0.66) spriteIdx = 2; // 18% 深绯霓虹樱
    else if (hueRoll > 0.42) spriteIdx = 1; // 24% 纯白通透晚樱

    sakuraPetals.push({
        x: (Math.random() - 0.5) * 1900,
        y: (Math.random() - 0.5) * 1500,
        z: zVal,
        vx: 0.65 + Math.random() * 1.35,
        vy: 0.75 + Math.random() * 1.45,
        vz: (Math.random() - 0.5) * 0.5,
        blastVx: 0,
        blastVy: 0,
        blastVz: 0,
        rotPitch: Math.random() * Math.PI * 2,
        rotYaw: Math.random() * Math.PI * 2,
        rotRoll: Math.random() * Math.PI * 2,
        pitchSpeed: 0.02 + Math.random() * 0.032,
        yawSpeed: 0.014 + Math.random() * 0.024,
        size: petalSize,
        depthLayer: depthLayer,
        spriteIdx: spriteIdx,
        notch: 0.2 + Math.random() * 0.2,
        colorType: hueRoll
    });
}

// 3D 投影变换与景深缩放函数
function project3D(x, y, z, cx, cy, fov = 700) {
    const rotCosX = Math.cos(rotX);
    const rotSinX = Math.sin(rotX);
    const rotCosY = Math.cos(rotY);
    const rotSinY = Math.sin(rotY);

    const x1 = x * rotCosY + z * rotSinY;
    const z1 = -x * rotSinY + z * rotCosY;

    const y2 = y * rotCosX - z1 * rotSinX;
    const z2 = y * rotSinX + z1 * rotCosX;

    const zDist = z2 + 650;
    if (zDist <= 10) return null;

    const scale = fov / zDist;
    return {
        x: cx + x1 * scale,
        y: cy + y2 * scale,
        depth: zDist,
        scale: scale
    };
}

let lastBass = 0;
let lastFrameTime = performance.now();
let startTime = performance.now();
let mainRafId = 0;
let maxPageScroll = 1;
new ResizeObserver(() => {
    maxPageScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
}).observe(document.body);
let hasWebGLCosmos = false;
function enableCosmos() {
    if (!window.__WEBGL_COSMOS__?.active || hasWebGLCosmos) return;
    hasWebGLCosmos = true;
    const cosmos = window.__WEBGL_COSMOS__;
    cosmos.setPaused(bgPauseReasons.size > 0);
    if (cosmos.getMode() !== currentMode) cosmos.setMode(currentMode);
    if (bgPauseReasons.size > 0) {
        mainRenderLoop(performance.now(), true);
        cosmos.renderStill();
    }
    document.body.classList.add('webgl-active');
    const engEl = document.getElementById('telemetry-engine-name');
    if (engEl) {
        engEl.textContent = window.__WEBGL_COSMOS__.isWebGL2
            ? 'WEBGL2 SHADER + 3D KINETIC'
            : 'WEBGL SHADER + 3D KINETIC';
    }
}

const bgPauseReasons = new Set();
const fxToggleBtn = document.getElementById('fx-motion-toggle');
const fxToggleLabel = document.getElementById('fx-motion-label');
const reducedMotionMq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
if (reducedMotionMq && reducedMotionMq.matches) {
    bgPauseReasons.add('reduced-motion');
}

function syncBgFxPlayback() {
    const shouldPause = bgPauseReasons.size > 0;
    document.body.classList.toggle('fx-paused', shouldPause);
    if (hasWebGLCosmos) {
        window.__WEBGL_COSMOS__.setPaused(shouldPause);
    }
    if (shouldPause) {
        endOrbit();
        if (mainRafId) {
            cancelAnimationFrame(mainRafId);
            mainRafId = 0;
        }
    } else if (!mainRafId) {
        lastFrameTime = performance.now();
        mainRafId = requestAnimationFrame(mainRenderLoop);
    }
    if (fxToggleBtn && fxToggleLabel) {
        const userPaused = bgPauseReasons.has('user') || bgPauseReasons.has('reduced-motion');
        fxToggleBtn.classList.toggle('active', !userPaused);
        fxToggleLabel.textContent = userPaused ? 'FX: PAUSE' : 'FX: ON';
    }
}

window.__SET_BG_FX_PAUSED__ = function (reason, paused) {
    if (paused) bgPauseReasons.add(reason);
    else bgPauseReasons.delete(reason);
    syncBgFxPlayback();
};

if (fxToggleBtn) {
    fxToggleBtn.addEventListener('click', () => {
        if (bgPauseReasons.has('user') || bgPauseReasons.has('reduced-motion')) {
            bgPauseReasons.delete('user');
            bgPauseReasons.delete('reduced-motion');
        } else {
            bgPauseReasons.add('user');
        }
        syncBgFxPlayback();
    });
}

document.addEventListener('visibilitychange', () => {
    window.__SET_BG_FX_PAUSED__('hidden', document.hidden);
});

const heroPlayerForAudioFx = document.getElementById('hero-cloud-player');

// ================= 主渲染循环动力学 (Main 60FPS Loop) =================
function mainRenderLoop(now,still=false) {
    if (!still && bgPauseReasons.size > 0) {
        mainRafId = 0;
        return;
    }
    if(!still) mainRafId = requestAnimationFrame(mainRenderLoop);
    const dt = (now - lastFrameTime) * 0.001;
    lastFrameTime = now;
    const dtRatio = Math.min(2.5, Math.max(0.2, dt / (1 / 60)));
    const t = Math.max(0, now - startTime) * 0.00085;

    // 实时 FPS 遥测计算
    frameCounter++;
    if (now - lastFpsUpdate > 500) {
        const currentFps = (frameCounter * 1000 / (now - lastFpsUpdate)).toFixed(1);
        if (fpsEl) fpsEl.textContent = currentFps;
        frameCounter = 0;
        lastFpsUpdate = now;
    }

    // 拖拽惯性旋转动量衰减 + 柔和阻尼跟踪相机旋转
    if (!isPointerDown && (Math.abs(dragVelX) > 0.0005 || Math.abs(dragVelY) > 0.0005)) {
        dragOffsetRotY += dragVelY * dtRatio;
        dragOffsetRotX = Math.max(-1.1, Math.min(1.1, dragOffsetRotX + dragVelX * dtRatio));
        dragVelX *= Math.pow(0.93, dtRatio);
        dragVelY *= Math.pow(0.93, dtRatio);
        const nxNow = (mouseX / Math.max(width, 1) - 0.5) * 2;
        const nyNow = (mouseY / Math.max(height, 1) - 0.5) * 2;
        targetRotY = nxNow * 0.48 + dragOffsetRotY;
        targetRotX = -nyNow * 0.36 + 0.15 + dragOffsetRotX;
    }
    rotX += (targetRotX - rotX) * 0.07 * dtRatio;
    rotY += (targetRotY - rotY) * 0.07 * dtRatio;

    // 相机震颤衰减与位置计算
    let shakeOffsetX = 0, shakeOffsetY = 0;
    if (screenShake > 0.05) {
        shakeOffsetX = (Math.random() - 0.5) * screenShake;
        shakeOffsetY = (Math.random() - 0.5) * screenShake;
        screenShake *= Math.pow(0.88, dtRatio);
    }

    // 清理主图层与特效图层 (模式 3 骇客矩阵使用 destination-out 透明渐变拖尾，透出下方 WebGL2 电路背景)
    if (currentMode !== 3) {
        ctx.clearRect(0, 0, width, height);
    } else if (hasWebGLCosmos) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
    } else {
        ctx.fillStyle = 'rgba(3, 7, 18, 0.22)';
        ctx.fillRect(0, 0, width, height);
    }
    fxCtx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(shakeOffsetX, shakeOffsetY);

    const {x:cx,y:cy,span} = window.sceneFrame;
    if (currentMode===5 && !still) {
        const theta=rotY*1.12, ring=span*(.39-.09*chargeRatio);
        echoLayer.style.translate = (Math.sin(theta)*17)+'px '+(rotX*6)+'px';
        // Two tilted, independently rotating elliptic orbits, with perspective.
        ctx.save();
        ctx.globalCompositeOperation='lighter';
        for(let band of [-1,1]){
            for(let n=0;n<136;n++){
                const u=n*Math.PI/68+t*.34*band+theta;
                const x=Math.sin(u),z=Math.cos(u);
                const v=z*.32*Math.cos(rotX) + Math.sin(rotX)*.31*z*band;
                const k=1/(1-z*.16), a=.39*band+Math.sin(t*.2)*.11+.31*Math.sin(theta);
                const px=cx+ring*k*(x*Math.cos(a)-v*Math.sin(a));
                const py=cy+ring*k*(v*Math.cos(a)+x*Math.sin(a));
                ctx.fillStyle=band>0?'#ff9eca':'#84fdff';
                ctx.globalAlpha=(.58+.30*z)*(n%17===0?1:.5);
                ctx.beginPath();ctx.arc(px,py,k*(n%17===0?3.05:.9),0,Math.PI*2);ctx.fill();
            }
        }
        ctx.restore();
    }

    // 检测真实声学 FFT 频谱低音能量，注入震撼低音共振张缩
    let beatPulse = 1.0;
    let audioBassEnergy = 0;
    let audioMidEnergy = 0;
    if (typeof analyser !== 'undefined' && analyser && typeof audioDataArray !== 'undefined' && audioDataArray) {
        try {
            analyser.getByteFrequencyData(audioDataArray);
            const bassSum = audioDataArray[0] + audioDataArray[1] + audioDataArray[2] + audioDataArray[3];
            const midSum = audioDataArray[6] + audioDataArray[7] + audioDataArray[8] + audioDataArray[9];
            audioBassEnergy = bassSum / (4 * 255);
            audioMidEnergy = midSum / (4 * 255);
        } catch(e) {}
    }
    if (audioBassEnergy > 0.04) {
        beatPulse = 1.0 + audioBassEnergy * 0.42;
    } else if (typeof isBgmPlaying !== 'undefined' && isBgmPlaying) {
        const synthPulse = 0.28 + 0.18 * Math.sin(now * 0.006);
        audioBassEnergy = synthPulse;
        audioMidEnergy = 0.22 + 0.15 * Math.cos(now * 0.0045);
        beatPulse = 1.0 + Math.sin(now * 0.006) * 0.12;
    }

    if (heroPlayerForAudioFx && (audioBassEnergy > 0 || lastBass !== 0)) {
        lastBass = audioBassEnergy;
        heroPlayerForAudioFx.style.setProperty('--audio-level', Math.min(1, audioBassEnergy * 1.35).toFixed(3));
    }

    // 引力奇点蓄力进度计算
    if (isPointerDown && !movedOrbit) {
        const holdDuration = now - pointerDownTime;
        chargeRatio = Math.min(1.0, holdDuration / 600);
    }

    if (hasWebGLCosmos) {
        const docMaxScroll = maxPageScroll;
        const scrollNorm = Math.min(1, Math.max(0, (window.scrollY || 0) / docMaxScroll));
        window.__WEBGL_COSMOS__.updateState({
            rotX: rotX,
            rotY: rotY,
            mouseX: mouseX,
            mouseY: mouseY,
            charge: chargeRatio,
            bass: audioBassEnergy,
            mid: audioMidEnergy,
            scroll: scrollNorm,
            shake: Math.min(1.0, screenShake / 16.0)
        });
    }

    // ================= 模式 0: 量子引力核心与全息粒子云 =================
    if (currentMode === 0) {
        if (!hasWebGLCosmos) {
            const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, span*.54 * beatPulse);
            coreGrad.addColorStop(0, 'rgba(0, 240, 255, 0.16)');
            coreGrad.addColorStop(0.35, 'rgba(168, 85, 247, 0.08)');
            coreGrad.addColorStop(1, 'transparent');
            ctx.fillStyle = coreGrad;
            ctx.fillRect(0, 0, width, height);
            // CPU projection for devices where shader rendering is disabled.
            const r=span*.218;
            const points=[[0,-1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,1,0]]
                .map(([x,y,z])=>project3D(x*r,y*r,z*r,cx,cy));
            for(let i=1;i<5;i++){
                for(let top of [0,5]){
                    const face=[points[top],points[i],points[1+i%4]];
                    if(face.some(p=>!p))continue;
                    ctx.beginPath();
                    face.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();
                    ctx.fillStyle=top?'#f67bbe26':'#81dfff33';ctx.strokeStyle='#c1ebffd8';ctx.fill();ctx.stroke();
                }
            }
        }

        const projectedPts = [];
        const orbitScale = span/675;
        for (let i = 0; i < coreParticles.length; i++) {
            const p = coreParticles[i];
            p.angle += p.speed;

            // 冲击波对粒子的爆发扩散衰减
            p.blastVx *= 0.92;
            p.blastVy *= 0.92;
            p.blastVz *= 0.92;

            // 长按奇点向心拉扯
            if (isPointerDown && chargeRatio > 0.2) {
                const pullFactor = chargeRatio * 0.06;
                p.blastVx += (pointerDownX - cx - p.x) * pullFactor * 0.05;
                p.blastVy += (pointerDownY - cy - p.y) * pullFactor * 0.05;
            }

            const curX = p.baseRadius * Math.cos(p.angle) * beatPulse + p.blastVx;
            const curY = p.baseRadius * Math.sin(p.angle) * 0.75 * beatPulse + Math.sin(p.angle * 3 + t) * 25 + p.blastVy;
            const curZ = p.z + Math.cos(p.angle * 2 + t * 0.5) * 30 + p.blastVz;

            const proj = project3D(curX * orbitScale, curY * orbitScale, curZ * orbitScale, cx, cy);
            if (proj) {
                projectedPts.push({
                    x: proj.x,
                    y: proj.y,
                    depth: proj.depth,
                    size: p.size * proj.scale,
                    colorType: p.colorType
                });
            }
        }

        // 邻近量子流线交织
        const connectionDist = 52 * orbitScale;
        ctx.lineWidth = 0.65;
        for (let i = 0; i < projectedPts.length; i += 2) {
            const p1 = projectedPts[i];
            for (let j = i + 1; j < Math.min(i + 12, projectedPts.length); j++) {
                const p2 = projectedPts[j];
                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < connectionDist) {
                    const alpha = (1 - dist / connectionDist) * 0.24;
                    ctx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }
        }

        // 绘制量子发光粒子
        for (let i = 0; i < projectedPts.length; i++) {
            const pt = projectedPts[i];
            const depthAlpha = Math.max(0.15, Math.min(1, 1 - (pt.depth - 350) / 700));
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, Math.max(0.45, pt.size * 0.62), 0, Math.PI * 2);

            if (pt.colorType < 0.5) {
                ctx.fillStyle = `rgba(191, 225, 255, ${depthAlpha * 0.78})`;
            } else if (pt.colorType < 0.8) {
                ctx.fillStyle = `rgba(255, 243, 214, ${depthAlpha * 0.82})`;
            } else {
                ctx.fillStyle = `rgba(255, 186, 206, ${depthAlpha * 0.85})`;
            }
            ctx.fill();
        }
    }

    // ================= 模式 1: 赛博空间上下双层镜像网格隧道 (WebGL2 在线时由 GPU 全权渲染) =================
    else if (currentMode === 1 && !hasWebGLCosmos) {
        const gridCols = 36, gridRows = 28, cellW = 44, cellH = 44;
        ctx.save();

        // 1. 地面赛博起伏网格 (Floor Grid)
        for (let r = 0; r < gridRows; r++) {
            ctx.beginPath();
            let started = false;
            for (let c = 0; c < gridCols; c++) {
                const gx = (c - gridCols / 2) * cellW;
                const gz = (r - gridRows / 2) * cellH;
                // 动态三维波浪地形
                const waveDist = Math.hypot(gx, gz);
                const gy = 190 + Math.sin(c * 0.38 + t * 2.2) * 26 + Math.cos(r * 0.35 - t * 1.8) * 20 + Math.sin(waveDist * 0.02 - t * 3) * 16;
                const proj = project3D(gx, gy, gz, cx, cy + 30);
                if (proj) {
                    if (!started) { ctx.moveTo(proj.x, proj.y); started = true; }
                    else { ctx.lineTo(proj.x, proj.y); }
                }
            }
            ctx.strokeStyle = r % 4 === 0 ? 'rgba(0, 240, 255, 0.45)' : 'rgba(168, 85, 247, 0.24)';
            ctx.lineWidth = r % 4 === 0 ? 1.2 : 0.75;
            ctx.stroke();
        }

        // 2. 纵向深度线 (纵深网络连线，形成真正棋盘空间网格)
        for (let c = 0; c < gridCols; c += 2) {
            ctx.beginPath();
            let started = false;
            for (let r = 0; r < gridRows; r++) {
                const gx = (c - gridCols / 2) * cellW;
                const gz = (r - gridRows / 2) * cellH;
                const gy = 190 + Math.sin(c * 0.38 + t * 2.2) * 26 + Math.cos(r * 0.35 - t * 1.8) * 20;
                const proj = project3D(gx, gy, gz, cx, cy + 30);
                if (proj) {
                    if (!started) { ctx.moveTo(proj.x, proj.y); started = true; }
                    else { ctx.lineTo(proj.x, proj.y); }
                }
            }
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }

        // 3. 天顶镜像对冲网格 (Ceiling Grid - 打造完整折跃隧道氛围)
        for (let r = 0; r < gridRows; r += 2) {
            ctx.beginPath();
            let started = false;
            for (let c = 0; c < gridCols; c += 2) {
                const gx = (c - gridCols / 2) * cellW;
                const gz = (r - gridRows / 2) * cellH;
                const gy = -240 - Math.sin(c * 0.3 + t * 1.5) * 20 - Math.cos(r * 0.3 - t * 1.2) * 18;
                const proj = project3D(gx, gy, gz, cx, cy - 20);
                if (proj) {
                    if (!started) { ctx.moveTo(proj.x, proj.y); started = true; }
                    else { ctx.lineTo(proj.x, proj.y); }
                }
            }
            ctx.strokeStyle = 'rgba(255, 117, 140, 0.22)';
            ctx.lineWidth = 0.75;
            ctx.stroke();
        }

        // 4. 地平线发光脉冲带
        const horizonY = cy + 30;
        const gradH = ctx.createLinearGradient(0, horizonY - 15, 0, horizonY + 15);
        gradH.addColorStop(0, 'rgba(0, 240, 255, 0)');
        gradH.addColorStop(0.5, 'rgba(0, 240, 255, 0.25)');
        gradH.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = gradH;
        ctx.fillRect(0, horizonY - 15, width, 30);

        ctx.restore();
    }

    else if (currentMode === 2) {
        renderKnot(ctx,cx,cy,span,t,audioBassEnergy);
    }

    // ================= 模式 3: 矩阵数字雨 (双层景深 + 3D 视差倾角 + 鼠标气动扰动) =================
    else if (currentMode === 3) {
        if (!hasWebGLCosmos) {
            ctx.fillStyle = 'rgba(3, 4, 8, 0.14)';
            ctx.fillRect(0, 0, width, height);
        }
        // Far depth layer: smaller, slower, glacier-cyan ambient stream
        ctx.save();
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.translate(Math.sin(rotY) * 32, -(rotX - 0.15) * 30);
        for (let i = 0; i < matrixFarDrops.length; i += 2) {
            const char = matrixChars[(Math.floor(t * 20) + i * 7) % matrixChars.length];
            const fx = i * 22 + 9;
            const fy = matrixFarDrops[i] * 17;
            ctx.fillStyle = 'rgba(116, 218, 255, 0.28)';
            ctx.fillText(char, fx, fy);
            if (fy > height && Math.random() > 0.985) matrixFarDrops[i] = -6;
            matrixFarDrops[i] += dtRatio * 0.24;
        }
        ctx.restore();

        // Near crisp layer with smooth pointer repulsion & sakura/cyan spark
        ctx.save();
        ctx.font = '13px JetBrains Mono, monospace';
        const ox = Math.sin(rotY) * 78;
        const oy = -(rotX - 0.15) * 75;
        ctx.translate(ox, oy);
        for (let i = 0; i < matrixDrops.length; i++) {
            const char = matrixChars[Math.floor(Math.random() * matrixChars.length)];
            let x = i * 22;
            const y = matrixDrops[i] * 20;
            const dx = (x + ox) - mouseX;
            const dy = (y + oy) - mouseY;
            const dist = Math.hypot(dx, dy);
            let nearMouse = false;
            if (dist < 145 && dist > 1) {
                const push = (1 - dist / 145) * 24;
                x += (dx / dist) * push;
                nearMouse = true;
            }
            ctx.fillStyle = nearMouse ? '#ffd4ec' : '#ffffff';
            ctx.fillText(char, x, y);
            ctx.fillStyle = nearMouse ? 'rgba(130, 245, 255, 0.85)' : 'rgba(90, 255, 208, 0.58)';
            ctx.fillText(char, x, y - 20);
            if (y > height && Math.random() > 0.975) matrixDrops[i] = 0;
            matrixDrops[i] += dtRatio * (nearMouse ? 0.68 : 0.47);
        }
        ctx.restore();
    }

    // ================= 模式 4: 超维星轨跃迁 (WebGL2 在线时由 GPU 虫洞隧道主渲染，前景叠少量高光流光星尘) =================
    else if (currentMode === 4) {
        if (!window.warpStars) {
            window.warpStars = [];
            const starTotal = hasWebGLCosmos ? 340 : 580;
            for (let s = 0; s < starTotal; s++) {
                window.warpStars.push({
                    x: (Math.random() - 0.5) * 1600,
                    y: (Math.random() - 0.5) * 1200,
                    z: Math.random() * 1000 + 10,
                    pz: Math.random() * 1000 + 10
                });
            }
        }

        const warpCx = cx + Math.sin(rotY)*span*.22;
        const warpCy = cy - rotX*span*.16;

        ctx.save();
        for (let s = 0; s < window.warpStars.length; s++) {
            const star = window.warpStars[s];
            star.pz = star.z;
            star.z -= (10+chargeRatio*19+Math.sin(t*2.75)*3)*dtRatio; // 相对论超光速折跃速度
            if (star.z <= 10) {
                star.z = 1000;
                star.pz = 1000;
                star.x = (Math.random() - 0.5) * 1600;
                star.y = (Math.random() - 0.5) * 1200;
            }

            const k = span*.49 / star.z;
            const pk = span*.49 / (star.z+26+chargeRatio*50);
            const sx = star.x * k + warpCx;
            const sy = star.y * k + warpCy;
            const psx = star.x * pk + warpCx;
            const psy = star.y * pk + warpCy;

            if (sx >= 0 && sx <= width && sy >= 0 && sy <= height) {
                const alpha = Math.min(.88, (1-star.z/1000)*1.4)*Math.max(0,Math.min(1,(Math.hypot(sx-warpCx,sy-warpCy)/span-.137)*6));
                ctx.beginPath();
                ctx.moveTo(psx, psy);
                ctx.lineTo(sx, sy);
                ctx.strokeStyle = s % 3 === 0 ? `rgba(0, 240, 255, ${alpha})` : (s % 3 === 1 ? `rgba(255, 117, 140, ${alpha})` : `rgba(255, 255, 255, ${alpha})`);
                ctx.lineWidth = Math.max(.65,(1-star.z/1000)*1.78);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // ================= 4. 全局常驻三维赛博樱花散华 (高清 Sprite 景深光栅化流水线) =================
    const mouseSpeed = Math.hypot(mouseSpeedX, mouseSpeedY);
    if (sakuraBurstTimer > 0) {
        sakuraBurstTimer = Math.max(0, sakuraBurstTimer - dtRatio);
    }
    const burstRatio = sakuraBurstTimer > 0 ? Math.min(1, sakuraBurstTimer / 260) : 0;

    // 散华爆发期：屏幕边缘柔和樱霞氛围晕光（平滑衰减，无闪烁）
    if (burstRatio > 0.01) {
        const maxR = Math.hypot(width, height) * 0.58;
        const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, maxR * 0.35, width * 0.5, height * 0.5, maxR);
        vig.addColorStop(0, 'rgba(255, 117, 140, 0)');
        vig.addColorStop(0.75, `rgba(255, 117, 140, ${(0.08 * burstRatio).toFixed(3)})`);
        vig.addColorStop(1, `rgba(255, 117, 140, ${(0.24 * burstRatio).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
    }

    // Keep the portrait legible even when a petal passes close to the camera.
    const activeSakuraLimit = (sakuraBurstTimer > 0) ? sakuraPetals.length :
                              (currentMode === 0) ? Math.floor(sakuraPetals.length * 0.35) :
        (currentMode === 3 || currentMode === 5) ? Math.floor(sakuraPetals.length * 0.33) :
        (currentMode === 4 || currentMode === 2) ? Math.floor(sakuraPetals.length*.13) :
                              sakuraPetals.length;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const scrollFade = Math.max(0.12, 1.0 - (scrollY / (height * 0.85)) * 0.88);

    // Phase 1: 物理移动更新与 3D 投影预计算
    for (let i = 0; i < activeSakuraLimit; i++) {
        const p = sakuraPetals[i];

        p.blastVx *= Math.pow(0.94, dtRatio);
        p.blastVy *= Math.pow(0.94, dtRatio);
        p.blastVz *= Math.pow(0.94, dtRatio);

        p.x += (p.vx + Math.sin(t + i * 0.7) * 0.6 + p.blastVx) * dtRatio;
        p.y += (p.vy + p.blastVy) * dtRatio;
        p.z += (p.vz + p.blastVz) * dtRatio;
        p.rotPitch += p.pitchSpeed * dtRatio;
        p.rotYaw += p.yawSpeed * dtRatio;

        // 物理交互 1: 鼠标移动气动流体风洞 (拂面落英)
        const dx = p.x - (mouseX - width * 0.5);
        const dy = p.y - (mouseY - height * 0.5);
        const distSq = dx * dx + dy * dy;
        if (distSq < 52000 && distSq > 15) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 230) * 15 * dtRatio;
            p.x += (dx / dist) * force + mouseSpeedX * 0.35 * dtRatio;
            p.y += (dy / dist) * force + mouseSpeedY * 0.35 * dtRatio;
            p.rotYaw += mouseSpeed * 0.045 * dtRatio;
            p.rotPitch += mouseSpeed * 0.055 * dtRatio;
        }

        // 物理交互 2: 长按鼠标引力奇点 ——【樱花星系超强螺旋汇聚！】
        if (isPointerDown && !movedOrbit) {
            const pullDx = (pointerDownX - width * 0.5) - p.x;
            const pullDy = (pointerDownY - height * 0.5) - p.y;
            const pullDist = Math.hypot(pullDx, pullDy);
            if (pullDist < 750) {
                const pullFactor = Math.min(32, 750 / (pullDist + 35)) * (0.6 + chargeRatio * 1.5) * dtRatio;
                p.x += (pullDx / (pullDist || 1)) * pullFactor * 1.1 - (pullDy / (pullDist || 1)) * (pullFactor * 0.85);
                p.y += (pullDy / (pullDist || 1)) * pullFactor * 1.1 + (pullDx / (pullDist || 1)) * (pullFactor * 0.85);
                p.rotYaw += 0.28 * dtRatio;
                p.rotPitch += 0.22 * dtRatio;
            }
        }

        // 边界循环
        if (p.y > 750) p.y = -750;
        if (p.y < -750) p.y = 750;
        if (p.x > 1000) p.x = -1000;
        if (p.x < -1000) p.x = 1000;

        const proj = project3D(p.x, p.y, p.z, width * 0.5, height * 0.5);
        p.proj = proj;
        p.projDepth = proj ? proj.depth : -9999;
    }

    // Phase 2: 零 GC 原位原生排序 (远在前、近在后)
    sakuraPetals.sort((a, b) => b.projDepth - a.projDepth);

    // Phase 3: 使用预烘焙高清透光花瓣贴图快速绘制
    for (let i = 0; i < activeSakuraLimit; i++) {
        const p = sakuraPetals[i];
        const proj = p.proj;
        if (proj && p.projDepth > 10) {
            const baseAlpha = Math.max(0.36, Math.min(1.0, 1.15 - (proj.depth - 220) / 860));
            const depthAlpha = Math.min(1, baseAlpha * scrollFade * (burstRatio > 0 ? 1.15 : 1.0));

            let useIdx = p.spriteIdx;
            if (currentMode === 3 && burstRatio <= 0.02 && (i % 4 !== 0)) {
                useIdx = 3; // 矩阵模式常态偏赛博冰青荧光樱
            } else if (burstRatio > 0.02 && p.depthLayer === 0 && (i % 2 === 0)) {
                useIdx = 4; // 散华大招近景金粉星樱
            }

            const sprite = sakuraSprites[useIdx] || sakuraSprites[0];
            const drawSize = p.size * (burstRatio > 0.02 ? 1.88 : currentMode === 5 ? .78 : 1.12);
            const pitchScale = Math.max(0.18, Math.abs(Math.cos(p.rotPitch)));

            ctx.save();
            ctx.globalAlpha = depthAlpha;
            if (burstRatio > 0.05 && p.depthLayer === 0) {
                ctx.globalCompositeOperation = 'lighter';
            }
            ctx.translate(proj.x, proj.y);
            ctx.rotate(p.rotYaw);
            const scaleLimit = burstRatio>.02?proj.scale:Math.min(proj.scale,currentMode===5?1.4:2);
            ctx.scale(pitchScale * scaleLimit,scaleLimit);
            ctx.drawImage(sprite, -drawSize, -drawSize, drawSize * 2, drawSize * 2);
            ctx.restore();
        }
    }

    // ================= 5. 超能核爆级双环光晕冲击波 (Zero-CPU-Blur 优化) =================
    for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * ((sw.isSupernova ? 0.095 : 0.08) * dtRatio);
        sw.opacity *= Math.pow((sw.isSupernova ? 0.95 : 0.92), dtRatio);

        for (let j = 0; j < sakuraPetals.length; j++) {
            const p = sakuraPetals[j];
            const swDx = (p.x + width * 0.5) - sw.x;
            const swDy = (p.y + height * 0.5) - sw.y;
            const swDist = Math.hypot(swDx, swDy);
            if (Math.abs(swDist - sw.radius) < 85) {
                const blast = (1 - Math.abs(swDist - sw.radius) / 85) * sw.power * sw.opacity * dtRatio;
                p.blastVx += (swDx / (swDist || 1)) * blast;
                p.blastVy += (swDy / (swDist || 1)) * blast;
                p.rotPitch += 0.45 * dtRatio;
                p.rotYaw += 0.35 * dtRatio;
            }
        }

        for (let k = 0; k < coreParticles.length; k++) {
            const cp = coreParticles[k];
            const cDx = (cp.x + cx) - sw.x;
            const cDy = (cp.y + cy) - sw.y;
            const cDist = Math.hypot(cDx, cDy);
            if (Math.abs(cDist - sw.radius) < 80) {
                const cBlast = (1 - Math.abs(cDist - sw.radius) / 80) * (sw.power * 0.75) * sw.opacity * dtRatio;
                cp.blastVx += (cDx / (cDist || 1)) * cBlast;
                cp.blastVy += (cDy / (cDist || 1)) * cBlast;
            }
        }

        // 双重 Stroke 模拟高光晕轮，彻底免除 shadowBlur 的 CPU 栅格化开销
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // 外层发散光晕
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.isSupernova ? `rgba(255, 117, 140, ${sw.opacity * 0.45})` : `rgba(0, 240, 255, ${sw.opacity * 0.45})`;
        ctx.lineWidth = sw.isSupernova ? 10 : 7;
        ctx.stroke();

        // 内核主高光环
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `${sw.colorMain}${sw.opacity * 0.95})`;
        ctx.lineWidth = sw.isSupernova ? 4.8 : 3.0;
        ctx.stroke();

        // 次级色散霓虹粉光环
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, Math.max(1, sw.radius - 8), 0, Math.PI * 2);
        ctx.strokeStyle = `${sw.colorHalo}${sw.opacity * 0.7})`;
        ctx.lineWidth = sw.isSupernova ? 2.5 : 1.6;
        ctx.stroke();

        ctx.restore();

        if (sw.opacity < 0.02) {
            shockwaves.splice(i, 1);
        }
    }

    ctx.restore();

    // ================= 6. 特效图层渲染 =================
    // 平滑渐隐光刃轨迹：自然流体过渡并在数秒内优雅渐隐消失（避免屏幕残留蓝痕）
    const trailNow = performance.now();
    const TRAIL_MAX_LIFETIME = 2500; // 2.5 秒内渐隐消散，鼠标静止后划痕彻底消失
    mouseTrail = mouseTrail.filter(pt => (trailNow - pt.time) < TRAIL_MAX_LIFETIME);

    if (mouseTrail.length > 1) {
        for (let i = 0; i < mouseTrail.length - 1; i++) {
            const p1 = mouseTrail[i];
            const p2 = mouseTrail[i + 1];
            const age = trailNow - p2.time;
            const life = Math.max(0, 1 - age / TRAIL_MAX_LIFETIME); // 1.0 (最新) -> 0.0 (消失)
            const indexRatio = (i + 1) / mouseTrail.length;
            const alpha = life * indexRatio * 0.52;
            if (alpha <= 0.01) continue;

            fxCtx.beginPath();
            fxCtx.moveTo(p1.x, p1.y);
            fxCtx.lineTo(p2.x, p2.y);
            fxCtx.strokeStyle = `rgba(0, 240, 255, ${alpha.toFixed(3)})`;
            fxCtx.lineWidth = 1.2 + indexRatio * 2.2;
            fxCtx.lineCap = 'round';
            fxCtx.lineJoin = 'round';
            fxCtx.stroke();
        }
    }

    if (isPointerDown && chargeRatio > 0.08) {
        const sRadius = 25 + chargeRatio * 35;
        fxCtx.save();
        fxCtx.translate(pointerDownX, pointerDownY);
        fxCtx.rotate(now * 0.005);

        fxCtx.beginPath();
        fxCtx.arc(0, 0, sRadius, 0, Math.PI * 2);
        fxCtx.strokeStyle = `rgba(255, 117, 140, ${chargeRatio * 0.85})`;
        fxCtx.lineWidth = 2.5;
        fxCtx.stroke();

        // 零-GC 高性能全息奇点蓄力核：使用 lighter 物理混合与多同心光晕，彻底免除 CPU shadowBlur 开销
        fxCtx.globalCompositeOperation = 'lighter';
        fxCtx.beginPath();
        fxCtx.arc(0, 0, sRadius * 0.7, 0, Math.PI * 2);
        fxCtx.fillStyle = `rgba(0, 240, 255, ${chargeRatio * 0.28})`;
        fxCtx.fill();

        fxCtx.beginPath();
        fxCtx.arc(0, 0, sRadius * 0.45, 0, Math.PI * 2);
        fxCtx.fillStyle = `rgba(0, 240, 255, ${chargeRatio * 0.72})`;
        fxCtx.fill();

        fxCtx.beginPath();
        fxCtx.arc(0, 0, sRadius * 0.2, 0, Math.PI * 2);
        fxCtx.fillStyle = `rgba(255, 255, 255, ${chargeRatio * 0.95})`;
        fxCtx.fill();
        fxCtx.restore();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.95;
        s.vy *= 0.95;
        s.life *= 0.92;

        fxCtx.beginPath();
        fxCtx.arc(s.x, s.y, Math.max(0.5, s.size * s.life), 0, Math.PI * 2);
        fxCtx.fillStyle = s.color;
        fxCtx.globalAlpha = s.life;
        fxCtx.fill();
        fxCtx.globalAlpha = 1.0;

        if (s.life < 0.04) {
            sparks.splice(i, 1);
        }
    }
}

syncBgFxPlayback();
if(bgPauseReasons.size > 0){ window.__WEBGL_COSMOS__?.renderStill?.();
    mainRenderLoop(performance.now(),true);
}
window.addEventListener('cosmos-reset', () => {
    hasWebGLCosmos = false;
    document.body.classList.remove('webgl-active');
});
window.addEventListener('cosmos-ready', enableCosmos);
enableCosmos();
if (location.hash==='#aemeath') switchVisualMode(5,true);
window.addEventListener('hashchange',()=>{if(location.hash==='#aemeath') switchVisualMode(5)});
// ================= 7. 卡片 3D 悬浮视差 + 全息光斑追踪 + 滚动进度回退 + 渐显编排 =================
(function initInteractiveCardsAndScrollFx() {
    const canHoverFine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const holoTargets = document.querySelectorAll('.bento-card, .tech-stack-card, .hero-capsule-music-box');

    if (canHoverFine) {
        let rectCache = new WeakMap();
        window.addEventListener('scroll', () => { rectCache = new WeakMap(); }, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(() => { rectCache = new WeakMap(); })
            : null;

        holoTargets.forEach(el => {
            if (ro) ro.observe(el);
            let rafPending = false;
            let lastEvt = null;

            el.addEventListener('pointerenter', () => {
                rectCache.set(el, el.getBoundingClientRect());
            });

            el.addEventListener('pointermove', (e) => {
                lastEvt = e;
                if (rafPending) return;
                rafPending = true;
                requestAnimationFrame(() => {
                    rafPending = false;
                    if (!lastEvt) return;
                    let rect = rectCache.get(el);
                    if (!rect) {
                        rect = el.getBoundingClientRect();
                        rectCache.set(el, rect);
                    }
                    if (rect.width <= 0 || rect.height <= 0) return;

                    const px = ((lastEvt.clientX - rect.left) / rect.width) * 100;
                    const py = ((lastEvt.clientY - rect.top) / rect.height) * 100;
                    el.style.setProperty('--mouse-x', `${px.toFixed(2)}%`);
                    el.style.setProperty('--mouse-y', `${py.toFixed(2)}%`);

                    if (!prefersReduced && el.classList.contains('interactive-card')) {
                        const cx = lastEvt.clientX - rect.left - rect.width * 0.5;
                        const cy = lastEvt.clientY - rect.top - rect.height * 0.5;
                        const rotateX = (-cy / rect.height) * 2.6;
                        const rotateY = (cx / rect.width) * 2.6;
                        el.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
                    }
                });
            });

            el.addEventListener('pointerleave', () => {
                lastEvt = null;
                if (el.classList.contains('interactive-card')) {
                    el.style.transform = prefersReduced
                        ? ''
                        : 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
                }
            });
        });
    }

    // 原生 Scroll-Driven 进度条在旧版浏览器中的轻量回退
    const progressBar = document.getElementById('scroll-progress-bar');
    const supportsScrollTimeline = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline', 'scroll()');
    if (progressBar && !supportsScrollTimeline && !prefersReduced) {
        let scrollRaf = false;
        const updateBar = () => {
            scrollRaf = false;
            const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
            progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
        };
        window.addEventListener('scroll', () => {
            if (!scrollRaf) {
                scrollRaf = true;
                requestAnimationFrame(updateBar);
            }
        }, { passive: true });
        updateBar();
    }

    // 首屏下方内容卡片渐显（严格保留最终可见状态与无障碍可读性）
    const revealTargets = document.querySelectorAll('#projects .bento-card, #tech-stack .tech-stack-card, #exploring .bento-card, #about .bento-card, #about .skill-tile');
    if (!prefersReduced && typeof IntersectionObserver !== 'undefined' && revealTargets.length > 0) {
        document.documentElement.classList.add('reveal-ready');
        revealTargets.forEach((el, idx) => {
            el.classList.add('reveal-item');
            el.style.transitionDelay = `${Math.min(idx % 4, 3) * 60}ms`;
        });
        const io = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-revealed');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
        revealTargets.forEach(el => io.observe(el));
    }

    // 右侧章节导航轨道滚动高亮 + 离开首屏后才浮现左下角迷你音乐胶囊
    const heroElForMiniBar = document.getElementById('hero');

    if (heroElForMiniBar && typeof IntersectionObserver !== 'undefined') {
        const heroVisIo = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                document.body.classList.toggle('scrolled-past-hero', !entry.isIntersecting);
            });
        }, { threshold: 0, rootMargin: '-75px 0px 0px' });
        heroVisIo.observe(heroElForMiniBar);
    }

    const railLinks = Array.from(document.querySelectorAll('.section-rail .rail-link'));
    const hudNavLinks = Array.from(document.querySelectorAll('.hud-quick-nav .hud-nav-link'));
    const railSections = ['hero', 'projects', 'tech-stack', 'exploring', 'about']
        .map(id => document.getElementById(id))
        .filter(Boolean);
    if ((railLinks.length > 0 || hudNavLinks.length > 0) && railSections.length > 0 && typeof IntersectionObserver !== 'undefined') {
        const railIo = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const id = entry.target.id;
                    document.body.dataset.chapter = id;
                    railLinks.forEach(a => a.classList.toggle('is-active', a.dataset.rail === id));
                    hudNavLinks.forEach(a => a.classList.toggle('is-active', a.dataset.rail === id));
                }
            });
        }, { rootMargin: '-35% 0px -45% 0px', threshold: 0.01 });
        railSections.forEach(sec => railIo.observe(sec));
    }

    // Hero 终端名言栏点击也可呼出交互式终端
    const heroCalloutBar = document.getElementById('hero-callout-bar');
    if (heroCalloutBar && typeof openTerminal === 'function') {
        heroCalloutBar.addEventListener('click', (e) => {
            e.stopPropagation();
            openTerminal();
        });
    }

    // 工程项目领域筛选交互（街机实验室始终常驻，0 功能删减）
    const filterBtns = Array.from(document.querySelectorAll('.project-filter-btn'));
    const projectsGrid = document.getElementById('projects-bento-grid');
    const projectCards = projectsGrid
        ? Array.from(projectsGrid.querySelectorAll('.bento-card[data-project-cat]'))
        : [];
    if (filterBtns.length > 0 && projectsGrid && projectCards.length > 0) {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const targetFilter = btn.getAttribute('data-filter') || 'all';
                filterBtns.forEach(b => {
                    const active = (b === btn);
                    b.classList.toggle('is-active', active);
                    b.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
                projectsGrid.classList.toggle('is-filtered', targetFilter !== 'all');
                const visibleRegularCards = [];
                projectCards.forEach(card => {
                    const cat = card.getAttribute('data-project-cat');
                    const matched = (targetFilter === 'all' || cat === 'always' || cat === targetFilter);
                    card.classList.toggle('is-filter-hidden', !matched);
                    card.classList.remove('is-filter-solo');
                    if (matched) {
                        card.classList.add('is-revealed');
                        if (cat !== 'always') visibleRegularCards.push(card);
                    }
                });
                if (targetFilter !== 'all' && visibleRegularCards.length % 2 === 1) {
                    visibleRegularCards[visibleRegularCards.length - 1].classList.add('is-filter-solo');
                }
            });
        });
    }

    // 全局轻盈霓虹 Toast 与 QQ 一键复制交互
    let toastTimer = 0;
    function showCyberToast(msg) {
        const toastEl = document.getElementById('cyber-toast');
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('is-visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('is-visible');
        }, 2400);
    }

    const qqCopyCard = document.getElementById('qq-copy-card');
    if (qqCopyCard) {
        const copyQqAction = (e) => {
            if (e) e.stopPropagation();
            const qqNum = qqCopyCard.getAttribute('data-copy') || '38524908';
            const badge = document.getElementById('qq-copy-badge');
            const onCopied = () => {
                showCyberToast(`✓ 已复制 QQ 号：${qqNum}`);
                if (typeof playSciFiAudio === 'function') playSciFiAudio(780, 0.08, 'sine', false);
                if (badge) {
                    badge.textContent = '已复制 ✓';
                    setTimeout(() => { badge.textContent = '复制'; }, 1800);
                }
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(qqNum).then(onCopied).catch(() => {
                    try {
                        const ta = document.createElement('textarea');
                        ta.value = qqNum;
                        ta.style.position = 'fixed';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                    } catch (err) {}
                    onCopied();
                });
            } else {
                try {
                    const ta = document.createElement('textarea');
                    ta.value = qqNum;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                } catch (err) {}
                onCopied();
            }
        };
        qqCopyCard.addEventListener('click', copyQqAction);
        qqCopyCard.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                copyQqAction(e);
            }
        });
    }

    // 桌面端磁吸光环准星（GPU translate3d）
    const cursorRing = document.getElementById('cyber-cursor-ring');
    if (cursorRing && canHoverFine && !prefersReduced) {
        let ringX = window.innerWidth * 0.5;
        let ringY = window.innerHeight * 0.5;
        let targetRingX = ringX;
        let targetRingY = ringY;
        let ringRaf = 0;

        const tickRing = () => {
            ringX += (targetRingX - ringX) * 0.24;
            ringY += (targetRingY - ringY) * 0.24;
            cursorRing.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0)`;
            if (Math.abs(targetRingX - ringX) > 0.35 || Math.abs(targetRingY - ringY) > 0.35) {
                ringRaf = requestAnimationFrame(tickRing);
            } else {
                ringRaf = 0;
            }
        };

        window.addEventListener('pointermove', (e) => {
            targetRingX = e.clientX;
            targetRingY = e.clientY;
            cursorRing.style.opacity = '0.85';
            const isHoverInteractive = Boolean(e.target && e.target.closest && e.target.closest('a, button, input, .interactive-card, .tech-stack-card, .rail-link'));
            cursorRing.classList.toggle('is-hovering', isHoverInteractive);
            if (!ringRaf) ringRaf = requestAnimationFrame(tickRing);
        }, { passive: true });

        document.addEventListener('mouseleave', () => {
            cursorRing.style.opacity = '0';
        });
    }

    // 2.5D 真透明四层滚动 + 3D 镜头微倾 + 丝滑惯性阻尼（Lerp）驱动
    const p25dStage = document.getElementById('parallax-25d-stage');
    if (p25dStage && !prefersReduced) {
        const layers = Array.from(p25dStage.querySelectorAll('.p25d-layer')).map(el => ({
            el,
            depth: parseFloat(el.dataset.depth || '0.1'),
            isNear: el.classList.contains('p25d-near-dust'),
            isMid: el.classList.contains('p25d-astrolabe')
        }));
        let targetMouseX = 0, targetMouseY = 0;
        let curMouseX = 0, curMouseY = 0;
        let targetScroll = 0, curScroll = 0;
        let pRaf = 0;

        const readScrollNorm = () => {
            const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            return Math.min(1, Math.max(0, window.scrollY / maxS));
        };

        const tickParallax = () => {
            pRaf = 0;
            if (document.hidden || document.body.classList.contains('fx-paused')) return;
            targetScroll = readScrollNorm();
            const ease = 0.09;
            curScroll += (targetScroll - curScroll) * ease;
            curMouseX += (targetMouseX - curMouseX) * ease;
            curMouseY += (targetMouseY - curMouseY) * ease;

            for (const { el, depth, isNear, isMid } of layers) {
                const ty = (0.45 - curScroll) * depth * 360;
                const tx = canHoverFine ? (-curMouseX * depth * 125) : 0;
                const py = canHoverFine ? (-curMouseY * depth * 72) : 0;
                const sc = 1.08 + curScroll * depth * 0.22;
                const rotY = canHoverFine ? (curMouseX * depth * (isNear ? 7.5 : isMid ? 4.8 : 2.0)) : 0;
                const rotX = canHoverFine ? (-curMouseY * depth * (isNear ? 5.2 : isMid ? 3.2 : 1.4)) : 0;
                const rotZ = isNear ? ((curScroll - 0.5) * 2.2) : 0;
                el.style.transform =
                    `translate3d(${tx.toFixed(1)}px, ${(ty + py).toFixed(1)}px, 0) ` +
                    `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) ` +
                    `scale(${sc.toFixed(4)})`;
            }

            const settled =
                Math.abs(targetScroll - curScroll) < 0.0004 &&
                Math.abs(targetMouseX - curMouseX) < 0.0008 &&
                Math.abs(targetMouseY - curMouseY) < 0.0008;
            if (!settled && document.body.classList.contains('scrolled-past-hero')) {
                pRaf = requestAnimationFrame(tickParallax);
            }
        };

        const wakeParallax = () => {
            targetScroll = readScrollNorm();
            if (!pRaf) pRaf = requestAnimationFrame(tickParallax);
        };
        window.addEventListener('scroll', wakeParallax, { passive: true });
        if (canHoverFine) {
            window.addEventListener('pointermove', (e) => {
                targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
                targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
                if (document.body.classList.contains('scrolled-past-hero')) wakeParallax();
            }, { passive: true });
        }
        curScroll = targetScroll = readScrollNorm();
        tickParallax();
    }
})();

        // ================= 8. 二次元毛玻璃音乐盒控制器 (Hero CloudPlayer + 悬浮胶囊 双端深度联动) =================
const bgmPlaylist = [
    { title: "GATE OF STEINER", artist: "《命运石之门》插曲", src: "audio/track_08.mp3", duration: "04:12", lyric: "「So there's no meaning in our world, if we can't find a way out」" },
    { title: "I Really Want to Stay at Your House", artist: "《赛博朋克：边缘行者》插曲", src: "audio/track_04.mp3", duration: "04:06", lyric: "「So get away, another way to feel what you didn't want yourself to know」" },
    { title: "One more time, One more chance", artist: "《秒速5厘米》主题曲 · 山崎将义", src: "audio/track_07.mp3", duration: "05:34", lyric: "「いつでも捜しているよ，どっかに君の姿を」" },
    { title: "月声尽，心灯明", artist: "《鸣潮》心月狐主题曲", src: "audio/track_01.mp3", duration: "03:48", lyric: "「月声尽，心灯明，踏遍万水千山长夜有光」" },
    { title: "優しさの理由", artist: "《冰菓》OP1 · ChouCho", src: "audio/track_09.mp3", duration: "04:13", lyric: "「君の声が届いたから，僕の胸に響いたから」" },
    { title: "ユキトキ", artist: "《我的青春恋爱物语果然有问题》OP1", src: "audio/track_10.mp3", duration: "04:29", lyric: "「陽だまりに隠れた 咲かない花，君の手で触れて」" },
    { title: "奇迹 (キセキ)", artist: "《擅长捉弄的高木同学》回忆曲", src: "audio/track_02.mp3", duration: "01:36", lyric: "「明日、今日よりも好きになれる，溢れる想いが止まらない」" },
    { title: "天ノ弱", artist: "《鸣潮》达尼娅角色歌 · 伊藤美来", src: "audio/track_03.mp3", duration: "03:32", lyric: "「僕がずっと前から思ってる事を話そうか，愛したっていいじゃないか」" },
    { title: "不凡", artist: "《凡人修仙传》动画主题曲 · 王铮亮", src: "audio/track_05.mp3", duration: "03:33", lyric: "「生来平庸，敢问浩瀚苍穹；凡人不凡，踏尽千重风浪」" },
    { title: "君色シグナル", artist: "《路人女主的养成方法》OP1", src: "audio/track_06.mp3", duration: "04:45", lyric: "「走り出した 恋心，今でもまだ 夢の途中」" }
];

let bgmIndex = 0;
let isLoopSingle = false;
let userWantsPlayback = false; // 用户明确期望播放 (唯一真实意志信标)
let playSessionId = 0;         // 单调递增的播放会话标记，彻底根除竞争
let isChangingTrack = false;   // 正在切歌过渡期
let isBuffering = false;       // 网络缓冲中
let audioPrimed = false;       // 手势解锁标记
let playlistsInitialized = false; // 列表 DOM 单次渲染标记，避免点击瞬间 DOM 节点被销毁重建

let activeTrackRawSrc = bgmPlaylist[0].src;
let isDraggingSeek = false;
let isSeekingBuffer = false;
let wasPlayingBeforeSeek = false;
let pendingSeekSec = null;
let seekLockUntil = 0;

// 将目标秒数安全写入原生 <audio>.currentTime（兼容 seekable 范围边界）
function commitSeekTime(targetSec) {
    if (!bgmAudio || targetSec === null || !isFinite(targetSec)) return false;
    if (bgmAudio.readyState < 1) return false;
    const dur = (bgmAudio.duration && isFinite(bgmAudio.duration) && bgmAudio.duration > 0)
        ? bgmAudio.duration
        : getTrackDurationSec(bgmIndex);
    let clamped = Math.max(0, Math.min(Math.max(0, dur - 0.25), targetSec));
try {

        bgmAudio.currentTime = clamped;
        return true;
    } catch (err) {
        console.warn('[Audio] commitSeekTime failed:', err);
        return false;
    }
}

const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768;
// 默认初始化音量 (手机端 0.35 适中听感，电脑端 0.25)
const defaultVolume = isMobileDevice ? 0.35 : 0.25;
let previousVolume = defaultVolume;

// Hero CloudPlayer DOM 元素
const heroCloudPlayer = document.getElementById('hero-cloud-player');
const heroVinylDisc = document.getElementById('hero-vinyl-disc');
const heroSongTitle = document.getElementById('hero-song-title');
const heroSongTag = document.getElementById('hero-song-tag');
const heroPlayBtn = document.getElementById('hero-play-btn');
const heroPlayIcon = document.getElementById('hero-play-icon');
const heroPrevBtn = document.getElementById('hero-prev-btn');
const heroNextBtn = document.getElementById('hero-next-btn');
const heroListBtn = document.getElementById('hero-list-btn');
const heroCurTime = document.getElementById('hero-cur-time');
const heroDurTime = document.getElementById('hero-dur-time');
const heroProgressBg = document.getElementById('hero-progress-bg');
const heroProgressFill = document.getElementById('hero-progress-fill');
const heroVolSlider = document.getElementById('hero-vol-slider');
const heroMuteIcon = document.getElementById('hero-mute-icon');
const heroTrackCounter = document.getElementById('hero-track-counter');
const heroPlaylistDrawer = document.getElementById('hero-playlist-drawer');

// 悬浮迷你胶囊 DOM 元素
const capsuleBtn = document.getElementById('music-capsule-btn');
const capsuleName = document.getElementById('capsule-song-name');
const musicModal = document.getElementById('music-card-modal');
const musicCloseBtn = document.getElementById('music-modal-close');
const musicDisplayTitle = document.getElementById('music-display-title');
const musicDisplayArtist = document.getElementById('music-display-artist');
const musicBigDisc = document.getElementById('music-big-disc');
const musicPlayBtn = document.getElementById('music-play-btn');
const musicPrevBtn = document.getElementById('music-prev-btn');
const musicNextBtn = document.getElementById('music-next-btn');
const musicLoopBtn = document.getElementById('music-loop-btn');
const musicListToggleBtn = document.getElementById('music-list-toggle-btn');
const musicDrawer = document.getElementById('music-playlist-drawer');
const progressBg = document.getElementById('music-progress-bg');
const progressFill = document.getElementById('music-progress-fill');
const curTimeEl = document.getElementById('music-cur-time');
const durTimeEl = document.getElementById('music-dur-time');
const volSlider = document.getElementById('music-vol-slider');
const muteIcon = document.getElementById('music-mute-icon');
const capsuleMiniPlay = document.getElementById('capsule-mini-play');
const capsuleMiniNext = document.getElementById('capsule-mini-next');
const capsuleWavesTrigger = document.getElementById('capsule-waves-trigger');
const capsuleDiscIcon = document.getElementById('capsule-disc-icon');

// 矢量 SVG 音频控制微标
const CYBER_SVG_PLAY = '<svg class="cyber-svg-icon" viewBox="0 0 24 24"><polygon points="6 4 18 12 6 20 6 4"/></svg>';
const CYBER_SVG_PAUSE = '<svg class="cyber-svg-icon" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
const CYBER_SVG_VOL_HIGH = '<svg class="cyber-svg-icon icon-cyan" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const CYBER_SVG_VOL_LOW = '<svg class="cyber-svg-icon icon-cyan" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
const CYBER_SVG_VOL_MUTE = '<svg class="cyber-svg-icon icon-cyan" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

function getTrackDurationSec(index) {
    const track = bgmPlaylist[index];
    if (!track || !track.duration) return 228;
    const parts = track.duration.split(':');
    if (parts.length === 2) {
        return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
    }
    return 228;
}

function formatAudioTime(secs) {
    if (isNaN(secs) || secs < 0 || !isFinite(secs)) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 渲染 10 首曲目抽屉列表 (单次构建 DOM + 轻量状态切换，杜绝点击瞬间重构 DOM 导致的事件吞没)
function renderPlaylists() {
    if (!playlistsInitialized) {
        if (heroPlaylistDrawer) {
            heroPlaylistDrawer.innerHTML = '';
            bgmPlaylist.forEach((t, i) => {
                const item = document.createElement('div');
                item.className = 'drawer-song-item' + (i === bgmIndex ? ' active' : '');
                item.dataset.index = i;
                item.innerHTML = `
                    <div style="min-width:0; flex:1; padding-right:8px;">
                        <div class="drawer-song-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${i + 1}. ${t.title}</div>
                        <div class="drawer-song-artist" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${t.artist}</div>
                    </div>
                    <span class="drawer-song-dur" style="font-family:var(--font-mono); font-size:0.75rem; color:${i === bgmIndex ? 'var(--cyan)' : '#64748b'}; flex-shrink:0;">${t.duration || ''}</span>
                `;
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    loadAndPlay(i, true);
                });
                heroPlaylistDrawer.appendChild(item);
            });
        }

        if (musicDrawer) {
            musicDrawer.innerHTML = '';
            bgmPlaylist.forEach((t, i) => {
                const item = document.createElement('div');
                item.className = 'playlist-item' + (i === bgmIndex ? ' active' : '');
                item.dataset.index = i;
                item.innerHTML = `
                    <span class="playlist-item-title">${i + 1}. ${t.title}</span>
                    <span style="display:inline-flex; align-items:center; opacity:0.85; font-size:0.75rem; color:#64748b;">${t.duration || ''}</span>
                `;
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    loadAndPlay(i, true);
                });
                musicDrawer.appendChild(item);
            });
        }
        playlistsInitialized = true;
    } else {
        if (heroPlaylistDrawer) {
            const items = heroPlaylistDrawer.querySelectorAll('.drawer-song-item');
            items.forEach((item, i) => {
                const isActive = (i === bgmIndex);
                item.classList.toggle('active', isActive);
                const durSpan = item.querySelector('.drawer-song-dur');
                if (durSpan) durSpan.style.color = isActive ? 'var(--cyan)' : '#64748b';
            });
        }
        if (musicDrawer) {
            const items = musicDrawer.querySelectorAll('.playlist-item');
            items.forEach((item, i) => {
                item.classList.toggle('active', i === bgmIndex);
            });
        }
    }
}

// 状态全界面精准同步
let lastPlayerState = '';
function syncMusicUI() {
    const key = [bgmIndex, isBgmPlaying, isAudioPlaying].join('/');
    if (lastPlayerState === key) return;
    lastPlayerState = key;
    const track = bgmPlaylist[bgmIndex];
    const trackDur = !isChangingTrack && Number.isFinite(bgmAudio.duration) ? formatAudioTime(bgmAudio.duration) : track.duration;

    // 联动顶部导航栏音乐状态标签
    const audioBtn = document.getElementById('audio-toggle-btn');
    const audioLabel = document.getElementById('audio-btn-label');
    if (audioBtn && audioLabel) {
        if (isBgmPlaying || isAudioPlaying) {
            audioBtn.classList.add('active');
            audioLabel.textContent = 'ON';
        } else {
            audioBtn.classList.remove('active');
            audioLabel.textContent = 'OFF';
        }
    }

    // 1. 同步 Hero CloudPlayer
    if (heroSongTitle) heroSongTitle.textContent = track.title;
    if (heroSongTag) heroSongTag.textContent = track.artist;
    if (heroTrackCounter) heroTrackCounter.textContent = `${bgmIndex + 1} / ${bgmPlaylist.length} TRACKS`;
    if (heroPlayIcon) heroPlayIcon.innerHTML = isBgmPlaying ? CYBER_SVG_PAUSE : CYBER_SVG_PLAY;
    if (heroDurTime) heroDurTime.textContent = trackDur;
    if (heroVinylDisc) {
        if (isBgmPlaying) heroVinylDisc.classList.add('spinning');
        else heroVinylDisc.classList.remove('spinning');
    }
    if (heroCloudPlayer) {
        heroCloudPlayer.classList.toggle('is-playing', isBgmPlaying);
    }

    // 2. 同步悬浮胶囊面板
    if (musicDisplayTitle) musicDisplayTitle.textContent = track.title;
    if (musicDisplayArtist) musicDisplayArtist.textContent = track.artist;
    if (durTimeEl) durTimeEl.textContent = trackDur;
    if (capsuleName) capsuleName.textContent = `BGM: ${track.title}`;
    if (capsuleBtn) {
        if (isBgmPlaying) capsuleBtn.classList.add('playing');
        else capsuleBtn.classList.remove('playing');
    }
    if (musicBigDisc) {
        if (isBgmPlaying) musicBigDisc.classList.add('spinning');
        else musicBigDisc.classList.remove('spinning');
    }
    if (musicPlayBtn) musicPlayBtn.innerHTML = isBgmPlaying ? CYBER_SVG_PAUSE : CYBER_SVG_PLAY;
    if (capsuleMiniPlay) capsuleMiniPlay.innerHTML = isBgmPlaying ? CYBER_SVG_PAUSE : CYBER_SVG_PLAY;

    renderPlaylists();
}

// ================= 原生流式音频调度器 (手势同步起播 + Range 瞬时寻址，彻底解决移动端卡顿与拖拽失灵) =================
function safeExecutePlay() {
    if (!bgmAudio) return;
    const mySession = ++playSessionId;
    userWantsPlayback = true;

    if (!isMobileDevice && typeof attachBgmAnalyser === 'function') {
        attachBgmAnalyser();
    }
    if (!isMobileDevice && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }

    const playPromise = bgmAudio.play();
    if (playPromise !== undefined) {
        playPromise.then(() => {
            if (mySession !== playSessionId) return;
            audioPrimed = true;
            isBgmPlaying = true;
            // iOS Safari 首次起播时可能把预设的 currentTime 重置回 0，此处二次校准落地
            const desiredSec = pendingSeekSec;
            if (desiredSec !== null && bgmAudio.readyState >= 1 && Math.abs((bgmAudio.currentTime || 0) - desiredSec) > 1.5) {
                commitSeekTime(desiredSec);
            }
            syncMusicUI();
        }).catch(err => {
            if (mySession !== playSessionId) return;
            if (err && err.name === 'AbortError') {
                return;
            }
            console.warn('[Audio] play rejected:', err);
            isBgmPlaying = false;
            userWantsPlayback = false;
            isBuffering = false;
            syncMusicUI();
        });
    }
}

// 载入并播放曲目 (直接走原生 HTTP Range 流式播放，不抢占全量带宽，保持手势内同步起播)
function loadAndPlay(index, autoPlay = true) {
    bgmIndex = (index + bgmPlaylist.length) % bgmPlaylist.length;
    const track = bgmPlaylist[bgmIndex];
    if (!bgmAudio) return;

    ++playSessionId;
    cancelScrub();
    const trackSession = bgmIndex;
    pendingSeekSec = null;
    seekLockUntil = 0;
    isSeekingBuffer = false;
    wasPlayingBeforeSeek = false;
    isChangingTrack = true;

    const currentAttrSrc = bgmAudio.getAttribute('src') || '';
    if (currentAttrSrc !== track.src) {
        try { bgmAudio.pause(); } catch(e) {}
        bgmAudio.setAttribute('src', track.src);

        if (!autoPlay) {
            try { bgmAudio.load(); } catch(e) {}
        }
    } else if (bgmAudio.readyState >= 1) {
        try { bgmAudio.currentTime = 0; } catch(e) {}
    }

    // 立即重置视觉进度与时间显示，给用户即刻响应反馈
    if (!isDraggingSeek) {
        if (heroProgressFill) heroProgressFill.style.width = '0%';
        if (progressFill) progressFill.style.width = '0%';
        if (heroCurTime) heroCurTime.textContent = '00:00';
        if (curTimeEl) curTimeEl.textContent = '00:00';
        syncSeekAria(0, 0, getTrackDurationSec(bgmIndex));
    }

    if (autoPlay) {
        isBgmPlaying = true;
        syncMusicUI();
        safeExecutePlay();
    } else {
        userWantsPlayback = false;
        isBgmPlaying = false;
        syncMusicUI();
    }
    setTimeout(() => { if (trackSession === bgmIndex) isChangingTrack = false; }, 160);
}

// 默认初始化装载第 1 首曲目信息（不再在首屏预取全量 Blob 抢占移动端带宽）
syncMusicUI();

// 播放/暂停总控 (精准响应，真实感知音频状态)
// A touch following a horizontal scrub can deliver pointerup without a click.
// Handle a stationary tap immediately and discard only its emulated mouse click.
function bindTransport(button, action) {
    if (!button) return;
    let touch = null, lastTap = -Infinity;
    button.addEventListener('pointerdown', e => {
        if (e.pointerType === 'touch' && e.isPrimary) {
            touch = {id:e.pointerId, x:e.clientX, y:e.clientY};
        }
    });
    button.addEventListener('pointercancel', () => { touch = null; });
    button.addEventListener('pointerup', e => {
        if (!touch || touch.id !== e.pointerId) return;
        const start = touch;
        touch = null;
        if (Math.hypot(e.clientX-start.x,e.clientY-start.y) > 12) return;
        lastTap = performance.now();
        action(e);
    });
    button.addEventListener('click', e => {
        if (e.detail > 0 && performance.now()-lastTap < 500 && e.pointerType !== 'mouse') return;
        action(e);
    });
}


function togglePlayPause() {
    if (!bgmAudio) return;
    if (isBgmPlaying || !bgmAudio.paused) {
        ++playSessionId;
        userWantsPlayback = false;
        pendingSeekSec = null;
        isSeekingBuffer = false;
        wasPlayingBeforeSeek = false;
        try { bgmAudio.pause(); } catch(e) {}
        isBgmPlaying = false;
        syncMusicUI();
    } else {
        const track = bgmPlaylist[bgmIndex];
        if (!bgmAudio.getAttribute('src') || !bgmAudio.src || bgmAudio.src === window.location.href) {
            loadAndPlay(bgmIndex, true);
        } else {
            isBgmPlaying = true;
            syncMusicUI();
            safeExecutePlay();
        }
    }
}

// Hero 专属大键绑定 (唱片黑胶与中央大播放键双重绑定)
bindTransport(heroPlayBtn, togglePlayPause);
bindTransport(heroVinylDisc, togglePlayPause);
bindTransport(heroNextBtn, () => loadAndPlay(bgmIndex + 1, true));
bindTransport(heroPrevBtn, () => loadAndPlay(bgmIndex - 1, true));
if (heroListBtn) {
    heroListBtn.addEventListener('click', () => {
        if (heroPlaylistDrawer) heroPlaylistDrawer.classList.toggle('open');
    });
}

// 悬浮迷你胶囊控件绑定 (直达免展开播放/暂停、切歌与弹窗控制)
if (capsuleMiniPlay) {
    capsuleMiniPlay.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePlayPause();
    });
}
if (capsuleMiniNext) {
    capsuleMiniNext.addEventListener('click', (e) => {
        e.stopPropagation();
        loadAndPlay(bgmIndex + 1, true);
    });
}
if (capsuleDiscIcon) {
    capsuleDiscIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePlayPause();
    });
}
function toggleMusicModal(e) {
    if (e) e.stopPropagation();
    if (musicModal) {
        musicModal.classList.toggle('open');
    }
}
if (capsuleBtn) {
    capsuleBtn.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.capsule-mini-btn, .music-vinyl-icon')) {
            return;
        }
        toggleMusicModal(e);
    });
}
if (capsuleName) capsuleName.addEventListener('click', toggleMusicModal);
if (capsuleWavesTrigger) capsuleWavesTrigger.addEventListener('click', toggleMusicModal);
if (musicCloseBtn) {
    musicCloseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (musicModal) musicModal.classList.remove('open');
    });
}
const musicDragHandle = document.getElementById('music-drag-handle');
if (musicDragHandle) {
    musicDragHandle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (musicModal) musicModal.classList.remove('open');
    });
}
bindTransport(musicBigDisc, togglePlayPause);
bindTransport(musicPlayBtn, togglePlayPause);
bindTransport(musicNextBtn, () => loadAndPlay(bgmIndex + 1, true));
bindTransport(musicPrevBtn, () => loadAndPlay(bgmIndex - 1, true));
if (musicLoopBtn) {
    musicLoopBtn.addEventListener('click', () => {
        isLoopSingle = !isLoopSingle;
        musicLoopBtn.style.color = isLoopSingle ? 'var(--cyan)' : '#cbd5e1';
        musicLoopBtn.title = isLoopSingle ? '单曲循环' : '列表循环';
    });
}
if (musicListToggleBtn) {
    musicListToggleBtn.addEventListener('click', () => {
        if (musicDrawer) musicDrawer.classList.toggle('open');
    });
}

// Both sliders share one drag. Preview on movement, seek once on release.
let cancelScrub = () => {};
function syncSeekAria(pct, sec, duration) {
    for (const bar of [heroProgressBg, progressBg]) {
        if (!bar) continue;
        bar.setAttribute('aria-valuenow', Math.round(pct));
        bar.setAttribute('aria-valuetext', formatAudioTime(sec) + ' / ' + formatAudioTime(duration));
    }
}
function setupProgressScrubber(bar) {
    if (!bar) return;
    bar.setAttribute('role','slider');
    bar.tabIndex = 0;
    bar.setAttribute('aria-label','歌曲进度');
    bar.setAttribute('aria-valuenow','0');
    let rect, pointer = null, pct = 0;
    const duration = () => Number.isFinite(bgmAudio.duration) && bgmAudio.duration > 0
        ? bgmAudio.duration : getTrackDurationSec(bgmIndex);
    function preview(ratio) {
        pct = Math.max(0, Math.min(1, ratio));
        const total = duration(), seconds = pct * total;
        for (const fill of [heroProgressFill, progressFill]) if (fill) fill.style.width = (100 * pct) + '%';
        const time = formatAudioTime(seconds);
        for (const label of [heroCurTime, curTimeEl]) if (label && label.textContent !== time) label.textContent = time;
        syncSeekAria(pct * 100, seconds, total);
    }
    function commit() {
        const total = duration();
        if (!total) return;
        const target = Math.max(0, Math.min(total - 0.25, pct * total));
        // An initial tap can start the track. An explicit pause survives scrubbing.
        wasPlayingBeforeSeek = userWantsPlayback || !bgmAudio.paused || !audioPrimed;
        pendingSeekSec = target;
        isSeekingBuffer = true;
        seekLockUntil = performance.now() + 2500;
        if (!bgmAudio.getAttribute('src')) bgmAudio.src = bgmPlaylist[bgmIndex].src;
        if (bgmAudio.readyState >= 1) commitSeekTime(target);
        else if (!wasPlayingBeforeSeek) bgmAudio.load();
        if (wasPlayingBeforeSeek && bgmAudio.paused) safeExecutePlay();
    }
    function cancel() {
        const id = pointer;
        pointer = null;
        isDraggingSeek = false;
        bar.classList.remove('scrubbing');
        if (id !== null && bar.hasPointerCapture(id)) bar.releasePointerCapture(id);
        cancelScrub = () => {};
    }
    function start(x) {
        rect = bar.getBoundingClientRect();
        isDraggingSeek = true;
        cancelScrub = cancel;
        bar.classList.add('scrubbing');
        preview((x - rect.left) / rect.width);
    }
    function finish(e) {
        if (pointer !== e.pointerId) return;
        e.stopPropagation();
        if (e.type === 'pointerup') preview((e.clientX - rect.left) / rect.width);
        cancel();
        if (e.type === 'pointerup') commit();
        else preview(bgmAudio.currentTime / duration());
    }
    if (window.PointerEvent) {
        bar.addEventListener('pointerdown', e => {
            if (isDraggingSeek || !e.isPrimary || e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            pointer = e.pointerId;
            bar.setPointerCapture(pointer);
            start(e.clientX);
        });
        bar.addEventListener('pointermove', e => {
            if (e.pointerId !== pointer) return;
            e.stopPropagation();
            preview((e.clientX - rect.left) / rect.width);
        });
        for (const type of ['pointerup','pointercancel','lostpointercapture']) bar.addEventListener(type, finish);
    } else {
        bar.addEventListener('touchstart', e => start(e.touches[0].clientX), {passive:true});
        bar.addEventListener('touchmove', e => {
            if (isDraggingSeek) {
                e.preventDefault();
                preview((e.touches[0].clientX - rect.left) / rect.width);
            }
        }, {passive:false});
        bar.addEventListener('touchend', () => { if (isDraggingSeek) { cancel(); commit(); } });
        bar.addEventListener('touchcancel', cancel);
    }
    bar.addEventListener('keydown', e => {
        if (isDraggingSeek) return;
        const pos = pendingSeekSec ?? bgmAudio.currentTime;
        const next = {Home:0, End:duration(), ArrowLeft:pos-5, ArrowRight:pos+5}[e.key];
        if (next === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        preview(next / duration());
        commit();
    });
}
setupProgressScrubber(heroProgressBg);
setupProgressScrubber(progressBg);

// 音频时间与进度同步（带显式寻址锁校验，彻底杜绝拖完进度条被旧 currentTime 拉回）
if (bgmAudio) {
    function syncDurationUI(totalDur) {
        if (totalDur > 0 && isFinite(totalDur)) {
            const durStr = formatAudioTime(totalDur);
            if (heroDurTime) heroDurTime.textContent = durStr;
            if (durTimeEl) durTimeEl.textContent = durStr;
        }
    }

    function handleTimeUpdate() {
        if (isDraggingSeek) return;
        if (pendingSeekSec !== null) {
            const arrived = Math.abs((bgmAudio.currentTime || 0) - pendingSeekSec) < 1.8;
            const expired = performance.now() > seekLockUntil;
            if (!arrived && !expired) {
                return;
            }
            pendingSeekSec = null;
            isSeekingBuffer = false;
            seekLockUntil = 0;
        }

        const totalDur = (bgmAudio.duration && !isNaN(bgmAudio.duration) && isFinite(bgmAudio.duration) && bgmAudio.duration > 0)
            ? bgmAudio.duration
            : getTrackDurationSec(bgmIndex);
        if (totalDur > 0) {
            const pct = Math.min(100, Math.max(0, (bgmAudio.currentTime / totalDur) * 100));
            syncSeekAria(pct, bgmAudio.currentTime, totalDur);
            const curStr = formatAudioTime(bgmAudio.currentTime);
            const durStr = formatAudioTime(totalDur);

            if (heroProgressFill) heroProgressFill.style.width = pct + '%';
            if (heroCurTime) heroCurTime.textContent = curStr;
            if (heroDurTime) heroDurTime.textContent = durStr;

            if (progressFill) progressFill.style.width = pct + '%';
            if (curTimeEl) curTimeEl.textContent = curStr;
            if (durTimeEl) durTimeEl.textContent = durStr;
        }
    }

    bgmAudio.addEventListener('timeupdate', handleTimeUpdate);

    bgmAudio.addEventListener('loadedmetadata', () => {
        const totalDur = (bgmAudio.duration && !isNaN(bgmAudio.duration) && isFinite(bgmAudio.duration) && bgmAudio.duration > 0)
            ? bgmAudio.duration
            : getTrackDurationSec(bgmIndex);
        syncDurationUI(totalDur);
        if (pendingSeekSec !== null && totalDur > 0) {
            commitSeekTime(pendingSeekSec);
            isChangingTrack = false;
        }
    });

    bgmAudio.addEventListener('loadeddata', () => {
        if (pendingSeekSec !== null && bgmAudio.readyState >= 1 && Math.abs((bgmAudio.currentTime || 0) - pendingSeekSec) > 1.5) {
            commitSeekTime(pendingSeekSec);
        }
    });

    bgmAudio.addEventListener('durationchange', () => {
        const totalDur = (bgmAudio.duration && !isNaN(bgmAudio.duration) && isFinite(bgmAudio.duration) && bgmAudio.duration > 0)
            ? bgmAudio.duration
            : getTrackDurationSec(bgmIndex);
        syncDurationUI(totalDur);
    });

    // 播放真正进入吐数据状态
    bgmAudio.addEventListener('playing', () => {
        if (bgmAudio.paused || !userWantsPlayback) return;
        isChangingTrack = false;
        isBuffering = false;
        if (pendingSeekSec !== null) {
            if (Math.abs((bgmAudio.currentTime || 0) - pendingSeekSec) > 1.8) {
                commitSeekTime(pendingSeekSec);
            } else {
                pendingSeekSec = null;
                isSeekingBuffer = false;
                seekLockUntil = 0;
            }
        } else {
            isSeekingBuffer = false;
        }
        wasPlayingBeforeSeek = false;
        isBgmPlaying = true;
        syncMusicUI();
    });

    // 监听底层 pause 事件 (过滤切歌、拖拽、寻址缓冲带来的虚假暂停)
    bgmAudio.addEventListener('pause', () => {
        if (isChangingTrack || isDraggingSeek || isSeekingBuffer || pendingSeekSec !== null) return;
        isBgmPlaying = false;
        syncMusicUI();
    });

    // 监听寻址完成 (seeked) 解除锁并立即同步位置与续播
    bgmAudio.addEventListener('seeked', () => {
        if (pendingSeekSec !== null) {
            if (Math.abs((bgmAudio.currentTime || 0) - pendingSeekSec) < 2.2) {
                pendingSeekSec = null;
                isSeekingBuffer = false;
                seekLockUntil = 0;
                isChangingTrack = false;
                handleTimeUpdate();
            }
        } else {
            isSeekingBuffer = false;
        }
        if ((wasPlayingBeforeSeek || userWantsPlayback) && bgmAudio.paused) {
            safeExecutePlay();
        }
    });

    // 曲目自然结束播放
    bgmAudio.addEventListener('ended', () => {
        pendingSeekSec = null;
        isSeekingBuffer = false;
        wasPlayingBeforeSeek = false;
        if (isLoopSingle) {
            bgmAudio.currentTime = 0;
            safeExecutePlay();
        } else {
            loadAndPlay(bgmIndex + 1, true);
        }
    });

    // 智能缓冲异常自愈：收到数据且如有未完成的 pendingSeekSec 则再校准一次并续播
    bgmAudio.addEventListener('waiting', () => {
        isBuffering = true;
    });
    bgmAudio.addEventListener('canplay', () => {
        const totalDur = (bgmAudio.duration && !isNaN(bgmAudio.duration) && isFinite(bgmAudio.duration) && bgmAudio.duration > 0)
            ? bgmAudio.duration
            : getTrackDurationSec(bgmIndex);
        syncDurationUI(totalDur);
        if (pendingSeekSec !== null && bgmAudio.readyState >= 1 && Math.abs((bgmAudio.currentTime || 0) - pendingSeekSec) > 1.8) {
            commitSeekTime(pendingSeekSec);
        }
        isChangingTrack = false;
        if ((wasPlayingBeforeSeek || userWantsPlayback) && bgmAudio.paused) {
            safeExecutePlay();
        }
        isBuffering = false;
    });
    bgmAudio.addEventListener('error', () => {
        isBuffering = false;
        isChangingTrack = false;
        isSeekingBuffer = false;
        pendingSeekSec = null;
        ++playSessionId;
        userWantsPlayback = wasPlayingBeforeSeek = isBgmPlaying = false;
        syncMusicUI();
    });
    bgmAudio.addEventListener('stalled', () => {
        if ((wasPlayingBeforeSeek || isBgmPlaying) && bgmAudio.paused) {
            setTimeout(() => {
                if (bgmAudio.paused && (wasPlayingBeforeSeek || isBgmPlaying)) {
                    safeExecutePlay();
                }
            }, 350);
        }
    });

}

// ================= 音量调节联动 (纯净赛博微拟态 SVG 矢量渲染 + 双端自适应) =================
function handleVolumeChange(v) {
    v = Math.max(0, Math.min(1, parseFloat(v) || 0));
    try {
        if (bgmAudio) bgmAudio.volume = v;
    } catch(e) {}
    const svgIcon = v === 0 ? CYBER_SVG_VOL_MUTE : (v < 0.4 ? CYBER_SVG_VOL_LOW : CYBER_SVG_VOL_HIGH);
    if (heroMuteIcon) heroMuteIcon.innerHTML = svgIcon;
    if (muteIcon) muteIcon.innerHTML = svgIcon;
    if (heroVolSlider) heroVolSlider.value = v;
    if (volSlider) volSlider.value = v;
}

['input', 'change'].forEach(evt => {
    if (heroVolSlider) heroVolSlider.addEventListener(evt, (e) => handleVolumeChange(e.target.value));
    if (volSlider) volSlider.addEventListener(evt, (e) => handleVolumeChange(e.target.value));
});

// 首次初始化音量状态 (手机端 0.08 防误触，电脑端 0.25)
handleVolumeChange(defaultVolume);

// 静音切换
function toggleMute() {
    if (!bgmAudio) return;
    if (bgmAudio.volume > 0) {
        previousVolume = bgmAudio.volume;
        handleVolumeChange(0);
    } else {
        handleVolumeChange(previousVolume > 0 ? previousVolume : defaultVolume);
    }
}
if (heroMuteIcon) heroMuteIcon.addEventListener('click', toggleMute);
if (muteIcon) muteIcon.addEventListener('click', toggleMute);

// 🌟 首次交互全局解锁 (适配 iOS Safari / 微信 / Android 唤醒媒体通道)
let userHasInteracted = false;
function handleFirstGesture() {
    if (userHasInteracted) return;
    userHasInteracted = true;
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
}
['click', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, handleFirstGesture, { once: true, passive: true });
});

// 空格键快捷播放/暂停
window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('arcade-active')) return;
    if (e.code === 'Space' && !e.target.closest('button,a,input,[role="slider"]') && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        togglePlayPause();
    }
});

// ================= 街机时刻 // ARCADE TIME · 极客微游戏管理与通信核心 =================
const ARCADE_GAMES = [
    {
        id: 'lahairo-blocks',
        title: '拉海洛方块',
        englishTitle: 'Lahairo Blocks',
        subtitle: '8×8 经典放置消除 · 空间几何规划',
        tags: ['放置消除', '空间规划', '无尽连击'],
        desc: '从三个方块里挑一个放进 8×8 的格子。铺满一行或一列就能消除，一步也能消掉好几行。',
        features: ['8×8 几何网格', '三选一方块池', '连环清除光效', '触感震动反馈'],
        path: 'games/01-拉海洛方块01/index.html',
        color: '#00f0ff',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 8.5 12 15 22 8.5 12 2"/><polygon points="2 15.5 12 22 22 15.5"/></svg>'
    },
    {
        id: 'lahairo-blocks-02',
        title: '方块降落 02',
        englishTitle: 'Lahairo Falling Blocks',
        subtitle: '10×20 经典重力下落 · 暂存与硬降落',
        tags: ['重力下落', '落点虚影', '暂存换块'],
        desc: '旋转、移动下落的方块，尽量填满整行。可以看落点、暂存一块，也可以一键落到底。',
        features: ['经典 7 种砖型', '落点投影虚影', '暂存换块机制', '阶梯加速重力'],
        path: 'games/01-拉海洛方块02/index.html',
        color: '#ff007f',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>'
    },
    {
        id: 'hex-frvr',
        title: '六边形消除',
        englishTitle: 'Hex FRVR',
        subtitle: '61 格蜂巢全维拓扑 · 三向射线爆破',
        tags: ['蜂巢网格', '三向消除', '策略脑力'],
        desc: '在 61 格的六边形棋盘上摆放拼块。沿三个方向中的任意一个排满一条线，就能消除。',
        features: ['61 格正六边形', '3 向全轴线消除', '蜂巢物理触感', '无限脑力博弈'],
        path: 'games/02-六边形消除/index.html',
        color: '#00ffaa',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 21 7.2 21 17.8 12 23 3 17.8 3 7.2 12 2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>'
    },
    {
        id: 'resonance-ball',
        title: '共鸣弹球',
        englishTitle: 'Resonance Ball',
        subtitle: '多球 CCD 物理碰撞 · 反弹轨迹预判',
        tags: ['物理碰撞', '预判轨迹', '残局加速'],
        desc: '瞄准后发射弹球，让它在砖块间反弹。数字表示还要击中几次，剩下几块时可以加速。',
        features: ['连续碰撞 CCD', '双重反射瞄准线', '残局 3× 加速推进', '清脆 Web 音阶'],
        path: 'games/03-共鸣弹球/index.html',
        color: '#ffaa00',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M4 4 L9 9 M20 4 L15 9"/></svg>'
    },
    {
        id: 'flow-link',
        title: '点点引光',
        englishTitle: 'Flow Link',
        subtitle: '流光管道同色连线 · 8 道进阶关卡',
        tags: ['色彩连线', '全盘覆盖', '三星笔数评级'],
        desc: '连接颜色相同的端点，线与线不能交叉。试试用更少的笔画拿到三颗星。',
        features: ['8 大精选关卡', '全盘无死角覆盖', '连线笔数统计', '三星通关评级'],
        path: 'games/04-点点引光/index.html',
        color: '#b347ff',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3" fill="currentColor"/><circle cx="18" cy="18" r="3" fill="currentColor"/><path d="M6 9 v6 a3 3 0 0 0 3 3 h6"/></svg>'
    },
    {
        id: 'chroma-paint',
        title: '溢彩画',
        englishTitle: 'Chroma Paint',
        subtitle: 'BFS 拓扑水墨同化 · 15 大进阶关卡',
        tags: ['色彩浸染', 'BFS扩展', '15道关卡'],
        desc: '在限定步数内给相邻色块换色，让整张画变成同一种颜色。一共 15 关，灵感来自《鸣潮》的「溢彩画册」。',
        features: ['BFS 涟漪同化', '15 道关卡', '极简色彩盘控制', '单步撤销栈支持'],
        path: 'games/05-溢彩画/index.html',
        color: '#ff3366',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/><circle cx="12" cy="14" r="3" fill="currentColor"/></svg>'
    },
    {
        id: 'stack-tower',
        title: '堆叠高塔',
        englishTitle: 'Stack Tower',
        subtitle: '2.5D 切片精准对齐 · 连击彩虹琶音',
        tags: ['切片对齐', '连击琶音', '动量节奏'],
        desc: '算好时机落下积木，没对齐的部分会被切掉。连续对齐时，积木会变色，还会响起一串琶音。',
        features: ['2.5D 几何切片', '对齐回宽恢复机制', '彩虹色相连续渐变', '音阶连击琶音'],
        path: 'games/06-堆叠高塔/index.html',
        color: '#00d2ff',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="15" width="14" height="4"/><rect x="7" y="10" width="10" height="4"/><rect x="9" y="5" width="6" height="4"/></svg>'
    },
    {
        id: 'laser-optics',
        title: '镜光引路',
        englishTitle: 'Laser Optics',
        subtitle: '光学反射与棱镜分光 · 10 大乘霄山解谜',
        tags: ['激光折射', '棱镜分光', '10大乘霄关'],
        desc: '转动镜子，用棱镜分出光束，把光引到目标上。共有 10 道光路谜题。',
        features: ['严格几何反射', '分光棱镜分离', '10 道光路谜题', '激光充能特效'],
        path: 'games/07-镜光引路/index.html',
        color: '#ffcc00',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 3 2 21 22 21 12 3"/><line x1="2" y1="12" x2="22" y2="12" stroke-dasharray="2,2"/></svg>'
    },
    {
        id: 'neon-snake',
        title: '霓虹贪吃蛇',
        englishTitle: 'Neon Snake',
        subtitle: '20×20 赛博霓虹蛇 · 穿墙/经典双模与金核连击',
        tags: ['赛博贪吃蛇', '穿墙双模', '连击超频'],
        desc: '在 20×20 的格子里玩贪吃蛇，可以选经典或穿墙模式。试试在 4 秒内连续吃豆，也别错过限时出现的金色豆子。',
        features: ['穿墙 / 经典双模', '金色超频核爆发', '4 秒连击倍率', '双步转向缓冲'],
        path: 'games/08-霓虹贪吃蛇/index.html',
        color: '#22d3ee',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h8a4 4 0 0 0 0-8H9a3 3 0 0 1 0-6h9"/><circle cx="18" cy="3" r="1.5" fill="currentColor"/><circle cx="19" cy="18" r="2" fill="currentColor"/></svg>'
    },
    {
        id: 'echo-beats',
        title: '律动共鸣',
        englishTitle: 'Echo Beats',
        subtitle: '4 轨下落式节奏音游 · 真实专属原声',
        tags: ['节奏音游', '原声音轨', '双模打击'],
        desc: '跟着旋律，在四条轨道上按下落到判定线的音符。可以选《纸飞机》《碎花》《春拟き》和《月声尽，心灯明》。',
        features: ['4 首精选原声乐曲', '毫秒级打击判定', '触控/键盘双模', '实时频域动效'],
        path: 'games/09-律动共鸣/index.html',
        color: '#ec4899',
        iconSvg: '<svg viewBox="0 0 24 24" class="cyber-svg-icon" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/><path d="M12 9l6-1"/></svg>'
    }
];

class ArcadeGameManager {
    constructor() {
        this.currentIndex = 0;
        this.activeGame = null;
        this.isModalOpen = false;
        this.isGameMuted = false;
        this.wasBgmPlayingBeforeGame = false;
        this.autoTimer = null;
        this.timerProgressVal = 0;
        this.isHoveredOrTouch = false;

        // DOM 缓存
        this.modal = document.getElementById('arcade-modal-backdrop');
        this.iframe = document.getElementById('arcade-game-iframe');
        this.modalTitle = document.getElementById('arcade-modal-title');
        this.modalScore = document.getElementById('arcade-modal-score');
        this.modalBest = document.getElementById('arcade-modal-best');
        this.muteTxt = document.getElementById('arcade-mute-txt');
        this.muteSvg = document.getElementById('arcade-mute-svg');

        this.cardTitle = document.getElementById('arcade-game-title');
        this.cardSubtitle = document.getElementById('arcade-game-sub');
        this.cardDesc = document.getElementById('arcade-game-desc');
        this.cardFeatures = document.getElementById('arcade-features-row');
        this.cardGlyph = document.getElementById('arcade-glyph');
        this.cardIdBadge = document.getElementById('arcade-id-badge');
        this.cardBestVal = document.getElementById('arcade-best-val');
        this.navCounter = document.getElementById('arcade-nav-counter');
        this.dockTrack = document.getElementById('arcade-dock-track');
        this.timerProgress = document.getElementById('arcade-timer-progress');
        this.screenBezel = document.getElementById('arcade-screen-bezel');

        this.initBentoCard();
        this.initUniversalBridgeListener();
        this.initModalControls();
        this.startAutoCarousel();
    }

    getHighScore(gameId) {
        try {
            const val = localStorage.getItem(gameId + '_high_score');
            return val ? parseInt(JSON.parse(val), 10) || parseInt(val, 10) || 0 : 0;
        } catch(e) {
            return 0;
        }
    }

    setHighScore(gameId, score) {
        try {
            const best = this.getHighScore(gameId);
            if (score > best) {
                localStorage.setItem(gameId + '_high_score', JSON.stringify(score));
            }
        } catch(e) {}
    }

    initBentoCard() {
        if (!this.dockTrack) return;
        this.dockTrack.innerHTML = '';
        ARCADE_GAMES.forEach((g, idx) => {
            const btn = document.createElement('button');
            btn.className = 'arcade-dock-pill' + (idx === 0 ? ' active' : '');
            const numStr = (idx + 1 < 10 ? '0' : '') + (idx + 1);
            btn.innerHTML = '<span>' + numStr + '</span> <span>' + g.title + '</span>';
            btn.addEventListener('click', () => {
                this.switchGame(idx);
                this.resetCarouselTimer();
            });
            this.dockTrack.appendChild(btn);
        });

        const prevBtn = document.getElementById('arcade-prev-btn');
        const nextBtn = document.getElementById('arcade-next-btn');
        if (prevBtn) {
            prevBtn.addEventListener('click', () => {
                this.switchGame((this.currentIndex - 1 + ARCADE_GAMES.length) % ARCADE_GAMES.length);
                this.resetCarouselTimer();
            });
        }
        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                this.switchGame((this.currentIndex + 1) % ARCADE_GAMES.length);
                this.resetCarouselTimer();
            });
        }

        const launchBtn = document.getElementById('arcade-launch-btn');
        if (launchBtn) {
            launchBtn.addEventListener('click', () => {
                this.launchGame(this.currentIndex);
            });
        }

        const bentoCard = document.getElementById('arcade-bento-card');
        if (bentoCard) {
            bentoCard.addEventListener('mouseenter', () => { this.isHoveredOrTouch = true; });
            bentoCard.addEventListener('mouseleave', () => { this.isHoveredOrTouch = false; });
            bentoCard.addEventListener('touchstart', () => { this.isHoveredOrTouch = true; }, { passive: true });
            bentoCard.addEventListener('touchend', () => {
                setTimeout(() => { this.isHoveredOrTouch = false; }, 2000);
            }, { passive: true });
        }

        this.renderCurrentGame();
    }

    switchGame(index) {
        this.currentIndex = index;
        this.renderCurrentGame();
    }

    renderCurrentGame() {
        const game = ARCADE_GAMES[this.currentIndex];
        if (!game) return;

        if (this.cardTitle) this.cardTitle.textContent = game.title;
        if (this.cardSubtitle) this.cardSubtitle.textContent = game.subtitle;
        if (this.cardDesc) this.cardDesc.textContent = game.desc;
        if (this.cardIdBadge) this.cardIdBadge.textContent = 'GAME // ' + (this.currentIndex + 1 < 10 ? '0' : '') + (this.currentIndex + 1);
        if (this.navCounter) this.navCounter.textContent = (this.currentIndex + 1) + ' / ' + ARCADE_GAMES.length;

        const best = this.getHighScore(game.id);
        if (this.cardBestVal) this.cardBestVal.textContent = best;

        if (this.cardGlyph) {
            this.cardGlyph.innerHTML = game.iconSvg;
            this.cardGlyph.style.color = game.color;
        }
        if (this.screenBezel) {
            this.screenBezel.style.borderColor = game.color;
        }

        if (this.cardFeatures) {
            this.cardFeatures.innerHTML = '';
            game.features.forEach(f => {
                const span = document.createElement('span');
                span.className = 'arcade-feature-pill';
                span.textContent = f;
                this.cardFeatures.appendChild(span);
            });
        }

        if (this.dockTrack) {
            const pills = this.dockTrack.querySelectorAll('.arcade-dock-pill');
            pills.forEach((p, idx) => {
                if (idx === this.currentIndex) p.classList.add('active');
                else p.classList.remove('active');
            });
        }

        // 智能预热：静默预载当前选中街机资源，确保点击启动时 0ms 瞬间直出
        this.prefetchGame(game.path);
    }

    prefetchGame(path) {
        if (!path || navigator.connection?.saveData || !this.cardTitle?.closest('#arcade-bento-card')?.matches(':hover,:focus-within')) return;
        if (!this.prefetchedSet) this.prefetchedSet = new Set();
        if (this.prefetchedSet.has(path)) return;
        this.prefetchedSet.add(path);
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = path;
        document.head.appendChild(link);
    }

    startAutoCarousel() {
        if (this.autoTimer) clearInterval(this.autoTimer);
        const stepMs = 50;
        const totalMs = 4500;
        this.autoTimer = setInterval(() => {
            if (this.isModalOpen || this.isHoveredOrTouch) return;
            this.timerProgressVal += (stepMs / totalMs) * 100;
            if (this.timerProgressVal >= 100) {
                this.timerProgressVal = 0;
                this.switchGame((this.currentIndex + 1) % ARCADE_GAMES.length);
            }
            if (this.timerProgress) {
                this.timerProgress.style.width = this.timerProgressVal + '%';
            }
        }, stepMs);
    }

    resetCarouselTimer() {
        this.timerProgressVal = 0;
        if (this.timerProgress) {
            this.timerProgress.style.width = '0%';
        }
    }

    initModalControls() {
        const restartBtn = document.getElementById('arcade-hud-restart');
        const muteBtn = document.getElementById('arcade-hud-mute');
        const closeBtn = document.getElementById('arcade-hud-close');

        if (restartBtn) restartBtn.addEventListener('click', () => this.restartGame());
        if (muteBtn) muteBtn.addEventListener('click', () => this.toggleMute());
        if (closeBtn) closeBtn.addEventListener('click', () => this.closeGame());

        if (this.modal) {
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) this.closeGame();
            });

            // 移动端/全端手势下发：确保用户触碰游戏弹窗区域即刻激活 iframe 内部 Web Audio 解锁
            const passTouchUnlock = () => {
                if (this.iframe && this.iframe.contentWindow) {
                    try {
                        this.iframe.contentWindow.postMessage({
                            type: 'GAME_CONTROL',
                            action: 'RESUME'
                        }, '*');
                    } catch(e) {}
                }
            };
            ['pointerdown', 'touchstart', 'click'].forEach(evt => {
                this.modal.addEventListener(evt, passTouchUnlock, { passive: true, capture: true });
            });
        }

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isModalOpen) {
                this.closeGame();
            }
        });
    }

    launchGame(index) {
        const game = ARCADE_GAMES[index];
        if (!game) return;

        this.activeGame = game;
        this.isModalOpen = true;

        // 1. 音频接力：暂停网页背景音乐并记录状态
        if (typeof bgmAudio !== 'undefined' && bgmAudio && !bgmAudio.paused) {
            this.wasBgmPlayingBeforeGame = true;
            ++playSessionId;
            userWantsPlayback = wasPlayingBeforeSeek = false;
            try { bgmAudio.pause(); } catch(e) {}
            if (typeof isBgmPlaying !== 'undefined') isBgmPlaying = false;
            if (typeof syncMusicUI === 'function') syncMusicUI();
        } else {
            this.wasBgmPlayingBeforeGame = false;
        }

        // 2. 装载游戏 HUD
        if (this.modalTitle) this.modalTitle.textContent = game.title;
        if (this.modalScore) this.modalScore.textContent = '0';
        const best = this.getHighScore(game.id);
        if (this.modalBest) this.modalBest.textContent = best;

        this.isGameMuted = false;
        if (this.muteTxt) this.muteTxt.textContent = '声音';
        if (this.muteSvg) {
            this.muteSvg.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';
        }

        // 3. 挂载 Iframe 路径并激活显示
        if (this.iframe) {
            this.iframe.src = game.path;
        }
        if (this.modal) {
            this.modal.style.display = 'flex';
            void this.modal.offsetWidth;
            this.modal.classList.add('active');
        }
        document.body.classList.add('arcade-active');
        if (typeof window.__SET_BG_FX_PAUSED__ === 'function') {
            window.__SET_BG_FX_PAUSED__('arcade', true);
        }
    }

    closeGame() {
        if (!this.isModalOpen) return;
        this.isModalOpen = false;

        // 1. 发送暂停指令并置空 iframe (彻底释放 Web Audio 与 RAF 性能)
        if (this.iframe && this.iframe.contentWindow) {
            try {
                this.iframe.contentWindow.postMessage({
                    type: 'GAME_CONTROL',
                    action: 'PAUSE'
                }, '*');
            } catch(e) {}
            this.iframe.src = 'about:blank';
        }

        // 2. 隐藏模态视窗
        if (this.modal) {
            this.modal.classList.remove('active');
            setTimeout(() => {
                this.modal.style.display = 'none';
                document.body.classList.remove('arcade-active');
                if (typeof window.__SET_BG_FX_PAUSED__ === 'function') {
                    window.__SET_BG_FX_PAUSED__('arcade', false);
                }
            }, 220);
        } else if (typeof window.__SET_BG_FX_PAUSED__ === 'function') {
            window.__SET_BG_FX_PAUSED__('arcade', false);
        }

        // 3. 音频接力：无缝恢复网页背景音乐
        if (this.wasBgmPlayingBeforeGame && typeof safeExecutePlay === 'function') {
            safeExecutePlay();
            this.wasBgmPlayingBeforeGame = false;
        }

        // 刷新卡片分数
        if (this.activeGame) {
            const best = this.getHighScore(this.activeGame.id);
            if (this.cardBestVal) this.cardBestVal.textContent = best;
        }
        this.activeGame = null;
    }

    restartGame() {
        if (this.iframe && this.iframe.contentWindow) {
            this.iframe.contentWindow.postMessage({
                type: 'GAME_CONTROL',
                action: 'RESTART'
            }, '*');
        }
    }

    toggleMute() {
        this.isGameMuted = !this.isGameMuted;
        if (this.iframe && this.iframe.contentWindow) {
            this.iframe.contentWindow.postMessage({
                type: 'GAME_CONTROL',
                action: 'SET_MUTE',
                payload: { muted: this.isGameMuted }
            }, '*');
        }
        if (this.muteTxt) this.muteTxt.textContent = this.isGameMuted ? '静音' : '声音';
        if (this.muteSvg) {
            this.muteSvg.innerHTML = this.isGameMuted
                ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>'
                : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';
        }
    }

    triggerCheer(text, anim = 'jumping') {
        if (typeof petEngine !== 'undefined' && petEngine) {
            petEngine.setAnim(anim);
        }
        const bubble = document.getElementById('companion-bubble');
        const bubbleText = document.getElementById('companion-bubble-text');
        const hintPill = document.getElementById('companion-hint-pill');
        if (bubble && bubbleText) {
            bubbleText.textContent = text;
            if (hintPill) hintPill.classList.add('hidden');
            bubble.style.display = 'block';
            bubble.style.opacity = '1';
            if (typeof bubbleTimer !== 'undefined' && bubbleTimer) clearTimeout(bubbleTimer);
            setTimeout(() => {
                if (typeof dismissCompanionSpeech === 'function') {
                    dismissCompanionSpeech();
                }
            }, 2800);
        }
    }

    initUniversalBridgeListener() {
        window.addEventListener('message', (event) => {
            const data = event.data;
            if (!data || data.type !== 'GAME_EVENT') return;

            const action = data.action || data.event;
            const payload = data.payload || {};
            const gameId = data.gameId || (this.activeGame ? this.activeGame.id : '');

            switch (action) {
                case 'SCORE_UPDATE':
                case 'ON_SCORE_UPDATE': {
                    const curScore = payload.current !== undefined ? payload.current : (payload.currentScore || 0);
                    const bestScore = payload.best !== undefined ? payload.best : (payload.highScore || 0);
                    if (this.modalScore) this.modalScore.textContent = curScore;
                    if (this.modalBest) this.modalBest.textContent = bestScore;
                    if (gameId) this.setHighScore(gameId, bestScore);
                    break;
                }
                case 'ON_COMBO_TRIGGER': {
                    const count = payload.comboCount || 2;
                    if (count >= 2) {
                        this.triggerCheer('🔥 连击爆发！Combo ×' + count + '！', 'jumping');
                    }
                    break;
                }
                case 'ON_LEVEL_COMPLETE':
                case 'LEVEL_COMPLETE': {
                    const lvl = payload.level || (payload.levelIndex !== undefined ? payload.levelIndex + 1 : 1);
                    this.triggerCheer('✨ 关卡突破！顺利通过第 ' + lvl + ' 关！', 'jumping');
                    break;
                }
                case 'ON_GAME_OVER':
                case 'GAME_OVER': {
                    const finalScore = payload.score !== undefined ? payload.score : (payload.current || 0);
                    const prevBest = this.getHighScore(gameId);
                    if (finalScore > prevBest) {
                        this.setHighScore(gameId, finalScore);
                        if (this.modalBest) this.modalBest.textContent = finalScore;
                        this.triggerCheer('🏆 刷新最高纪录！最终得分：' + finalScore + '！', 'jumping');
                    }
                    break;
                }
            }
        });
    }
}

const arcadeGameManager = new ArcadeGameManager();
