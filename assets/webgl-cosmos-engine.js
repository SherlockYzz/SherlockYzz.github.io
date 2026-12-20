/* Render off the UI thread where possible. File previews and older browsers
   keep the same renderer on the main thread with asynchronous shader linking. */
const offThread = typeof document === 'undefined';
if (offThread) {
    self.onmessage = async ({data}) => {
        const {method, args} = data;
        if (method === 'init') {
            const [canvas, view] = args;
            Object.assign(self,view);
            try {
                await startCosmos(canvas,self);
                postMessage({ready:!!self.__WEBGL_COSMOS__?.active, isWebGL2:self.__WEBGL_COSMOS__?.isWebGL2});
            } catch (err) {
                console.warn('[WebGL Cosmos] Worker renderer unavailable', err);
                postMessage({ready:false});
            }
            return;
        }
        const engine = self.__WEBGL_COSMOS__;
        if (!engine?.active) return;
        if (method === 'viewport') {
            Object.assign(self,args[0]);
            self.dispatchEvent(new Event('resize'));
            engine.renderStill();
        } else if (method === 'updateState') {
            self.sceneFrame = args[1];
            engine.updateState(args[0]);
            postMessage({received:true});
        } else if (['setMode','setPaused','triggerShockwave','renderStill'].includes(method)) {
            engine[method](...args);
        }
    };
} else {
    const source = document.currentScript.src;
    const canvas = document.getElementById('webgl-stage');
    const viewport = () => ({
        innerWidth, innerHeight, devicePixelRatio, sceneFrame: window.sceneFrame,
        initialMode: Number(document.body.dataset.visualMode) || 0,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches
    });
    function onMain(element) {
        requestAnimationFrame(() => setTimeout(() => startCosmos(element,window), 0));
    }
    function connect() {
        if (!canvas) return;
        if (location.protocol === 'file:' || !canvas.transferControlToOffscreen || !window.Worker) {
            onMain(canvas);
            return;
        }
        let worker, transferred = false, ready = false, waiting = false;
        let paused = false, mode = viewport().initialMode;
        const send = (method,...args) => worker.postMessage({method,args});
        const resize = () => send('viewport',viewport());
        function fallback() {
            if (!worker && transferred) return;
            worker?.terminate();
            worker = null;
            window.removeEventListener('resize',resize);
            if (ready) window.dispatchEvent(new Event('cosmos-reset'));
            window.__WEBGL_COSMOS__ = {active:false};
            const replacement = transferred ? canvas.cloneNode(false) : canvas;
            if (transferred) canvas.replaceWith(replacement);
            onMain(replacement);
        }
        try {
            worker = new Worker(source);
            worker.onerror = fallback;
            worker.onmessage = ({data}) => {
                if (data.received) { waiting = false; return; }
                if (!data.ready) { fallback(); return; }
                ready = true;
                window.__WEBGL_COSMOS__ = {
                    active:true, isWebGL2:data.isWebGL2, threaded:true,
                    getMode:() => mode,
                    isPaused:() => paused,
                    setMode(value) { mode = value; send('setMode',value); },
                    setPaused(value) { paused = value; send('setPaused',value); },
                    triggerShockwave(...args) { send('triggerShockwave',...args); },
                    renderStill() { resize(); },
                    updateState(patch) {
                        // Never build up a queue of stale pointer positions on slow GPUs.
                        if (waiting && !paused) return;
                        waiting = true;
                        send('updateState',patch,window.sceneFrame);
                    }
                };
                window.addEventListener('resize',resize,{passive:true});
                resize();
                window.dispatchEvent(new Event('cosmos-ready'));
            };
            const surface = canvas.transferControlToOffscreen();
            transferred = true;
            worker.postMessage({method:'init',args:[surface,viewport()]},[surface]);
        } catch { fallback(); }
    }
    // Give the lightweight scene and controls the first paint.
    requestAnimationFrame(() => requestAnimationFrame(connect));
}

async function startCosmos(canvas,env) {
    'use strict';
    const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false
    }) || canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance'
    });

    if (!gl) {
        env.__WEBGL_COSMOS__ = { active: false };
        return;
    }

    const isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);

    const VERT_SRC = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
            vUv = aPos * 0.5 + 0.5;
            gl_Position = vec4(aPos, 0.0, 1.0);
        }
    `;

    const FRAG_SRC = `
        precision highp float;

        varying vec2 vUv;

        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uModeA;
        uniform int uSteps;
        uniform float uMix;
        uniform vec2 uRot;
        uniform vec2 uMouse;
        uniform float uCharge;
        uniform float uBass;
        uniform float uMid;
        uniform float uScroll;
        uniform float uShake;
        uniform vec2 uShockPos;
        uniform float uShockTime;
        uniform float uShockPower;
        uniform vec2 uCenter;
        uniform float uSpan;
        uniform float uZoom;

        #define PI 3.14159265359

        float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
            for (int i = 0; i < 4; i++) {
                v += a * noise2(p);
                p = rot * p * 2.04 + vec2(1.7, 9.2);
                a *= 0.5;
            }
            return v;
        }

        mat2 rot2(float a) {
            float s = sin(a);
            float c = cos(a);
            return mat2(c, -s, s, c);
        }

        float sdOctahedron(vec3 p, float s) {
            p = abs(p);
            return (p.x + p.y + p.z - s) * 0.57735027;
        }

        float sdTorus(vec3 p, vec2 t) {
            vec2 q = vec2(length(p.xz) - t.x, p.y);
            return length(q) - t.y;
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        vec3 acesToneMap(vec3 x) {
            float a = 2.51;
            float b = 0.03;
            float c = 2.43;
            float d = 0.59;
            float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        // 深空星云背景
        vec3 renderCosmicBackdrop(vec2 uv, float t, float scrollNorm) {
            vec2 starUv = uv * 2.3 + vec2(uRot.y * 0.22, -uRot.x * 0.22 - scrollNorm * 0.28);
            float n1 = fbm(starUv + t * 0.04);
            float n2 = fbm(starUv * 1.9 - t * 0.05 + vec2(n1 * 1.6));

            vec3 col = vec3(0.011, 0.017, 0.036);
            col += vec3(0.0, 0.28, 0.44) * pow(n1, 2.2) * 0.55;
            col += vec3(0.42, 0.12, 0.62) * pow(n2, 2.3) * 0.50;
            col += vec3(0.68, 0.20, 0.34) * pow(max(0.0, n1 * n2), 2.0) * 0.34;

            // 双层闪烁星空
            for (int l = 0; l < 2; l++) {
                float fl = float(l);
                vec2 grid = uv * (18.0 + fl * 16.0) + uRot * (0.6 + fl * 0.45);
                vec2 id = floor(grid);
                vec2 gv = fract(grid) - 0.5;
                float rnd = hash21(id + fl * 31.7);
                if (rnd > 0.84) {
                    vec2 offset = (vec2(rnd, fract(rnd * 37.0)) - 0.5) * 0.65;
                    float d = length(gv - offset);
                    float twinkle = 0.55 + 0.45 * sin(t * (2.2 + rnd * 4.5) + rnd * 23.0);
                    float star = (0.0045 / (d * d + 0.004)) * twinkle;
                    vec3 sCol = mix(vec3(0.0, 0.94, 1.0), vec3(1.0, 0.55, 0.72), fract(rnd * 13.7));
                    col += sCol * min(star, 1.8) * (0.45 - fl * 0.14);
                }
            }
            return col;
        }

        // ==================== 模式 0：量子引力晶核 + 三重陀螺仪戴森环 + 黑洞吸积盘 ====================
        float mapCore(vec3 p, float t, float beatScale) {
            vec3 cp = p;
            cp.xy *= rot2(t * 0.62);
            cp.yz *= rot2(t * 0.48);
            float dCrystal = sdOctahedron(cp, 0.70 * beatScale);
            dCrystal -= 0.008 * sin(cp.x * 11.0 + t * 2.5) * sin(cp.y * 11.0 - t * 2.0);
            float dSphere = length(cp) - 0.32 * beatScale;
            dCrystal = smin(dCrystal, dSphere, 0.16);

            vec3 r1 = p; r1.xy *= rot2(0.55 + t * 0.45); r1.yz *= rot2(0.35);
            float dR1 = sdTorus(r1, vec2(1.02 * beatScale, 0.035));

            vec3 r2 = p; r2.yz *= rot2(-0.65 - t * 0.38); r2.xz *= rot2(0.45);
            float dR2 = sdTorus(r2, vec2(1.26 * beatScale, 0.026));

            vec3 r3 = p; r3.xz *= rot2(t * 0.31); r3.xy *= rot2(1.18);
            float dR3 = sdTorus(r3, vec2(1.48 * beatScale, 0.015));

            return min(dCrystal, min(dR1, min(dR2, dR3)));
        }

        vec3 calcCoreNormal(vec3 p, float t, float beatScale) {
            vec2 e = vec2(0.004, 0.0);
            return normalize(vec3(
                mapCore(p + e.xyy, t, beatScale) - mapCore(p - e.xyy, t, beatScale),
                mapCore(p + e.yxy, t, beatScale) - mapCore(p - e.yxy, t, beatScale),
                mapCore(p + e.yyx, t, beatScale) - mapCore(p - e.yyx, t, beatScale)
            ));
        }

        vec3 renderMode0(vec2 p, float t, float scrollNorm) {
            vec3 col = renderCosmicBackdrop(p * .68, t, scrollNorm) * vec3(.55,.46,.70);
            col += vec3(.09,.014,.106) * exp(-length(p-vec2(.42,.04))*1.4);
            if (length(p) > 2.2) return col;

            vec2 q = p;

            vec2 mDelta = p - uMouse;
            float mDist = length(mDelta) + 0.001;
            if (uCharge > 0.01) {
                float pull = uCharge * 0.22 / (mDist * mDist + 0.07);
                q -= normalize(mDelta) * min(pull, 0.45);
            }

            vec3 ro = vec3(0.0, 0.0, (-3.45 + uBass * 0.25) / clamp(uZoom, 0.72, 1.45));
            vec3 rd = normalize(vec3(q, 1.55));
            mat2 ry = rot2(uRot.y * 1.15 + t * 0.16);
            mat2 rx = rot2(uRot.x * 0.95);

            float beatScale = 1.0 + uBass * 0.22 + uCharge * 0.15;
            vec3 glowAccum = vec3(0.0);
            float distAcc = 0.0;
            bool hit = false;

            for (int i = 0; i < 42; i++) {
                if (i >= uSteps) break;
                vec3 pos = ro + rd * distAcc;
                pos.xz *= ry;
                pos.yz *= rx;

                float d = mapCore(pos, t, beatScale);

                // 紧贴三维表面的体积泛光累积
                vec3 cp = pos;
                cp.xy *= rot2(t * 0.62); cp.yz *= rot2(t * 0.48);
                float dC = sdOctahedron(cp, 0.70 * beatScale);
                float gCore = 0.022 / (abs(dC) + 0.036);
                float gRing = 0.015 / (abs(d) + 0.022);

                glowAccum += vec3(0.0, 0.95, 1.0) * (gCore * 0.55 + gRing * 0.72);
                glowAccum += vec3(0.66, 0.33, 0.98) * (gRing * 0.55 + gCore * 0.3);
                glowAccum += vec3(1.0, 0.44, 0.58) * (gRing * 0.35 + gCore * 0.25 * (0.4 + uMid));

                if (d < 0.004) {
                    hit = true;
                    break;
                }
                if (distAcc > 6.8) break;
                distAcc += max(d * 0.82, 0.009);
            }

            if (hit) {
                vec3 pos = ro + rd * distAcc;
                pos.xz *= ry;
                pos.yz *= rx;
                vec3 nor = calcCoreNormal(pos, t, beatScale);
                vec3 viewDir = -rd;
                viewDir.xz *= ry;
                viewDir.yz *= rx;
                float fresnel = pow(1.0 - max(dot(nor, viewDir), 0.0), 2.8);
                float spec = pow(max(dot(reflect(-viewDir, nor), normalize(vec3(0.6, 0.8, -0.5))), 0.0), 24.0);

                vec3 reflection = reflect(-viewDir, nor);
                vec3 ice = vec3(.10,.93,1.);
                vec3 rose = vec3(1.,.17,.52);
                float az = atan(pos.y,pos.x);
                float radius = length(pos);
                vec3 spectrum = mix(ice, rose, smoothstep(-.7,.8,reflection.x + sin(az*2.+t)*.35));
                float strip = pow(abs(sin(reflection.y*3.6+reflection.x*1.7+t*.42)),18.);
                if(radius < .83*beatScale) {
                    vec3 facet = pos;
                    facet.xy *= rot2(t * .62); facet.yz *= rot2(t * .48);
                    vec3 nf = abs(facet);
                    float edges = min(nf.x,min(nf.y,nf.z));
                    float cut = exp(-edges*90.);
                    float facetLine = exp(-abs(edges-.046)*240.);
                    float spectral = .5+.5*sin(7.*dot(facet,reflection)+t*.95);
                    vec3 gem = mix(vec3(.055,.015,.16),spectrum,.12+.64*spectral*spectral);
                    gem += mix(rose,ice,reflection.z*.5+.5)*(.4*fresnel+.21*strip);
                    gem += vec3(.94,.99,1.)*(cut*1.15 + .24*facetLine + spec*.9);
                    col = gem + vec3(.25,.07,.28)*exp(-length(q)*5.);
                } else {
                    float run = pow(.5+.5*cos(az*3.+radius*4.-t*2.),6.);
                    vec3 tint = mix(ice, rose, smoothstep(-.6,.6,sin(radius*11.+az+t*.56)));
                    col = mix(vec3(.045,.025,.155),tint, .23+.62*fresnel)
                         + spectrum*(strip*.85+run*.7)+vec3(1.)*(spec+pow(fresnel,5.)*.68);
                }
            }

            // 倾斜相对论吸积盘光环
            vec2 diskUv = q;
            diskUv *= rot2(-0.24 + uRot.y * 0.25);
            diskUv.y *= 2.7 + sin(uRot.x + t*.34)*.8;
            float rDisk = length(diskUv);
            float diskSpiral = sin(rDisk * 18.0 - t * 3.8 + atan(diskUv.y, diskUv.x) * 4.0) * 0.5 + 0.5;
            float diskOffset = rDisk - 1.15*beatScale;
            float diskMask = exp(-abs(diskOffset)*9.)*(.06+.22*diskSpiral) + exp(-abs(diskOffset)*98.)*.38;
            diskMask *= (hit && diskUv.y > 0.) ? .08 : 1.;
            vec3 diskCol = mix(vec3(0.0, 0.94, 1.0), vec3(1.0, 0.46, 0.58), smoothstep(0.7, 1.5, rDisk));

            col += glowAccum * (0.016 + uBass * 0.008);
            col += diskCol * diskMask * (0.62 + uBass * 0.28);
            col += vec3(0.08, 0.55, 0.75) * exp(-length(q) * 2.0) * 0.16;
            return col;
        }

        // ==================== 模式 1：赛博网格视界 + 切片全息日蚀 ====================
        vec3 renderMode1(vec2 p, float t, float scrollNorm) {
            vec3 col = vec3(0.014, 0.012, 0.038);

            float horizon = -0.06 - uRot.x * 0.35 - scrollNorm * 0.08;
            vec2 q = p - vec2(sin(uRot.y)*.48, horizon);
            col += renderCosmicBackdrop(p * .76,t,scrollNorm)*.58;
            col += vec3(.54,.064,.16)*exp(-abs(q.y)*5.-abs(q.x)*.96);

            // 赛博日蚀巨日
            vec2 sunPos = q - vec2(0.0, 0.28);
            float sunDist = length(sunPos);
            float sunDisc = 1.0 - smoothstep(.447 + uBass*.04,.455 + uBass*.04,sunDist);
            float scanSlit = smoothstep(0.15, 0.78, sin(sunPos.y * 54.0 - t * 3.2) * 0.5 + 0.5);
            float sunBody = sunDisc * mix(0.25, 1.0, smoothstep(-0.22, 0.25, sunPos.y)) * mix(1.0, scanSlit, step(sunPos.y, 0.18));
            vec3 sunGrad = mix(vec3(1.0, 0.2, 0.52), vec3(1.0, 0.78, 0.22), clamp(sunPos.y * 1.9 + 0.45, 0.0, 1.0));
            sunGrad = mix(sunGrad, vec3(0.0, 0.94, 1.0), smoothstep(0.12, 0.42, sunPos.y) * 0.08);
            col += sunGrad * sunBody * 1.05;
            col += vec3(1.0, 0.35, 0.65) * exp(-abs(sunDist - 0.46) * 14.0) * (0.72 + uBass * 0.35);

            // 环绕巨日的斜向星轨光环
            vec2 ringUv = sunPos * rot2(-0.35);
            ringUv.y *= 3.4;
            float rOrb = abs(length(ringUv) - 0.64);
            col += vec3(0.0, 0.94, 1.0) * exp(-rOrb * 34.0) * 0.85;

            // 上下双层无限起伏透视电网
            for(int j=0;j<3;j++){
                float k=float(j);
                float f=(q.x+.32*sin(uRot.y)+t*.036)*(3.+k*.6);
                float ridge=(.20+.105*sin(f*2.+k)+.052*sin(f*5.3)+.018*sin(f*14.))*(1.-k*.25)*smoothstep(.12,.85,abs(q.x));
                if(q.y>0. && q.y<ridge) col = mix(vec3(.084,.023,.17),vec3(.018,.009,.046),k*.41)+vec3(.45,.09,.26)*exp(-abs(q.y-ridge)*96.);
            }
            float absY = abs(q.y);
            if (absY > 0.01) {
                float isCeil = step(0.0, q.y);
                float depth = (0.58 * clamp(uZoom, 0.75, 1.4)) / (absY + 0.012);
                float terrainWave = sin(q.x * 3.4 + t * 1.7) * 0.045 * (1.0 - isCeil);
                vec2 gridUv = vec2(q.x * depth * 1.45, depth * 1.9 + t * 2.8 + terrainWave * 5.0);

                vec2 gv = abs(fract(gridUv - 0.5) - 0.5);
                float lineW = clamp(.007 + depth * .007,.011,.09);
                float gx = 1.0 - smoothstep(0.0, lineW, gv.x);
                float gz = 1.0 - smoothstep(0.0, lineW, gv.y);
                float gridLine = max(gx, gz);

                float pulse = smoothstep(0.91, 1.0, sin(gridUv.y * 0.68 - t * 5.2)) * gz;
                float fog = exp(-depth * 0.21);

                vec3 floorCol = mix(vec3(0.0, 0.94, 1.0), vec3(0.68, 0.32, 1.0), 0.35 + 0.3 * sin(gridUv.x * 0.35));
                vec3 ceilCol = mix(vec3(1.0, 0.32, 0.62), vec3(0.62, 0.3, 1.0), 0.4);
                col += mix(floorCol, ceilCol, isCeil) * gridLine * fog * (1.15 + uBass * 0.3) * mix(1.,.095,isCeil);
                col += vec3(1.0) * pulse * fog * .6 * (1.-isCeil);
            }

            col += vec3(0.0, 0.94, 1.0) * exp(-absY * 65.0) * (.65 + uBass * .35);
            return col;
        }

        // ==================== 模式 2：微分拓扑 · 莫比乌斯流形（精确 UV 参数坐标网 + 4π 单侧测地光波） ====================
        // The trefoil is rendered from a 3D centreline in the foreground.
        vec3 renderMode2(vec2 p, float t, float scrollNorm) {
            float r = length(p);
            float a = atan(p.y,p.x+.0001);
            vec2 s = p * .71 + vec2(sin(uRot.y),uRot.x)*.14;
            vec3 col = renderCosmicBackdrop(s,t,scrollNorm)*.63;
            vec3 tint=mix(vec3(.07,.45,.82),vec3(.99,.09,.51),.5+.5*sin(a*2.+t*.52));
            col += tint*.152*exp(-r*r*1.5);
            float warp=.084*sin(a*3.+t*1.14)+.066*cos(a*2.-t*1.57);
            float halo=r-.78-warp;
            col+=tint*(.085*exp(-abs(halo)*6.)+.19*exp(-abs(halo)*160.));
            float arc=pow(.5+.5*cos(100.*(r+warp*.51)+t*3.),12.);
            col+=tint*arc*.10*exp(-abs(halo-.08)*9.);
            return col;
        }

        vec3 renderMode3(vec2 p, float t, float scrollNorm) {
            vec2 q = p + vec2(sin(uRot.y)*.09,-uRot.x*.085);
            vec3 col = vec3(0.008, 0.022, 0.028);

            float field = fbm(q * 3.0 + vec2(0.0, t * 0.32 + scrollNorm * 0.45));
            col += vec3(0.0, 0.35, 0.25) * pow(field, 1.9) * 0.68;
            col += vec3(0.0, 0.55, 0.65) * exp(-length(q) * 1.35) * 0.35;

            // 六边形全息电路蜂窝
            vec2 hUv = q * (8.5 / clamp(uZoom, 0.75, 1.4));
            vec2 r = vec2(1.0, 1.7320508);
            vec2 h = r * 0.5;
            vec2 a = mod(hUv, r) - h;
            vec2 b = mod(hUv - h, r) - h;
            vec2 gv = dot(a, a) < dot(b, b) ? a : b;
            float hexDist = max(abs(gv.x), dot(abs(gv), normalize(vec2(1.0, 1.7320508))));
            float hexLine = smoothstep(0.455, 0.495, hexDist);

            // 雷达同心扫描冲击波
            float radar = pow(0.5 + 0.5 * sin(length(q) * 9.0 - t * 3.5), 6.0);
            col += vec3(0.06, 0.96, 0.68) * hexLine * (0.09 + 0.28 * radar + uBass * 0.22);
            col += vec3(0.0, 0.92, 1.0) * radar * exp(-length(q) * 0.9) * 0.22;

            float r0 = length(q);
            float sphere = .625 + uBass*.03;
            if(r0<sphere){
                vec3 n = vec3(q,sqrt(max(0.,sphere*sphere-r0*r0)))/sphere;
                float rim = pow(1.-n.z,2.);
                n.yz *= rot2(uRot.x);
                n.xz *= rot2(uRot.y+t*.23);
                vec2 tile = vec2(atan(n.z,n.x),asin(n.y))/PI;
                vec2 wires = abs(fract(tile*vec2(24.,16.))-0.5);
                float mesh = smoothstep(.455,.5,max(wires.x,wires.y));
                float trace = pow(.5+.5*cos(tile.y*8.0+t*2.8),24.);
                float bit = step(.61,hash21(floor(tile*vec2(24.,16.))));
                col = col*.19 + vec3(.06,1.,.76)*(.032 + mesh*.24+bit*.12+trace*.31+rim*1.25);
            }
            col += vec3(.25,1.,.79)*(exp(-abs(r0-sphere)*76.)*.97 + exp(-abs(r0-.69)*256.)*.36);
            float scan = 0.9 + 0.1 * sin(vUv.y * uResolution.y * 0.5);
            return col * scan;
        }

        // ==================== 模式 4：超维星轨跃迁虫洞 (Hyperspace Stargate) ====================
        // Radial star lanes & the gravitational lens of a travelling nacre disc.
        vec3 renderMode4(vec2 p, float t, float scrollNorm) {
            vec2 q=p-vec2(.44*sin(uRot.y),-.32*uRot.x-.12*scrollNorm);
            float r=length(q)+.0002;
            float a=atan(q.y,q.x+.0001);
            float ring=.258+.022*sin(t*2.)+.065*uCharge+.05*uBass;
            float fly=t*1.25+.15*sin(t*2.6);
            float z=1./(r+.08);
            vec3 ice=vec3(.22,.57,1.);
            vec3 rose=vec3(1.,.22,.48);
            vec3 fire=vec3(1.,.61,.22);
            vec3 col=renderCosmicBackdrop(q*(.8+.045*sin(t)),t,scrollNorm)*.49;
            float phi=a+z*.22+.09*sin(t*.43);
            vec2 uv=vec2(cos(phi),sin(phi));
            float fog=fbm(uv*3.6+vec2(z*.8+fly*.34,.21*fly));
            vec3 light=mix(ice,rose,.5+.5*sin(a*2.-t*.47+fog*4.));
            col+=light*pow(fog,2.7)*.83;
            for(int i=0;i<3;i++){
                float f=float(i);
                float section=(a+PI)*(.5/PI);
                float lane=section*(123.+f*87.) + f*12. + .032*sin(z*.3+t+f*2.);
                float seed=hash21(vec2(floor(lane),f*37.));
                float line=abs(fract(lane)-.5);
                float path=fract((z*.53+fly*(.63+seed*.45)+seed*23.)*(.54+.36*f));
                float tail=exp(-path*(4.+seed*10.))*smoothstep(0.,.019,path);
                float beam=exp(-line*(12.+f*6.));
                vec3 beamColor=mix(ice,vec3(1.,.55,.38),step(.48,seed));
                col+=beamColor*beam*tail*1.65*smoothstep(.3,.66,seed)*smoothstep(.29,.71,r);
            }
            // A tilted disk bent above and below the event horizon.
            vec2 h=q;
            h*=rot2(-.31 + sin(t*.60)*.21 + .3*sin(uRot.y));
            float lens=exp(-abs(h.x*h.x)/(ring*ring*2.35));
            float bend=.57*ring*lens;
            float hi=abs(h.y-bend);
            float e=length(vec2(h.x,hi*4.));
            float dir=atan(h.y-bend,h.x+1.e-5);
            float swirl=e*36.+3.*sin(dir*2.+t*1.4)+.4*sin(e*42.+dir*4.-t*2.)-t*6.;
            float grain=.36+.36*cos(swirl)+.24*cos(swirl*2.7+dir*6.-t*4.);
            vec3 gold=mix(fire,vec3(1.,.22,.38),smoothstep(-.78,.64,h.x));
            float disk=(.41+.84*grain)*exp(-e*1.30);
            float peak=exp(-hi*43.)*(.71+.26*cos(e*14.-t*4.+dir*4.))*exp(-abs(h.x));
            col += gold*disk*1.64 + vec3(1.,.76,.52)*peak*2.45;
            float rim=abs(r-ring);
            float roll=.5+.5*cos(a*5.+r*13.-t*3.);
            col += mix(fire,ice,.5+.5*sin(a-t*.33))*exp(-rim*9.)*(.82+.44*roll);
            col *= smoothstep(ring-.05,ring+.014,r);
            col += mix(vec3(1.,.91,.68),vec3(.9,.58,1.),roll)*exp(-rim*149.)*2.95;
            col += light*(.47+.53*roll)*exp(-abs(r-ring*.886)*240.)*.74;
            col+=ice*exp(-abs(r-.71-.07*sin(a*3.-t)-.08*cos(t*3.))*81.)*pow(roll,3.)*.54;
            return col;
        }

        vec3 evalMode(float modeIdx, vec2 p, float t, float scrollNorm) {
            if (modeIdx < 0.5) return renderMode0(p, t, scrollNorm);
            if (modeIdx < 1.5) return renderMode1(p, t, scrollNorm);
            if (modeIdx < 2.5) return renderMode2(p, t, scrollNorm);
            if (modeIdx < 3.5) return renderMode3(p, t, scrollNorm);
            if (modeIdx < 4.5) return renderMode4(p, t, scrollNorm);
            vec2 xy = p + vec2(0.08*sin(uRot.y), uRot.x * .12);
            vec2 cell = abs(fract(xy*3.0)-.5);
            float grid = smoothstep(.485,.50,max(cell.x,cell.y));
            return vec3(.016,.009,.026) + renderCosmicBackdrop(p * .52,t,scrollNorm)*.16
                + vec3(.12,.025,.075)*exp(-dot(xy,xy)*.86)
                + vec3(.025,.015,.025)*grid;
        }

        void main() {
            vec2 uv = vUv;
            float aspect = uResolution.x / max(uResolution.y, 1.0);

            float shockAge = uTime - uShockTime;
            vec2 shockOffset = vec2(0.0);
            float shockRingGlow = 0.0;
            if (shockAge > 0.0 && shockAge < 2.2) {
                vec2 toShock = (uv - uShockPos);
                toShock.x *= aspect;
                float sd = length(toShock);
                float waveRadius = shockAge * 1.45;
                float ringMask = exp(-abs(sd - waveRadius) * 18.0) * (1.0 - shockAge / 2.2);
                vec2 dir = sd > 0.001 ? toShock / sd : vec2(0.0);
                shockOffset = dir * ringMask * 0.026 * uShockPower;
                shockRingGlow = ringMask * 0.55 * uShockPower;
            }

            vec2 shakeJit = vec2(sin(uTime * 57.0), cos(uTime * 63.0)) * uShake * 0.003;
            vec2 displacedUv = uv - shockOffset + shakeJit;
            vec2 p = (displacedUv - uCenter) * vec2(aspect, 1.0) * 2.0 / uSpan;

            vec3 col = evalMode(uModeA, p, uTime, uScroll);

            col += mix(vec3(0.0, 0.94, 1.0), vec3(1.0, 0.46, 0.58), 0.5) * shockRingGlow;

            if (uCharge > 0.02) {
                float mDist = length(p - uMouse);
                float singGlow = exp(-mDist * 4.8) * uCharge;
                col += mix(vec3(0.0, 0.94, 1.0), vec3(1.0, 0.45, 0.6), 0.5) * singGlow * 1.05;
            }

            float vig = 1.0 - dot(uv - 0.5, uv - 0.5) * 0.55;
            col *= clamp(vig, 0.5, 1.0);

            col = acesToneMap(col);
            col += (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) / 255.0;

            gl_FragColor = vec4(col, uMix);
        }
    `;

    function compileShader(type, src) {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
    }

    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
        env.__WEBGL_COSMOS__ = { active: false };
        return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (parallel) {
        // Querying LINK_STATUS too early forces a synchronous wait on the driver.
        while (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
            if (gl.isContextLost()) return;
            await new Promise(resolve => setTimeout(resolve, 24));
        }
    }

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('[WebGL Cosmos] Program link error:', gl.getProgramInfoLog(program));
        env.__WEBGL_COSMOS__ = { active: false };
        return;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.useProgram(program);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1
    ]), gl.STATIC_DRAW);

    const aPosLoc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
        uResolution: gl.getUniformLocation(program, 'uResolution'),
        uTime: gl.getUniformLocation(program, 'uTime'),
        uModeA: gl.getUniformLocation(program, 'uModeA'),
        uSteps: gl.getUniformLocation(program, 'uSteps'),
        uMix: gl.getUniformLocation(program, 'uMix'),
        uRot: gl.getUniformLocation(program, 'uRot'),
        uMouse: gl.getUniformLocation(program, 'uMouse'),
        uCharge: gl.getUniformLocation(program, 'uCharge'),
        uBass: gl.getUniformLocation(program, 'uBass'),
        uMid: gl.getUniformLocation(program, 'uMid'),
        uScroll: gl.getUniformLocation(program, 'uScroll'),
        uShake: gl.getUniformLocation(program, 'uShake'),
        uShockPos: gl.getUniformLocation(program, 'uShockPos'),
        uShockTime: gl.getUniformLocation(program, 'uShockTime'),
        uShockPower: gl.getUniformLocation(program, 'uShockPower'),
        uCenter: gl.getUniformLocation(program, 'uCenter'),
        uSpan: gl.getUniformLocation(program, 'uSpan'),
        uZoom: gl.getUniformLocation(program, 'uZoom')
    };

    const state = {
        active: true,
        isWebGL2: isWebGL2,
        paused: false,
        contextLost: false,
        modeA: offThread ? env.initialMode : Number(document.body.dataset.visualMode) || 0,
        modeB: offThread ? env.initialMode : Number(document.body.dataset.visualMode) || 0,
        mix: 0,
        transitionStart: 0,
        transitionDuration: 550,
        rotX: 0.2,
        rotY: 0.3,
        mouseX: env.innerWidth * 0.5,
        mouseY: env.innerHeight * 0.5,
        charge: 0,
        bass: 0,
        mid: 0,
        scroll: 0,
        shake: 0,
        shockX: 0.5,
        shockY: 0.5,
        shockTime: -10,
        shockPower: 0,
        zoom: 1.0,
        renderScale: 1.0
    };

    let width = env.innerWidth;
    let height = env.innerHeight;
    let rafId = 0;
    const startClock = performance.now();
    let lastTick = startClock;
    let avgFrameMs = 16.6, nextAdjust = 500;

    function resize() {
        width = env.innerWidth;
        height = env.innerHeight;
        const baseDpr = width <= 768 ? 1.0 : Math.min(env.devicePixelRatio || 1, 1.35);
        const effDpr = Math.min(baseDpr, Math.sqrt(2000000 / Math.max(1,width*height))) * state.renderScale;
        const w = Math.max(1, Math.floor(width * effDpr));
        const h = Math.max(1, Math.floor(height * effDpr));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    env.addEventListener('resize', resize, { passive: true });
    resize();

    function drawFrame(now) {
        if (state.paused || state.contextLost) {
            rafId = 0;
            return;
        }
        rafId = requestAnimationFrame(drawFrame);

        const dt = now - lastTick;
        lastTick = now;

        if (dt > 0 && dt < 200) {
            avgFrameMs = avgFrameMs * 0.92 + dt * 0.08;
            // Avoid reallocating full-size GPU buffers on consecutive frames.
            if (now > nextAdjust && state.modeA === state.modeB) {
                const scale = state.renderScale;
                if (avgFrameMs > 22) state.renderScale = Math.max(0.55, scale - 0.15);
                else if (avgFrameMs < 17.5) state.renderScale = Math.min(1, scale + 0.05);
                if (scale !== state.renderScale) {
                    nextAdjust = now + (state.renderScale > scale ? 3400 : 1100);
                    resize();
                }
            }
        }

        const elapsed = (now - startClock) * 0.001;

        if (state.modeA !== state.modeB) {
            const progress = Math.min(1.0, (now - state.transitionStart) / state.transitionDuration);
            state.mix = progress;
            if (progress >= 1.0) {
                state.modeA = state.modeB;
                state.mix = 0;
            }
        }

        const aspect = width / Math.max(height, 1);
        const frame = env.sceneFrame || { x: width * .72, y: height * .44, span: height * .7 };
        const normMouseX = 2 * (state.mouseX - frame.x) / frame.span;
        const normMouseY = 2 * (frame.y - state.mouseY) / frame.span;

        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, elapsed);
        gl.uniform1f(uniforms.uModeA, state.modeA);
        gl.uniform1i(uniforms.uSteps, 42);
        gl.uniform1f(uniforms.uMix, 1.0);
        gl.uniform2f(uniforms.uRot, state.rotX, state.rotY);
        gl.uniform2f(uniforms.uMouse, normMouseX, normMouseY);
        gl.uniform1f(uniforms.uCharge, state.charge);
        gl.uniform1f(uniforms.uBass, state.bass);
        gl.uniform1f(uniforms.uMid, state.mid);
        gl.uniform1f(uniforms.uScroll, state.scroll);
        gl.uniform1f(uniforms.uShake, state.shake);
        gl.uniform2f(uniforms.uShockPos, state.shockX, state.shockY);
        gl.uniform1f(uniforms.uShockTime, state.shockTime);
        gl.uniform1f(uniforms.uShockPower, state.shockPower);
        gl.uniform2f(uniforms.uCenter, frame.x / width, 1.0 - frame.y / height);
        gl.uniform1f(uniforms.uSpan, frame.span / height);
        gl.uniform1f(uniforms.uZoom, state.zoom);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        // Reuse one shader during crossfades, avoiding a second copy of every scene in the program.
        if (state.modeA !== state.modeB && state.mix > 0) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(uniforms.uModeA, state.modeB);
            gl.uniform1f(uniforms.uMix, state.mix * state.mix * (3 - 2 * state.mix));
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            gl.disable(gl.BLEND);
        }
    }

    function ensureLoop() {
        if (!state.paused && !state.contextLost && !rafId) {
            lastTick = performance.now();
            rafId = requestAnimationFrame(drawFrame);
        }
    }

    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        state.contextLost = true;
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    });

    canvas.addEventListener('webglcontextrestored', () => {
        state.contextLost = false;
        ensureLoop();
    });

    const reducedMotionQuery = env.matchMedia && env.matchMedia('(prefers-reduced-motion: reduce)');
    if (offThread ? env.reduced : reducedMotionQuery?.matches) {
        state.paused = true;
        drawFrame(performance.now());
    } else {
        ensureLoop();
    }

    env.__WEBGL_COSMOS__ = {
        active: true,
        isWebGL2: isWebGL2,
        getMode() {
            return state.modeB;
        },
        renderStill() {
            if (!state.paused || state.contextLost) return;
            state.modeA = state.modeB;
            state.mix = 0;
            state.paused = false;
            drawFrame(performance.now());
            state.paused = true;
            cancelAnimationFrame(rafId);
            rafId = 0;
        },
        setMode(index) {
            const target = Math.max(0, Math.min(5, Number(index) || 0));
            if (target === state.modeB && state.modeA === target) return;
            state.modeA = state.modeB;
            state.modeB = target;
            state.mix = 0;
            state.transitionStart = performance.now();
            if (state.paused) this.renderStill();
        },
        triggerShockwave(clientX, clientY, power = 1.0) {
            state.shockX = Math.max(0, Math.min(1, clientX / Math.max(width, 1)));
            state.shockY = Math.max(0, Math.min(1, 1.0 - clientY / Math.max(height, 1)));
            state.shockTime = (performance.now() - startClock) * 0.001;
            state.shockPower = Math.max(0.4, Math.min(2.2, power));
        },
        updateState(patch) {
            if (!patch) return;
            if (typeof patch.rotX === 'number') state.rotX = patch.rotX;
            if (typeof patch.rotY === 'number') state.rotY = patch.rotY;
            if (typeof patch.mouseX === 'number') state.mouseX = patch.mouseX;
            if (typeof patch.mouseY === 'number') state.mouseY = patch.mouseY;
            if (typeof patch.charge === 'number') state.charge = patch.charge;
            if (typeof patch.bass === 'number') state.bass = patch.bass;
            if (typeof patch.mid === 'number') state.mid = patch.mid;
            if (typeof patch.scroll === 'number') state.scroll = patch.scroll;
            if (typeof patch.shake === 'number') state.shake = patch.shake;
            if (typeof patch.zoom === 'number') state.zoom = patch.zoom;
        },
        setPaused(paused) {
            state.paused = !!paused;
            if (state.paused && rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            } else if (!state.paused) {
                ensureLoop();
            }
        },
        isPaused() {
            return state.paused;
        }
    };
    if (!offThread) env.dispatchEvent(new Event('cosmos-ready'));
}
