/**
 * 🎨 Chroma Paint (溢彩画) - 核心游戏引擎
 * 采用 Canvas 2D 逐帧渲染 + 区域水墨扩散动画 + Web Audio 东方五音阶合成
 * 20 个图论求解全通关关卡 + 实时 BFS/IDA* 智能提示 + 20 关速选 + 完整接入 UniversalBridge
 */
(function(window) {
    'use strict';

    // 调色盘配置 (国风五色与鸣潮溢彩画基调)
    const PALETTE = [
        { id: 0, name: '赤红', hex: '#f43f5e', glow: 'rgba(244, 63, 94, 0.5)' },
        { id: 1, name: '琉璃青', hex: '#00f0ff', glow: 'rgba(0, 240, 255, 0.5)' },
        { id: 2, name: '缃黄', hex: '#fbbf24', glow: 'rgba(251, 191, 36, 0.5)' },
        { id: 3, name: '幽紫', hex: '#a855f7', glow: 'rgba(168, 85, 247, 0.5)' },
        { id: 4, name: '翡翠绿', hex: '#10b981', glow: 'rgba(16, 185, 129, 0.5)' }
    ];

    // 20 关严格数学全通关配置（经典 15 关 + 高阶对称/织锦/双核/万华镜 5 关）
    const LEVELS = [
        {
                "name": "第 1 关: 黎那汐塔·星夜与月",
                "size": 5,
                "steps": 4,
                "grid": [
                        [
                                1,
                                1,
                                1,
                                1,
                                1
                        ],
                        [
                                1,
                                0,
                                0,
                                0,
                                1
                        ],
                        [
                                1,
                                0,
                                2,
                                0,
                                1
                        ],
                        [
                                1,
                                0,
                                0,
                                0,
                                1
                        ],
                        [
                                1,
                                1,
                                1,
                                1,
                                1
                        ]
                ]
        },
        {
                "name": "第 2 关: 黎乔利的星期日",
                "size": 6,
                "steps": 5,
                "grid": [
                        [
                                0,
                                0,
                                0,
                                1,
                                1,
                                1
                        ],
                        [
                                0,
                                2,
                                2,
                                1,
                                3,
                                1
                        ],
                        [
                                0,
                                2,
                                3,
                                3,
                                3,
                                1
                        ],
                        [
                                2,
                                3,
                                3,
                                3,
                                1,
                                1
                        ],
                        [
                                2,
                                3,
                                0,
                                0,
                                1,
                                1
                        ],
                        [
                                2,
                                2,
                                2,
                                0,
                                0,
                                0
                        ]
                ]
        },
        {
                "name": "第 3 关: 拉古那的回忆",
                "size": 6,
                "steps": 6,
                "grid": [
                        [
                                1,
                                1,
                                2,
                                2,
                                3,
                                3
                        ],
                        [
                                1,
                                0,
                                2,
                                2,
                                0,
                                3
                        ],
                        [
                                0,
                                0,
                                0,
                                0,
                                0,
                                0
                        ],
                        [
                                3,
                                0,
                                1,
                                1,
                                0,
                                2
                        ],
                        [
                                3,
                                3,
                                1,
                                1,
                                2,
                                2
                        ],
                        [
                                3,
                                3,
                                0,
                                0,
                                2,
                                2
                        ]
                ]
        },
        {
                "name": "第 4 关: 林间曦光",
                "size": 6,
                "steps": 5,
                "grid": [
                        [
                                0,
                                0,
                                1,
                                1,
                                1,
                                1
                        ],
                        [
                                0,
                                0,
                                1,
                                2,
                                2,
                                1
                        ],
                        [
                                3,
                                0,
                                0,
                                2,
                                2,
                                1
                        ],
                        [
                                3,
                                2,
                                2,
                                0,
                                0,
                                1
                        ],
                        [
                                3,
                                2,
                                2,
                                3,
                                0,
                                0
                        ],
                        [
                                3,
                                3,
                                3,
                                3,
                                0,
                                0
                        ]
                ]
        },
        {
                "name": "第 5 关: 埃格拉的风车",
                "size": 7,
                "steps": 5,
                "grid": [
                        [
                                1,
                                1,
                                1,
                                1,
                                1,
                                1,
                                1
                        ],
                        [
                                1,
                                4,
                                4,
                                1,
                                4,
                                4,
                                1
                        ],
                        [
                                1,
                                4,
                                0,
                                4,
                                0,
                                4,
                                1
                        ],
                        [
                                1,
                                1,
                                4,
                                2,
                                4,
                                1,
                                1
                        ],
                        [
                                1,
                                4,
                                0,
                                4,
                                0,
                                4,
                                1
                        ],
                        [
                                1,
                                4,
                                4,
                                1,
                                4,
                                4,
                                1
                        ],
                        [
                                1,
                                1,
                                1,
                                1,
                                1,
                                1,
                                1
                        ]
                ]
        },
        {
                "name": "第 6 关: 湖中睡莲",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                0,
                                0,
                                0,
                                1,
                                1,
                                1,
                                1
                        ],
                        [
                                0,
                                2,
                                2,
                                1,
                                3,
                                3,
                                1
                        ],
                        [
                                0,
                                2,
                                4,
                                4,
                                4,
                                3,
                                1
                        ],
                        [
                                1,
                                1,
                                4,
                                4,
                                4,
                                1,
                                1
                        ],
                        [
                                1,
                                3,
                                4,
                                4,
                                4,
                                2,
                                0
                        ],
                        [
                                1,
                                3,
                                3,
                                1,
                                2,
                                2,
                                0
                        ],
                        [
                                1,
                                1,
                                1,
                                1,
                                0,
                                0,
                                0
                        ]
                ]
        },
        {
                "name": "第 7 关: 拂风水畔·翠色流云",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                4,
                                4,
                                4,
                                4,
                                4,
                                4,
                                4
                        ],
                        [
                                4,
                                1,
                                1,
                                1,
                                1,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                2,
                                2,
                                2,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                2,
                                0,
                                2,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                2,
                                3,
                                3,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                1,
                                1,
                                1,
                                1,
                                4
                        ],
                        [
                                4,
                                4,
                                4,
                                4,
                                4,
                                4,
                                4
                        ]
                ]
        },
        {
                "name": "第 8 关: 泊金岗的黄昏",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                2,
                                2,
                                2,
                                0,
                                0,
                                0,
                                0
                        ],
                        [
                                2,
                                1,
                                1,
                                0,
                                3,
                                3,
                                0
                        ],
                        [
                                2,
                                1,
                                4,
                                4,
                                4,
                                3,
                                0
                        ],
                        [
                                2,
                                1,
                                4,
                                2,
                                4,
                                3,
                                0
                        ],
                        [
                                2,
                                1,
                                4,
                                4,
                                4,
                                3,
                                0
                        ],
                        [
                                2,
                                1,
                                1,
                                3,
                                3,
                                3,
                                0
                        ],
                        [
                                2,
                                2,
                                2,
                                0,
                                0,
                                0,
                                0
                        ]
                ]
        },
        {
                "name": "第 9 关: 悲叹墓岛·静谧孤岛",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                3,
                                3,
                                3,
                                3,
                                3,
                                3,
                                3
                        ],
                        [
                                3,
                                1,
                                1,
                                3,
                                2,
                                2,
                                3
                        ],
                        [
                                3,
                                1,
                                0,
                                4,
                                0,
                                2,
                                3
                        ],
                        [
                                3,
                                3,
                                4,
                                4,
                                4,
                                3,
                                3
                        ],
                        [
                                3,
                                2,
                                0,
                                4,
                                0,
                                1,
                                3
                        ],
                        [
                                3,
                                2,
                                2,
                                3,
                                1,
                                1,
                                3
                        ],
                        [
                                3,
                                3,
                                3,
                                3,
                                3,
                                3,
                                3
                        ]
                ]
        },
        {
                "name": "第 10 关: 赞悼圣迹·万象归元",
                "size": 8,
                "steps": 6,
                "grid": [
                        [
                                0,
                                0,
                                0,
                                1,
                                1,
                                2,
                                2,
                                2
                        ],
                        [
                                0,
                                4,
                                0,
                                1,
                                1,
                                2,
                                4,
                                2
                        ],
                        [
                                0,
                                0,
                                3,
                                3,
                                3,
                                3,
                                2,
                                2
                        ],
                        [
                                1,
                                1,
                                3,
                                4,
                                4,
                                3,
                                1,
                                1
                        ],
                        [
                                1,
                                1,
                                3,
                                4,
                                4,
                                3,
                                1,
                                1
                        ],
                        [
                                2,
                                2,
                                3,
                                3,
                                3,
                                3,
                                0,
                                0
                        ],
                        [
                                2,
                                4,
                                2,
                                0,
                                0,
                                1,
                                4,
                                0
                        ],
                        [
                                2,
                                2,
                                2,
                                0,
                                0,
                                1,
                                1,
                                1
                        ]
                ]
        },
        {
                "name": "第 11 关: 贝奥海域·潮汐回响",
                "size": 6,
                "steps": 5,
                "grid": [
                        [
                                1,
                                1,
                                1,
                                1,
                                1,
                                1
                        ],
                        [
                                1,
                                4,
                                4,
                                4,
                                4,
                                1
                        ],
                        [
                                1,
                                4,
                                2,
                                2,
                                4,
                                1
                        ],
                        [
                                1,
                                4,
                                2,
                                0,
                                4,
                                1
                        ],
                        [
                                1,
                                4,
                                4,
                                4,
                                4,
                                1
                        ],
                        [
                                1,
                                1,
                                1,
                                1,
                                1,
                                1
                        ]
                ]
        },
        {
                "name": "第 12 关: 阿维纽林·晨雾微曦",
                "size": 6,
                "steps": 6,
                "grid": [
                        [
                                0,
                                0,
                                1,
                                1,
                                2,
                                2
                        ],
                        [
                                0,
                                3,
                                1,
                                1,
                                3,
                                2
                        ],
                        [
                                1,
                                1,
                                4,
                                4,
                                1,
                                1
                        ],
                        [
                                1,
                                1,
                                4,
                                4,
                                1,
                                1
                        ],
                        [
                                2,
                                3,
                                1,
                                1,
                                3,
                                0
                        ],
                        [
                                2,
                                2,
                                1,
                                1,
                                0,
                                0
                        ]
                ]
        },
        {
                "name": "第 13 关: 圣石回廊·天光织锦",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                2,
                                2,
                                2,
                                1,
                                2,
                                2,
                                2
                        ],
                        [
                                2,
                                2,
                                1,
                                0,
                                1,
                                2,
                                2
                        ],
                        [
                                2,
                                1,
                                0,
                                4,
                                0,
                                1,
                                2
                        ],
                        [
                                1,
                                0,
                                4,
                                3,
                                4,
                                0,
                                1
                        ],
                        [
                                2,
                                1,
                                0,
                                4,
                                0,
                                1,
                                2
                        ],
                        [
                                2,
                                2,
                                1,
                                0,
                                1,
                                2,
                                2
                        ],
                        [
                                2,
                                2,
                                2,
                                1,
                                2,
                                2,
                                2
                        ]
                ]
        },
        {
                "name": "第 14 关: 巨榕之荫·青苍幻境",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                4,
                                4,
                                4,
                                4,
                                4,
                                4,
                                4
                        ],
                        [
                                4,
                                1,
                                1,
                                1,
                                1,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                3,
                                3,
                                3,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                3,
                                2,
                                3,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                3,
                                0,
                                3,
                                1,
                                4
                        ],
                        [
                                4,
                                1,
                                1,
                                1,
                                1,
                                1,
                                4
                        ],
                        [
                                4,
                                4,
                                4,
                                4,
                                4,
                                4,
                                4
                        ]
                ]
        },
        {
                "name": "第 15 关: 晨曦圣座·万彩琼楼",
                "size": 7,
                "steps": 6,
                "grid": [
                        [
                                1,
                                1,
                                1,
                                0,
                                2,
                                2,
                                2
                        ],
                        [
                                1,
                                3,
                                1,
                                0,
                                2,
                                4,
                                2
                        ],
                        [
                                1,
                                1,
                                1,
                                0,
                                2,
                                2,
                                2
                        ],
                        [
                                0,
                                0,
                                0,
                                0,
                                0,
                                0,
                                0
                        ],
                        [
                                2,
                                2,
                                2,
                                0,
                                1,
                                1,
                                1
                        ],
                        [
                                2,
                                4,
                                2,
                                0,
                                1,
                                3,
                                1
                        ],
                        [
                                2,
                                2,
                                2,
                                0,
                                1,
                                1,
                                1
                        ]
                ]
        },
        {
                "name": "第 16 关: 锦绣叠彩·琉璃织锦",
                "size": 8,
                "steps": 7,
                "grid": [
                        [3, 3, 1, 1, 1, 1, 3, 3],
                        [3, 2, 2, 0, 0, 2, 2, 3],
                        [1, 2, 4, 0, 0, 4, 2, 1],
                        [1, 0, 0, 1, 1, 0, 0, 1],
                        [1, 0, 0, 1, 1, 0, 0, 1],
                        [1, 2, 4, 0, 0, 4, 2, 1],
                        [3, 2, 2, 0, 0, 2, 2, 3],
                        [3, 3, 1, 1, 1, 1, 3, 3]
                ]
        },
        {
                "name": "第 17 关: 绯光双核·镜像穹顶",
                "size": 8,
                "steps": 8,
                "grid": [
                        [1, 1, 1, 3, 3, 1, 1, 1],
                        [1, 0, 0, 3, 3, 0, 0, 1],
                        [1, 0, 2, 0, 0, 2, 0, 1],
                        [4, 3, 0, 4, 4, 0, 3, 4],
                        [4, 3, 0, 4, 4, 0, 3, 4],
                        [1, 0, 2, 0, 0, 2, 0, 1],
                        [1, 0, 0, 3, 3, 0, 0, 1],
                        [1, 1, 1, 3, 3, 1, 1, 1]
                ]
        },
        {
                "name": "第 18 关: 苍穹棱镜·星辉回廊",
                "size": 8,
                "steps": 8,
                "grid": [
                        [0, 0, 2, 2, 2, 2, 0, 0],
                        [0, 4, 4, 1, 1, 4, 4, 0],
                        [2, 4, 3, 1, 1, 3, 4, 2],
                        [2, 1, 1, 0, 0, 1, 1, 2],
                        [2, 1, 1, 3, 3, 1, 1, 2],
                        [2, 4, 0, 1, 1, 0, 4, 2],
                        [0, 4, 4, 1, 1, 4, 4, 0],
                        [0, 0, 2, 2, 2, 2, 0, 0]
                ]
        },
        {
                "name": "第 19 关: 浮光双塔·渊海明灯",
                "size": 9,
                "steps": 6,
                "grid": [
                        [1, 1, 1, 1, 3, 1, 1, 1, 1],
                        [1, 4, 4, 1, 3, 1, 4, 4, 1],
                        [1, 4, 2, 4, 3, 4, 2, 4, 1],
                        [1, 1, 4, 0, 0, 0, 4, 1, 1],
                        [3, 3, 3, 0, 2, 0, 3, 3, 3],
                        [1, 1, 4, 0, 0, 0, 4, 1, 1],
                        [1, 4, 2, 4, 3, 4, 2, 4, 1],
                        [1, 4, 4, 1, 3, 1, 4, 4, 1],
                        [1, 1, 1, 1, 3, 1, 1, 1, 1]
                ]
        },
        {
                "name": "第 20 关: 黎那汐塔·终章万华镜",
                "size": 9,
                "steps": 8,
                "grid": [
                        [3, 3, 1, 1, 2, 1, 1, 3, 3],
                        [3, 0, 0, 1, 2, 1, 0, 0, 3],
                        [1, 0, 4, 4, 2, 4, 4, 0, 1],
                        [1, 1, 4, 3, 0, 3, 4, 1, 1],
                        [2, 2, 2, 0, 1, 0, 2, 2, 2],
                        [1, 1, 4, 3, 0, 3, 4, 1, 1],
                        [1, 0, 4, 4, 2, 4, 4, 0, 1],
                        [3, 0, 0, 1, 2, 1, 0, 0, 3],
                        [3, 3, 1, 1, 2, 1, 1, 3, 3]
                ]
        }
];

    class ChromaGame {
        constructor() {
            this.canvas = document.getElementById('chroma-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.audio = new AudioEngine();
            this.bridge = new UniversalBridge('chroma-paint');
            this.bridge.bindGame(this);

            this.currentLevelIdx = 0;
            this.grid = [];
            this.stepsRemaining = 0;
            this.maxSteps = 0;
            this.selectedColor = 0;
            this.history = [];
            this.isWon = false;
            this.isLost = false;
            this.isPaused = false;

            const savedCleared = window.SafeStorage.get('chroma_cleared_levels', []);
            this.clearedLevels = new Set(Array.isArray(savedCleared) ? savedCleared : []);

            // 涟漪波浪渲染 & 智能提示状态
            this.ripples = [];
            this.hoveredCell = null;
            this._hoverRegionCache = { key: null, cells: null };
            this._gridVersion = 0;
            this.activeHint = null; // { r, c, color, cells, remainingMs, duration }
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            // 粒子特效
            this.particles = [];

            this._loadSavedProgress();
            this.bridge.updateMeta({
                totalLevels: LEVELS.length,
                clearedLevels: this.clearedLevels.size
            });
            this._initDOM();
            this._bindEvents();
            this._startLevel(this.currentLevelIdx);

            this.animLoop = this.animLoop.bind(this);
            requestAnimationFrame(this.animLoop);

            this.bridge.emit('ON_READY', { game: 'chroma-paint', totalLevels: LEVELS.length });
        }

        get isGameOver() {
            return this.isWon || this.isLost;
        }

        pause() {
            if (this.isWon || this.isLost) return;
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('visible');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            document.getElementById('pause-modal')?.classList.remove('visible');
        }

        _loadSavedProgress() {
            const saved = this.bridge.loadProgress({ currentLevel: 0 });
            const lvl = typeof saved?.currentLevel === 'number' ? saved.currentLevel : saved?.level;
            if (typeof lvl === 'number' && lvl >= 0 && lvl < LEVELS.length) {
                this.currentLevelIdx = lvl;
            }
        }

        _initDOM() {
            this.dom = {
                levelLabel: document.getElementById('level-label-val'),
                levelSelectBtn: document.getElementById('btn-level-select'),
                stepsVal: document.getElementById('steps-val'),
                coverageVal: document.getElementById('coverage-val'),
                paletteBar: document.getElementById('palette-bar'),
                btnUndo: document.getElementById('btn-undo'),
                btnRestart: document.getElementById('btn-restart'),
                btnMute: document.getElementById('btn-mute'),
                btnHelp: document.getElementById('btn-help'),
                btnHint: document.getElementById('btn-hint'),
                btnPrev: document.getElementById('btn-prev-lvl'),
                btnNext: document.getElementById('btn-next-lvl'),
                victoryModal: document.getElementById('victory-modal'),
                defeatModal: document.getElementById('defeat-modal'),
                helpModal: document.getElementById('help-modal'),
                levelModal: document.getElementById('level-modal'),
                levelGrid: document.getElementById('level-grid'),
                levelProgressText: document.getElementById('level-progress-text'),
                btnCloseLevels: document.getElementById('btn-close-levels'),
                btnNextModal: document.getElementById('btn-next-modal'),
                btnRetryModal: document.getElementById('btn-retry-modal'),
                btnUndoModal: document.getElementById('btn-undo-modal'),
                btnCloseHelp: document.getElementById('btn-close-help')
            };
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._resizeCanvas());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._resizeCanvas());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            // 画布交互 (点击与悬浮)
            const getCanvasPos = (evt) => {
                const rect = this.canvas.getBoundingClientRect();
                const hasTouch = evt.touches && evt.touches.length > 0;
                const clientX = hasTouch ? evt.touches[0].clientX : evt.clientX;
                const clientY = hasTouch ? evt.touches[0].clientY : evt.clientY;
                return {
                    x: clientX - rect.left,
                    y: clientY - rect.top
                };
            };

            const handlePointerDown = (evt) => {
                if (evt.type === 'mousedown' && evt.button !== 0) return;
                if (evt.type === 'touchstart' && evt.cancelable) evt.preventDefault();
                const pos = getCanvasPos(evt);
                const cell = this._posToCell(pos.x, pos.y);
                if (cell) {
                    this._onCellClicked(cell.r, cell.c);
                }
            };

            const handlePointerMove = (evt) => {
                if (evt.type === 'touchmove' && evt.cancelable) evt.preventDefault();
                const pos = getCanvasPos(evt);
                this.hoveredCell = this._posToCell(pos.x, pos.y);
            };

            const handlePointerLeave = () => {
                this.hoveredCell = null;
            };

            this.canvas.addEventListener('mousedown', handlePointerDown);
            this.canvas.addEventListener('mousemove', handlePointerMove);
            this.canvas.addEventListener('mouseleave', handlePointerLeave);

            this.canvas.addEventListener('touchstart', handlePointerDown, { passive: false });
            this.canvas.addEventListener('touchmove', handlePointerMove, { passive: false });
            this.canvas.addEventListener('touchend', handlePointerLeave);
            this.canvas.addEventListener('touchcancel', handlePointerLeave);

            // 控制按钮
            if (this.dom.btnUndo) this.dom.btnUndo.addEventListener('click', () => this.undo());
            if (this.dom.btnRestart) this.dom.btnRestart.addEventListener('click', () => this.restart());
            if (this.dom.btnHint) this.dom.btnHint.addEventListener('click', () => this.showHint());
            if (this.dom.btnMute) {
                this.dom.btnMute.addEventListener('click', () => {
                    const muted = this.audio.toggleMute();
                    this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
                });
            }
            if (this.dom.btnHelp) this.dom.btnHelp.addEventListener('click', () => this.showHelp(true));
            if (this.dom.btnCloseHelp) this.dom.btnCloseHelp.addEventListener('click', () => this.showHelp(false));
            if (this.dom.helpModal) {
                this.dom.helpModal.addEventListener('click', (e) => {
                    if (e.target === this.dom.helpModal) this.showHelp(false);
                });
            }

            // 关卡速选弹窗
            if (this.dom.levelSelectBtn) {
                this.dom.levelSelectBtn.addEventListener('click', () => this.openLevelModal());
                this.dom.levelSelectBtn.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this.openLevelModal();
                    }
                });
            }
            if (this.dom.btnCloseLevels) {
                this.dom.btnCloseLevels.addEventListener('click', () => this.closeLevelModal());
            }
            if (this.dom.levelModal) {
                this.dom.levelModal.addEventListener('click', (e) => {
                    if (e.target === this.dom.levelModal) this.closeLevelModal();
                });
            }

            if (this.dom.btnPrev) this.dom.btnPrev.addEventListener('click', () => this.switchLevel(this.currentLevelIdx - 1));
            if (this.dom.btnNext) this.dom.btnNext.addEventListener('click', () => this.switchLevel(this.currentLevelIdx + 1));

            if (this.dom.btnNextModal) {
                this.dom.btnNextModal.addEventListener('click', () => {
                    this._hideModals();
                    this.switchLevel((this.currentLevelIdx + 1) % LEVELS.length);
                });
            }
            if (this.dom.btnRetryModal) {
                this.dom.btnRetryModal.addEventListener('click', () => {
                    this._hideModals();
                    this.restart();
                });
            }
            if (this.dom.btnUndoModal) {
                this.dom.btnUndoModal.addEventListener('click', () => {
                    this._hideModals();
                    this.undo();
                });
            }

            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());

            // 键盘快捷键 (1-5 调色盘, H 智能提示, Z 撤销, R 重置, ? 帮助)
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const key = e.key;
                if (key === 'Escape') {
                    if (this.dom.levelModal?.classList.contains('visible')) {
                        this.closeLevelModal();
                        e.preventDefault();
                        return;
                    }
                    if (this.dom.helpModal?.classList.contains('visible')) {
                        this.showHelp(false);
                        e.preventDefault();
                        return;
                    }
                    return;
                }
                if (key === '?') {
                    const isHelpOpen = this.dom.helpModal?.classList.contains('visible');
                    if (isHelpOpen) {
                        this.showHelp(false);
                    } else if (
                        !this.isPaused && !this.isWon && !this.isLost &&
                        !this.dom.levelModal?.classList.contains('visible') &&
                        !this.dom.victoryModal?.classList.contains('visible') &&
                        !this.dom.defeatModal?.classList.contains('visible')
                    ) {
                        this.showHelp(true);
                    }
                    return;
                }
                if (this.isPaused ||
                    this.dom.helpModal?.classList.contains('visible') ||
                    this.dom.levelModal?.classList.contains('visible')) return;
                if (this.isLost) {
                    if (key === 'z' || key === 'Z') {
                        this.undo();
                    } else if (key === 'r' || key === 'R') {
                        this.restart();
                    }
                    return;
                }
                if (this.isWon) {
                    if (key === 'Enter' || key === ' ') {
                        e.preventDefault();
                        this._hideModals();
                        this.switchLevel((this.currentLevelIdx + 1) % LEVELS.length);
                    }
                    return;
                }
                if (key >= '1' && key <= '5') {
                    const cIdx = parseInt(key, 10) - 1;
                    this.selectColor(cIdx);
                } else if (key === 'h' || key === 'H') {
                    this.showHint();
                } else if (key === 'z' || key === 'Z') {
                    this.undo();
                } else if (key === 'r' || key === 'R') {
                    this.restart();
                } else if (key === 'ArrowLeft') {
                    this.switchLevel(this.currentLevelIdx - 1);
                } else if (key === 'ArrowRight') {
                    this.switchLevel(this.currentLevelIdx + 1);
                }
            });
        }

        openLevelModal() {
            if (!this.dom.levelModal) return;
            this._renderLevelGrid();
            this.dom.levelModal.classList.add('visible');
        }

        closeLevelModal() {
            this.dom.levelModal?.classList.remove('visible');
        }

        _renderLevelGrid() {
            if (this.dom.levelProgressText) {
                this.dom.levelProgressText.textContent = `已通关 ${this.clearedLevels.size} / ${LEVELS.length} 关`;
            }
            if (!this.dom.levelGrid) return;
            this.dom.levelGrid.innerHTML = '';

            LEVELS.forEach((lvl, idx) => {
                const btn = document.createElement('button');
                const isCleared = this.clearedLevels.has(idx);
                const isCurrent = idx === this.currentLevelIdx;
                btn.className = `level-cell-btn${isCurrent ? ' current' : ''}${isCleared ? ' cleared' : ''}`;
                btn.title = lvl.name;
                btn.innerHTML = `
                    ${isCleared ? '<span class="level-check">✓</span>' : ''}
                    <span class="level-num">${idx + 1}</span>
                    <span class="level-size-tag">${lvl.size}×${lvl.size}</span>
                `;
                btn.addEventListener('click', () => {
                    this.closeLevelModal();
                    this.switchLevel(idx);
                });
                this.dom.levelGrid.appendChild(btn);
            });
        }

        /**
         * 将当前棋盘转化为连通区域邻接图（用于实时最优求解提示）
         */
        _buildRegionGraph(grid) {
            const N = grid.length;
            const comp = Array.from({ length: N }, () => Array(N).fill(-1));
            const colors = [];
            const cellsList = [];
            let cid = 0;
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    if (comp[r][c] !== -1) continue;
                    const col = grid[r][c];
                    const q = [[r, c]];
                    const regionCells = [];
                    comp[r][c] = cid;
                    while (q.length > 0) {
                        const [cr, cc] = q.shift();
                        regionCells.push({ r: cr, c: cc });
                        for (const [dr, dc] of dirs) {
                            const nr = cr + dr;
                            const nc = cc + dc;
                            if (nr >= 0 && nr < N && nc >= 0 && nc < N && comp[nr][nc] === -1 && grid[nr][nc] === col) {
                                comp[nr][nc] = cid;
                                q.push([nr, nc]);
                            }
                        }
                    }
                    colors.push(col);
                    cellsList.push(regionCells);
                    cid++;
                }
            }

            const adj = Array.from({ length: cid }, () => new Set());
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    const u = comp[r][c];
                    if (r + 1 < N && comp[r + 1][c] !== u) {
                        adj[u].add(comp[r + 1][c]);
                        adj[comp[r + 1][c]].add(u);
                    }
                    if (c + 1 < N && comp[r][c + 1] !== u) {
                        adj[u].add(comp[r][c + 1]);
                        adj[comp[r][c + 1]].add(u);
                    }
                }
            }
            return {
                n: cid,
                colors,
                adj: adj.map(s => Array.from(s)),
                cellsList
            };
        }

        _applyGraphMove(state, u, newCol) {
            const n = state.n;
            const colors = state.colors;
            if (colors[u] === newCol) return null;
            const mergeSet = new Set([u]);
            for (const v of state.adj[u]) {
                if (colors[v] === newCol) mergeSet.add(v);
            }
            if (mergeSet.size === 1) return null;

            const idMap = new Int32Array(n).fill(-1);
            let nextId = 0;
            const mergedId = nextId++;
            for (const m of mergeSet) idMap[m] = mergedId;
            for (let i = 0; i < n; i++) {
                if (idMap[i] === -1) idMap[i] = nextId++;
            }
            const newColors = new Array(nextId);
            newColors[mergedId] = newCol;
            for (let i = 0; i < n; i++) {
                if (!mergeSet.has(i)) newColors[idMap[i]] = colors[i];
            }
            const newAdjSets = Array.from({ length: nextId }, () => new Set());
            for (let i = 0; i < n; i++) {
                const ni = idMap[i];
                for (const v of state.adj[i]) {
                    const nv = idMap[v];
                    if (ni !== nv) {
                        newAdjSets[ni].add(nv);
                        newAdjSets[nv].add(ni);
                    }
                }
            }
            return { n: nextId, colors: newColors, adj: newAdjSets.map(s => Array.from(s)) };
        }

        /**
         * 实时轻量 IDA* + 贪心前瞻求解器：寻找最快收敛至全纯色的最优落点与推荐色
         */
        _computeBestHint() {
            const init = this._buildRegionGraph(this.grid);
            if (init.n <= 1) return null;

            const maxDepth = Math.min(this.stepsRemaining, 7);
            let explored = 0;
            const NODE_CAP = 30000;

            const dfs = (state, limit) => {
                if (++explored > NODE_CAP) return null;
                if (state.n <= 1) return [];
                const distinct = new Set(state.colors).size;
                if (distinct - 1 > limit || limit === 0) return null;

                const moves = [];
                for (let u = 0; u < state.n; u++) {
                    const neighborCols = new Map();
                    for (const v of state.adj[u]) {
                        const c = state.colors[v];
                        neighborCols.set(c, (neighborCols.get(c) || 0) + 1);
                    }
                    for (const [col, gain] of neighborCols.entries()) {
                        moves.push({ u, col, gain });
                    }
                }
                moves.sort((a, b) => b.gain - a.gain);

                for (const mv of moves) {
                    const next = this._applyGraphMove(state, mv.u, mv.col);
                    if (!next) continue;
                    const sub = dfs(next, limit - 1);
                    if (sub !== null) return [{ u: mv.u, col: mv.col }, ...sub];
                }
                return null;
            };

            let bestMove = null;
            let exactWin = false;
            for (let d = 1; d <= maxDepth; d++) {
                explored = 0;
                const sol = dfs(init, d);
                if (sol && sol.length > 0) {
                    bestMove = sol[0];
                    exactWin = true;
                    break;
                }
            }

            // 若剩余步数内无完美解或超出搜索预算，采用 2 步前瞻贪心找最大减少连通块数的落点
            if (!bestMove) {
                let bestScore = -1;
                for (let u = 0; u < init.n; u++) {
                    const seenCols = new Set();
                    for (const v of init.adj[u]) seenCols.add(init.colors[v]);
                    for (const col of seenCols) {
                        const next = this._applyGraphMove(init, u, col);
                        if (!next) continue;
                        let score = (init.n - next.n) * 10 - new Set(next.colors).size * 3;
                        if (next.n === 1) score += 1000;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { u, col };
                        }
                    }
                }
            }

            if (!bestMove) return null;

            // 选出目标连通块的视觉中心格作为落点提示
            const regionCells = init.cellsList[bestMove.u];
            let avgR = 0;
            let avgC = 0;
            regionCells.forEach(p => { avgR += p.r; avgC += p.c; });
            avgR /= regionCells.length;
            avgC /= regionCells.length;

            let centerCell = regionCells[0];
            let minD = Infinity;
            for (const p of regionCells) {
                const d = Math.hypot(p.r - avgR, p.c - avgC);
                if (d < minD) {
                    minD = d;
                    centerCell = p;
                }
            }

            return {
                r: centerCell.r,
                c: centerCell.c,
                color: bestMove.col,
                cells: regionCells,
                exactWin
            };
        }

        _clearHint() {
            this.activeHint = null;
            if (this.dom.paletteBar) {
                this.dom.paletteBar.querySelectorAll('.palette-item.hint-target')
                    .forEach(el => el.classList.remove('hint-target'));
            }
        }

        showHint() {
            if (this.isPaused || this.isWon || this.isLost) return;
            this._clearHint();

            const hint = this._computeBestHint();
            if (!hint) return;

            this.activeHint = {
                r: hint.r,
                c: hint.c,
                color: hint.color,
                cells: hint.cells,
                remainingMs: 3200,
                duration: 3200
            };

            // 同步高亮调色盘推荐色环（静默切换到推荐色避免触发落子音效）
            this.selectColor(hint.color, true);
            this.audio.playHint();
            const targetBtn = this.dom.paletteBar?.querySelector(`.palette-item[data-color-id="${hint.color}"]`);
            if (targetBtn) targetBtn.classList.add('hint-target');

            const pal = PALETTE[hint.color];
            if (hint.exactWin) {
                this.bridge.toast(`💡 推荐用「${pal.name}」浸染高亮色块`, 'amber', 2400);
            } else {
                this.bridge.toast(`💡 建议用「${pal.name}」合并色块（或按 Z 撤销调整）`, 'violet', 2600);
            }
        }

        _startLevel(idx) {
            clearTimeout(this._modalTimer);
            this._modalTimer = null;
            if (idx < 0) idx = 0;
            if (idx >= LEVELS.length) idx = LEVELS.length - 1;
            this.currentLevelIdx = idx;
            const lvl = LEVELS[idx];

            this.grid = lvl.grid.map(row => [...row]);
            this.stepsRemaining = lvl.steps;
            this.maxSteps = lvl.steps;
            this.history = [];
            this.isWon = false;
            this.isLost = false;
            this.isPaused = false;
            this.ripples = [];
            this.particles = [];
            this._gridVersion++;
            this._hoverRegionCache = { key: null, cells: null };
            this._clearHint();

            // 寻找默认选中的颜色 (选网格中首个颜色或第一个存在颜色)
            const usedColors = this._getUsedColors();
            this.selectedColor = usedColors.length > 0 ? usedColors[0] : 0;

            this._renderPalette();
            this._syncPaletteUsedState();
            this._updateHUD();
            this._resizeCanvas();
            this._hideModals();

            this.bridge.saveProgress({ currentLevel: this.currentLevelIdx });
        }

        _getUsedColors() {
            const set = new Set();
            for (let r = 0; r < this.grid.length; r++) {
                for (let c = 0; c < this.grid[r].length; c++) {
                    set.add(this.grid[r][c]);
                }
            }
            return Array.from(set).sort((a, b) => a - b);
        }

        _renderPalette() {
            if (!this.dom.paletteBar) return;
            this.dom.paletteBar.innerHTML = '';

            const used = new Set(this._getUsedColors());

            PALETTE.forEach((colorItem, idx) => {
                const btn = document.createElement('button');
                btn.className = `palette-item ${this.selectedColor === idx ? 'active' : ''} ${used.has(idx) ? 'in-use' : 'unused'}`;
                btn.title = `${colorItem.name} (按键 ${idx + 1})`;
                btn.dataset.colorId = idx;

                const swatch = document.createElement('span');
                swatch.className = 'color-swatch';
                swatch.style.backgroundColor = colorItem.hex;
                swatch.style.boxShadow = `0 0 10px ${colorItem.glow}`;

                const label = document.createElement('span');
                label.className = 'color-label';
                label.textContent = `${idx + 1}`;

                btn.appendChild(swatch);
                btn.appendChild(label);

                btn.addEventListener('click', () => {
                    this.selectColor(idx);
                });

                this.dom.paletteBar.appendChild(btn);
            });
        }

        selectColor(colorIdx, silent = false) {
            if (this.isPaused || this.isWon || this.isLost) return;
            if (colorIdx < 0 || colorIdx >= PALETTE.length) return;
            this.selectedColor = colorIdx;
            if (!silent) this.audio.playSelect(colorIdx);

            // 更新 UI 高亮
            const items = this.dom.paletteBar.querySelectorAll('.palette-item');
            items.forEach((item, idx) => {
                if (idx === colorIdx) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            });
        }

        _onCellClicked(r, c) {
            if (this.isPaused || this.isWon || this.isLost) return;
            const targetColor = this.grid[r][c];
            if (targetColor === this.selectedColor) {
                // 点击相同颜色，不扣步数
                return;
            }
            if (this.stepsRemaining <= 0) {
                this.audio.playDefeat();
                return;
            }

            this._clearHint();

            // 保存历史记录用于撤销
            this.history.push({
                grid: this.grid.map(row => [...row]),
                stepsRemaining: this.stepsRemaining
            });

            // 执行染色洪泛
            const floodedCells = this._floodFill(r, c, this.selectedColor);
            this._gridVersion++;
            this._hoverRegionCache = { key: null, cells: null };
            this.stepsRemaining--;

            // 触发音频、涟漪光晕与浸染墨滴粒子
            this.audio.playDrop(this.selectedColor, floodedCells.length);
            this.bridge.vibrate(12);
            this._addRipple(r, c, targetColor, this.selectedColor, floodedCells);
            this._spawnFloodParticles(r, c, this.selectedColor, floodedCells.length);

            this._syncPaletteUsedState();
            this._updateHUD();

            // 检查通关与失败
            const isMono = this._checkMonochrome();
            if (isMono) {
                this.isWon = true;
                const score = (this.currentLevelIdx + 1) * 1000 + this.stepsRemaining * 300;
                this.clearedLevels.add(this.currentLevelIdx);
                window.SafeStorage.set('chroma_cleared_levels', Array.from(this.clearedLevels));

                this.bridge.updateMeta({
                    totalLevels: LEVELS.length,
                    clearedLevels: this.clearedLevels.size
                });
                this.bridge.recordScore(score);
                this.bridge.saveProgress({ currentLevel: Math.min(this.currentLevelIdx + 1, LEVELS.length - 1), clearedCount: this.clearedLevels.size });
                this.bridge.shake(4, 160);
                this.bridge.vibrate([20, 35, 50]);
                this.audio.playVictory();
                this._spawnVictoryParticles();

                if (this.clearedLevels.size === LEVELS.length) {
                    this.bridge.celebrate('🏆 ALL 20 MASTERPIECES!', '全部 20 关溢彩画圆满通关');
                }

                let stars = 1;
                if (this.stepsRemaining >= 2) {
                    stars = 3;
                } else if (this.stepsRemaining === 1) {
                    stars = 2;
                }
                const payload = {
                    current: score,
                    best: this.bridge.getHighScore(),
                    currentScore: score,
                    highScore: this.bridge.getHighScore(),
                    level: this.currentLevelIdx + 1,
                    levelIndex: this.currentLevelIdx + 1,
                    totalLevels: LEVELS.length,
                    cleared: this.clearedLevels.size,
                    stars: stars,
                    stepsRemaining: this.stepsRemaining
                };
                this.bridge.emit('LEVEL_COMPLETE', payload);
                this.bridge.emit('ON_LEVEL_COMPLETE', payload);

                clearTimeout(this._modalTimer);
                this._modalTimer = setTimeout(() => {
                    this._modalTimer = null;
                    if (this.isWon) this._showVictoryModal();
                }, 620);
            } else if (this.stepsRemaining <= 0) {
                this.isLost = true;
                this.audio.playDefeat();
                this.bridge.shake(5, 180);
                const failPayload = {
                    level: this.currentLevelIdx + 1,
                    levelIndex: this.currentLevelIdx
                };
                this.bridge.emit('GAME_OVER', failPayload);
                this.bridge.emit('ON_GAME_OVER', failPayload);
                clearTimeout(this._modalTimer);
                this._modalTimer = setTimeout(() => {
                    this._modalTimer = null;
                    if (this.isLost) this._showDefeatModal();
                }, 500);
            }
        }

        _floodFill(startR, startC, newColor) {
            const oldColor = this.grid[startR][startC];
            if (oldColor === newColor) return [];

            const R = this.grid.length;
            const C = this.grid[0].length;
            const queue = [[startR, startC]];
            const visited = new Set([`${startR},${startC}`]);
            const affected = [];

            while (queue.length > 0) {
                const [cr, cc] = queue.shift();
                this.grid[cr][cc] = newColor;
                affected.push({ r: cr, c: cc, dist: Math.hypot(cr - startR, cc - startC) });

                const neighbors = [
                    [-1, 0], [1, 0], [0, -1], [0, 1]
                ];
                for (const [dr, dc] of neighbors) {
                    const nr = cr + dr;
                    const nc = cc + dc;
                    if (nr >= 0 && nr < R && nc >= 0 && nc < C) {
                        const key = `${nr},${nc}`;
                        if (!visited.has(key) && this.grid[nr][nc] === oldColor) {
                            visited.add(key);
                            queue.push([nr, nc]);
                        }
                    }
                }
            }
            return affected;
        }

        _addRipple(originR, originC, oldColor, newColor, affectedCells) {
            const maxDist = affectedCells.reduce((m, item) => Math.max(m, item.dist), 1);
            this.ripples.push({
                originR,
                originC,
                oldColor,
                newColor,
                affectedCells,
                maxDist,
                startTime: performance.now(),
                duration: Math.max(460, Math.min(720, maxDist * 55 + 320))
            });
        }

        _spawnFloodParticles(originR, originC, colorId, areaCount) {
            if (!this.viewSize || !this.grid.length) return;
            const N = this.grid.length;
            const pad = 12;
            const cellSize = (this.viewSize - pad * 2) / N;
            const cx = pad + (originC + 0.5) * cellSize;
            const cy = pad + (originR + 0.5) * cellSize;
            const hex = PALETTE[colorId].hex;
            const count = Math.min(26, 8 + Math.floor(areaCount * 0.6));

            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 1.4 + Math.random() * 3.8;
                this.particles.push({
                    x: cx + (Math.random() - 0.5) * cellSize * 0.5,
                    y: cy + (Math.random() - 0.5) * cellSize * 0.5,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 0.5,
                    radius: 2.2 + Math.random() * 2.8,
                    color: i % 4 === 0 ? '#ffffff' : hex,
                    alpha: 0.95,
                    decay: 0.022 + Math.random() * 0.02
                });
            }
        }

        undo() {
            if (this.isPaused || this.history.length === 0 || this.isWon) return;
            clearTimeout(this._modalTimer);
            this._modalTimer = null;
            const last = this.history.pop();
            this.grid = last.grid;
            this.stepsRemaining = last.stepsRemaining;
            this.isLost = false;
            this._gridVersion++;
            this._hoverRegionCache = { key: null, cells: null };
            this._clearHint();
            this.audio.playUndo();
            this._syncPaletteUsedState();
            this._updateHUD();
            this._hideModals();
        }

        restart() {
            this._startLevel(this.currentLevelIdx);
        }

        switchLevel(idx) {
            if (idx >= 0 && idx < LEVELS.length) {
                this._startLevel(idx);
            }
        }

        _checkMonochrome() {
            const first = this.grid[0][0];
            for (let r = 0; r < this.grid.length; r++) {
                for (let c = 0; c < this.grid[r].length; c++) {
                    if (this.grid[r][c] !== first) return false;
                }
            }
            return true;
        }

        _calcCoverage() {
            const counts = {};
            let total = 0;
            for (let r = 0; r < this.grid.length; r++) {
                for (let c = 0; c < this.grid[r].length; c++) {
                    const col = this.grid[r][c];
                    counts[col] = (counts[col] || 0) + 1;
                    total++;
                }
            }
            const maxVal = Math.max(...Object.values(counts));
            return Math.round((maxVal / total) * 100);
        }

        _updateHUD() {
            if (this.dom.levelLabel) {
                this.dom.levelLabel.textContent = `${this.currentLevelIdx + 1}/${LEVELS.length}`;
            }
            if (this.dom.stepsVal) {
                this.dom.stepsVal.textContent = `${this.stepsRemaining}`;
                if (this.stepsRemaining <= 1) {
                    this.dom.stepsVal.classList.add('danger');
                } else {
                    this.dom.stepsVal.classList.remove('danger');
                }
            }
            if (this.dom.coverageVal) {
                const cov = this._calcCoverage();
                this.dom.coverageVal.textContent = `${cov}%`;
            }
            if (this.dom.btnPrev) this.dom.btnPrev.disabled = (this.currentLevelIdx === 0);
            if (this.dom.btnNext) this.dom.btnNext.disabled = (this.currentLevelIdx === LEVELS.length - 1);
            if (this.dom.btnUndo) this.dom.btnUndo.disabled = (this.history.length === 0 || this.isWon);
        }

        _resizeCanvas() {
            const container = this.canvas.parentElement;
            if (!container) return;
            const w = container.clientWidth;
            const h = container.clientHeight;
            const size = Math.max(160, Math.min(w || 360, h || 360, 600));
            const dpr = window.devicePixelRatio || 1;

            this.canvas.width = size * dpr;
            this.canvas.height = size * dpr;
            this.canvas.style.width = `${size}px`;
            this.canvas.style.height = `${size}px`;

            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.scale(dpr, dpr);
            this.viewSize = size;
        }

        _posToCell(px, py) {
            const N = this.grid.length;
            if (!N) return null;
            const pad = 12;
            const boardSize = this.viewSize - pad * 2;
            const cellSize = boardSize / N;

            if (px < pad || px > this.viewSize - pad || py < pad || py > this.viewSize - pad) {
                return null;
            }
            const c = Math.floor((px - pad) / cellSize);
            const r = Math.floor((py - pad) / cellSize);
            if (r >= 0 && r < N && c >= 0 && c < N) {
                return { r, c };
            }
            return null;
        }

        _spawnVictoryParticles() {
            const count = 72;
            const cx = this.viewSize / 2;
            const cy = this.viewSize / 2;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 2.2 + Math.random() * 6.5;
                const pColor = i % 5 === 0 ? '#ffffff' : PALETTE[Math.floor(Math.random() * PALETTE.length)].hex;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 1.2,
                    radius: 2.8 + Math.random() * 4.2,
                    color: pColor,
                    alpha: 1,
                    decay: 0.013 + Math.random() * 0.018
                });
            }
        }

        _showVictoryModal() {
            if (this.dom.victoryModal) {
                const text = document.getElementById('victory-level-text');
                let stars = '⭐';
                let rating = '功德圆满';
                if (this.stepsRemaining >= 2) {
                    stars = '⭐⭐⭐';
                    rating = '神乎其技';
                } else if (this.stepsRemaining === 1) {
                    stars = '⭐⭐';
                    rating = '妙手天成';
                }
                if (text) {
                    text.innerHTML = `
                        <div style="font-size: 32px; margin-bottom: 8px; filter: drop-shadow(0 0 12px #fbbf24); letter-spacing: 6px;">${stars}</div>
                        <div style="font-size: 15px; color: #fbbf24; font-weight: bold; margin-bottom: 12px;">[ ${rating} ]</div>
                        恭喜通关 <strong>${LEVELS[this.currentLevelIdx].name}</strong>！<br>
                        剩余步数: <strong>${this.stepsRemaining}</strong> 步（进度 ${this.clearedLevels.size}/${LEVELS.length}）
                    `;
                }
                this.dom.victoryModal.classList.add('visible');
            }
        }

        _showDefeatModal() {
            if (this.dom.defeatModal) {
                this.dom.defeatModal.classList.add('visible');
            }
        }

        _syncPaletteUsedState() {
            if (!this.dom.paletteBar) return;
            const used = new Set(this._getUsedColors());
            this.dom.paletteBar.querySelectorAll('.palette-item').forEach((btn) => {
                const cid = Number(btn.dataset.colorId);
                btn.classList.toggle('in-use', used.has(cid));
                btn.classList.toggle('unused', !used.has(cid));
            });
        }

        _hideModals() {
            document.getElementById('pause-modal')?.classList.remove('visible');
            if (this.dom.victoryModal) this.dom.victoryModal.classList.remove('visible');
            if (this.dom.defeatModal) this.dom.defeatModal.classList.remove('visible');
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            if (this.dom.levelModal) this.dom.levelModal.classList.remove('visible');
        }

        showHelp(show) {
            if (this.dom.helpModal) {
                if (show) this.dom.helpModal.classList.add('visible');
                else this.dom.helpModal.classList.remove('visible');
            }
        }

        animLoop(now) {
            const dtMs = this._lastAnimNow ? Math.min(50, Math.max(0, now - this._lastAnimNow)) : 16.667;
            this._lastAnimNow = now;
            if (!this.isPaused) {
                this._animClock = (this._animClock || 0) + dtMs;
                this._updateRipples(dtMs);
                this._updateParticles(dtMs / 16.6667);
                if (this.activeHint) {
                    this.activeHint.remainingMs -= dtMs;
                    if (this.activeHint.remainingMs <= 0) {
                        this._clearHint();
                    }
                }
            }
            this._render(this._animClock || 0);
            requestAnimationFrame(this.animLoop);
        }

        _updateRipples(dtMs) {
            this.ripples = this.ripples.filter(rip => {
                rip.elapsedMs = (rip.elapsedMs || 0) + dtMs;
                return rip.elapsedMs < rip.duration;
            });
        }

        _updateParticles(dtScale = 1) {
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * dtScale;
                p.y += p.vy * dtScale;
                p.vy += 0.1 * dtScale; // gentle gravity
                p.alpha -= p.decay * dtScale;
                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                }
            }
        }

        _getHoverRegionSet() {
            if (!this.hoveredCell || this.isPaused || this.isWon || this.isLost) return null;
            const { r, c } = this.hoveredCell;
            const N = this.grid.length;
            if (r < 0 || r >= N || c < 0 || c >= N) return null;
            const cacheKey = `${this._gridVersion}:${r},${c}`;
            if (this._hoverRegionCache.key === cacheKey) {
                return this._hoverRegionCache.cells;
            }
            const targetCol = this.grid[r][c];
            const visited = new Set([`${r},${c}`]);
            const q = [[r, c]];
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            while (q.length > 0) {
                const [cr, cc] = q.shift();
                for (const [dr, dc] of dirs) {
                    const nr = cr + dr;
                    const nc = cc + dc;
                    if (nr >= 0 && nr < N && nc >= 0 && nc < N) {
                        const k = `${nr},${nc}`;
                        if (!visited.has(k) && this.grid[nr][nc] === targetCol) {
                            visited.add(k);
                            q.push([nr, nc]);
                        }
                    }
                }
            }
            this._hoverRegionCache = { key: cacheKey, cells: visited };
            return visited;
        }

        _render(now) {
            const ctx = this.ctx;
            const size = this.viewSize;
            if (!size) return;

            ctx.clearRect(0, 0, size, size);

            const N = this.grid.length;
            if (!N) return;

            const pad = 12;
            const boardSize = size - pad * 2;
            const cellSize = boardSize / N;
            const gap = Math.max(1.5, Math.min(3, 18 / N));
            const cornerR = Math.max(3, 10 - N);

            const hoverRegion = this._getHoverRegionSet();
            const hoverDifferent = !!(
                this.hoveredCell &&
                this.grid[this.hoveredCell.r] &&
                this.grid[this.hoveredCell.r][this.hoveredCell.c] !== this.selectedColor
            );

            // 背景光韵底座
            ctx.fillStyle = '#0f141f';
            this._roundRect(ctx, pad - 4, pad - 4, boardSize + 8, boardSize + 8, 12);
            ctx.fill();

            // 绘制单元格
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    const colorId = this.grid[r][c];
                    let hex = PALETTE[colorId].hex;
                    let flashGlow = 0;

                    // 检查涟漪过渡
                    for (const rip of this.ripples) {
                        const cellInfo = rip.affectedCells.find(item => item.r === r && item.c === c);
                        if (cellInfo) {
                            const elapsed = rip.elapsedMs || 0;
                            const delay = cellInfo.dist * 38; // 距离扩散延迟
                            if (elapsed < delay) {
                                hex = PALETTE[rip.oldColor].hex;
                                break;
                            } else {
                                hex = PALETTE[rip.newColor].hex;
                                const sinceFlip = elapsed - delay;
                                if (sinceFlip < 160) {
                                    flashGlow = Math.max(flashGlow, 1 - sinceFlip / 160);
                                }
                            }
                        }
                    }

                    const x = pad + c * cellSize + gap / 2;
                    const y = pad + r * cellSize + gap / 2;
                    const w = cellSize - gap;
                    const h = cellSize - gap;

                    // 绘制基础色块 + 琉璃釉面微光泽
                    ctx.fillStyle = hex;
                    this._roundRect(ctx, x, y, w, h, cornerR);
                    ctx.fill();

                    const sheen = ctx.createLinearGradient(x, y, x, y + h);
                    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
                    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
                    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
                    ctx.fillStyle = sheen;
                    ctx.fill();

                    // 浸染波前高光闪耀
                    if (flashGlow > 0.02) {
                        ctx.save();
                        ctx.fillStyle = `rgba(255, 255, 255, ${(flashGlow * 0.42).toFixed(3)})`;
                        this._roundRect(ctx, x, y, w, h, cornerR);
                        ctx.fill();
                        ctx.restore();
                    }

                    // 连通区域悬浮预览 (清晰预判本次点击将吞并的整片色块)
                    if (hoverRegion && hoverRegion.has(`${r},${c}`)) {
                        ctx.save();
                        ctx.fillStyle = hoverDifferent ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.07)';
                        this._roundRect(ctx, x, y, w, h, cornerR);
                        ctx.fill();
                        if (hoverDifferent) {
                            ctx.strokeStyle = PALETTE[this.selectedColor].hex;
                            ctx.globalAlpha = 0.72;
                            ctx.lineWidth = 1.8;
                            ctx.stroke();
                        }
                        if (this.hoveredCell && this.hoveredCell.r === r && this.hoveredCell.c === c) {
                            ctx.globalAlpha = 1;
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = 2;
                            ctx.stroke();
                            if (hoverDifferent) {
                                // 在落点中心预览画笔颜色圆点
                                ctx.fillStyle = PALETTE[this.selectedColor].hex;
                                ctx.beginPath();
                                ctx.arc(x + w / 2, y + h / 2, Math.max(4, Math.min(8, w * 0.18)), 0, Math.PI * 2);
                                ctx.fill();
                                ctx.strokeStyle = '#ffffff';
                                ctx.lineWidth = 1.5;
                                ctx.stroke();
                            }
                        }
                        ctx.restore();
                    }
                }
            }

            // 绘制水墨浸染扩散光晕波纹圈
            for (const rip of this.ripples) {
                const t = Math.min(1, (rip.elapsedMs || 0) / rip.duration);
                const ox = pad + (rip.originC + 0.5) * cellSize;
                const oy = pad + (rip.originR + 0.5) * cellSize;
                const maxR = Math.max(cellSize * 1.4, (rip.maxDist + 0.8) * cellSize);
                const curR = maxR * (1 - Math.pow(1 - t, 2.2));
                const alpha = (1 - t) * 0.65;

                ctx.save();
                ctx.beginPath();
                ctx.rect(pad, pad, boardSize, boardSize);
                ctx.clip();

                ctx.globalAlpha = Math.max(0, alpha);
                ctx.strokeStyle = PALETTE[rip.newColor].hex;
                ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
                ctx.shadowColor = PALETTE[rip.newColor].hex;
                ctx.shadowBlur = 14;
                ctx.beginPath();
                ctx.arc(ox, oy, curR, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1, 2 * (1 - t));
                ctx.shadowBlur = 0;
                ctx.stroke();
                ctx.restore();
            }

            // 绘制 💡 智能提示目标色块与脉冲光圈
            if (this.activeHint) {
                const fade = this.activeHint.remainingMs < 450
                    ? Math.max(0, this.activeHint.remainingMs / 450)
                    : 1;
                const pulse = this.prefersReducedMotion ? 0.8 : (0.5 + 0.5 * Math.sin(now * 0.01));
                const recColor = PALETTE[this.activeHint.color].hex;

                // 轻亮标记目标连通块轮廓
                ctx.save();
                ctx.globalAlpha = fade * (0.35 + 0.35 * pulse);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                for (const cell of this.activeHint.cells) {
                    const cx = pad + cell.c * cellSize + gap / 2;
                    const cy = pad + cell.r * cellSize + gap / 2;
                    this._roundRect(ctx, cx + 1, cy + 1, cellSize - gap - 2, cellSize - gap - 2, cornerR);
                    ctx.stroke();
                }

                // 落点中心强脉冲同心圆环
                const hx = pad + (this.activeHint.c + 0.5) * cellSize;
                const hy = pad + (this.activeHint.r + 0.5) * cellSize;
                const baseR = cellSize * 0.32;
                ctx.globalAlpha = fade;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 3;
                ctx.shadowColor = recColor;
                ctx.shadowBlur = 14;
                ctx.beginPath();
                ctx.arc(hx, hy, baseR + pulse * cellSize * 0.14, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = recColor;
                ctx.beginPath();
                ctx.arc(hx, hy, cellSize * 0.16, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            }

            // 绘制粒子
            for (const p of this.particles) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        _roundRect(ctx, x, y, w, h, r) {
            if (w < 2 * r) r = w / 2;
            if (h < 2 * r) r = h / 2;
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.game = new ChromaGame();
    });

})(window);
