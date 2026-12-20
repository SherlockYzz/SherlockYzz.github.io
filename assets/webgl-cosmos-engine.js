/* Render off the UI thread where possible. File previews and older browsers
   keep the same renderer on the main thread with asynchronous per-scene shader linking.
   V4.0: Per-scene shader splitting (compile active scene first, lazy background compile others)
   for rapid cold-start readiness + upgraded 6-scene visuals. */
const offThread = typeof document === 'undefined';
if (offThread) {
    self.onmessage = async ({data}) => {
        const {method, args} = data;
        if (method === 'init') {
            const [canvas, view] = args;
            Object.assign(self, view);
            try {
                await startCosmos(canvas, self);
                postMessage({ready: !!self.__WEBGL_COSMOS__?.active, isWebGL2: self.__WEBGL_COSMOS__?.isWebGL2});
            } catch (err) {
                console.warn('[WebGL Cosmos] Worker renderer unavailable', err);
                postMessage({ready: false});
            }
            return;
        }
        const engine = self.__WEBGL_COSMOS__;
        if (!engine?.active) return;
        if (method === 'viewport') {
            Object.assign(self, args[0]);
            self.dispatchEvent(new Event('resize'));
            engine.renderStill();
        } else if (method === 'updateState') {
            self.sceneFrame = args[1];
            engine.updateState(args[0]);
            postMessage({received: true});
        } else if (['setMode', 'setPaused', 'triggerShockwave', 'renderStill'].includes(method)) {
            engine[method](...args);
        }
    };
} else {
    const source = document.currentScript.src;
    const canvas = document.getElementById('webgl-stage');
    const viewport = () => ({
        innerWidth, innerHeight, devicePixelRatio, sceneFrame: window.sceneFrame,
        initialMode: Number(document.body.dataset.visualMode) || 0,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        cores: navigator.hardwareConcurrency || 4
    });
    function onMain(element) {
        requestAnimationFrame(() => setTimeout(() => startCosmos(element, window), 0));
    }
    function connect() {
        if (!canvas) return;
        if (location.protocol === 'file:' || !canvas.transferControlToOffscreen || !window.Worker) {
            onMain(canvas);
            return;
        }
        let worker, transferred = false, ready = false, waiting = false;
        let paused = false, mode = viewport().initialMode;
        const send = (method, ...args) => worker.postMessage({method, args});
        const resize = () => send('viewport', viewport());
        function fallback() {
            if (!worker && transferred) return;
            worker?.terminate();
            worker = null;
            window.removeEventListener('resize', resize);
            if (ready) window.dispatchEvent(new Event('cosmos-reset'));
            window.__WEBGL_COSMOS__ = {active: false};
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
                    active: true, isWebGL2: data.isWebGL2, threaded: true,
                    getMode: () => mode,
                    isPaused: () => paused,
                    setMode(value) { mode = value; send('setMode', value); },
                    setPaused(value) { paused = value; send('setPaused', value); },
                    triggerShockwave(...args) { send('triggerShockwave', ...args); },
                    renderStill() { resize(); },
                    updateState(patch) {
                        if (waiting && !paused) return;
                        waiting = true;
                        send('updateState', patch, window.sceneFrame);
                    }
                };
                window.addEventListener('resize', resize, {passive: true});
                resize();
                window.dispatchEvent(new Event('cosmos-ready'));
            };
            const surface = canvas.transferControlToOffscreen();
            transferred = true;
            worker.postMessage({method: 'init', args: [surface, viewport()]}, [surface]);
        } catch { fallback(); }
    }
    // Start compiling active scene right after first paint frame.
    requestAnimationFrame(connect);
}

async function startCosmos(canvas, env) {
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

    // Compact shared preamble used by each per-scene fragment shader
    const FRAG_COMMON = `
        precision highp float;
        varying vec2 vUv;

        uniform vec2 uResolution;
        uniform float uTime;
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

        vec3 acesToneMap(vec3 x) {
            float a = 2.51;
            float b = 0.03;
            float c = 2.43;
            float d = 0.59;
            float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        vec3 renderCosmicBackdrop(vec2 uv, float t, float scrollNorm) {
            vec2 starUv = uv * 2.25 + vec2(uRot.y * 0.22, -uRot.x * 0.22 - scrollNorm * 0.26);
            float n1 = fbm(starUv + t * 0.036);
            float n2 = fbm(starUv * 1.85 - t * 0.045 + vec2(n1 * 1.45));

            vec3 col = vec3(0.010, 0.016, 0.038);
            col += vec3(0.02, 0.28, 0.48) * pow(n1, 2.15) * 0.54;
            col += vec3(0.38, 0.14, 0.62) * pow(n2, 2.25) * 0.48;
            col += vec3(0.72, 0.22, 0.40) * pow(max(0.0, n1 * n2), 2.0) * 0.32;

            for (int l = 0; l < 2; l++) {
                float fl = float(l);
                vec2 grid = uv * (18.0 + fl * 15.0) + uRot * (0.58 + fl * 0.42);
                vec2 id = floor(grid);
                vec2 gv = fract(grid) - 0.5;
                float rnd = hash21(id + fl * 31.7);
                if (rnd > 0.84) {
                    vec2 offset = (vec2(rnd, fract(rnd * 37.0)) - 0.5) * 0.64;
                    float d = length(gv - offset);
                    float twinkle = 0.55 + 0.45 * sin(t * (2.2 + rnd * 4.5) + rnd * 23.0);
                    float star = (0.0044 / (d * d + 0.004)) * twinkle;
                    vec3 sCol = mix(vec3(0.55, 0.92, 1.0), vec3(1.0, 0.62, 0.78), fract(rnd * 13.7));
                    col += sCol * min(star, 1.75) * (0.46 - fl * 0.14);
                }
            }
            return col;
        }
    `;

    const FRAG_FOOTER = `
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
                shockOffset = dir * ringMask * 0.025 * uShockPower;
                shockRingGlow = ringMask * 0.52 * uShockPower;
            }

            vec2 shakeJit = vec2(sin(uTime * 57.0), cos(uTime * 63.0)) * uShake * 0.003;
            vec2 displacedUv = uv - shockOffset + shakeJit;
            vec2 p = (displacedUv - uCenter) * vec2(aspect, 1.0) * 2.0 / uSpan;

            vec3 col = renderScene(p, uTime, uScroll);

            col += mix(vec3(0.45, 0.92, 1.0), vec3(1.0, 0.52, 0.68), 0.5) * shockRingGlow;

            if (uCharge > 0.02) {
                float mDist = length(p - uMouse);
                float singGlow = exp(-mDist * 4.6) * uCharge;
                col += mix(vec3(0.35, 0.92, 1.0), vec3(1.0, 0.50, 0.68), 0.5) * singGlow * 1.05;
            }

            float vig = 1.0 - dot(uv - 0.5, uv - 0.5) * 0.52;
            col *= clamp(vig, 0.52, 1.0);

            col = acesToneMap(col);
            col += (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) / 255.0;

            gl_FragColor = vec4(col, uMix);
        }
    `;

    // ==================== 6 Per-Scene Fragment Shaders ====================
    const SCENE_BODIES = [
        // Mode 0: Quantum Core — crystal internal refraction, 4-layer spatial orbits, bounding-sphere accelerated raymarch
        `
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
        float mapCore(vec3 p, float t, float beatScale) {
            vec3 cp = p;
            cp.xy *= rot2(t * 0.58);
            cp.yz *= rot2(t * 0.44);
            float dCrystal = sdOctahedron(cp, 0.72 * beatScale);
            dCrystal -= 0.007 * sin(cp.x * 11.0 + t * 2.4) * sin(cp.y * 11.0 - t * 1.9);
            float dSphere = length(cp) - 0.34 * beatScale;
            dCrystal = smin(dCrystal, dSphere, 0.16);

            vec3 r1 = p; r1.xy *= rot2(0.55 + t * 0.45); r1.yz *= rot2(0.35);
            float dR1 = sdTorus(r1, vec2(1.02 * beatScale, 0.032));

            vec3 r2 = p; r2.yz *= rot2(-0.65 - t * 0.36); r2.xz *= rot2(0.45);
            float dR2 = sdTorus(r2, vec2(1.26 * beatScale, 0.024));

            vec3 r3 = p; r3.xz *= rot2(t * 0.29); r3.xy *= rot2(1.18);
            float dR3 = sdTorus(r3, vec2(1.48 * beatScale, 0.015));

            // 4th fine polar-inclined orbital ring
            vec3 r4 = p; r4.xy *= rot2(-0.92 + t * 0.22); r4.xz *= rot2(0.84 - t * 0.19);
            float dR4 = sdTorus(r4, vec2(1.66 * beatScale, 0.009));

            return min(dCrystal, min(min(dR1, dR2), min(dR3, dR4)));
        }
        vec3 calcCoreNormal(vec3 p, float t, float beatScale) {
            const vec2 k = vec2(1.0, -1.0);
            const float h = 0.0045;
            return normalize(
                k.xyy * mapCore(p + k.xyy * h, t, beatScale) +
                k.yyx * mapCore(p + k.yyx * h, t, beatScale) +
                k.yxy * mapCore(p + k.yxy * h, t, beatScale) +
                k.xxx * mapCore(p + k.xxx * h, t, beatScale)
            );
        }
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            vec3 col = renderCosmicBackdrop(p * 0.66, t, scrollNorm) * vec3(0.56, 0.48, 0.72);
            col += vec3(0.10, 0.02, 0.13) * exp(-length(p - vec2(0.38, 0.04)) * 1.35);
            if (length(p) > 2.35) return col;

            vec2 q = p;
            vec2 mDelta = p - uMouse;
            float mDist = length(mDelta) + 0.001;
            if (uCharge > 0.01) {
                float pull = uCharge * 0.23 / (mDist * mDist + 0.07);
                q -= normalize(mDelta) * min(pull, 0.45);
            }

            vec3 ro = vec3(0.0, 0.0, (-3.55 + uBass * 0.24) / clamp(uZoom, 0.72, 1.45));
            vec3 rd = normalize(vec3(q, 1.56));
            mat2 ry = rot2(uRot.y * 1.15 + t * 0.16);
            mat2 rx = rot2(uRot.x * 0.95);

            float beatScale = 1.0 + uBass * 0.20 + uCharge * 0.14;
            float boundR = 1.82 * beatScale;
            float b = dot(ro, rd);
            float c = dot(ro, ro) - boundR * boundR;
            float disc = b * b - c;

            vec3 glowAccum = vec3(0.0);
            float distAcc = 0.0;
            bool hit = false;

            if (disc > 0.0) {
                float sDisc = sqrt(disc);
                float tStart = max(0.0, -b - sDisc);
                float tEnd = -b + sDisc;
                distAcc = tStart;
                for (int i = 0; i < 28; i++) {
                    if (i >= uSteps || distAcc > tEnd) break;
                    vec3 pos = ro + rd * distAcc;
                    pos.xz *= ry;
                    pos.yz *= rx;

                    float d = mapCore(pos, t, beatScale);

                    vec3 cp = pos;
                    cp.xy *= rot2(t * 0.58); cp.yz *= rot2(t * 0.44);
                    float dC = sdOctahedron(cp, 0.72 * beatScale);
                    float gCore = 0.024 / (abs(dC) + 0.036);
                    float gRing = 0.015 / (abs(d) + 0.022);

                    glowAccum += vec3(0.28, 0.88, 1.0) * (gCore * 0.56 + gRing * 0.72);
                    glowAccum += vec3(0.64, 0.40, 0.98) * (gRing * 0.54 + gCore * 0.30);
                    glowAccum += vec3(1.0, 0.52, 0.70) * (gRing * 0.36 + gCore * 0.28 * (0.45 + uMid));

                    if (d < 0.005) {
                        hit = true;
                        break;
                    }
                    distAcc += max(d * 0.88, 0.012);
                }
            }

            if (hit) {
                vec3 pos = ro + rd * distAcc;
                pos.xz *= ry;
                pos.yz *= rx;
                vec3 nor = calcCoreNormal(pos, t, beatScale);
                vec3 viewDir = -rd;
                viewDir.xz *= ry;
                viewDir.yz *= rx;

                float ndv = max(dot(nor, viewDir), 0.0);
                float fresnel = pow(1.0 - ndv, 2.6);
                vec3 lightDir = normalize(vec3(0.6, 0.8, -0.5));
                float spec = pow(max(dot(reflect(-viewDir, nor), lightDir), 0.0), 28.0);
                vec3 reflection = reflect(-viewDir, nor);

                vec3 ice = vec3(0.32, 0.92, 1.0);
                vec3 indigo = vec3(0.58, 0.48, 1.0);
                vec3 rose = vec3(1.0, 0.38, 0.68);
                float az = atan(pos.y, pos.x);
                float radius = length(pos);
                vec3 spectrum = mix(ice, rose, smoothstep(-0.7, 0.8, reflection.x + sin(az * 2.0 + t) * 0.35));
                float strip = pow(abs(sin(reflection.y * 3.8 + reflection.x * 1.8 + t * 0.42)), 18.0);

                if (radius < 0.84 * beatScale) {
                    // Crystal internal refraction + RGB prismatic dispersion
                    vec3 refrR = refract(-viewDir, nor, 0.74);
                    vec3 refrG = refract(-viewDir, nor, 0.78);
                    vec3 refrB = refract(-viewDir, nor, 0.82);
                    vec3 facet = pos;
                    facet.xy *= rot2(t * 0.58); facet.yz *= rot2(t * 0.44);
                    vec3 nf = abs(facet);
                    float edges = min(nf.x, min(nf.y, nf.z));
                    float cut = exp(-edges * 88.0);
                    float facetLine = exp(-abs(edges - 0.048) * 230.0);

                    float dispR = 0.5 + 0.5 * sin(8.5 * dot(facet, refrR) + t * 1.1);
                    float dispG = 0.5 + 0.5 * sin(8.5 * dot(facet, refrG) + t * 1.1 + 0.7);
                    float dispB = 0.5 + 0.5 * sin(8.5 * dot(facet, refrB) + t * 1.1 + 1.4);
                    vec3 prism = vec3(dispR * 0.98, dispG * 0.78, dispB * 1.08) * mix(indigo, spectrum, 0.55);

                    vec3 gem = mix(vec3(0.055, 0.022, 0.175), prism, 0.28 + 0.60 * (1.0 - ndv * 0.55));
                    gem += mix(rose, ice, reflection.z * 0.5 + 0.5) * (0.46 * fresnel + 0.24 * strip);
                    gem += vec3(0.95, 0.99, 1.0) * (cut * 1.25 + 0.28 * facetLine + spec * 1.05);
                    col = gem + vec3(0.24, 0.08, 0.30) * exp(-length(q) * 4.8);
                } else {
                    float run = pow(0.5 + 0.5 * cos(az * 3.0 + radius * 4.0 - t * 2.2), 6.0);
                    float node = pow(0.5 + 0.5 * cos(az * 6.0 - t * 3.4), 18.0);
                    vec3 tint = mix(ice, rose, smoothstep(-0.6, 0.6, sin(radius * 11.0 + az + t * 0.56)));
                    col = mix(vec3(0.048, 0.032, 0.165), tint, 0.26 + 0.62 * fresnel)
                        + spectrum * (strip * 0.85 + run * 0.72)
                        + vec3(0.96, 0.98, 1.0) * (spec + pow(fresnel, 4.8) * 0.70 + node * 0.55);
                }
            }

            // Tilted relativistic accretion halo + fine secondary resonance ring
            vec2 diskUv = q;
            diskUv *= rot2(-0.24 + uRot.y * 0.25);
            diskUv.y *= 2.75 + sin(uRot.x + t * 0.34) * 0.75;
            float rDisk = length(diskUv);
            float diskSpiral = sin(rDisk * 18.0 - t * 3.6 + atan(diskUv.y, diskUv.x) * 4.0) * 0.5 + 0.5;
            float diskOffset = rDisk - 1.18 * beatScale;
            float diskMask = exp(-abs(diskOffset) * 8.5) * (0.06 + 0.22 * diskSpiral) + exp(-abs(diskOffset) * 95.0) * 0.38;
            diskMask += exp(-abs(rDisk - 1.56 * beatScale) * 110.0) * 0.18;
            diskMask *= (hit && diskUv.y > 0.0) ? 0.08 : 1.0;
            vec3 diskCol = mix(vec3(0.35, 0.92, 1.0), vec3(1.0, 0.52, 0.70), smoothstep(0.75, 1.55, rDisk));

            col += glowAccum * (0.016 + uBass * 0.008);
            col += diskCol * diskMask * (0.64 + uBass * 0.26);
            col += vec3(0.10, 0.52, 0.78) * exp(-length(q) * 1.95) * 0.17;
            return col;
        }
        `,

        // Mode 1: Cyber Grid — 4-layer dynamic undulating mountains, Makoto Shinkai twilight halo, perspective grid & parallax
        `
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            vec3 col = vec3(0.015, 0.016, 0.048);

            float horizon = -0.06 - uRot.x * 0.34 - scrollNorm * 0.08;
            vec2 q = p - vec2(sin(uRot.y) * 0.46, horizon);
            col += renderCosmicBackdrop(p * 0.76, t, scrollNorm) * 0.56;

            // Twilight atmospheric sunset bloom (deep indigo -> violet -> sakura peach)
            float skyGlow = exp(-abs(q.y - 0.06) * 4.2 - abs(q.x) * 0.72);
            col += vec3(0.58, 0.16, 0.36) * skyGlow * 0.78;
            col += vec3(0.20, 0.32, 0.68) * exp(-abs(q.y - 0.35) * 3.0) * 0.35;

            // Sliced sunset eclipse sun
            vec2 sunPos = q - vec2(0.0, 0.30);
            float sunDist = length(sunPos);
            float sunDisc = 1.0 - smoothstep(0.435 + uBass * 0.038, 0.445 + uBass * 0.038, sunDist);
            float scanSlit = smoothstep(0.16, 0.78, sin(sunPos.y * 54.0 - t * 3.0) * 0.5 + 0.5);
            float sunBody = sunDisc * mix(0.28, 1.0, smoothstep(-0.22, 0.25, sunPos.y)) * mix(1.0, scanSlit, step(sunPos.y, 0.18));
            vec3 sunGrad = mix(vec3(1.0, 0.30, 0.58), vec3(1.0, 0.80, 0.38), clamp(sunPos.y * 1.9 + 0.46, 0.0, 1.0));
            sunGrad = mix(sunGrad, vec3(0.55, 0.90, 1.0), smoothstep(0.14, 0.42, sunPos.y) * 0.12);
            col += sunGrad * sunBody * 1.05;
            col += vec3(1.0, 0.45, 0.72) * exp(-abs(sunDist - 0.45) * 13.0) * (0.72 + uBass * 0.32);

            // Inclined orbital ring around eclipse
            vec2 ringUv = sunPos * rot2(-0.33);
            ringUv.y *= 3.4;
            float rOrb = abs(length(ringUv) - 0.65);
            col += vec3(0.45, 0.92, 1.0) * exp(-rOrb * 34.0) * 0.82;

            // 4-layer dynamic undulating harmonic mountain ridges with parallax & horizon rim mist
            for (int j = 0; j < 4; j++) {
                float k = float(j);
                float parallax = 0.18 + k * 0.16;
                float speed = 0.025 + k * 0.028;
                float fx = (q.x + parallax * sin(uRot.y) + t * speed * (mod(k, 2.0) < 0.5 ? 1.0 : -0.75)) * (2.6 + k * 0.75);
                float ridge = (0.24 - k * 0.042)
                    + (0.095 - k * 0.015) * sin(fx * 1.9 + t * (0.20 + k * 0.12) + k * 1.7)
                    + (0.046 - k * 0.007) * sin(fx * 4.7 - t * (0.16 + k * 0.09) + k * 3.1)
                    + 0.018 * sin(fx * 10.5 + k * 2.3);
                ridge *= smoothstep(0.08, 0.82, abs(q.x) + 0.25 * k);
                if (q.y > 0.0 && q.y < ridge) {
                    vec3 mtnFill = mix(vec3(0.14, 0.10, 0.28), vec3(0.022, 0.026, 0.075), k / 3.0);
                    float rim = exp(-abs(q.y - ridge) * (72.0 + k * 18.0));
                    vec3 rimCol = mix(vec3(0.88, 0.48, 0.74), vec3(0.42, 0.82, 1.0), k / 3.0);
                    col = mtnFill + rimCol * rim * (0.58 - k * 0.08);
                    // Valley mist band near base of each ridge
                    col += vec3(0.42, 0.34, 0.62) * exp(-q.y * 22.0) * 0.14;
                }
            }

            // Perspective cyber-grid floor & faint sky lattice
            float absY = abs(q.y);
            if (absY > 0.008) {
                float isCeil = step(0.0, q.y);
                float depth = (0.58 * clamp(uZoom, 0.75, 1.4)) / (absY + 0.012);
                float terrainWave = sin(q.x * 3.2 + t * 1.55) * 0.042 * (1.0 - isCeil);
                vec2 gridUv = vec2(q.x * depth * 1.45, depth * 1.9 + t * 2.7 + terrainWave * 4.8);

                vec2 gv = abs(fract(gridUv - 0.5) - 0.5);
                float lineW = clamp(0.007 + depth * 0.007, 0.011, 0.088);
                float gx = 1.0 - smoothstep(0.0, lineW, gv.x);
                float gz = 1.0 - smoothstep(0.0, lineW, gv.y);
                float gridLine = max(gx, gz);

                float pulse = smoothstep(0.91, 1.0, sin(gridUv.y * 0.68 - t * 5.0)) * gz;
                float fog = exp(-depth * 0.20);

                vec3 floorCol = mix(vec3(0.32, 0.88, 1.0), vec3(0.68, 0.42, 1.0), 0.38 + 0.30 * sin(gridUv.x * 0.35));
                vec3 ceilCol = mix(vec3(1.0, 0.42, 0.68), vec3(0.62, 0.38, 1.0), 0.42);
                col += mix(floorCol, ceilCol, isCeil) * gridLine * fog * (1.12 + uBass * 0.28) * mix(1.0, 0.09, isCeil);
                col += vec3(0.96, 0.98, 1.0) * pulse * fog * 0.58 * (1.0 - isCeil);
            }

            col += vec3(0.46, 0.90, 1.0) * exp(-absY * 62.0) * (0.64 + uBass * 0.32);
            return col;
        }
        `,

        // Mode 2: Topological Streamlines — mathematical harmonic manifold backdrop for the 3D parametric torus knot
        `
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            float r = length(p);
            float a = atan(p.y, p.x + 0.0001);
            vec2 s = p * 0.70 + vec2(sin(uRot.y), uRot.x) * 0.14;
            vec3 col = renderCosmicBackdrop(s, t, scrollNorm) * 0.64;

            vec3 ice = vec3(0.28, 0.78, 1.0);
            vec3 violet = vec3(0.66, 0.42, 1.0);
            vec3 sakura = vec3(1.0, 0.42, 0.68);
            vec3 tint = mix(ice, sakura, 0.5 + 0.5 * sin(a * 2.0 + t * 0.52));
            col += mix(tint, violet, 0.35) * 0.17 * exp(-r * r * 1.4);

            // Harmonic parametric wave interference field (geodesic isoclines)
            vec2 mp = p * rot2(uRot.y * 0.35 + t * 0.08);
            float field = sin(mp.x * 5.2 + cos(mp.y * 4.4 - t * 0.9)) + cos(mp.y * 5.0 - sin(mp.x * 4.1 + t * 0.75));
            float iso = exp(-abs(fract(field * 1.65) - 0.5) * 28.0) * exp(-r * 0.72);
            col += mix(ice, violet, 0.5 + 0.5 * sin(r * 4.0 - t)) * iso * 0.13;

            // Dual phase-locked caustic halos around the torus knot
            float warp = 0.085 * sin(a * 3.0 + t * 1.12) + 0.065 * cos(a * 2.0 - t * 1.52);
            float halo = r - 0.80 - warp;
            col += tint * (0.09 * exp(-abs(halo) * 5.8) + 0.21 * exp(-abs(halo) * 155.0));

            float warp2 = 0.06 * sin(a * 5.0 - t * 1.35) + 0.04 * cos(a * 3.0 + t * 0.9);
            float halo2 = r - 1.16 - warp2;
            col += mix(violet, ice, 0.5 + 0.5 * cos(a * 3.0 + t)) * exp(-abs(halo2) * 95.0) * 0.14;

            float arc = pow(0.5 + 0.5 * cos(96.0 * (r + warp * 0.50) + t * 3.0), 12.0);
            col += tint * arc * (0.11 + uBass * 0.06) * exp(-abs(halo - 0.08) * 8.5);
            return col;
        }
        `,

        // Mode 3: Matrix Code — holographic digital globe, hex micro-circuit lattice, radar pulse & cursor perturbation
        `
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            vec2 q = p + vec2(sin(uRot.y) * 0.09, -uRot.x * 0.085);
            vec3 col = vec3(0.008, 0.020, 0.032);

            float field = fbm(q * 2.9 + vec2(0.0, t * 0.30 + scrollNorm * 0.45));
            col += vec3(0.02, 0.34, 0.30) * pow(field, 1.9) * 0.65;
            col += vec3(0.06, 0.50, 0.68) * exp(-length(q) * 1.32) * 0.36;

            // Mouse spatial wave perturbation on the hexagonal lattice
            float mDist = length(p - uMouse);
            vec2 hUv = (q + normalize(p - uMouse + 0.0001) * exp(-mDist * 3.2) * 0.04) * (8.5 / clamp(uZoom, 0.75, 1.4));
            vec2 r = vec2(1.0, 1.7320508);
            vec2 h = r * 0.5;
            vec2 a = mod(hUv, r) - h;
            vec2 b = mod(hUv - h, r) - h;
            vec2 gv = dot(a, a) < dot(b, b) ? a : b;
            float hexDist = max(abs(gv.x), dot(abs(gv), normalize(vec2(1.0, 1.7320508))));
            float hexLine = smoothstep(0.455, 0.495, hexDist);

            float radar = pow(0.5 + 0.5 * sin(length(q) * 8.8 - t * 3.4), 6.0);
            float cursorGlow = exp(-mDist * 2.8) * 0.32;
            col += vec3(0.14, 0.94, 0.74) * hexLine * (0.09 + 0.27 * radar + cursorGlow + uBass * 0.20);
            col += vec3(0.24, 0.88, 1.0) * radar * exp(-length(q) * 0.88) * 0.22;

            // 3D holographic telemetry sphere
            float r0 = length(q);
            float sphere = 0.63 + uBass * 0.03;
            if (r0 < sphere) {
                vec3 n = vec3(q, sqrt(max(0.0, sphere * sphere - r0 * r0))) / sphere;
                float rim = pow(1.0 - n.z, 2.1);
                n.yz *= rot2(uRot.x);
                n.xz *= rot2(uRot.y + t * 0.24);
                vec2 tile = vec2(atan(n.z, n.x), asin(n.y)) / PI;
                vec2 wires = abs(fract(tile * vec2(24.0, 16.0)) - 0.5);
                float mesh = smoothstep(0.455, 0.5, max(wires.x, wires.y));
                float trace = pow(0.5 + 0.5 * cos(tile.y * 8.0 + t * 2.8), 24.0);
                float bit = step(0.60, hash21(floor(tile * vec2(24.0, 16.0)) + floor(t * 0.5) * 0.01));
                vec3 globeCol = mix(vec3(0.14, 0.96, 0.78), vec3(0.42, 0.85, 1.0), 0.35 + 0.35 * sin(tile.x * 6.0 + t));
                col = col * 0.18 + globeCol * (0.036 + mesh * 0.25 + bit * 0.14 + trace * 0.32 + rim * 1.28);
            }
            col += vec3(0.32, 0.98, 0.84) * (exp(-abs(r0 - sphere) * 76.0) * 0.96 + exp(-abs(r0 - 0.70) * 240.0) * 0.38);
            float scan = 0.91 + 0.09 * sin(vUv.y * uResolution.y * 0.5);
            return col * scan;
        }
        `,

        // Mode 4: Starlight Warp — Einstein gravitational lensing, Doppler accretion disk & relativistic star lanes
        `
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            vec2 q = p - vec2(0.44 * sin(uRot.y), -0.32 * uRot.x - 0.12 * scrollNorm);
            // Subtle gravitational space warp toward pointer when charging
            if (uCharge > 0.02) {
                vec2 dM = p - uMouse;
                q -= dM * (0.08 * uCharge / (dot(dM, dM) + 0.12));
            }
            float r = length(q) + 0.0002;
            float a = atan(q.y, q.x + 0.0001);
            float ring = 0.258 + 0.020 * sin(t * 2.0) + 0.062 * uCharge + 0.048 * uBass;
            float fly = t * 1.25 + 0.14 * sin(t * 2.5);
            float z = 1.0 / (r + 0.08);

            vec3 ice = vec3(0.28, 0.64, 1.0);
            vec3 rose = vec3(1.0, 0.30, 0.56);
            vec3 fire = vec3(1.0, 0.66, 0.28);

            vec3 col = renderCosmicBackdrop(q * (0.80 + 0.042 * sin(t)), t, scrollNorm) * 0.50;
            float phi = a + z * 0.22 + 0.09 * sin(t * 0.43);
            vec2 uv = vec2(cos(phi), sin(phi));
            float fog = fbm(uv * 3.5 + vec2(z * 0.8 + fly * 0.34, 0.21 * fly));
            vec3 light = mix(ice, rose, 0.5 + 0.5 * sin(a * 2.0 - t * 0.47 + fog * 4.0));
            col += light * pow(fog, 2.65) * 0.84;

            for (int i = 0; i < 3; i++) {
                float f = float(i);
                float section = (a + PI) * (0.5 / PI);
                float lane = section * (120.0 + f * 84.0) + f * 12.0 + 0.030 * sin(z * 0.3 + t + f * 2.0);
                float seed = hash21(vec2(floor(lane), f * 37.0));
                float line = abs(fract(lane) - 0.5);
                float path = fract((z * 0.53 + fly * (0.63 + seed * 0.45) + seed * 23.0) * (0.54 + 0.36 * f));
                float tail = exp(-path * (4.0 + seed * 10.0)) * smoothstep(0.0, 0.019, path);
                float beam = exp(-line * (12.0 + f * 6.0));
                vec3 beamColor = mix(ice, vec3(1.0, 0.58, 0.42), step(0.48, seed));
                col += beamColor * beam * tail * 1.65 * smoothstep(0.3, 0.66, seed) * smoothstep(0.29, 0.71, r);
            }

            // Upper & lower Einstein-bent gravitational lensing disk arches
            vec2 h = q * rot2(-0.30 + sin(t * 0.58) * 0.20 + 0.28 * sin(uRot.y));
            float lens = exp(-abs(h.x * h.x) / (ring * ring * 2.35));
            float bend = 0.58 * ring * lens;
            float hi = abs(h.y - bend);
            float lo = abs(h.y + bend * 0.78);
            float e = length(vec2(h.x, hi * 4.0));
            float dir = atan(h.y - bend, h.x + 1.0e-5);
            float swirl = e * 36.0 + 3.0 * sin(dir * 2.0 + t * 1.4) + 0.4 * sin(e * 42.0 + dir * 4.0 - t * 2.0) - t * 6.0;
            float grain = 0.36 + 0.36 * cos(swirl) + 0.24 * cos(swirl * 2.7 + dir * 6.0 - t * 4.0);
            // Relativistic Doppler beaming (brighter ice-gold approaching side, deeper rose receding side)
            vec3 gold = mix(fire, vec3(1.0, 0.26, 0.44), smoothstep(-0.78, 0.64, h.x));
            float disk = (0.42 + 0.84 * grain) * exp(-e * 1.28);
            float peak = exp(-hi * 43.0) * (0.72 + 0.26 * cos(e * 14.0 - t * 4.0 + dir * 4.0)) * exp(-abs(h.x));
            float lowerArch = exp(-lo * 38.0) * exp(-abs(h.x) * 1.8) * 0.52;
            col += gold * disk * 1.62 + vec3(1.0, 0.78, 0.56) * peak * 2.42 + mix(ice, rose, 0.45) * lowerArch;

            float rim = abs(r - ring);
            float roll = 0.5 + 0.5 * cos(a * 5.0 + r * 13.0 - t * 3.0);
            col += mix(fire, ice, 0.5 + 0.5 * sin(a - t * 0.33)) * exp(-rim * 9.0) * (0.82 + 0.44 * roll);
            col *= smoothstep(ring - 0.05, ring + 0.014, r);
            col += mix(vec3(1.0, 0.92, 0.72), vec3(0.88, 0.62, 1.0), roll) * exp(-rim * 148.0) * 2.95;
            col += light * (0.48 + 0.52 * roll) * exp(-abs(r - ring * 0.886) * 240.0) * 0.74;
            col += ice * exp(-abs(r - 0.72 - 0.07 * sin(a * 3.0 - t) - 0.08 * cos(t * 3.0)) * 82.0) * pow(roll, 3.0) * 0.55;
            return col;
        }
        `,

        // Mode 5: Aemeath — subtle anime twilight starfield, blueprint coordinate grid & gentle sakura/cyan aura
        `
        vec3 renderScene(vec2 p, float t, float scrollNorm) {
            vec2 xy = p + vec2(0.08 * sin(uRot.y), uRot.x * 0.12);
            vec2 cell = abs(fract(xy * 3.0) - 0.5);
            float grid = smoothstep(0.486, 0.50, max(cell.x, cell.y));
            float ring = exp(-abs(length(xy) - 0.92) * 32.0);
            vec3 col = vec3(0.016, 0.010, 0.030)
                + renderCosmicBackdrop(p * 0.52, t, scrollNorm) * 0.18
                + vec3(0.14, 0.032, 0.088) * exp(-dot(xy, xy) * 0.84)
                + vec3(0.032, 0.024, 0.046) * grid
                + mix(vec3(0.48, 0.88, 1.0), vec3(1.0, 0.56, 0.76), 0.5 + 0.5 * sin(t * 0.6 + xy.x)) * ring * 0.12;
            return col;
        }
        `
    ];

    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const UNIFORM_NAMES = [
        'uResolution', 'uTime', 'uSteps', 'uMix', 'uRot', 'uMouse',
        'uCharge', 'uBass', 'uMid', 'uScroll', 'uShake',
        'uShockPos', 'uShockTime', 'uShockPower', 'uCenter', 'uSpan', 'uZoom'
    ];

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1
    ]), gl.STATIC_DRAW);

    // Compile one shared vertex shader reused across all 6 scene programs
    function compileShader(type, src) {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
    }

    const sharedVs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
    if (!sharedVs) {
        env.__WEBGL_COSMOS__ = { active: false };
        return;
    }

    const programs = new Array(SCENE_BODIES.length).fill(null);
    const compilePromises = new Array(SCENE_BODIES.length).fill(null);

    async function getOrCompileScene(modeIdx) {
        const idx = Math.max(0, Math.min(SCENE_BODIES.length - 1, modeIdx | 0));
        if (programs[idx]) return programs[idx];
        if (compilePromises[idx]) return compilePromises[idx];

        compilePromises[idx] = (async () => {
            const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_COMMON + SCENE_BODIES[idx] + FRAG_FOOTER);
            if (!fs) return null;
            const prog = gl.createProgram();
            gl.attachShader(prog, sharedVs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);

            if (parallel) {
                while (!gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) {
                    if (gl.isContextLost()) return null;
                    await new Promise(resolve => setTimeout(resolve, 12));
                }
            }

            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                console.warn(`[WebGL Cosmos] Scene ${idx} link error:`, gl.getProgramInfoLog(prog));
                gl.deleteShader(fs);
                gl.deleteProgram(prog);
                return null;
            }
            gl.deleteShader(fs);

            const aPosLoc = gl.getAttribLocation(prog, 'aPos');
            const uniforms = {};
            for (const name of UNIFORM_NAMES) {
                uniforms[name] = gl.getUniformLocation(prog, name);
            }
            const entry = { program: prog, aPosLoc, uniforms };
            programs[idx] = entry;
            return entry;
        })();

        return compilePromises[idx];
    }

    const initialMode = Math.max(0, Math.min(5, (offThread ? env.initialMode : Number(document.body.dataset.visualMode)) || 0));
    const initialEntry = await getOrCompileScene(initialMode);
    if (!initialEntry) {
        env.__WEBGL_COSMOS__ = { active: false };
        return;
    }

    const isLowCore = (env.cores || 4) <= 4;
    const state = {
        active: true,
        isWebGL2: isWebGL2,
        paused: false,
        contextLost: false,
        modeA: initialMode,
        modeB: initialMode,
        mix: 0,
        transitionStart: 0,
        transitionDuration: 480,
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
        renderScale: isLowCore ? 0.85 : 1.0
    };

    let width = env.innerWidth;
    let height = env.innerHeight;
    let rafId = 0;
    const startClock = performance.now();
    let lastTick = startClock;
    let avgFrameMs = 16.6, nextAdjust = 800;

    function resize() {
        width = env.innerWidth;
        height = env.innerHeight;
        const isMobile = width <= 768;
        const baseDpr = isMobile ? 1.0 : Math.min(env.devicePixelRatio || 1, 1.35);
        const pixelBudget = isMobile ? 720000 : 1800000;
        const effDpr = Math.min(baseDpr, Math.sqrt(pixelBudget / Math.max(1, width * height))) * state.renderScale;
        const w = Math.max(1, Math.floor(width * effDpr));
        const h = Math.max(1, Math.floor(height * effDpr));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    env.addEventListener('resize', resize, { passive: true });
    resize();

    function bindAndDraw(entry, elapsed, normMouseX, normMouseY, frame, mixVal) {
        gl.useProgram(entry.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(entry.aPosLoc);
        gl.vertexAttribPointer(entry.aPosLoc, 2, gl.FLOAT, false, 0, 0);

        const u = entry.uniforms;
        const steps = width <= 768 ? 22 : (state.renderScale < 0.78 ? 24 : 28);
        gl.uniform2f(u.uResolution, canvas.width, canvas.height);
        gl.uniform1f(u.uTime, elapsed);
        if (u.uSteps) gl.uniform1i(u.uSteps, steps);
        gl.uniform1f(u.uMix, mixVal);
        gl.uniform2f(u.uRot, state.rotX, state.rotY);
        gl.uniform2f(u.uMouse, normMouseX, normMouseY);
        gl.uniform1f(u.uCharge, state.charge);
        gl.uniform1f(u.uBass, state.bass);
        gl.uniform1f(u.uMid, state.mid);
        gl.uniform1f(u.uScroll, state.scroll);
        gl.uniform1f(u.uShake, state.shake);
        gl.uniform2f(u.uShockPos, state.shockX, state.shockY);
        gl.uniform1f(u.uShockTime, state.shockTime);
        gl.uniform1f(u.uShockPower, state.shockPower);
        gl.uniform2f(u.uCenter, frame.x / width, 1.0 - frame.y / height);
        gl.uniform1f(u.uSpan, frame.span / height);
        gl.uniform1f(u.uZoom, state.zoom);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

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
            if (now > nextAdjust && state.modeA === state.modeB) {
                const scale = state.renderScale;
                if (avgFrameMs > 22) state.renderScale = Math.max(0.55, scale - 0.14);
                else if (avgFrameMs < 17.2) state.renderScale = Math.min(1.0, scale + 0.05);
                if (scale !== state.renderScale) {
                    nextAdjust = now + (state.renderScale > scale ? 3400 : 1100);
                    resize();
                }
            }
        }

        const elapsed = (now - startClock) * 0.001;
        const entryA = programs[state.modeA] || initialEntry;
        const entryB = programs[state.modeB];

        if (state.modeA !== state.modeB) {
            if (entryB) {
                const progress = Math.min(1.0, (now - state.transitionStart) / state.transitionDuration);
                state.mix = progress;
                if (progress >= 1.0) {
                    state.modeA = state.modeB;
                    state.mix = 0;
                }
            } else {
                // Keep transition clock aligned until target shader finishes async link
                state.transitionStart = now;
                state.mix = 0;
            }
        }

        const frame = env.sceneFrame || { x: width * 0.72, y: height * 0.44, span: height * 0.7 };
        const normMouseX = 2 * (state.mouseX - frame.x) / frame.span;
        const normMouseY = 2 * (frame.y - state.mouseY) / frame.span;

        bindAndDraw(entryA, elapsed, normMouseX, normMouseY, frame, 1.0);

        if (state.modeA !== state.modeB && entryB && state.mix > 0) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            const smooth = state.mix * state.mix * (3 - 2 * state.mix);
            bindAndDraw(entryB, elapsed, normMouseX, normMouseY, frame, smooth);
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

    // Lazily pre-compile remaining scenes sequentially after initial scene is live
    (async function warmOtherScenes() {
        const order = [1, 2, 3, 4, 5, 0].filter(m => m !== initialMode);
        await new Promise(r => setTimeout(r, 320));
        for (const m of order) {
            if (state.contextLost) break;
            if (!programs[m]) {
                await getOrCompileScene(m);
                await new Promise(r => setTimeout(r, 180));
            }
        }
    })();

    env.__WEBGL_COSMOS__ = {
        active: true,
        isWebGL2: isWebGL2,
        getMode() {
            return state.modeB;
        },
        renderStill() {
            if (!state.paused || state.contextLost) return;
            const target = state.modeB;
            if (!programs[target]) {
                getOrCompileScene(target).then(() => {
                    if (state.paused && !state.contextLost) this.renderStill();
                });
                return;
            }
            state.modeA = target;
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
            if (!programs[target]) {
                getOrCompileScene(target).then(() => {
                    if (state.paused) this.renderStill();
                });
            }
            state.modeA = programs[state.modeB] ? state.modeB : state.modeA;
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
