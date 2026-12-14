/**
 * 🔦 Laser Optics (镜光引路) - 核心游戏引擎
 * 纯原生 Canvas 2D 高精度射线追踪 + 脉冲光粒激光束 + 晶核充能爆发环
 * 16 个严格数学唯一解关卡 + 光学提示 (H) + 关卡速选面板 + 完整接入 UniversalBridge v2.0
 */
(function(window) {
    'use strict';

    // 16 关严格数学唯一解关卡配置（均经光线追踪穷举校验：初始未通关 + 100% 唯一必解）
    const LEVELS = [
        {
            id: 1,
            name: "第 1 关: 乘霄初光·流照之台",
            rows: 6, cols: 6,
            targetCount: 2,
            minFlips: 4,
            solutionMirrors: { "2,4": 1, "4,4": 0, "5,2": 0, "5,1": 1 },
            emitters: [{"r": 0, "c": 2, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 2, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 2, "type": "splitter"},
                {"r": 2, "c": 4, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 3, "type": "target", "id": "t1"},
                {"r": 5, "c": 2, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 1, "type": "target", "id": "t2"},
                {"r": 1, "c": 4, "type": "wall"},
                {"r": 3, "c": 5, "type": "wall"}
            ]
        },
        {
            id: 2,
            name: "第 2 关: 浅滩群岛·照龙破浪",
            rows: 6, cols: 6,
            targetCount: 2,
            minFlips: 4,
            solutionMirrors: { "3,1": 1, "2,5": 1, "2,2": 0, "4,2": 1 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}, {"r": 5, "c": 5, "dr": -1, "dc": 0}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 3, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 4, "type": "target", "id": "t1"},
                {"r": 5, "c": 5, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 2, "c": 5, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 2, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 4, "type": "target", "id": "t2"},
                {"r": 1, "c": 3, "type": "wall"},
                {"r": 4, "c": 1, "type": "wall"}
            ]
        },
        {
            id: 3,
            name: "第 3 关: 瀑布汇流·回光溯源",
            rows: 7, cols: 7,
            targetCount: 2,
            minFlips: 5,
            solutionMirrors: { "5,3": 0, "5,1": 1, "2,5": 0, "1,5": 1, "1,2": 0 },
            emitters: [{"r": 0, "c": 3, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 3, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 3, "type": "splitter"},
                {"r": 5, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 1, "type": "target", "id": "t1"},
                {"r": 2, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 5, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 1, "c": 2, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 2, "type": "target", "id": "t2"},
                {"r": 3, "c": 4, "type": "wall"},
                {"r": 4, "c": 4, "type": "wall"}
            ]
        },
        {
            id: 4,
            name: "第 4 关: 拱形山石·双龙戏珠",
            rows: 7, cols: 7,
            targetCount: 2,
            minFlips: 5,
            solutionMirrors: { "4,1": 1, "4,5": 0, "2,3": 1, "2,0": 0, "5,0": 1 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}, {"r": 6, "c": 3, "dr": -1, "dc": 0}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 4, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 5, "type": "target", "id": "t1"},
                {"r": 6, "c": 3, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 2, "c": 3, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 0, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 4, "type": "target", "id": "t2"},
                {"r": 3, "c": 2, "type": "wall"},
                {"r": 3, "c": 4, "type": "wall"}
            ]
        },
        {
            id: 5,
            name: "第 5 关: 黄白交界·照龙映珠",
            rows: 7, cols: 7,
            targetCount: 2,
            minFlips: 5,
            solutionMirrors: { "1,0": 0, "1,4": 1, "3,6": 1, "5,4": 0, "5,2": 1 },
            emitters: [{"r": 6, "c": 0, "dr": -1, "dc": 0}],
            items: [
                {"r": 6, "c": 0, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 1, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 4, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 4, "type": "splitter"},
                {"r": 3, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 6, "type": "target", "id": "t1"},
                {"r": 5, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 2, "type": "target", "id": "t2"},
                {"r": 2, "c": 3, "type": "wall"},
                {"r": 4, "c": 5, "type": "wall"}
            ]
        },
        {
            id: 6,
            name: "第 6 关: 盘龙崖·龙口衔珠",
            rows: 7, cols: 7,
            targetCount: 2,
            minFlips: 5,
            solutionMirrors: { "4,0": 1, "4,2": 0, "2,5": 1, "2,4": 0, "5,4": 1 },
            emitters: [{"r": 0, "c": 0, "dr": 1, "dc": 0}, {"r": 6, "c": 5, "dr": -1, "dc": 0}],
            items: [
                {"r": 0, "c": 0, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 4, "c": 0, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 2, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 2, "type": "target", "id": "t1"},
                {"r": 6, "c": 5, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 2, "c": 5, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 4, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 6, "type": "target", "id": "t2"},
                {"r": 3, "c": 1, "type": "wall"},
                {"r": 3, "c": 3, "type": "wall"},
                {"r": 4, "c": 3, "type": "wall"}
            ]
        },
        {
            id: 7,
            name: "第 7 关: 黑石遗迹·析光枢纽",
            rows: 8, cols: 8,
            targetCount: 3,
            minFlips: 3,
            solutionMirrors: { "2,6": 1, "6,6": 0, "4,2": 0, "4,0": 0, "7,0": 1 },
            emitters: [{"r": 0, "c": 2, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 2, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 2, "type": "splitter"},
                {"r": 2, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 6, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 4, "type": "target", "id": "t1"},
                {"r": 4, "c": 2, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 0, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 7, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 7, "c": 3, "type": "target", "id": "t2"},
                {"r": 2, "c": 4, "type": "target", "id": "t3"},
                {"r": 3, "c": 3, "type": "wall"},
                {"r": 5, "c": 5, "type": "wall"}
            ]
        },
        {
            id: 8,
            name: "第 8 关: 黎那汐塔·梦枢天罗",
            rows: 8, cols: 8,
            targetCount: 2,
            minFlips: 6,
            solutionMirrors: { "3,1": 1, "3,4": 0, "1,4": 1, "2,6": 1, "2,3": 0, "6,3": 1 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}, {"r": 7, "c": 6, "dr": -1, "dc": 0}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 3, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 4, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 1, "c": 2, "type": "target", "id": "t1"},
                {"r": 7, "c": 6, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 2, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 3, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 5, "type": "target", "id": "t2"},
                {"r": 2, "c": 0, "type": "wall"},
                {"r": 4, "c": 2, "type": "wall"},
                {"r": 5, "c": 4, "type": "wall"}
            ]
        },
        {
            id: 9,
            name: "第 9 关: 乘霄天穹·四象晶核",
            rows: 8, cols: 8,
            targetCount: 3,
            minFlips: 3,
            solutionMirrors: { "2,6": 1, "5,6": 0, "4,3": 0, "4,1": 0, "7,1": 1 },
            emitters: [{"r": 0, "c": 3, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 3, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 3, "type": "splitter"},
                {"r": 2, "c": 4, "type": "target", "id": "t1"},
                {"r": 2, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 6, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 5, "type": "target", "id": "t2"},
                {"r": 4, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 7, "c": 1, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 7, "c": 4, "type": "target", "id": "t3"},
                {"r": 1, "c": 2, "type": "wall"},
                {"r": 3, "c": 5, "type": "wall"},
                {"r": 6, "c": 3, "type": "wall"}
            ]
        },
        {
            id: 10,
            name: "第 10 关: 终焉溯光·万象同鸣",
            rows: 8, cols: 8,
            targetCount: 3,
            minFlips: 6,
            solutionMirrors: { "3,1": 1, "1,3": 1, "3,6": 1, "6,6": 0, "5,0": 0, "5,2": 1 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}, {"r": 7, "c": 0, "dr": -1, "dc": 0}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 3, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 3, "type": "splitter"},
                {"r": 1, "c": 3, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 1, "c": 2, "type": "target", "id": "t1"},
                {"r": 3, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 6, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 4, "type": "target", "id": "t2"},
                {"r": 7, "c": 0, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 5, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 7, "c": 2, "type": "target", "id": "t3"},
                {"r": 2, "c": 0, "type": "wall"},
                {"r": 4, "c": 2, "type": "wall"},
                {"r": 5, "c": 3, "type": "wall"}
            ]
        },
        {
            id: 11,
            name: "第 11 关: 双棱析影·星辉分流",
            rows: 8, cols: 8,
            targetCount: 3,
            minFlips: 5,
            solutionMirrors: { "0,4": 0, "2,7": 1, "5,7": 0, "6,1": 1, "6,4": 0 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 1, "type": "splitter"},
                {"r": 2, "c": 4, "type": "splitter"},
                {"r": 0, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 0, "c": 7, "type": "target", "id": "t1"},
                {"r": 2, "c": 7, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 7, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 5, "type": "target", "id": "t2"},
                {"r": 6, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 4, "type": "target", "id": "t3"},
                {"r": 1, "c": 2, "type": "wall"},
                {"r": 3, "c": 5, "type": "wall"},
                {"r": 4, "c": 2, "type": "wall"}
            ]
        },
        {
            id: 12,
            name: "第 12 关: 冰穹双星·交错光幕",
            rows: 8, cols: 8,
            targetCount: 4,
            minFlips: 8,
            solutionMirrors: { "3,2": 1, "0,5": 0, "0,7": 1, "3,7": 1, "6,7": 0, "7,3": 0, "5,3": 1, "5,1": 1 },
            emitters: [{"r": 0, "c": 2, "dr": 1, "dc": 0}, {"r": 7, "c": 0, "dr": 0, "dc": 1}],
            items: [
                {"r": 0, "c": 2, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 3, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 5, "type": "splitter"},
                {"r": 1, "c": 5, "type": "target", "id": "t1"},
                {"r": 0, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 0, "c": 7, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 7, "type": "target", "id": "t2"},
                {"r": 3, "c": 7, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 7, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 4, "type": "target", "id": "t3"},
                {"r": 7, "c": 0, "type": "emitter", "dr": 0, "dc": 1},
                {"r": 7, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 3, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 1, "type": "target", "id": "t4"},
                {"r": 1, "c": 3, "type": "wall"},
                {"r": 4, "c": 4, "type": "wall"},
                {"r": 6, "c": 2, "type": "wall"}
            ]
        },
        {
            id: 13,
            name: "第 13 关: 棱镜回廊·对称四象",
            rows: 8, cols: 8,
            targetCount: 4,
            minFlips: 6,
            solutionMirrors: { "5,1": 1, "1,1": 0, "3,3": 0, "1,5": 0, "3,7": 1, "6,7": 0 },
            emitters: [{"r": 7, "c": 3, "dr": -1, "dc": 0}],
            items: [
                {"r": 7, "c": 3, "type": "emitter", "dr": -1, "dc": 0},
                {"r": 5, "c": 3, "type": "splitter"},
                {"r": 5, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 1, "type": "target", "id": "t1"},
                {"r": 1, "c": 1, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 2, "type": "target", "id": "t2"},
                {"r": 3, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 3, "c": 5, "type": "splitter"},
                {"r": 1, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 7, "type": "target", "id": "t3"},
                {"r": 3, "c": 7, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 7, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 5, "type": "target", "id": "t4"},
                {"r": 1, "c": 4, "type": "wall"},
                {"r": 2, "c": 3, "type": "wall"},
                {"r": 4, "c": 4, "type": "wall"},
                {"r": 6, "c": 2, "type": "wall"},
                {"r": 4, "c": 6, "type": "wall"}
            ]
        },
        {
            id: 14,
            name: "第 14 关: 极夜星环·双源共振",
            rows: 9, cols: 9,
            targetCount: 5,
            minFlips: 9,
            solutionMirrors: { "0,4": 1, "3,8": 1, "7,8": 0, "6,4": 0, "8,5": 0, "1,5": 0, "5,2": 1, "2,2": 1, "2,0": 0 },
            emitters: [{"r": 0, "c": 0, "dr": 0, "dc": 1}, {"r": 8, "c": 1, "dr": 0, "dc": 1}],
            items: [
                {"r": 0, "c": 0, "type": "emitter", "dr": 0, "dc": 1},
                {"r": 0, "c": 4, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 4, "type": "splitter"},
                {"r": 3, "c": 6, "type": "target", "id": "t1"},
                {"r": 3, "c": 8, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 7, "c": 8, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 7, "c": 6, "type": "target", "id": "t2"},
                {"r": 6, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 2, "type": "target", "id": "t3"},
                {"r": 8, "c": 1, "type": "emitter", "dr": 0, "dc": 1},
                {"r": 8, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 5, "c": 5, "type": "splitter"},
                {"r": 1, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 7, "type": "target", "id": "t4"},
                {"r": 5, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 2, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 0, "type": "target", "id": "t5"},
                {"r": 1, "c": 3, "type": "wall"},
                {"r": 4, "c": 3, "type": "wall"},
                {"r": 6, "c": 6, "type": "wall"},
                {"r": 7, "c": 2, "type": "wall"}
            ]
        },
        {
            id: 15,
            name: "第 15 关: 晶枢迷阵·三棱叠光",
            rows: 9, cols: 9,
            targetCount: 4,
            minFlips: 6,
            solutionMirrors: { "2,7": 1, "8,7": 0, "6,4": 0, "6,0": 1, "1,0": 0, "1,2": 1 },
            emitters: [{"r": 0, "c": 4, "dr": 1, "dc": 0}],
            items: [
                {"r": 0, "c": 4, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 4, "type": "splitter"},
                {"r": 2, "c": 7, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 5, "c": 7, "type": "splitter"},
                {"r": 5, "c": 8, "type": "target", "id": "t1"},
                {"r": 8, "c": 7, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 8, "c": 5, "type": "target", "id": "t2"},
                {"r": 6, "c": 4, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 6, "c": 2, "type": "splitter"},
                {"r": 8, "c": 2, "type": "target", "id": "t3"},
                {"r": 6, "c": 0, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 1, "c": 0, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 2, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 2, "type": "target", "id": "t4"},
                {"r": 1, "c": 5, "type": "wall"},
                {"r": 3, "c": 3, "type": "wall"},
                {"r": 4, "c": 6, "type": "wall"},
                {"r": 5, "c": 2, "type": "wall"},
                {"r": 7, "c": 6, "type": "wall"}
            ]
        },
        {
            id: 16,
            name: "第 16 关: 终极圣殿·穹顶星阵",
            rows: 9, cols: 9,
            targetCount: 5,
            minFlips: 9,
            solutionMirrors: { "2,5": 1, "7,5": 0, "6,1": 1, "6,3": 0, "0,3": 0, "1,3": 1, "3,6": 1, "3,8": 1, "8,8": 0 },
            emitters: [{"r": 0, "c": 1, "dr": 1, "dc": 0}, {"r": 0, "c": 8, "dr": 0, "dc": -1}],
            items: [
                {"r": 0, "c": 1, "type": "emitter", "dr": 1, "dc": 0},
                {"r": 2, "c": 1, "type": "splitter"},
                {"r": 2, "c": 5, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 4, "c": 5, "type": "target", "id": "t1"},
                {"r": 7, "c": 5, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 7, "c": 3, "type": "target", "id": "t2"},
                {"r": 6, "c": 1, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 6, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 4, "c": 3, "type": "target", "id": "t3"},
                {"r": 0, "c": 8, "type": "emitter", "dr": 0, "dc": -1},
                {"r": 0, "c": 6, "type": "splitter"},
                {"r": 0, "c": 3, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 1, "c": 3, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 1, "c": 7, "type": "target", "id": "t4"},
                {"r": 3, "c": 6, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 3, "c": 8, "type": "mirror", "state": 0, "rotatable": true},
                {"r": 8, "c": 8, "type": "mirror", "state": 1, "rotatable": true},
                {"r": 8, "c": 6, "type": "target", "id": "t5"},
                {"r": 3, "c": 2, "type": "wall"},
                {"r": 3, "c": 3, "type": "wall"},
                {"r": 5, "c": 4, "type": "wall"},
                {"r": 5, "c": 7, "type": "wall"},
                {"r": 7, "c": 7, "type": "wall"}
            ]
        }
    ];

    class OpticsGame {
        constructor() {
            this.canvas = document.getElementById('optics-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.audio = new AudioEngine();
            this.bridge = new UniversalBridge('laser-optics');
            this.bridge.bindGame(this);
            this.bridge.updateMeta({ totalLevels: LEVELS.length });

            this.currentLevelIdx = 0;
            this.clearedLevels = new Set();
            this.grid = [];
            this.rows = 6;
            this.cols = 6;
            this.emitters = [];
            this.targetCount = 1;
            this.litTargets = new Set();
            this.litMirrors = new Set();
            this.litSplitters = new Set();
            this.impactPoints = [];
            this.beamSegments = [];
            this.hoveredCell = null;
            this.isWon = false;
            this.isPaused = false;
            this.rotations = [];
            this.rotationCount = 0;

            // 提示高亮状态 { r, c, until }
            this.hintTarget = null;

            // 粒子与晶核爆发环系统
            this.particles = [];
            this.burstRings = [];

            this._loadSavedProgress();
            this._initDOM();
            this._bindEvents();
            this._startLevel(this.currentLevelIdx);

            this.animLoop = this.animLoop.bind(this);
            requestAnimationFrame(this.animLoop);

            this.bridge.emit('ON_READY', { game: 'laser-optics', totalLevels: LEVELS.length });
        }

        pause() {
            if (this.isWon) return;
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            document.getElementById('pause-modal')?.classList.remove('active');
        }

        _loadSavedProgress() {
            const saved = this.bridge.loadProgress({ currentLevel: 0 });
            const savedLvl = typeof saved?.currentLevel === 'number' ? saved.currentLevel : saved?.level;
            if (typeof savedLvl === 'number' && savedLvl >= 0 && savedLvl < LEVELS.length) {
                this.currentLevelIdx = savedLvl;
            }
            const clearedArr = window.SafeStorage ? window.SafeStorage.get('laser-optics_cleared_levels', []) : [];
            if (Array.isArray(clearedArr) && clearedArr.length > 0) {
                clearedArr.forEach(idx => {
                    if (typeof idx === 'number' && idx >= 0 && idx < LEVELS.length) {
                        this.clearedLevels.add(idx);
                    }
                });
            } else if (typeof saved?.level === 'number' && saved.level > 0) {
                // 仅在无新格式通关数组时迁移老存档
                for (let i = 0; i < this.currentLevelIdx; i++) {
                    this.clearedLevels.add(i);
                }
            }
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this._victoryTimer = null;
            this.bridge.updateMeta({
                totalLevels: LEVELS.length,
                clearedLevels: this.clearedLevels.size
            });
        }

        _saveClearedLevels() {
            if (window.SafeStorage) {
                window.SafeStorage.set('laser-optics_cleared_levels', Array.from(this.clearedLevels));
            }
            this.bridge.updateMeta({
                totalLevels: LEVELS.length,
                clearedLevels: this.clearedLevels.size
            });
        }

        _initDOM() {
            this.dom = {
                levelLabel: document.getElementById('level-label-val'),
                btnLevelSelect: document.getElementById('btn-level-select'),
                targetsVal: document.getElementById('targets-val'),
                rotationsVal: document.getElementById('rotations-val'),
                btnHint: document.getElementById('btn-hint'),
                btnRestart: document.getElementById('btn-restart'),
                btnMute: document.getElementById('btn-mute'),
                btnHelp: document.getElementById('btn-help'),
                btnPrev: document.getElementById('btn-prev-lvl'),
                btnNext: document.getElementById('btn-next-lvl'),
                victoryModal: document.getElementById('victory-modal'),
                helpModal: document.getElementById('help-modal'),
                levelSelectModal: document.getElementById('level-select-modal'),
                levelSelectSummary: document.getElementById('level-select-summary'),
                levelGrid: document.getElementById('level-grid'),
                btnCloseLevels: document.getElementById('btn-close-levels'),
                btnNextModal: document.getElementById('btn-next-modal'),
                btnCloseHelp: document.getElementById('btn-close-help')
            };
            this._animTimeMs = 0;
            this._lastAnimNow = performance.now();
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._resizeCanvas());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._resizeCanvas());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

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
                evt.preventDefault();
                if (this.isPaused || this.isWon) return;
                const pos = getCanvasPos(evt);
                const cell = this._posToCell(pos.x, pos.y);
                if (cell) {
                    this._onCellClicked(cell.r, cell.c);
                }
            };

            const handleMouseMove = (evt) => {
                if (this.isPaused || this.isWon) {
                    this.hoveredCell = null;
                    this.canvas.style.cursor = 'default';
                    return;
                }
                const pos = getCanvasPos(evt);
                const cell = this._posToCell(pos.x, pos.y);
                this.hoveredCell = cell;
                const item = cell && this.grid[cell.r] ? this.grid[cell.r][cell.c] : null;
                this.canvas.style.cursor = (item && item.type === 'mirror' && item.rotatable !== false)
                    ? 'pointer'
                    : 'default';
            };

            const handleMouseLeave = () => {
                this.hoveredCell = null;
                this.canvas.style.cursor = 'default';
            };

            this.canvas.addEventListener('mousedown', handlePointerDown);
            this.canvas.addEventListener('mousemove', handleMouseMove);
            this.canvas.addEventListener('mouseleave', handleMouseLeave);
            this.canvas.addEventListener('touchstart', handlePointerDown, { passive: false });

            // 快捷键
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const isHelpOpen = this.dom.helpModal?.classList.contains('visible');
                const isLvlOpen = this.dom.levelSelectModal?.classList.contains('visible');
                if (e.key === 'Escape') {
                    if (isHelpOpen || isLvlOpen) {
                        this.showHelp(false);
                        this.showLevelSelect(false);
                        e.preventDefault();
                    }
                    return;
                }
                if (e.key === '?') {
                    if (isHelpOpen) this.showHelp(false);
                    else if (!this.isPaused && !this.isWon && !isLvlOpen) this.showHelp(true);
                    return;
                }
                if (this.isWon && !isHelpOpen && !isLvlOpen) {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this._hideModals();
                        this.switchLevel(this.currentLevelIdx >= LEVELS.length - 1 ? 0 : this.currentLevelIdx + 1);
                    }
                    return;
                }
                if (this.isPaused || this.isWon || isHelpOpen || isLvlOpen) return;
                if (e.key === 'r' || e.key === 'R') {
                    this.restart();
                } else if (e.key === 'h' || e.key === 'H') {
                    this.triggerHint();
                } else if (e.key === 'ArrowLeft') {
                    this.switchLevel(this.currentLevelIdx - 1);
                } else if (e.key === 'ArrowRight') {
                    this.switchLevel(this.currentLevelIdx + 1);
                }
            });

            // 按钮事件
            if (this.dom.btnHint) this.dom.btnHint.addEventListener('click', () => this.triggerHint());
            if (this.dom.btnRestart) this.dom.btnRestart.addEventListener('click', () => this.restart());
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
            if (this.dom.btnLevelSelect) {
                this.dom.btnLevelSelect.addEventListener('click', () => this.showLevelSelect(true));
                this.dom.btnLevelSelect.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this.showLevelSelect(true);
                    }
                });
            }
            if (this.dom.btnCloseLevels) this.dom.btnCloseLevels.addEventListener('click', () => this.showLevelSelect(false));
            if (this.dom.levelSelectModal) {
                this.dom.levelSelectModal.addEventListener('click', (e) => {
                    if (e.target === this.dom.levelSelectModal) this.showLevelSelect(false);
                });
            }
            if (this.dom.btnPrev) this.dom.btnPrev.addEventListener('click', () => this.switchLevel(this.currentLevelIdx - 1));
            if (this.dom.btnNext) this.dom.btnNext.addEventListener('click', () => this.switchLevel(this.currentLevelIdx + 1));
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
            if (this.dom.btnNextModal) {
                this.dom.btnNextModal.addEventListener('click', () => {
                    this._hideModals();
                    if (this.currentLevelIdx >= LEVELS.length - 1) {
                        this.switchLevel(0);
                    } else {
                        this.switchLevel(this.currentLevelIdx + 1);
                    }
                });
            }
        }

        triggerHint() {
            if (this.isPaused || this.isWon) return;
            const lvl = LEVELS[this.currentLevelIdx];
            const sol = lvl.solutionMirrors || {};
            let candidate = null;

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const item = this.grid[r][c];
                    if (item && item.type === 'mirror' && item.rotatable !== false) {
                        const key = `${r},${c}`;
                        if (key in sol && item.state !== sol[key]) {
                            candidate = { r, c };
                            break;
                        }
                    }
                }
                if (candidate) break;
            }

            if (candidate) {
                this.hintTarget = {
                    r: candidate.r,
                    c: candidate.c,
                    remainingMs: 3400
                };
                this.audio.playHint();
                this.bridge.vibrate(14);
                this.bridge.toast('💡 提示：旋转金色高亮的反射镜', 'amber', 2000);
            } else {
                this.bridge.toast('✨ 当前镜面已接近完美通路', 'cyan', 1600);
            }
        }

        showLevelSelect(show) {
            if (!this.dom.levelSelectModal) return;
            if (show) {
                this._renderLevelGrid();
                this.dom.levelSelectModal.classList.add('visible');
            } else {
                this.dom.levelSelectModal.classList.remove('visible');
            }
        }

        _renderLevelGrid() {
            if (!this.dom.levelGrid) return;
            if (this.dom.levelSelectSummary) {
                this.dom.levelSelectSummary.textContent = `已通关 ${this.clearedLevels.size} / ${LEVELS.length} 关 · 点击任意关卡立即跃迁`;
            }
            this.dom.levelGrid.innerHTML = '';
            LEVELS.forEach((lvl, idx) => {
                const btn = document.createElement('button');
                const isCleared = this.clearedLevels.has(idx);
                const isCurrent = (idx === this.currentLevelIdx);
                btn.className = `level-tile${isCleared ? ' cleared' : ''}${isCurrent ? ' current' : ''}`;
                btn.title = lvl.name;
                btn.innerHTML = `
                    <span>${lvl.id}</span>
                    <span class="level-tile-badge">${isCurrent ? '● 当前' : (isCleared ? '✓ 已通' : `${lvl.targetCount}核`)}</span>
                `;
                btn.addEventListener('click', () => {
                    this.showLevelSelect(false);
                    this.switchLevel(idx);
                });
                this.dom.levelGrid.appendChild(btn);
            });
        }

        _startLevel(idx) {
            clearTimeout(this._victoryTimer);
            this._victoryTimer = null;
            if (idx < 0) idx = 0;
            if (idx >= LEVELS.length) idx = LEVELS.length - 1;
            this.currentLevelIdx = idx;
            const lvl = LEVELS[idx];

            this.rows = lvl.rows;
            this.cols = lvl.cols;
            this.targetCount = lvl.targetCount;
            this.emitters = lvl.emitters;
            this.isWon = false;
            this.isPaused = false;
            this.rotationCount = 0;
            this.particles = [];
            this.burstRings = [];
            this.rotations = [];
            this.hintTarget = null;

            this.grid = [];
            for (let r = 0; r < this.rows; r++) {
                const row = [];
                for (let c = 0; c < this.cols; c++) row.push(null);
                this.grid.push(row);
            }

            lvl.items.forEach(item => {
                this.grid[item.r][item.c] = { ...item };
            });

            this._resizeCanvas();
            this._recalculateRays(false);
            this._updateHUD();
            this._hideModals();

            this.bridge.saveProgress({ currentLevel: this.currentLevelIdx });
        }

        _onCellClicked(r, c) {
            if (this.isPaused || this.isWon) return;
            const item = this.grid[r][c];
            if (item && item.type === 'mirror' && item.rotatable !== false) {
                item.state = (item.state === 0) ? 1 : 0;
                this.rotationCount++;
                this.audio.playRotate();
                this.bridge.vibrate(10);

                // 转镜瞬间的微光粒子飞溅
                const mc = this._cellCenter(r, c);
                for (let i = 0; i < 8; i++) {
                    const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
                    const spd = 1.1 + Math.random() * 1.9;
                    this.particles.push({
                        x: mc.x,
                        y: mc.y,
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        radius: 1.6 + Math.random() * 1.5,
                        alpha: 0.9,
                        decay: 0.04 + Math.random() * 0.02,
                        color: i % 2 === 0 ? '#00f0ff' : '#ffffff'
                    });
                }

                // 如果点击了正在高亮提示的镜子，立即清除提示
                if (this.hintTarget && this.hintTarget.r === r && this.hintTarget.c === c) {
                    this.hintTarget = null;
                }

                this.rotations = this.rotations.filter(rot => !(rot.r === r && rot.c === c));
                this.rotations.push({
                    r, c,
                    angleStart: item.state === 1 ? -Math.PI / 2 : Math.PI / 2,
                    angleCurrent: item.state === 1 ? -Math.PI / 2 : Math.PI / 2,
                    target: 0
                });

                this._recalculateRays(true);
                this._updateHUD();

                // 检查胜利
                if (this.litTargets.size === this.targetCount) {
                    this.isWon = true;
                    this.clearedLevels.add(this.currentLevelIdx);
                    this._saveClearedLevels();

                    const lvl = LEVELS[this.currentLevelIdx];
                    const minFlips = lvl.minFlips || 4;
                    let stars = 1;
                    let rating = '功德圆满';
                    if (this.rotationCount <= minFlips) {
                        stars = 3;
                        rating = '神乎其技·完美通光';
                    } else if (this.rotationCount <= minFlips + 2) {
                        stars = 2;
                        rating = '妙手天成·明察秋毫';
                    } else {
                        stars = 1;
                        rating = '锲而不舍·通明之境';
                    }

                    const score = (this.currentLevelIdx + 1) * 1000 + Math.max(0, (minFlips + 4 - this.rotationCount) * 100);
                    this.bridge.recordScore(score);
                    this.bridge.saveProgress({ currentLevel: Math.min(this.currentLevelIdx + 1, LEVELS.length - 1), clearedCount: this.clearedLevels.size });
                    this.audio.playVictory();
                    this._spawnVictoryParticles();
                    this.bridge.shake(4.5, 180);

                    if (this.currentLevelIdx === LEVELS.length - 1) {
                        this.bridge.celebrate('🏆 全部 16 关光阵圆满贯通!', '终极圣殿共振完成');
                    }

                    const payload = {
                        current: score,
                        best: this.bridge.getHighScore(),
                        currentScore: score,
                        highScore: this.bridge.getHighScore(),
                        level: this.currentLevelIdx + 1,
                        levelIndex: this.currentLevelIdx + 1,
                        cleared: this.clearedLevels.size,
                        totalLevels: LEVELS.length,
                        stars: stars,
                        rotations: this.rotationCount,
                        minRotations: minFlips
                    };
                    this.bridge.emit('LEVEL_COMPLETE', payload);
                    this.bridge.emit('ON_LEVEL_COMPLETE', payload);

                    clearTimeout(this._victoryTimer);
                    this._victoryTimer = setTimeout(() => {
                        this._victoryTimer = null;
                        if (this.isWon) this._showVictoryModal(stars, rating, minFlips);
                    }, 600);
                }
            }
        }

        _recalculateRays(triggerFx = false) {
            const prevLit = new Set(this.litTargets);
            const lit = new Set();
            const litMirrors = new Set();
            const litSplitters = new Set();
            const impactPoints = [];
            const segments = [];
            const rays = this.emitters.map(e => ({ r: e.r, c: e.c, dr: e.dr, dc: e.dc }));
            const visitedRays = new Set();
            const visitedSteps = new Set();

            while (rays.length > 0) {
                const ray = rays.shift();
                let cr = ray.r, cc = ray.c, cdr = ray.dr, cdc = ray.dc;

                for (let step = 0; step < 60; step++) {
                    const stepKey = `${cr},${cc},${cdr},${cdc}`;
                    if (visitedSteps.has(stepKey)) break;
                    visitedSteps.add(stepKey);

                    const nr = cr + cdr, nc = cc + cdc;
                    if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) {
                        segments.push({ fromR: cr, fromC: cc, toR: nr, toC: nc, outOfBounds: true });
                        break;
                    }

                    segments.push({ fromR: cr, fromC: cc, toR: nr, toC: nc });
                    const cell = this.grid[nr][nc];

                    if (cell && (cell.type === 'wall' || cell.type === 'emitter')) {
                        impactPoints.push({ r: nr, c: nc, dr: cdr, dc: cdc });
                        break;
                    }
                    if (cell && cell.type === 'target') {
                        lit.add(cell.id);
                        cell.lit = true;
                    }
                    if (cell && cell.type === 'mirror') {
                        litMirrors.add(`${nr},${nc}`);
                        const state = cell.state; // 0: '/', 1: '\'
                        const ndr = (state === 0) ? -cdc : cdc;
                        const ndc = (state === 0) ? -cdr : cdr;
                        cdr = ndr; cdc = ndc;
                    }
                    if (cell && cell.type === 'splitter') {
                        litSplitters.add(`${nr},${nc}`);
                        const sdr = -cdc, sdc = cdr;
                        const rKey = `${nr},${nc},${sdr},${sdc}`;
                        if (!visitedRays.has(rKey)) {
                            visitedRays.add(rKey);
                            rays.push({ r: nr, c: nc, dr: sdr, dc: sdc });
                        }
                    }

                    cr = nr; cc = nc;
                }
            }

            // 更新所有 target 的 lit 状态并检测新点亮/失能的晶核
            let newlyLitCount = 0;
            let lostLitCount = 0;
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = this.grid[r][c];
                    if (cell && cell.type === 'target') {
                        const nowLit = lit.has(cell.id);
                        cell.lit = nowLit;
                        if (triggerFx && nowLit && !prevLit.has(cell.id)) {
                            const center = this._cellCenter(r, c);
                            this._spawnTargetBurst(center.x, center.y, center.w);
                            this.audio.playTargetHit(prevLit.size + newlyLitCount);
                            newlyLitCount++;
                        } else if (triggerFx && !nowLit && prevLit.has(cell.id)) {
                            lostLitCount++;
                        }
                    }
                }
            }

            if (newlyLitCount > 0) {
                this.bridge.shake(3, 140);
                this.bridge.vibrate(18);
            } else if (lostLitCount > 0) {
                this.audio.playTargetOff();
            }

            this.litTargets = lit;
            this.litMirrors = litMirrors;
            this.litSplitters = litSplitters;
            this.impactPoints = impactPoints;
            this.beamSegments = segments;
        }

        _spawnTargetBurst(cx, cy, cellW) {
            // 爆发双层粒子环
            this.burstRings.push({
                x: cx,
                y: cy,
                radius: cellW * 0.22,
                maxRadius: cellW * 0.88,
                alpha: 1,
                color: '#fbbf24'
            });
            this.burstRings.push({
                x: cx,
                y: cy,
                radius: cellW * 0.14,
                maxRadius: cellW * 0.65,
                alpha: 0.9,
                color: '#00f0ff'
            });
            const count = 18;
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
                const speed = 1.6 + Math.random() * 3.2;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: 2 + Math.random() * 2.4,
                    alpha: 1,
                    decay: 0.024 + Math.random() * 0.018,
                    color: i % 2 === 0 ? '#fbbf24' : '#00f0ff'
                });
            }
        }

        restart() {
            this._startLevel(this.currentLevelIdx);
        }

        switchLevel(idx) {
            if (idx >= 0 && idx < LEVELS.length) {
                this._startLevel(idx);
            }
        }

        _updateHUD() {
            if (this.dom.levelLabel) {
                this.dom.levelLabel.textContent = `${this.currentLevelIdx + 1}/${LEVELS.length}`;
            }
            if (this.dom.targetsVal) {
                this.dom.targetsVal.textContent = `${this.litTargets.size}/${this.targetCount}`;
                if (this.litTargets.size === this.targetCount) {
                    this.dom.targetsVal.classList.add('complete');
                } else {
                    this.dom.targetsVal.classList.remove('complete');
                }
            }
            if (this.dom.rotationsVal) {
                this.dom.rotationsVal.textContent = `${this.rotationCount}`;
            }
            if (this.dom.btnPrev) this.dom.btnPrev.disabled = (this.currentLevelIdx === 0);
            if (this.dom.btnNext) this.dom.btnNext.disabled = (this.currentLevelIdx === LEVELS.length - 1);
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
            const pad = 16;
            const boardSize = this.viewSize - pad * 2;
            const cellW = boardSize / this.cols;
            const cellH = boardSize / this.rows;

            if (px < pad || px > this.viewSize - pad || py < pad || py > this.viewSize - pad) {
                return null;
            }
            const c = Math.floor((px - pad) / cellW);
            const r = Math.floor((py - pad) / cellH);
            if (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
                return { r, c };
            }
            return null;
        }

        _cellCenter(r, c) {
            const pad = 16;
            const boardSize = this.viewSize - pad * 2;
            const cellW = boardSize / this.cols;
            const cellH = boardSize / this.rows;
            return {
                x: pad + (c + 0.5) * cellW,
                y: pad + (r + 0.5) * cellH,
                w: cellW,
                h: cellH
            };
        }

        _spawnVictoryParticles() {
            const count = 56;
            const cx = this.viewSize / 2;
            const cy = this.viewSize / 2;
            const colors = ['#00f0ff', '#fbbf24', '#a855f7', '#34d399', '#ffffff'];
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 2 + Math.random() * 5.2;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: 2.5 + Math.random() * 3.2,
                    alpha: 1,
                    decay: 0.014 + Math.random() * 0.018,
                    color: colors[i % colors.length]
                });
            }
        }

        _showVictoryModal(stars = 3, rating = '神乎其技·完美通光', minFlips = 4) {
            if (this.dom.victoryModal) {
                const text = document.getElementById('victory-level-text');
                const starStr = '⭐'.repeat(stars);
                const isLast = this.currentLevelIdx >= LEVELS.length - 1;
                if (text) {
                    text.innerHTML = `
                        <div style="font-size: 32px; margin-bottom: 8px; filter: drop-shadow(0 0 12px #00f0ff); letter-spacing: 6px;">${starStr}</div>
                        <div style="font-size: 15px; color: #00f0ff; font-weight: bold; margin-bottom: 12px;">[ ${rating} ]</div>
                        恭喜破解 <strong>${LEVELS[this.currentLevelIdx].name}</strong>！<br>
                        旋转尝试: <strong>${this.rotationCount}</strong> 次 (最短步数: ${minFlips} 步)<br>
                        ${isLast ? '全部 16 关光学矩阵圆满共振！' : '所有能量晶核完美充能，光枢运转正常！'}
                    `;
                }
                if (this.dom.btnNextModal) {
                    this.dom.btnNextModal.textContent = isLast ? '重温第 1 关 (PLAY FROM LV.1)' : '进入下一关 (NEXT LEVEL)';
                }
                this.dom.victoryModal.classList.add('visible');
            }
        }

        _hideModals() {
            if (this.dom.victoryModal) this.dom.victoryModal.classList.remove('visible');
            if (this.dom.helpModal) this.dom.helpModal.classList.remove('visible');
            if (this.dom.levelSelectModal) this.dom.levelSelectModal.classList.remove('visible');
            document.getElementById('pause-modal')?.classList.remove('active');
        }

        showHelp(show) {
            if (this.dom.helpModal) {
                if (show) this.dom.helpModal.classList.add('visible');
                else this.dom.helpModal.classList.remove('visible');
            }
        }

        animLoop(now) {
            const dtMs = Math.min(50, Math.max(0, now - this._lastAnimNow));
            this._lastAnimNow = now;
            if (!this.isPaused) {
                this._animTimeMs += dtMs;
                this._updateAnimations(dtMs);
            }
            this._render(this._animTimeMs);
            requestAnimationFrame(this.animLoop);
        }

        _updateAnimations(dtMs) {
            const dtScale = dtMs / 16.6667;
            if (this.hintTarget) {
                this.hintTarget.remainingMs -= dtMs;
                if (this.hintTarget.remainingMs <= 0) {
                    this.hintTarget = null;
                }
            }

            // 平滑旋转恢复
            const rotFactor = 1 - Math.pow(0.75, dtScale);
            for (let i = this.rotations.length - 1; i >= 0; i--) {
                const rot = this.rotations[i];
                rot.angleCurrent += (rot.target - rot.angleCurrent) * rotFactor;
                if (Math.abs(rot.target - rot.angleCurrent) < 0.01) {
                    this.rotations.splice(i, 1);
                }
            }

            // 晶核充能扩散环
            const ringFactor = 1 - Math.pow(0.84, dtScale);
            for (let i = this.burstRings.length - 1; i >= 0; i--) {
                const ring = this.burstRings[i];
                ring.radius += (ring.maxRadius - ring.radius) * ringFactor;
                ring.alpha -= 0.036 * dtScale;
                if (ring.alpha <= 0) {
                    this.burstRings.splice(i, 1);
                }
            }

            // 更新粒子
            const pDrag = Math.pow(0.96, dtScale);
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * dtScale;
                p.y += p.vy * dtScale;
                p.vx *= pDrag;
                p.vy *= pDrag;
                p.alpha -= p.decay * dtScale;
                if (p.alpha <= 0) {
                    this.particles.splice(i, 1);
                }
            }
        }

        _render(now) {
            const ctx = this.ctx;
            const size = this.viewSize;
            if (!size) return;

            ctx.clearRect(0, 0, size, size);

            const pad = 16;
            const boardSize = size - pad * 2;
            const cellW = boardSize / this.cols;
            const cellH = boardSize / this.rows;

            // 1. 棋盘底座
            ctx.fillStyle = '#0f141f';
            this._roundRect(ctx, pad - 6, pad - 6, boardSize + 12, boardSize + 12, 12);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // 绘制网格线
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
            ctx.lineWidth = 1;
            for (let r = 1; r < this.rows; r++) {
                ctx.beginPath();
                ctx.moveTo(pad, pad + r * cellH);
                ctx.lineTo(pad + boardSize, pad + r * cellH);
                ctx.stroke();
            }
            for (let c = 1; c < this.cols; c++) {
                ctx.beginPath();
                ctx.moveTo(pad + c * cellW, pad);
                ctx.lineTo(pad + c * cellW, pad + boardSize);
                ctx.stroke();
            }

            // 2. 绘制多层辉光激光束 + 内部脉冲光粒
            this._drawLaserBeams(now);

            // 3. 绘制各网格元素
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const item = this.grid[r][c];
                    if (!item) continue;
                    const center = this._cellCenter(r, c);

                    switch (item.type) {
                        case 'emitter':
                            this._drawEmitter(ctx, center, item.dr, item.dc, now);
                            break;
                        case 'mirror':
                            this._drawMirror(ctx, center, item, r, c, now);
                            break;
                        case 'splitter':
                            this._drawSplitter(ctx, center, now, this.litSplitters.has(`${r},${c}`));
                            break;
                        case 'target':
                            this._drawTarget(ctx, center, item.lit, now);
                            break;
                        case 'wall':
                            this._drawWall(ctx, center);
                            break;
                    }
                }
            }

            // 2.5 激光撞击阻隔黑石时的微光等离子接触点
            if (this.impactPoints.length > 0) {
                const impactPulse = this.prefersReducedMotion ? 1 : (0.75 + 0.25 * Math.sin(now * 0.018));
                for (const imp of this.impactPoints) {
                    const ic = this._cellCenter(imp.r, imp.c);
                    const ix = ic.x - imp.dc * ic.w * 0.4;
                    const iy = ic.y - imp.dr * ic.h * 0.4;
                    ctx.save();
                    ctx.fillStyle = '#00f0ff';
                    ctx.shadowColor = '#00f0ff';
                    ctx.shadowBlur = 12;
                    ctx.globalAlpha = 0.75 * impactPulse;
                    ctx.beginPath();
                    ctx.arc(ix, iy, 4.2 * impactPulse, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(ix, iy, 2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
            }

            // 3.5 绘制提示闪烁脉冲环
            if (this.hintTarget && this.hintTarget.remainingMs > 0) {
                const hc = this._cellCenter(this.hintTarget.r, this.hintTarget.c);
                const pulse = 0.5 + 0.5 * Math.sin(now * 0.014);
                ctx.save();
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 2.6;
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 16;
                ctx.globalAlpha = 0.55 + pulse * 0.45;
                ctx.beginPath();
                ctx.arc(hc.x, hc.y, hc.w * (0.42 + pulse * 0.09), 0, Math.PI * 2);
                ctx.stroke();

                ctx.setLineDash([4, 4]);
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(hc.x, hc.y, hc.w * 0.54, now * 0.003, now * 0.003 + Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // 4. 绘制晶核充能爆发环
            for (const ring of this.burstRings) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, ring.alpha);
                ctx.strokeStyle = ring.color;
                ctx.lineWidth = 2.5;
                ctx.shadowColor = ring.color;
                ctx.shadowBlur = 14;
                ctx.beginPath();
                ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // 5. 绘制粒子
            for (const p of this.particles) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color || '#00f0ff';
                ctx.shadowColor = p.color || '#00f0ff';
                ctx.shadowBlur = 6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        _drawLaserBeams(now) {
            const ctx = this.ctx;
            ctx.save();
            ctx.lineCap = 'round';

            // 预计算各段端点，提升多遍渲染性能
            const segPts = this.beamSegments.map(seg => ({
                p1: this._cellCenter(seg.fromR, seg.fromC),
                p2: seg.outOfBounds
                    ? this._cellBorderPoint(seg.fromR, seg.fromC, seg.toR, seg.toC)
                    : this._cellCenter(seg.toR, seg.toC)
            }));

            // 外层柔光层
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.34)';
            ctx.lineWidth = 8.5;
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 13;
            for (const s of segPts) {
                ctx.beginPath();
                ctx.moveTo(s.p1.x, s.p1.y);
                ctx.lineTo(s.p2.x, s.p2.y);
                ctx.stroke();
            }

            // 中层高能层
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 4;
            ctx.shadowBlur = 5;
            for (const s of segPts) {
                ctx.beginPath();
                ctx.moveTo(s.p1.x, s.p1.y);
                ctx.lineTo(s.p2.x, s.p2.y);
                ctx.stroke();
            }

            // 内核纯白极光
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.shadowBlur = 0;
            for (const s of segPts) {
                ctx.beginPath();
                ctx.moveTo(s.p1.x, s.p1.y);
                ctx.lineTo(s.p2.x, s.p2.y);
                ctx.stroke();
            }

            // 高速流动脉冲光粒（沿光线行进方向高频穿梭）
            if (!this.prefersReducedMotion) {
                const flow = (now * 0.0036) % 1;
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = '#7dd3fc';
                ctx.shadowBlur = 8;
                for (let i = 0; i < segPts.length; i++) {
                    const s = segPts[i];
                    const t1 = (flow + (i % 3) * 0.17) % 1;
                    const t2 = (t1 + 0.5) % 1;
                    for (const t of [t1, t2]) {
                        const px = s.p1.x + (s.p2.x - s.p1.x) * t;
                        const py = s.p1.y + (s.p2.y - s.p1.y) * t;
                        ctx.beginPath();
                        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            ctx.restore();
        }

        _cellBorderPoint(fromR, fromC, toR, toC) {
            const c1 = this._cellCenter(fromR, fromC);
            const dr = toR - fromR;
            const dc = toC - fromC;
            return {
                x: c1.x + dc * (c1.w / 2),
                y: c1.y + dr * (c1.h / 2)
            };
        }

        _drawEmitter(ctx, center, dr, dc, now) {
            ctx.save();
            ctx.translate(center.x, center.y);

            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.arc(0, 0, center.w * 0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            const angle = Math.atan2(dr, dc);
            ctx.rotate(angle);

            ctx.fillStyle = '#00f0ff';
            ctx.fillRect(0, -center.h * 0.1, center.w * 0.38, center.h * 0.2);

            const pulse = this.prefersReducedMotion ? 0.92 : (0.8 + Math.sin(now * 0.008) * 0.2);
            ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
            ctx.beginPath();
            ctx.arc(0, 0, center.w * 0.16, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }

        _drawMirror(ctx, center, item, r, c, now = 0) {
            ctx.save();
            ctx.translate(center.x, center.y);

            const isHovered = !!(this.hoveredCell && this.hoveredCell.r === r && this.hoveredCell.c === c && item.rotatable !== false);
            const isHit = this.litMirrors.has(`${r},${c}`);

            // 悬浮互动光环
            if (isHovered) {
                const hoverPulse = this.prefersReducedMotion ? 0.85 : (0.65 + 0.35 * Math.sin(now * 0.01));
                ctx.save();
                ctx.strokeStyle = `rgba(0, 240, 255, ${hoverPulse})`;
                ctx.lineWidth = 2;
                ctx.shadowColor = '#00f0ff';
                ctx.shadowBlur = 12;
                ctx.setLineDash([5, 4]);
                ctx.beginPath();
                ctx.arc(0, 0, center.w * 0.46, now * 0.002, now * 0.002 + Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            const rotAnim = this.rotations.find(rot => rot.r === r && rot.c === c);
            const extraAngle = rotAnim ? rotAnim.angleCurrent : 0;
            ctx.rotate(extraAngle);

            ctx.fillStyle = isHovered ? '#26354d' : '#1e293b';
            ctx.beginPath();
            ctx.arc(0, 0, center.w * 0.38, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = isHit ? 'rgba(0, 240, 255, 0.7)' : (isHovered ? 'rgba(0, 240, 255, 0.55)' : 'rgba(255, 255, 255, 0.22)');
            ctx.lineWidth = isHit || isHovered ? 1.8 : 1.2;
            ctx.stroke();

            const mirrorAngle = (item.state === 0) ? -Math.PI / 4 : Math.PI / 4;
            ctx.rotate(mirrorAngle);

            ctx.fillStyle = '#475569';
            ctx.fillRect(-center.w * 0.35, -3, center.w * 0.7, 6);

            ctx.fillStyle = isHit ? '#ffffff' : '#00f0ff';
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = isHit ? 14 : 8;
            ctx.fillRect(-center.w * 0.35, -1.6, center.w * 0.7, 3.2);

            if (isHit) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        }

        _drawSplitter(ctx, center, now, isHit = false) {
            ctx.save();
            ctx.translate(center.x, center.y);

            const s = center.w * 0.32;
            const pulse = this.prefersReducedMotion ? 1 : (0.94 + Math.sin(now * 0.006) * (isHit ? 0.09 : 0.06));
            ctx.scale(pulse, pulse);
            ctx.fillStyle = isHit ? 'rgba(192, 132, 252, 0.62)' : 'rgba(168, 85, 247, 0.42)';
            ctx.strokeStyle = isHit ? '#e9d5ff' : '#a855f7';
            ctx.lineWidth = isHit ? 2.4 : 2;
            ctx.shadowColor = '#a855f7';
            ctx.shadowBlur = isHit ? 16 : 10;

            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(s, 0);
            ctx.lineTo(0, s);
            ctx.lineTo(-s, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, 0, isHit ? 5 : 4, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }

        _drawTarget(ctx, center, isLit, now) {
            ctx.save();
            ctx.translate(center.x, center.y);

            const r = center.w * 0.32;
            if (isLit) {
                const pulse = this.prefersReducedMotion ? 1 : (1 + Math.sin(now * 0.01) * 0.14);
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 2.5;
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 16;

                ctx.beginPath();
                ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#334155';
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        }

        _drawWall(ctx, center) {
            const w = center.w * 0.8;
            const h = center.h * 0.8;
            ctx.save();
            ctx.fillStyle = '#1e293b';
            this._roundRect(ctx, center.x - w / 2, center.y - h / 2, w, h, 6);
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
            ctx.beginPath();
            ctx.moveTo(center.x - w * 0.3, center.y - h * 0.3);
            ctx.lineTo(center.x + w * 0.3, center.y + h * 0.3);
            ctx.moveTo(center.x + w * 0.3, center.y - h * 0.3);
            ctx.lineTo(center.x - w * 0.3, center.y + h * 0.3);
            ctx.stroke();

            ctx.restore();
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
        window.game = new OpticsGame();
    });

})(window);
