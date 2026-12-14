/**
 * 💡 Flow Link (点点引光) - 核心关卡与回路拓扑引擎
 * 严守规范：管道互不交叉、全盘100%填满胜利判定、平滑倒退回退、15关全解验证、光轨提示与高刷全端自适应
 */
(function(window) {
    'use strict';

    // 15 关严格验证关卡池 (覆盖 5x5 ~ 8x8，每关均含 100% 覆盖棋盘的精确 solution 路径)
    const LEVELS = [
        {
            size: 5,
            name: "Level 1 (5x5 新手启航)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 0, c: 4 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 0 }, p2: { r: 4, c: 4 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 1, c: 4 }, p2: { r: 3, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 1 }, p2: { r: 3, c: 3 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:0,c:2},{r:1,c:2},{r:2,c:2},{r:2,c:3},{r:1,c:3},{r:0,c:3},{r:0,c:4}],
                "cyan": [{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:4,c:1},{r:4,c:2},{r:4,c:3},{r:4,c:4}],
                "yellow": [{r:1,c:4},{r:2,c:4},{r:3,c:4}],
                "green": [{r:1,c:1},{r:2,c:1},{r:3,c:1},{r:3,c:2},{r:3,c:3}]
            }
        },
        {
            size: 5,
            name: "Level 2 (5x5 灵巧回环)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 4, c: 0 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 0, c: 1 }, p2: { r: 2, c: 4 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 1, c: 1 }, p2: { r: 1, c: 3 } },
                { color: "#10b981", name: "green", p1: { r: 3, c: 1 }, p2: { r: 2, c: 3 } },
                { color: "#a855f7", name: "purple", p1: { r: 3, c: 4 }, p2: { r: 4, c: 3 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0}],
                "cyan": [{r:0,c:1},{r:0,c:2},{r:0,c:3},{r:0,c:4},{r:1,c:4},{r:2,c:4}],
                "yellow": [{r:1,c:1},{r:2,c:1},{r:2,c:2},{r:1,c:2},{r:1,c:3}],
                "green": [{r:3,c:1},{r:4,c:1},{r:4,c:2},{r:3,c:2},{r:3,c:3},{r:2,c:3}],
                "purple": [{r:3,c:4},{r:4,c:4},{r:4,c:3}]
            }
        },
        {
            size: 5,
            name: "Level 3 (5x5 纵横交织)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 4, c: 0 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 0 }, p2: { r: 2, c: 0 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 0, c: 2 }, p2: { r: 4, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 2 }, p2: { r: 4, c: 1 } },
                { color: "#a855f7", name: "purple", p1: { r: 1, c: 3 }, p2: { r: 4, c: 3 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:1,c:1},{r:2,c:1},{r:3,c:1},{r:3,c:0},{r:4,c:0}],
                "cyan": [{r:1,c:0},{r:2,c:0}],
                "yellow": [{r:0,c:2},{r:0,c:3},{r:0,c:4},{r:1,c:4},{r:2,c:4},{r:3,c:4},{r:4,c:4}],
                "green": [{r:1,c:2},{r:2,c:2},{r:3,c:2},{r:4,c:2},{r:4,c:1}],
                "purple": [{r:1,c:3},{r:2,c:3},{r:3,c:3},{r:4,c:3}]
            }
        },
        {
            size: 5,
            name: "Level 4 (5x5 能量核心)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 0, c: 2 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 0, c: 3 }, p2: { r: 4, c: 4 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 0 }, p2: { r: 3, c: 1 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 1 }, p2: { r: 4, c: 2 } },
                { color: "#a855f7", name: "purple", p1: { r: 1, c: 2 }, p2: { r: 4, c: 3 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:0,c:2}],
                "yellow": [{r:0,c:3},{r:0,c:4},{r:1,c:4},{r:2,c:4},{r:3,c:4},{r:4,c:4}],
                "cyan": [{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:4,c:1},{r:3,c:1}],
                "green": [{r:1,c:1},{r:2,c:1},{r:2,c:2},{r:3,c:2},{r:4,c:2}],
                "purple": [{r:1,c:2},{r:1,c:3},{r:2,c:3},{r:3,c:3},{r:4,c:3}]
            }
        },
        {
            size: 6,
            name: "Level 5 (6x6 脉冲回路)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 2, c: 5 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 0 }, p2: { r: 5, c: 3 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 3, c: 5 }, p2: { r: 4, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 1 }, p2: { r: 2, c: 1 } },
                { color: "#a855f7", name: "purple", p1: { r: 4, c: 1 }, p2: { r: 3, c: 4 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:0,c:2},{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:1,c:5},{r:1,c:4},{r:2,c:4},{r:2,c:5}],
                "cyan": [{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:5,c:0},{r:5,c:1},{r:5,c:2},{r:4,c:2},{r:4,c:3},{r:5,c:3}],
                "yellow": [{r:3,c:5},{r:4,c:5},{r:5,c:5},{r:5,c:4},{r:4,c:4}],
                "green": [{r:1,c:1},{r:2,c:1}],
                "purple": [{r:4,c:1},{r:3,c:1},{r:3,c:2},{r:2,c:2},{r:1,c:2},{r:1,c:3},{r:2,c:3},{r:3,c:3},{r:3,c:4}]
            }
        },
        {
            size: 6,
            name: "Level 6 (6x6 霓虹回廊)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 5, c: 0 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 0, c: 1 }, p2: { r: 0, c: 5 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 1, c: 5 }, p2: { r: 5, c: 5 } },
                { color: "#10b981", name: "green", p1: { r: 5, c: 1 }, p2: { r: 5, c: 4 } },
                { color: "#38bdf8", name: "blue", p1: { r: 1, c: 1 }, p2: { r: 4, c: 4 } },
                { color: "#a855f7", name: "purple", p1: { r: 1, c: 2 }, p2: { r: 3, c: 2 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:5,c:0}],
                "cyan": [{r:0,c:1},{r:0,c:2},{r:0,c:3},{r:1,c:3},{r:2,c:3},{r:3,c:3},{r:3,c:4},{r:2,c:4},{r:1,c:4},{r:0,c:4},{r:0,c:5}],
                "yellow": [{r:1,c:5},{r:2,c:5},{r:3,c:5},{r:4,c:5},{r:5,c:5}],
                "green": [{r:5,c:1},{r:5,c:2},{r:5,c:3},{r:5,c:4}],
                "blue": [{r:1,c:1},{r:2,c:1},{r:3,c:1},{r:4,c:1},{r:4,c:2},{r:4,c:3},{r:4,c:4}],
                "purple": [{r:1,c:2},{r:2,c:2},{r:3,c:2}]
            }
        },
        {
            size: 6,
            name: "Level 7 (6x6 星轨双环)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 1, c: 0 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 2, c: 0 }, p2: { r: 5, c: 2 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 0, c: 3 }, p2: { r: 1, c: 3 } },
                { color: "#10b981", name: "green", p1: { r: 2, c: 5 }, p2: { r: 5, c: 3 } },
                { color: "#38bdf8", name: "blue", p1: { r: 2, c: 1 }, p2: { r: 2, c: 2 } },
                { color: "#a855f7", name: "purple", p1: { r: 2, c: 4 }, p2: { r: 2, c: 3 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:1,c:0}],
                "cyan": [{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:5,c:0},{r:5,c:1},{r:4,c:1},{r:3,c:1},{r:3,c:2},{r:4,c:2},{r:5,c:2}],
                "yellow": [{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:1,c:5},{r:1,c:4},{r:1,c:3}],
                "green": [{r:2,c:5},{r:3,c:5},{r:4,c:5},{r:5,c:5},{r:5,c:4},{r:5,c:3}],
                "blue": [{r:2,c:1},{r:1,c:1},{r:0,c:1},{r:0,c:2},{r:1,c:2},{r:2,c:2}],
                "purple": [{r:2,c:4},{r:3,c:4},{r:4,c:4},{r:4,c:3},{r:3,c:3},{r:2,c:3}]
            }
        },
        {
            size: 7,
            name: "Level 8 (7x7 终极流光网络)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 0, c: 6 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 0 }, p2: { r: 6, c: 0 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 1, c: 6 }, p2: { r: 6, c: 6 } },
                { color: "#10b981", name: "green", p1: { r: 6, c: 1 }, p2: { r: 6, c: 5 } },
                { color: "#38bdf8", name: "blue", p1: { r: 1, c: 1 }, p2: { r: 5, c: 5 } },
                { color: "#a855f7", name: "purple", p1: { r: 2, c: 1 }, p2: { r: 2, c: 4 } },
                { color: "#fb923c", name: "orange", p1: { r: 2, c: 2 }, p2: { r: 3, c: 2 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:0,c:2},{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:0,c:6}],
                "cyan": [{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:5,c:0},{r:6,c:0}],
                "yellow": [{r:1,c:6},{r:2,c:6},{r:3,c:6},{r:4,c:6},{r:5,c:6},{r:6,c:6}],
                "green": [{r:6,c:1},{r:6,c:2},{r:6,c:3},{r:5,c:3},{r:5,c:4},{r:6,c:4},{r:6,c:5}],
                "blue": [{r:1,c:1},{r:1,c:2},{r:1,c:3},{r:1,c:4},{r:1,c:5},{r:2,c:5},{r:3,c:5},{r:3,c:4},{r:4,c:4},{r:4,c:5},{r:5,c:5}],
                "purple": [{r:2,c:1},{r:3,c:1},{r:4,c:1},{r:5,c:1},{r:5,c:2},{r:4,c:2},{r:4,c:3},{r:3,c:3},{r:2,c:3},{r:2,c:4}],
                "orange": [{r:2,c:2},{r:3,c:2}]
            }
        },
        {
            size: 6,
            name: "Level 9 (6x6 跃迁折线)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 2, c: 4 }, p2: { r: 4, c: 5 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 4, c: 4 }, p2: { r: 1, c: 5 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 0, c: 5 }, p2: { r: 1, c: 3 } },
                { color: "#10b981", name: "green", p1: { r: 0, c: 3 }, p2: { r: 4, c: 1 } },
                { color: "#a855f7", name: "purple", p1: { r: 4, c: 2 }, p2: { r: 1, c: 0 } },
                { color: "#38bdf8", name: "blue", p1: { r: 0, c: 0 }, p2: { r: 2, c: 1 } }
            ],
            solution: {
                "red": [{r:2,c:4},{r:2,c:3},{r:3,c:3},{r:4,c:3},{r:5,c:3},{r:5,c:4},{r:5,c:5},{r:4,c:5}],
                "cyan": [{r:4,c:4},{r:3,c:4},{r:3,c:5},{r:2,c:5},{r:1,c:5}],
                "yellow": [{r:0,c:5},{r:0,c:4},{r:1,c:4},{r:1,c:3}],
                "green": [{r:0,c:3},{r:0,c:2},{r:1,c:2},{r:2,c:2},{r:3,c:2},{r:3,c:1},{r:4,c:1}],
                "purple": [{r:4,c:2},{r:5,c:2},{r:5,c:1},{r:5,c:0},{r:4,c:0},{r:3,c:0},{r:2,c:0},{r:1,c:0}],
                "blue": [{r:0,c:0},{r:0,c:1},{r:1,c:1},{r:2,c:1}]
            }
        },
        {
            size: 7,
            name: "Level 10 (7x7 双子星轨)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 6, c: 4 }, p2: { r: 4, c: 2 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 4, c: 1 }, p2: { r: 2, c: 1 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 2, c: 0 }, p2: { r: 1, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 5 }, p2: { r: 5, c: 5 } },
                { color: "#a855f7", name: "purple", p1: { r: 6, c: 5 }, p2: { r: 4, c: 6 } },
                { color: "#38bdf8", name: "blue", p1: { r: 4, c: 5 }, p2: { r: 0, c: 0 } }
            ],
            solution: {
                "red": [{r:6,c:4},{r:6,c:3},{r:6,c:2},{r:6,c:1},{r:6,c:0},{r:5,c:0},{r:4,c:0},{r:3,c:0},{r:3,c:1},{r:3,c:2},{r:4,c:2}],
                "cyan": [{r:4,c:1},{r:5,c:1},{r:5,c:2},{r:5,c:3},{r:4,c:3},{r:3,c:3},{r:2,c:3},{r:2,c:2},{r:2,c:1}],
                "yellow": [{r:2,c:0},{r:1,c:0},{r:1,c:1},{r:1,c:2},{r:1,c:3},{r:1,c:4}],
                "green": [{r:1,c:5},{r:2,c:5},{r:2,c:4},{r:3,c:4},{r:4,c:4},{r:5,c:4},{r:5,c:5}],
                "purple": [{r:6,c:5},{r:6,c:6},{r:5,c:6},{r:4,c:6}],
                "blue": [{r:4,c:5},{r:3,c:5},{r:3,c:6},{r:2,c:6},{r:1,c:6},{r:0,c:6},{r:0,c:5},{r:0,c:4},{r:0,c:3},{r:0,c:2},{r:0,c:1},{r:0,c:0}]
            }
        },
        {
            size: 7,
            name: "Level 11 (7x7 脉冲迷廊)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 1, c: 3 }, p2: { r: 2, c: 5 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 3, c: 5 }, p2: { r: 6, c: 3 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 6, c: 2 }, p2: { r: 5, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 5, c: 5 }, p2: { r: 5, c: 1 } },
                { color: "#a855f7", name: "purple", p1: { r: 6, c: 1 }, p2: { r: 3, c: 3 } },
                { color: "#38bdf8", name: "blue", p1: { r: 3, c: 4 }, p2: { r: 1, c: 1 } },
                { color: "#fb923c", name: "orange", p1: { r: 2, c: 1 }, p2: { r: 2, c: 6 } }
            ],
            solution: {
                "red": [{r:1,c:3},{r:1,c:4},{r:1,c:5},{r:2,c:5}],
                "cyan": [{r:3,c:5},{r:3,c:6},{r:4,c:6},{r:5,c:6},{r:6,c:6},{r:6,c:5},{r:6,c:4},{r:6,c:3}],
                "yellow": [{r:6,c:2},{r:5,c:2},{r:5,c:3},{r:5,c:4}],
                "green": [{r:5,c:5},{r:4,c:5},{r:4,c:4},{r:4,c:3},{r:4,c:2},{r:4,c:1},{r:5,c:1}],
                "purple": [{r:6,c:1},{r:6,c:0},{r:5,c:0},{r:4,c:0},{r:3,c:0},{r:3,c:1},{r:3,c:2},{r:3,c:3}],
                "blue": [{r:3,c:4},{r:2,c:4},{r:2,c:3},{r:2,c:2},{r:1,c:2},{r:1,c:1}],
                "orange": [{r:2,c:1},{r:2,c:0},{r:1,c:0},{r:0,c:0},{r:0,c:1},{r:0,c:2},{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:0,c:6},{r:1,c:6},{r:2,c:6}]
            }
        },
        {
            size: 8,
            name: "Level 12 (8x8 极光矩阵)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 5, c: 7 }, p2: { r: 2, c: 6 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 3, c: 6 }, p2: { r: 6, c: 7 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 7, c: 7 }, p2: { r: 5, c: 2 } },
                { color: "#10b981", name: "green", p1: { r: 5, c: 1 }, p2: { r: 2, c: 2 } },
                { color: "#a855f7", name: "purple", p1: { r: 2, c: 1 }, p2: { r: 1, c: 7 } },
                { color: "#38bdf8", name: "blue", p1: { r: 0, c: 7 }, p2: { r: 4, c: 3 } },
                { color: "#fb923c", name: "orange", p1: { r: 5, c: 3 }, p2: { r: 3, c: 4 } }
            ],
            solution: {
                "red": [{r:5,c:7},{r:4,c:7},{r:3,c:7},{r:2,c:7},{r:2,c:6}],
                "cyan": [{r:3,c:6},{r:4,c:6},{r:5,c:6},{r:6,c:6},{r:6,c:7}],
                "yellow": [{r:7,c:7},{r:7,c:6},{r:7,c:5},{r:7,c:4},{r:7,c:3},{r:7,c:2},{r:7,c:1},{r:7,c:0},{r:6,c:0},{r:5,c:0},{r:4,c:0},{r:4,c:1},{r:4,c:2},{r:5,c:2}],
                "green": [{r:5,c:1},{r:6,c:1},{r:6,c:2},{r:6,c:3},{r:6,c:4},{r:6,c:5},{r:5,c:5},{r:4,c:5},{r:3,c:5},{r:2,c:5},{r:2,c:4},{r:2,c:3},{r:2,c:2}],
                "purple": [{r:2,c:1},{r:1,c:1},{r:1,c:2},{r:1,c:3},{r:1,c:4},{r:1,c:5},{r:1,c:6},{r:1,c:7}],
                "blue": [{r:0,c:7},{r:0,c:6},{r:0,c:5},{r:0,c:4},{r:0,c:3},{r:0,c:2},{r:0,c:1},{r:0,c:0},{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:3,c:1},{r:3,c:2},{r:3,c:3},{r:4,c:3}],
                "orange": [{r:5,c:3},{r:5,c:4},{r:4,c:4},{r:3,c:4}]
            }
        },
        {
            size: 8,
            name: "Level 13 (8x8 赛博经纬)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 2, c: 4 }, p2: { r: 3, c: 2 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 2, c: 2 }, p2: { r: 6, c: 2 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 6, c: 1 }, p2: { r: 6, c: 3 } },
                { color: "#10b981", name: "green", p1: { r: 7, c: 3 }, p2: { r: 6, c: 6 } },
                { color: "#a855f7", name: "purple", p1: { r: 6, c: 5 }, p2: { r: 1, c: 7 } },
                { color: "#38bdf8", name: "blue", p1: { r: 0, c: 7 }, p2: { r: 4, c: 5 } },
                { color: "#fb923c", name: "orange", p1: { r: 4, c: 4 }, p2: { r: 3, c: 0 } }
            ],
            solution: {
                "red": [{r:2,c:4},{r:1,c:4},{r:1,c:3},{r:1,c:2},{r:1,c:1},{r:2,c:1},{r:3,c:1},{r:3,c:2}],
                "cyan": [{r:2,c:2},{r:2,c:3},{r:3,c:3},{r:4,c:3},{r:4,c:2},{r:4,c:1},{r:4,c:0},{r:5,c:0},{r:6,c:0},{r:7,c:0},{r:7,c:1},{r:7,c:2},{r:6,c:2}],
                "yellow": [{r:6,c:1},{r:5,c:1},{r:5,c:2},{r:5,c:3},{r:6,c:3}],
                "green": [{r:7,c:3},{r:7,c:4},{r:6,c:4},{r:5,c:4},{r:5,c:5},{r:5,c:6},{r:6,c:6}],
                "purple": [{r:6,c:5},{r:7,c:5},{r:7,c:6},{r:7,c:7},{r:6,c:7},{r:5,c:7},{r:4,c:7},{r:3,c:7},{r:2,c:7},{r:1,c:7}],
                "blue": [{r:0,c:7},{r:0,c:6},{r:1,c:6},{r:2,c:6},{r:3,c:6},{r:4,c:6},{r:4,c:5}],
                "orange": [{r:4,c:4},{r:3,c:4},{r:3,c:5},{r:2,c:5},{r:1,c:5},{r:0,c:5},{r:0,c:4},{r:0,c:3},{r:0,c:2},{r:0,c:1},{r:0,c:0},{r:1,c:0},{r:2,c:0},{r:3,c:0}]
            }
        },
        {
            size: 8,
            name: "Level 14 (8x8 量子枢纽)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 2 }, p2: { r: 2, c: 1 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 1, c: 1 }, p2: { r: 5, c: 2 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 4, c: 2 }, p2: { r: 1, c: 4 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 3 }, p2: { r: 0, c: 6 } },
                { color: "#a855f7", name: "purple", p1: { r: 0, c: 7 }, p2: { r: 3, c: 6 } },
                { color: "#38bdf8", name: "blue", p1: { r: 2, c: 6 }, p2: { r: 6, c: 6 } },
                { color: "#fb923c", name: "orange", p1: { r: 5, c: 6 }, p2: { r: 7, c: 7 } },
                { color: "#ec4899", name: "pink", p1: { r: 7, c: 6 }, p2: { r: 3, c: 2 } }
            ],
            solution: {
                "red": [{r:0,c:2},{r:0,c:1},{r:0,c:0},{r:1,c:0},{r:2,c:0},{r:2,c:1}],
                "cyan": [{r:1,c:1},{r:1,c:2},{r:2,c:2},{r:2,c:3},{r:3,c:3},{r:4,c:3},{r:5,c:3},{r:5,c:2}],
                "yellow": [{r:4,c:2},{r:4,c:1},{r:5,c:1},{r:6,c:1},{r:6,c:2},{r:6,c:3},{r:6,c:4},{r:5,c:4},{r:4,c:4},{r:3,c:4},{r:2,c:4},{r:1,c:4}],
                "green": [{r:1,c:3},{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:0,c:6}],
                "purple": [{r:0,c:7},{r:1,c:7},{r:1,c:6},{r:1,c:5},{r:2,c:5},{r:3,c:5},{r:3,c:6}],
                "blue": [{r:2,c:6},{r:2,c:7},{r:3,c:7},{r:4,c:7},{r:4,c:6},{r:4,c:5},{r:5,c:5},{r:6,c:5},{r:6,c:6}],
                "orange": [{r:5,c:6},{r:5,c:7},{r:6,c:7},{r:7,c:7}],
                "pink": [{r:7,c:6},{r:7,c:5},{r:7,c:4},{r:7,c:3},{r:7,c:2},{r:7,c:1},{r:7,c:0},{r:6,c:0},{r:5,c:0},{r:4,c:0},{r:3,c:0},{r:3,c:1},{r:3,c:2}]
            }
        },
        {
            size: 8,
            name: "Level 15 (8x8 终极星网)",
            nodes: [
                { color: "#f43f5e", name: "red", p1: { r: 0, c: 0 }, p2: { r: 2, c: 2 } },
                { color: "#00f0ff", name: "cyan", p1: { r: 3, c: 2 }, p2: { r: 0, c: 6 } },
                { color: "#fbbf24", name: "yellow", p1: { r: 0, c: 7 }, p2: { r: 2, c: 1 } },
                { color: "#10b981", name: "green", p1: { r: 1, c: 1 }, p2: { r: 6, c: 2 } },
                { color: "#a855f7", name: "purple", p1: { r: 6, c: 1 }, p2: { r: 6, c: 5 } },
                { color: "#38bdf8", name: "blue", p1: { r: 6, c: 4 }, p2: { r: 3, c: 7 } },
                { color: "#fb923c", name: "orange", p1: { r: 3, c: 6 }, p2: { r: 6, c: 7 } },
                { color: "#ec4899", name: "pink", p1: { r: 7, c: 7 }, p2: { r: 5, c: 6 } }
            ],
            solution: {
                "red": [{r:0,c:0},{r:0,c:1},{r:0,c:2},{r:1,c:2},{r:2,c:2}],
                "cyan": [{r:3,c:2},{r:3,c:3},{r:2,c:3},{r:1,c:3},{r:0,c:3},{r:0,c:4},{r:0,c:5},{r:0,c:6}],
                "yellow": [{r:0,c:7},{r:1,c:7},{r:1,c:6},{r:1,c:5},{r:1,c:4},{r:2,c:4},{r:3,c:4},{r:4,c:4},{r:4,c:3},{r:4,c:2},{r:4,c:1},{r:3,c:1},{r:2,c:1}],
                "green": [{r:1,c:1},{r:1,c:0},{r:2,c:0},{r:3,c:0},{r:4,c:0},{r:5,c:0},{r:6,c:0},{r:7,c:0},{r:7,c:1},{r:7,c:2},{r:6,c:2}],
                "purple": [{r:6,c:1},{r:5,c:1},{r:5,c:2},{r:5,c:3},{r:6,c:3},{r:7,c:3},{r:7,c:4},{r:7,c:5},{r:6,c:5}],
                "blue": [{r:6,c:4},{r:5,c:4},{r:5,c:5},{r:4,c:5},{r:3,c:5},{r:2,c:5},{r:2,c:6},{r:2,c:7},{r:3,c:7}],
                "orange": [{r:3,c:6},{r:4,c:6},{r:4,c:7},{r:5,c:7},{r:6,c:7}],
                "pink": [{r:7,c:7},{r:7,c:6},{r:6,c:6},{r:5,c:6}]
            }
        }
    ];

    const COLOR_LABELS = {
        red: '炽红',
        cyan: '电光青',
        yellow: '琥珀金',
        green: '翡翠绿',
        purple: '紫罗兰',
        blue: '冰海蓝',
        orange: '熔岩橙',
        pink: '霓虹粉'
    };

    class FlowGame {
        constructor() {
            const savedCurrent = window.SafeStorage.get('flow_current_level', null);
            this.currentLevelIdx = typeof savedCurrent === 'number'
                ? savedCurrent
                : window.SafeStorage.get('flow_level_idx', 0);
            if (this.currentLevelIdx < 0 || this.currentLevelIdx >= LEVELS.length) this.currentLevelIdx = 0;

            const savedCleared = window.SafeStorage.get('flow_cleared_levels', []);
            this.clearedLevels = new Set(Array.isArray(savedCleared) ? savedCleared : []);

            this.audio = new window.AudioEngine();
            this.bridge = new window.UniversalBridge('flow-link');
            this.bridge.bindGame(this);

            // 读取 bridge 既有进度兼容
            const prog = this.bridge.loadProgress(null);
            if (prog && typeof prog.currentLevel === 'number' && prog.currentLevel >= 0 && prog.currentLevel < LEVELS.length && this.currentLevelIdx === 0) {
                this.currentLevelIdx = prog.currentLevel;
            }
            this._victoryTimer = null;
            this.bridge.updateMeta({
                totalLevels: LEVELS.length,
                clearedLevels: this.clearedLevels.size
            });

            this.canvas = document.getElementById('flow-canvas');
            this.ctx = this.canvas.getContext('2d');

            this.pipes = new Map(); // colorName -> Array<{r, c}>
            this.activeColor = null;
            this.isDragging = false;
            this._dragPointerId = null;
            this._strokeCounted = false;
            this.isWon = false;
            this.isGameOver = false;
            this.isPaused = false;
            this.strokeCount = 0;
            this.victoryPulse = null;
            this.activeHint = null; // { colorName, color, path, remainingMs, duration }
            this.particles = [];
            this._warnedIncompleteFill = false;
            this.prefersReducedMotion = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this._animTimeMs = 0;
            this._lastLoopTime = performance.now();

            this._initDPI();
            this._loadLevel(this.currentLevelIdx);
            this._bindEvents();
            this._startLoop();

            this.bridge.emit('ON_READY', { game: 'flow-link', totalLevels: LEVELS.length });
        }

        pause() {
            if (this.isWon || this.isPaused) return;
            this.isDragging = false;
            this._dragPointerId = null;
            this.isPaused = true;
            document.getElementById('pause-modal')?.classList.add('active');
        }

        resume() {
            if (!this.isPaused) return;
            this.isPaused = false;
            this._lastLoopTime = performance.now();
            document.getElementById('pause-modal')?.classList.remove('active');
        }

        _initDPI() {
            const container = this.canvas.parentElement;
            const dpr = window.devicePixelRatio || 1;
            let side = 360;
            if (container) {
                const cRect = container.getBoundingClientRect();
                const availW = Math.max(120, cRect.width);
                const availH = Math.max(120, cRect.height - 4);
                side = Math.floor(Math.min(availW, availH, 400));
            } else {
                const rect = this.canvas.getBoundingClientRect();
                side = Math.floor(Math.min(rect.width || 360, rect.height || 360, 400));
            }
            this.canvas.style.width = `${side}px`;
            this.canvas.style.height = `${side}px`;
            this.canvas.width = side * dpr;
            this.canvas.height = side * dpr;
            this.dpr = dpr;
            if (this.level) {
                this.cellSize = this.canvas.width / this.level.size;
            }
        }

        _loadLevel(idx) {
            clearTimeout(this._victoryTimer);
            this._victoryTimer = null;
            this.currentLevelIdx = ((idx % LEVELS.length) + LEVELS.length) % LEVELS.length;
            this.level = LEVELS[this.currentLevelIdx];
            this.cellSize = this.canvas.width / this.level.size;
            this.pipes.clear();
            this.isWon = false;
            this.isPaused = false;
            this.isDragging = false;
            this.activeColor = null;
            this.strokeCount = 0;
            this.victoryPulse = null;
            this.activeHint = null;
            this.particles = [];
            this._warnedIncompleteFill = false;

            this.level.nodes.forEach(n => {
                this.pipes.set(n.name, []);
            });

            window.SafeStorage.set('flow_current_level', this.currentLevelIdx);
            this._updateUI();
            document.getElementById('pause-modal')?.classList.remove('active');
            document.getElementById('victory-modal')?.classList.remove('active');
        }

        restart() {
            this._loadLevel(this.currentLevelIdx);
        }

        nextLevel() {
            this.currentLevelIdx = (this.currentLevelIdx + 1) % LEVELS.length;
            this.bridge.saveProgress({ currentLevel: this.currentLevelIdx });
            this._loadLevel(this.currentLevelIdx);
        }

        prevLevel() {
            this.currentLevelIdx = (this.currentLevelIdx - 1 + LEVELS.length) % LEVELS.length;
            this.bridge.saveProgress({ currentLevel: this.currentLevelIdx });
            this._loadLevel(this.currentLevelIdx);
        }

        selectLevel(idx) {
            if (idx < 0 || idx >= LEVELS.length) return;
            this.closeLevelModal();
            this.bridge.saveProgress({ currentLevel: idx });
            this._loadLevel(idx);
        }

        openLevelModal() {
            const modal = document.getElementById('level-modal');
            if (!modal) return;
            this._renderLevelGrid();
            modal.classList.add('active');
        }

        closeLevelModal() {
            document.getElementById('level-modal')?.classList.remove('active');
        }

        _renderLevelGrid() {
            const grid = document.getElementById('level-grid');
            const sub = document.getElementById('level-progress-text');
            if (sub) {
                sub.textContent = `已通关 ${this.clearedLevels.size} / ${LEVELS.length} 关`;
            }
            if (!grid) return;
            grid.innerHTML = '';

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
                btn.addEventListener('click', () => this.selectLevel(idx));
                grid.appendChild(btn);
            });
        }

        /**
         * 判断单条颜色回路是否端对端连通
         */
        _isNodeConnected(node) {
            const path = this.pipes.get(node.name) || [];
            if (path.length < 2) return false;
            const head = path[0];
            const tail = path[path.length - 1];
            const match1 = (head.r === node.p1.r && head.c === node.p1.c && tail.r === node.p2.r && tail.c === node.p2.c);
            const match2 = (head.r === node.p2.r && head.c === node.p2.c && tail.r === node.p1.r && tail.c === node.p1.c);
            return match1 || match2;
        }

        _pathMatchesSolution(path, sol) {
            if (!path || !sol || path.length !== sol.length) return false;
            let fwd = true;
            let rev = true;
            for (let i = 0; i < sol.length; i++) {
                if (path[i].r !== sol[i].r || path[i].c !== sol[i].c) fwd = false;
                const j = sol.length - 1 - i;
                if (path[i].r !== sol[j].r || path[i].c !== sol[j].c) rev = false;
            }
            return fwd || rev;
        }

        /**
         * 💡 智能光轨提示 (Hint)
         * 首次点击：2.5 秒脉动虚线光轨演示正确路径
         * 2.5 秒内再次点击：自动铺设该条光路（并清理冲突线段）
         */
        showHint() {
            if (this.isPaused || this.isWon) return;
            const solMap = this.level.solution;
            if (!solMap) return;

            // 若当前已有生效中的提示，再次触发则直接自动铺设该条路径
            if (this.activeHint && this.activeHint.remainingMs > 0) {
                const { colorName, color, path } = this.activeHint;
                const occ = new Set(path.map(p => `${p.r},${p.c}`));

                // 清理与其他回路冲突的格子
                for (let [cName, otherPath] of this.pipes) {
                    if (cName === colorName) continue;
                    const hitIdx = otherPath.findIndex(p => occ.has(`${p.r},${p.c}`));
                    if (hitIdx !== -1) {
                        this.pipes.set(cName, otherPath.slice(0, hitIdx));
                    }
                }
                this.pipes.set(colorName, path.map(p => ({ r: p.r, c: p.c })));
                this.strokeCount++;
                this.activeHint = null;
                const connCnt = this.level.nodes.filter(n => this._isNodeConnected(n)).length;
                this.audio.playConnect(connCnt);
                this.bridge.vibrate(20);
                path.forEach(p => this._createGlowParticles(p.r, p.c, color, 5));
                const label = COLOR_LABELS[colorName] || colorName;
                this.bridge.toast(`✨ 已自动铺设「${label}」回路`, 'emerald', 1800);
                this._updateUI();
                this._checkVictory();
                return;
            }

            // 优先找尚未连通的颜色；其次找与正确全覆盖解不一致的颜色
            let targetNode = this.level.nodes.find(n => !this._isNodeConnected(n));
            if (!targetNode) {
                targetNode = this.level.nodes.find(n => !this._pathMatchesSolution(this.pipes.get(n.name), solMap[n.name]));
            }
            if (!targetNode) {
                this._checkVictory();
                return;
            }

            const solPath = solMap[targetNode.name];
            if (!solPath || solPath.length < 2) return;

            this.activeHint = {
                colorName: targetNode.name,
                color: targetNode.color,
                path: solPath,
                remainingMs: 2500,
                duration: 2500
            };
            this.audio.playStep(660);
            const label = COLOR_LABELS[targetNode.name] || targetNode.name;
            this.bridge.toast(`💡 「${label}」参考光轨已点亮（再点自动铺设）`, 'amber', 2300);
        }

        _bindEvents() {
            window.addEventListener('resize', () => this._initDPI());
            if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
                this._boardResizeObserver = new ResizeObserver(() => this._initDPI());
                this._boardResizeObserver.observe(this.canvas.parentElement);
            }

            this.canvas.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                if (this.isPaused || this.isWon || this.isDragging) return;

                const pt = this._getCanvasPoint(e);
                const cell = this._pointToCell(pt.x, pt.y);
                if (!cell) return;

                // 检查是否点在某个颜色的端点或已有管道上
                const node = this._getNodeAt(cell.r, cell.c);
                if (node) {
                    this.activeColor = node.name;
                    this.isDragging = true;
                    this._dragPointerId = e.pointerId;
                    this._strokeCounted = false;
                    this.pipes.set(node.name, [{ r: cell.r, c: cell.c }]);
                    this.audio.playStep(520);
                    this._updateUI();
                } else {
                    // 点在现有管道中间：截断至该点并继续延伸
                    for (let [color, path] of this.pipes) {
                        const pathIdx = path.findIndex(p => p.r === cell.r && p.c === cell.c);
                        if (pathIdx !== -1) {
                            this.activeColor = color;
                            this.isDragging = true;
                            this._dragPointerId = e.pointerId;
                            this._strokeCounted = false;
                            this.pipes.set(color, path.slice(0, pathIdx + 1));
                            this.audio.playStep(480);
                            this._updateUI();
                            break;
                        }
                    }
                }
            });

            window.addEventListener('pointermove', (e) => {
                if (this.isPaused || !this.isDragging || !this.activeColor) return;
                if (this._dragPointerId !== null && e.pointerId !== this._dragPointerId) return;
                e.preventDefault();
                e.stopPropagation();

                const pt = this._getCanvasPoint(e);
                const cell = this._pointToCell(pt.x, pt.y, true);
                if (!cell) return;

                const path = this.pipes.get(this.activeColor);
                if (!path || path.length === 0) return;

                const last = path[path.length - 1];
                if (cell.r === last.r && cell.c === last.c) return;

                // 若快速拖拽跳格（含直角拐弯），自动正交逐格补间步进
                const steps = [];
                if (Math.abs(cell.r - last.r) + Math.abs(cell.c - last.c) === 1) {
                    steps.push(cell);
                } else if (cell.r === last.r || cell.c === last.c) {
                    const stepR = Math.sign(cell.r - last.r);
                    const stepC = Math.sign(cell.c - last.c);
                    let r = last.r;
                    let c = last.c;
                    while (r !== cell.r || c !== cell.c) {
                        r += stepR;
                        c += stepC;
                        steps.push({ r, c });
                    }
                } else {
                    const dr = Math.sign(cell.r - last.r);
                    const dc = Math.sign(cell.c - last.c);
                    const optA = { r: last.r + dr, c: last.c };
                    const optB = { r: last.r, c: last.c + dc };
                    const nodeA = this._getNodeAt(optA.r, optA.c);
                    const blockedA = nodeA && nodeA.name !== this.activeColor;
                    const first = blockedA ? optB : optA;
                    let r = last.r;
                    let c = last.c;
                    if (first.r !== last.r) {
                        while (r !== cell.r) { r += dr; steps.push({ r, c }); }
                        while (c !== cell.c) { c += dc; steps.push({ r, c }); }
                    } else {
                        while (c !== cell.c) { c += dc; steps.push({ r, c }); }
                        while (r !== cell.r) { r += dr; steps.push({ r, c }); }
                    }
                }

                for (const nextCell of steps) {
                    if (!this.isDragging) break;
                    const curPath = this.pipes.get(this.activeColor);
                    if (!curPath || curPath.length === 0) break;

                    // 1. 平滑回退倒退检测 (Backtracking)
                    if (curPath.length >= 2) {
                        const prev = curPath[curPath.length - 2];
                        if (prev.r === nextCell.r && prev.c === nextCell.c) {
                            curPath.pop();
                            this.audio.playBacktrack();
                            this._updateUI();
                            continue;
                        }
                    }

                    // 2. 如果碰上不同颜色的端点，坚决禁止穿过
                    const otherNode = this._getNodeAt(nextCell.r, nextCell.c);
                    if (otherNode && otherNode.name !== this.activeColor) {
                        break;
                    }

                    // 3. 如果穿过别的颜色的现有管道：打断冲散该管道
                    for (let [cName, otherPath] of this.pipes) {
                        if (cName !== this.activeColor) {
                            const cutIdx = otherPath.findIndex(p => p.r === nextCell.r && p.c === nextCell.c);
                            if (cutIdx !== -1) {
                                this.pipes.set(cName, otherPath.slice(0, cutIdx));
                                const cutNode = this.level.nodes.find(n => n.name === cName);
                                this.audio.playCut();
                                this._createGlowParticles(nextCell.r, nextCell.c, cutNode ? cutNode.color : '#ffffff', 6);
                            }
                        }
                    }

                    // 4. 若进入自身已有管道，截断回退至该格
                    const selfIdx = curPath.findIndex(p => p.r === nextCell.r && p.c === nextCell.c);
                    if (selfIdx !== -1) {
                        this.pipes.set(this.activeColor, curPath.slice(0, selfIdx + 1));
                        this.audio.playBacktrack();
                        this._updateUI();
                        continue;
                    }

                    // 5. 正常前进步进
                    if (!this._strokeCounted) {
                        this.strokeCount++;
                        this._strokeCounted = true;
                    }
                    curPath.push({ r: nextCell.r, c: nextCell.c });
                    this.audio.playStep(curPath.length - 1);

                    // 检查是否正好接入终点端点
                    const targetNode = this.level.nodes.find(n => n.name === this.activeColor);
                    let connectedNow = false;
                    if (targetNode) {
                        const isEnd1 = nextCell.r === targetNode.p1.r && nextCell.c === targetNode.p1.c;
                        const isEnd2 = nextCell.r === targetNode.p2.r && nextCell.c === targetNode.p2.c;
                        if ((isEnd1 || isEnd2) && curPath.length > 1) {
                            this.isDragging = false;
                            this._dragPointerId = null;
                            connectedNow = true;
                            const connCnt = this.level.nodes.filter(n => this._isNodeConnected(n)).length;
                            this.audio.playConnect(connCnt);
                            this.bridge.vibrate(20);
                            this._createGlowParticles(nextCell.r, nextCell.c, targetNode.color, 14);
                            if (this.activeHint && this.activeHint.colorName === targetNode.name) {
                                this.activeHint = null;
                            }
                        }
                    }

                    this._updateUI();
                    if (connectedNow) {
                        this._checkVictory();
                    }
                }
            }, { passive: false });

            window.addEventListener('pointerup', (e) => {
                if (this.isDragging) {
                    if (this._dragPointerId !== null && e.pointerId !== this._dragPointerId) return;
                    e.stopPropagation();
                    this.isDragging = false;
                    this._dragPointerId = null;
                    this._checkVictory();
                }
            });

            window.addEventListener('pointercancel', (e) => {
                if (this._dragPointerId !== null && e.pointerId !== this._dragPointerId) return;
                e.stopPropagation();
                this.isDragging = false;
                this._dragPointerId = null;
            });

            document.getElementById('btn-restart')?.addEventListener('click', () => this.restart());
            document.getElementById('btn-prev-lvl')?.addEventListener('click', () => this.prevLevel());
            document.getElementById('btn-next-lvl')?.addEventListener('click', () => this.nextLevel());
            document.getElementById('btn-hint')?.addEventListener('click', () => this.showHint());
            document.getElementById('btn-next-modal')?.addEventListener('click', () => this.nextLevel());
            document.getElementById('btn-resume')?.addEventListener('click', () => this.resume());
            document.getElementById('btn-mute')?.addEventListener('click', () => {
                const isMuted = this.audio.toggleMute();
                document.getElementById('btn-mute').textContent = isMuted ? '🔇' : '🔊';
            });

            // 关卡速选面板绑定
            const lvlSelectBtn = document.getElementById('btn-level-select');
            lvlSelectBtn?.addEventListener('click', () => this.openLevelModal());
            lvlSelectBtn?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.openLevelModal();
                }
            });
            document.getElementById('btn-close-levels')?.addEventListener('click', () => this.closeLevelModal());
            document.getElementById('level-modal')?.addEventListener('click', (e) => {
                if (e.target.id === 'level-modal') this.closeLevelModal();
            });

            // 玩法说明弹窗控制
            const helpModal = document.getElementById('help-modal');
            document.getElementById('btn-help')?.addEventListener('click', () => this.openHelp());
            document.getElementById('btn-close-help')?.addEventListener('click', () => this.closeHelp());
            helpModal?.addEventListener('click', (e) => {
                if (e.target === helpModal) this.closeHelp();
            });

            // 键盘快捷键支持
            window.addEventListener('keydown', (e) => {
                if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
                const lvlModal = document.getElementById('level-modal');
                const isHelpOpen = helpModal?.classList.contains('active');
                const isLvlOpen = lvlModal?.classList.contains('active');
                const isVictoryOpen = document.getElementById('victory-modal')?.classList.contains('active');

                if (e.key === '?') {
                    if (isHelpOpen) this.closeHelp();
                    else if (!this.isPaused && !isLvlOpen && !isVictoryOpen) this.openHelp();
                    return;
                }
                if (e.key === 'Escape') {
                    if (isLvlOpen) {
                        this.closeLevelModal();
                        e.preventDefault();
                        return;
                    }
                    if (isHelpOpen) {
                        this.closeHelp();
                        e.preventDefault();
                        return;
                    }
                    return;
                }

                if (this.isPaused || this.isWon || isHelpOpen || isLvlOpen || isVictoryOpen) return;

                if (e.key === 'h' || e.key === 'H') {
                    this.showHint();
                } else if (e.key === 'r' || e.key === 'R') {
                    this.restart();
                } else if (e.key === 'ArrowLeft') {
                    this.prevLevel();
                } else if (e.key === 'ArrowRight') {
                    this.nextLevel();
                }
            });
        }

        openHelp() {
            this.isDragging = false;
            this._dragPointerId = null;
            document.getElementById('help-modal')?.classList.add('active');
        }

        closeHelp() {
            document.getElementById('help-modal')?.classList.remove('active');
        }

        _getCanvasPoint(e) {
            const rect = this.canvas.getBoundingClientRect();
            const w = rect.width || 1;
            const h = rect.height || 1;
            return {
                x: (e.clientX - rect.left) * (this.canvas.width / w),
                y: (e.clientY - rect.top) * (this.canvas.height / h)
            };
        }

        _pointToCell(x, y, clampToBounds = false) {
            let c = Math.floor(x / this.cellSize);
            let r = Math.floor(y / this.cellSize);
            if (clampToBounds) {
                c = Math.max(0, Math.min(this.level.size - 1, c));
                r = Math.max(0, Math.min(this.level.size - 1, r));
                return { r, c };
            }
            if (r >= 0 && r < this.level.size && c >= 0 && c < this.level.size) {
                return { r, c };
            }
            return null;
        }

        _getNodeAt(r, c) {
            return this.level.nodes.find(n =>
                (n.p1.r === r && n.p1.c === c) || (n.p2.r === r && n.p2.c === c)
            ) || null;
        }

        _checkVictory() {
            if (this.isWon) return;

            // 铁律 1：所有回路必须端对端完整接通
            const allConnected = this.level.nodes.every(n => this._isNodeConnected(n));

            // 铁律 2：全盘 100% 填满 (覆盖单元格数 == 总格数)
            const coveredCells = new Set();
            for (let [, path] of this.pipes) {
                path.forEach(p => coveredCells.add(`${p.r},${p.c}`));
            }

            const totalCells = this.level.size * this.level.size;
            const isFull = coveredCells.size === totalCells;

            if (allConnected && !isFull) {
                if (!this._warnedIncompleteFill) {
                    this._warnedIncompleteFill = true;
                    const pct = Math.round((coveredCells.size / totalCells) * 100);
                    this.bridge.toast(`⚡ 颜色全通！请绕路铺满剩余空格 (${pct}%)`, 'amber', 2400);
                }
                return;
            }
            if (!allConnected) {
                this._warnedIncompleteFill = false;
            }

            if (allConnected && isFull) {
                this.isWon = true;
                this.activeHint = null;
                this.victoryPulse = {
                    elapsedMs: 0,
                    duration: 750
                };
                this.audio.playVictory();
                this.bridge.vibrate([20, 40, 60]);
                this.bridge.shake(4, 160);

                // 记录已通关印记
                this.clearedLevels.add(this.currentLevelIdx);
                window.SafeStorage.set('flow_cleared_levels', Array.from(this.clearedLevels));
                this.bridge.updateMeta({
                    totalLevels: LEVELS.length,
                    clearedLevels: this.clearedLevels.size
                });

                // 生成各回路沿线高能共鸣火花
                this.level.nodes.forEach(n => {
                    const path = this.pipes.get(n.name) || [];
                    path.forEach(p => this._createGlowParticles(p.r, p.c, n.color, 10));
                });

                if (this.clearedLevels.size === LEVELS.length) {
                    this.bridge.celebrate('🏆 ALL 15 CIRCUITS CLEARED!', '全部 15 关光路大师达成');
                }

                const minStrokes = this.level.nodes.length;
                let stars = 1;
                let rating = '功德圆满';
                if (this.strokeCount <= minStrokes) {
                    stars = 3;
                    rating = '神乎其技·一笔通天';
                } else if (this.strokeCount <= minStrokes + 2) {
                    stars = 2;
                    rating = '妙手天成·游刃有余';
                } else {
                    stars = 1;
                    rating = '功德圆满·百折不挠';
                }

                const completePayload = {
                    levelIndex: this.currentLevelIdx + 1,
                    level: this.currentLevelIdx + 1,
                    totalLevels: LEVELS.length,
                    cleared: this.clearedLevels.size,
                    size: this.level.size,
                    fillPercent: 100,
                    stars: stars,
                    strokes: this.strokeCount,
                    minStrokes: minStrokes
                };
                this.bridge.saveProgress({ currentLevel: Math.min(this.currentLevelIdx + 1, LEVELS.length - 1), clearedCount: this.clearedLevels.size });
                this.bridge.emit('LEVEL_COMPLETE', completePayload);
                this.bridge.emit('ON_LEVEL_COMPLETE', completePayload);

                // 延迟 700ms 弹出结算弹窗，留足观赏全图流光贯通的震撼视觉
                clearTimeout(this._victoryTimer);
                this._victoryTimer = setTimeout(() => {
                    this._victoryTimer = null;
                    if (!this.isWon) return;
                    const textEl = document.getElementById('victory-level-text');
                    const starStr = '⭐'.repeat(stars);
                    if (textEl) {
                        textEl.innerHTML = `
                            <div style="font-size: 32px; margin-bottom: 8px; filter: drop-shadow(0 0 12px #00f0ff); letter-spacing: 6px;">${starStr}</div>
                            <div style="font-size: 15px; color: #00f0ff; font-weight: bold; margin-bottom: 12px;">[ ${rating} ]</div>
                            关卡 ${this.currentLevelIdx + 1} / ${LEVELS.length} 完美通关！全盘共鸣流光 100% 贯通！<br>
                            连线尝试: <strong>${this.strokeCount}</strong> 次 (基准笔数: ${minStrokes} 笔)
                        `;
                    }
                    document.getElementById('victory-modal')?.classList.add('active');
                }, 700);
            }
        }

        _updateUI() {
            const coveredCells = new Set();
            for (let [, path] of this.pipes) {
                path.forEach(p => coveredCells.add(`${p.r},${p.c}`));
            }
            const totalCells = this.level.size * this.level.size;
            const percent = Math.round((coveredCells.size / totalCells) * 100);

            document.getElementById('level-label-val').textContent = `${this.currentLevelIdx + 1}/${LEVELS.length}`;
            document.getElementById('fill-percent-val').textContent = `${percent}%`;
            const strokesEl = document.getElementById('strokes-val');
            if (strokesEl) {
                strokesEl.textContent = `${this.strokeCount}`;
            }

            const payload = {
                scoreType: 'levels',
                fillPercent: percent,
                level: this.currentLevelIdx + 1,
                levelIndex: this.currentLevelIdx + 1,
                cleared: this.clearedLevels.size,
                totalLevels: LEVELS.length
            };
            this.bridge.emit('SCORE_UPDATE', payload);
            this.bridge.emit('ON_SCORE_UPDATE', payload);
        }

        _createGlowParticles(r, c, color, count = 10) {
            const cx = c * this.cellSize + this.cellSize / 2;
            const cy = r * this.cellSize + this.cellSize / 2;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (Math.random() * 3.8 + 1.6) * this.dpr;
                this.particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    color: color,
                    alpha: 1,
                    size: (2.2 + Math.random() * 1.8) * this.dpr
                });
            }
        }

        _startLoop() {
            this._lastLoopTime = performance.now();
            const loop = (now) => {
                const rawDtMs = Math.min(50, Math.max(0, now - this._lastLoopTime));
                this._lastLoopTime = now;
                if (!this.isPaused) {
                    this._animTimeMs += rawDtMs;
                    const dtScale = rawDtMs / 16.6667;
                    if (this.activeHint) {
                        this.activeHint.remainingMs -= rawDtMs;
                        if (this.activeHint.remainingMs <= 0) {
                            this.activeHint = null;
                        }
                    }
                    if (this.victoryPulse) {
                        this.victoryPulse.elapsedMs += rawDtMs;
                    }
                    for (let i = this.particles.length - 1; i >= 0; i--) {
                        const p = this.particles[i];
                        p.x += p.vx * dtScale;
                        p.y += p.vy * dtScale;
                        p.alpha -= 0.03 * dtScale;
                        if (p.alpha <= 0) this.particles.splice(i, 1);
                    }
                }
                this._render(this._animTimeMs);
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        }

        _render(now = this._animTimeMs) {
            const ctx = this.ctx;
            ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

            // 1. 绘制网格底盘与回路能量格柔光底色
            const coveredSet = new Set();
            this.level.nodes.forEach(n => {
                const path = this.pipes.get(n.name) || [];
                const connected = this._isNodeConnected(n);
                if (path.length > 0) {
                    ctx.save();
                    ctx.fillStyle = n.color;
                    ctx.globalAlpha = connected ? 0.16 : 0.1;
                    path.forEach(p => {
                        coveredSet.add(`${p.r},${p.c}`);
                        ctx.fillRect(p.c * this.cellSize + 1, p.r * this.cellSize + 1, this.cellSize - 2, this.cellSize - 2);
                    });
                    ctx.restore();
                }
            });

            // 若所有颜色均已连通但仍有空格，轻脉动提示未覆盖格子
            const allConnectedNow = !this.isWon && this.level.nodes.every(n => this._isNodeConnected(n));
            const emptyPulse = allConnectedNow ? (0.14 + 0.12 * Math.sin(now * 0.008)) : 0;

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
            ctx.lineWidth = 1 * this.dpr;
            for (let r = 0; r < this.level.size; r++) {
                for (let c = 0; c < this.level.size; c++) {
                    const x = c * this.cellSize;
                    const y = r * this.cellSize;
                    if (allConnectedNow && !coveredSet.has(`${r},${c}`)) {
                        ctx.save();
                        ctx.fillStyle = `rgba(251, 191, 36, ${emptyPulse})`;
                        ctx.fillRect(x + 2, y + 2, this.cellSize - 4, this.cellSize - 4);
                        ctx.strokeStyle = `rgba(251, 191, 36, ${emptyPulse + 0.35})`;
                        ctx.lineWidth = 1.5 * this.dpr;
                        ctx.strokeRect(x + 3 * this.dpr, y + 3 * this.dpr, this.cellSize - 6 * this.dpr, this.cellSize - 6 * this.dpr);
                        ctx.restore();
                    }
                    ctx.strokeRect(x, y, this.cellSize, this.cellSize);
                }
            }

            // 1.5 绘制 💡 提示虚线脉动光轨 (持续 2.5 秒)
            if (this.activeHint) {
                const fade = this.activeHint.remainingMs < 450
                    ? Math.max(0, this.activeHint.remainingMs / 450)
                    : 1;
                const pulse = this.prefersReducedMotion ? 0.85 : (0.55 + 0.45 * Math.sin(now * 0.01));
                const path = this.activeHint.path;

                ctx.save();
                ctx.globalAlpha = fade * pulse;
                ctx.strokeStyle = this.activeHint.color;
                ctx.lineWidth = this.cellSize * 0.24;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.setLineDash([this.cellSize * 0.22, this.cellSize * 0.18]);
                ctx.lineDashOffset = this.prefersReducedMotion ? 0 : -(now * 0.06 * this.dpr);
                ctx.shadowColor = this.activeHint.color;
                ctx.shadowBlur = 16 * this.dpr;

                ctx.beginPath();
                path.forEach((p, idx) => {
                    const px = p.c * this.cellSize + this.cellSize / 2;
                    const py = p.r * this.cellSize + this.cellSize / 2;
                    if (idx === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                });
                ctx.stroke();

                // 中心高亮细虚线
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = this.cellSize * 0.07;
                ctx.shadowBlur = 0;
                ctx.stroke();
                ctx.restore();
            }

            // 2. 绘制各颜色管道 (带平滑流光管壁 + 已连通线路的流动能量光点)
            this.level.nodes.forEach((n, nodeIdx) => {
                const path = this.pipes.get(n.name) || [];
                if (path.length > 1) {
                    ctx.save();
                    ctx.strokeStyle = n.color;
                    ctx.lineWidth = this.cellSize * 0.38;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.shadowColor = n.color;
                    ctx.shadowBlur = 12 * this.dpr;

                    ctx.beginPath();
                    path.forEach((p, idx) => {
                        const px = p.c * this.cellSize + this.cellSize / 2;
                        const py = p.r * this.cellSize + this.cellSize / 2;
                        if (idx === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    });
                    ctx.stroke();

                    // 中心高光光纤内芯
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = this.cellSize * 0.12;
                    ctx.shadowBlur = 0;
                    ctx.stroke();
                    ctx.restore();

                    // 已连通完成的线路：沿管道流动的脉冲光点动画
                    if (!this.prefersReducedMotion && this._isNodeConnected(n)) {
                        const totalSegs = path.length - 1;
                        const speed = 1.9; // 每秒流动格数
                        const dotCount = Math.max(1, Math.min(3, Math.floor(totalSegs / 4) + 1));
                        for (let d = 0; d < dotCount; d++) {
                            const phase = ((now * 0.001 * speed) + nodeIdx * 0.37 + (d * totalSegs) / dotCount) % totalSegs;
                            const segIdx = Math.min(Math.floor(phase), totalSegs - 1);
                            const t = phase - segIdx;
                            const pA = path[segIdx];
                            const pB = path[segIdx + 1];
                            const fx = ((1 - t) * pA.c + t * pB.c) * this.cellSize + this.cellSize / 2;
                            const fy = ((1 - t) * pA.r + t * pB.r) * this.cellSize + this.cellSize / 2;

                            ctx.save();
                            ctx.fillStyle = '#ffffff';
                            ctx.shadowColor = n.color;
                            ctx.shadowBlur = 12 * this.dpr;
                            ctx.beginPath();
                            ctx.arc(fx, fy, this.cellSize * 0.125, 0, Math.PI * 2);
                            ctx.fill();
                            ctx.restore();
                        }
                    }
                }
            });

            // 3. 绘制节点端点（拖拽时为同色目标端点绘制动态脉冲锁定环）
            this.level.nodes.forEach(n => {
                const connected = this._isNodeConnected(n);
                const isActiveTarget = this.isDragging && this.activeColor === n.name;
                [n.p1, n.p2].forEach(p => {
                    const cx = p.c * this.cellSize + this.cellSize / 2;
                    const cy = p.r * this.cellSize + this.cellSize / 2;
                    const r = this.cellSize * 0.32;

                    ctx.save();
                    if (isActiveTarget && !this.prefersReducedMotion) {
                        const ringPhase = (now * 0.003) % 1;
                        ctx.strokeStyle = n.color;
                        ctx.globalAlpha = (1 - ringPhase) * 0.72;
                        ctx.lineWidth = 2.2 * this.dpr;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r * (1.05 + ringPhase * 0.52), 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.globalAlpha = 1;
                    } else if (connected) {
                        ctx.strokeStyle = n.color;
                        ctx.globalAlpha = 0.45;
                        ctx.lineWidth = 2 * this.dpr;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.globalAlpha = 1;
                    }

                    ctx.fillStyle = n.color;
                    ctx.shadowColor = n.color;
                    ctx.shadowBlur = (connected ? 18 : 14) * this.dpr;
                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.fill();

                    // 内部共鸣光斑
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                });
            });

            // 3.5 绘制通电流光高速贯通脉冲 (自起点沿回路向终点奔涌)
            if (this.victoryPulse) {
                const progress = Math.min(1, this.victoryPulse.elapsedMs / this.victoryPulse.duration);

                this.level.nodes.forEach(n => {
                    const path = this.pipes.get(n.name) || [];
                    if (path.length > 1) {
                        const totalSegs = path.length - 1;
                        const curFloat = progress * totalSegs;
                        const segIdx = Math.min(Math.floor(curFloat), totalSegs - 1);
                        const t = curFloat - segIdx;

                        const pA = path[segIdx];
                        const pB = path[segIdx + 1];

                        const curX = ((1 - t) * pA.c + t * pB.c) * this.cellSize + this.cellSize / 2;
                        const curY = ((1 - t) * pA.r + t * pB.r) * this.cellSize + this.cellSize / 2;

                        ctx.save();
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowColor = n.color;
                        ctx.shadowBlur = 18 * this.dpr;
                        ctx.beginPath();
                        ctx.arc(curX, curY, this.cellSize * 0.28, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = n.color;
                        ctx.lineWidth = 3 * this.dpr;
                        ctx.beginPath();
                        ctx.arc(curX, curY, this.cellSize * 0.45, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.restore();
                    }
                });
            }

            // 4. 粒子渲染
            for (let i = 0; i < this.particles.length; i++) {
                const p = this.particles[i];
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size || (3 * this.dpr), 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        window.FlowGame = new FlowGame();
    });

})(window);
