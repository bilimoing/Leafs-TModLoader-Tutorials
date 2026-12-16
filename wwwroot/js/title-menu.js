(() => {
    'use strict';
    const canvas = document.getElementById('title-menu-scene');
    if (!canvas) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false,
        powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    if (!gl) return;

    // XNA textures from Terraria Content/Images, packed with edge padding. RGB is
    // already premultiplied by alpha, as in the game's SpriteBatch texture data.
    const sky = [2060, 2, 1, 1400], white = [1985, 791, 1, 1];
    const sun = [1810, 791, 114, 114], moon = [1034, 791, 50, 50];
    const dawn = [1090, 911, 256, 256], dusk = [1350, 911, 256, 256];
    const haze = [1610, 911, 256, 256], flare1 = [1090, 1171, 266, 108], flare2 = [1360, 1171, 583, 127];
    const cloudRects = [[1090, 791, 256, 104], [1350, 791, 192, 64], [1546, 791, 168, 78], [1718, 791, 88, 52]];
    const starRects = [[1930, 791, 12, 12], [1946, 791, 12, 12], [1962, 791, 6, 6], [1972, 791, 6, 6]];
    // WorldGen.SetForestBGSet (default) and Main.DrawSurfaceBG: rectangle, menu Y,
    // scale, camera parallax, extra X offset. The menu's 180px push is included.
    const forest = [
        [[2, 2, 1024, 435], 280, 2, .15, 0], [[1028, 2, 1024, 435], 410, 2.3, .2, 500],
        [[2, 441, 1024, 346], 500, 2.5, .4, 0], [[1028, 441, 1024, 346], 580, 2.62, .43, 80],
        [[2, 791, 1024, 480], 660, 2.68, .49, 120],
    ];
    const clamp = x => Math.min(1, Math.max(0, x));
    const ramp = (x, a, b) => clamp((x - a) / (b - a));
    const mod = (x, n) => ((x % n) + n) % n;
    const mix = (a, b, f) => a + (b - a) * f;
    const daySeconds = 54000 / (33.88235294117647 * 60);
    const nightSeconds = 32400 / (30.857142857142858 * 60);
    const cycle = daySeconds + nightSeconds;
    const stillTime = daySeconds * .45;
    const vertexText = `
        attribute vec2 aPosition, aUv;
        attribute vec4 aTint;
        attribute vec2 aEffect;
        uniform vec2 uViewport;
        varying vec2 vUv, vPosition, vEffect;
        varying vec4 vTint;
        void main() {
            gl_Position = vec4(aPosition / uViewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
            vPosition = aPosition;
            vUv = aUv;
            vTint = aTint;
            vEffect = aEffect;
        }`;
    const fragmentText = `
        precision highp float;
        uniform sampler2D uAtlas;
        uniform vec2 uBody;
        uniform vec3 uLight;
        uniform float uLightRadius;
        varying vec2 vUv, vPosition, vEffect;
        varying vec4 vTint;
        void main() {
            vec4 texel = texture2D(uAtlas, vUv);
            vec4 pixel = texel * vTint;
            // Browser equivalent of NextHorizonRenderer's HorizonClouds pass:
            // cloud tint plus a bounded local glow using the same light inputs.
            if (vEffect.x > 0.0) {
                vec2 d = (vPosition - uBody) / uLightRadius;
                float glow = max(0.0, 1.0 - dot(d, d));
                pixel.rgb = mix(pixel.rgb, texel.rgb * uLight * vTint.a, glow * glow * vEffect.x);
            }
            gl_FragColor = pixel * vEffect.y;
        }`;
    let seed = 123456789;
    function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    const stars = Array.from({ length: 88 }, (_, i) => ({ rect: starRects[i % 4], x: random(), y: random() * .65,
        scale: .7 + random() * .55, phase: random() * Math.PI * 2, rate: .6 + random() * 1.5 }));
    const clouds = Array.from({ length: 16 }, (_, i) => ({ rect: cloudRects[i % 4], pass: i % 3,
        x: random(), y: random(), scale: [.66, 1.02, 1.16][i % 3] + random() * .1, speed: 11 + 16 * random() }));
    const rgb = (r, g, b) => [Math.floor(r) / 255, Math.floor(g) / 255, Math.floor(b) / 255, 1];
    const neutral = [1, 1, 1, 1];
    let time = stillTime, previous = null, raf = 0, dirty = true, gpu;
    let width = 0, height = 0, scale = 1;
    // 4 vertices per quad, reused indexed triangles and one upload/draw per frame.
    const maxQuads = 512, stride = 10;
    const vertices = new Float32Array(maxQuads * 4 * stride);
    let quads = 0;
    function quad(rect, x, y, w, h, tint, { angle = 0, glow = 0, opacity = 1, flip = false, row = 0 } = {}) {
        if (quads >= maxQuads || opacity <= 0) return;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        const [u, v, tw, th] = rect;
        const cx = x + w / 2, cy = y + h / 2;
        if (!angle && (x >= width || y >= height || x + w <= 0 || y + h <= 0)) return;
        let offset = quads++ * 4 * stride;
        for (let corner = 0; corner < 4; corner++) {
            const right = corner & 1, bottom = corner >> 1;
            const dx = (right - .5) * w, dy = (bottom - .5) * h;
            vertices[offset++] = cx + dx * cos - dy * sin;
            vertices[offset++] = cy + dx * sin + dy * cos;
            vertices[offset++] = (u + (flip ? 1 - right : right) * tw) / 2080;
            vertices[offset++] = (v + row * th + bottom * th) / 1404;
            vertices[offset++] = tint[0]; vertices[offset++] = tint[1];
            vertices[offset++] = tint[2]; vertices[offset++] = tint[3];
            vertices[offset++] = glow; vertices[offset++] = opacity;
        }
    }
    function centered(rect, x, y, size, tint, effect) {
        const w = size * rect[2], h = size * rect[3];
        quad(rect, x - w / 2, y - h / 2, w, h, tint, effect);
    }
    function drawClouds(pass, elapsed, tint, glow) {
        for (const c of clouds) {
            if (c.pass !== pass) continue;
            const size = c.scale * scale, margin = c.rect[2] * size;
            const span = width + margin * 2;
            const x = mod(c.x * span + elapsed * c.speed * scale, span) - margin;
            const y = (30 + c.y * 245 + pass * 41) * scale;
            const color = pass === 0 ? [tint[0] * c.scale * .8, tint[1] * (c.scale + 1) * .45, tint[2], 1] : tint;
            centered(c.rect, x, y, size, color, { glow, opacity: Math.min(1, c.scale) });
        }
    }
    function drawLayer(index, elapsed, tint) {
        const [rect, y, size, parallax, offset] = forest[index];
        const w = Math.max(1, Math.round(rect[2] * size * scale));
        // DrawMenu advances screenPosition.X by 4 at the game's nominal 60 Hz.
        const x = -mod(Math.floor(elapsed * 240 * parallax * scale + w / 2 + offset * scale), w);
        for (let left = x; left < width; left += w) quad(rect, left, y * scale, w, rect[3] * size * scale, tint);
    }
    function paint(elapsed) {
        if (!gpu || !width || !height || gl.isContextLost()) return;
        const phase = elapsed % cycle;
        const day = phase < daySeconds;
        const progress = day ? phase / daySeconds : (phase - daySeconds) / nightSeconds;
        const t = progress * (day ? 54000 : 32400);
        let tint = day ? neutral : rgb(35, 35, 35), body = neutral;
        // Main.SetBackColor, clear weather and no biome/world-generation effects.
        if (day && t < 13500) {
            const f = t / 13500;
            tint = rgb(25 + 230 * f, 35 + 220 * f, 35 + 220 * f);
            body = rgb(55 + 200 * f, 75 + 180 * f, 5 + 250 * f);
        } else if (day && t > 45900) {
            const f = ramp(t, 54000, 45900);
            tint = rgb(35 + 200 * f, 35 + 85 * f, 35 + 135 * f);
            body = rgb(55 + 120 * f, 25 + 100 * f, 55 + 120 * f);
        } else if (day && t > 37800) {
            const f = ramp(t, 45900, 37800);
            tint = rgb(235 + 20 * f, 120 + 135 * f, 170 + 85 * f);
            body = rgb(175 + 80 * f, 125 + 130 * f, 155 + 100 * f);
        } else if (!day) {
            const f = Math.abs(progress * 2 - 1);
            body = rgb(205 + (progress < .5 ? 10 : 50) * f, 155 + (progress < .5 ? 70 : 100) * f, 155 + 100 * f);
        }
        // NextHorizonRenderer.GetVisibilities; the browser holds HorizonPhase 0.
        const rise = day ? ramp(t, 0, 2700) * ramp(t, 10800, 3600) : 0;
        const set = day ? ramp(t, 43200, 50400) * ramp(t, 54000, 50400) ** 2 : 0;
        const celestial = ramp(t, 0, 3600) * ramp(t, day ? 54000 : 32400, day ? 52200 : 30600);
        const weight = rise || set;
        if (weight) {
            const palette = rise ? [68, 144, 149] : [171, 103, 125];
            tint = tint.map((channel, i) => i < 3 ? mix(channel, Math.max(channel, palette[i] / 255), weight) : 1);
        }
        const curve = (progress * 2 - 1) ** 2;
        const sprite = day ? sun : moon;
        const pad = sprite[2] * scale;
        const bx = Math.trunc(progress * (width + pad * 2) - pad);
        const by = (180 + curve * 250) * scale;
        const angle = progress * 2 - 7.3;
        const size = (1.2 - curve * .4) * scale * (day ? 1.1 : 1);
        const nightLight = day ? 0 : celestial * .15;
        const cloudGlow = Math.max(weight * celestial, nightLight);
        const bleed = 400 * scale;
        const rectY = -bleed * .64;
        quads = 0;
        quad(sky, 0, 0, width, Math.max(height, 1400 * scale), tint);
        if (weight) quad(rise ? dawn : dusk, 0, rectY, width, height + bleed, neutral, { opacity: weight });
        // Main.DrawStar's RGB threshold, with deterministic star positions and twinkle.
        const starLight = clamp((155 / 255 - (tint[0] + tint[1] + tint[2]) / 3) * 1.4);
        if (starLight > 0) for (const s of stars) {
            const opacity = starLight * (.69 + .24 * Math.sin(elapsed * s.rate + s.phase));
            centered(s.rect, s.x * width, s.y * height, s.scale * scale, neutral, { opacity });
        }
        const moonPhase = Math.floor(elapsed / cycle) % 8;
        if (day) {
            centered(sun, bx, by, size, neutral, { angle });
            centered(sun, bx, by, size, [body[0], body[1], body[2], body[2]], { angle });
            const add = [1, 1, 1, 0]; // XNA zero-alpha, nonzero RGB is additive.
            if (set) {
                centered(flare1, bx, by, 6 * scale, add, { opacity: set * celestial * .75 });
                centered(flare1, bx, by, 4 * scale, add, { opacity: set * celestial * .35 });
            }
            if (rise) {
                centered(flare2, bx, by, 4 * scale, add, { opacity: rise * celestial * .35 });
                centered(flare2, bx, by, 3 * scale, add, { opacity: rise * celestial * .15 });
                centered(flare2, bx, by, 2 * scale, add, { opacity: rise * celestial * .1 });
            }
        } else centered(moon, bx, by, size, body, { angle, row: moonPhase });
        drawClouds(0, elapsed, tint, cloudGlow);
        drawLayer(0, elapsed, tint);
        drawClouds(1, elapsed, tint, cloudGlow);
        drawLayer(1, elapsed, tint);
        drawClouds(2, elapsed, tint, cloudGlow);
        for (let i = 2; i < forest.length; i++) drawLayer(i, elapsed, tint);
        if (weight) {
            const color = rise ? rgb(17, 35, 67) : rgb(67, 80, 117);
            quad(haze, 0, rectY, width, height + bleed, color, { opacity: weight * .6, flip: !!rise });
        }
        gl.uniform2f(gpu.viewport, width, height);
        gl.uniform2f(gpu.body, bx, by);
        gl.uniform3f(gpu.light, body[0], body[1], body[2]);
        gl.uniform1f(gpu.lightRadius, Math.max(270 * scale, width * .24));
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices.subarray(0, quads * 4 * stride));
        gl.drawElements(gl.TRIANGLES, quads * 6, gl.UNSIGNED_SHORT, 0);
        canvas.classList.add('is-rendered');
    }
    function init() {
        if (!image.naturalWidth || gl.isContextLost() || gl.getParameter(gl.MAX_TEXTURE_SIZE) < image.naturalWidth) return;
        const program = gl.createProgram();
        for (const [kind, source] of [[gl.VERTEX_SHADER, vertexText], [gl.FRAGMENT_SHADER, fragmentText]]) {
            const shader = gl.createShader(kind);
            gl.shaderSource(shader, source); gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); gl.deleteProgram(program); return; }
            gl.attachShader(program, shader); gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
        gl.useProgram(program);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(texture); gl.deleteProgram(program); return; }
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
        let offset = 0;
        for (const [name, size] of [['aPosition', 2], ['aUv', 2], ['aTint', 4], ['aEffect', 2]]) {
            const index = gl.getAttribLocation(program, name);
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, offset * 4);
            offset += size;
        }
        const indices = new Uint16Array(maxQuads * 6);
        for (let i = 0; i < maxQuads; i++) {
            const n = i * 4;
            indices.set([n, n + 1, n + 2, n + 1, n + 3, n + 2], i * 6);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gpu = { viewport: gl.getUniformLocation(program, 'uViewport'), body: gl.getUniformLocation(program, 'uBody'),
            light: gl.getUniformLocation(program, 'uLight'), lightRadius: gl.getUniformLocation(program, 'uLightRadius') };
        dirty = true;
        start();
    }
    function resize() {
        width = canvas.clientWidth; height = canvas.clientHeight;
        if (!width || !height) return;
        scale = height / 900;
        // Bound pixels and reserve the game-like layout on tall/narrow viewports.
        const ratio = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1_650_000 / (width * height)), 4096 / width, 4096 / height);
        const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        gl.viewport(0, 0, w, h);
    }
    function frame(now) {
        raf = 0;
        if (!gpu || document.hidden) return;
        if (dirty) { resize(); dirty = false; }
        if (motion.matches) { paint(stillTime); return; }
        if (previous === null || now - previous >= 1000 / 30 - 2) {
            if (previous !== null) time += (now - previous) / 1000;
            previous = now;
            paint(time);
        }
        raf = requestAnimationFrame(frame);
    }
    function start() {
        if (gpu && !raf && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function restart() {
        cancelAnimationFrame(raf); raf = 0; previous = null;
        start();
    }
    function requestResize() { dirty = true; start(); }
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        gpu = null;
        canvas.classList.remove('is-rendered');
        restart();
    });
    canvas.addEventListener('webglcontextrestored', init);
    window.addEventListener('resize', requestResize);
    document.addEventListener('visibilitychange', restart);
    motion.addEventListener('change', restart);
    const image = new Image();
    image.onload = init;
    image.src = new URL('images/title-menu/scene-atlas.png', document.baseURI).href;
})();
