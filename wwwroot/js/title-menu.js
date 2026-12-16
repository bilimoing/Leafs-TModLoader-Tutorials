(() => {
    'use strict';

    const canvas = document.getElementById('title-menu-scene');
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const assetRoot = new URL('images/title-menu/', document.baseURI);
    const images = Object.create(null);
    const duration = 150; // A shortened, site-friendly day/night cycle in seconds.
    const tau = Math.PI * 2;
    const layers = [
        // Classic forest set from WorldGen.SetForestBGSet, back to front.
        [7, .48, 7], [8, .56, 12], [9, .65, 19], [10, .74, 28], [11, .83, 42],
    ];
    const clouds = Array.from({ length: 10 }, (_, i) => ({
        image: `Cloud_${i % 4}`, x: (i * .283) % 1, y: .09 + (i * .067) % .34,
        speed: 5 + (i * 7) % 19, scale: .55 + (i * .21) % .65,
    }));
    const stars = Array.from({ length: 48 }, (_, i) => ({
        image: `Star_${i % 4}`, x: ((i + 1) * .61803399) % 1,
        y: (((i + 1) * .41421356) % 1) * .64, phase: i * 2.4,
    }));
    const clamp = value => Math.max(0, Math.min(1, value));
    const mix = (from, to, amount) => from.map((v, i) => Math.round(v + (to[i] - v) * amount));
    const rgb = value => `rgb(${value.join(',')})`;
    let frameId = 0;
    let previous = null;
    let elapsed = .27 * duration;
    let width = 0;
    let height = 0;
    let ratio = 1;

    function drawSprite(name, x, y, scale = 1) {
        const image = images[name];
        if (!image) return;
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        ctx.drawImage(image, Math.round(x - w / 2), Math.round(y - h / 2), Math.ceil(w), Math.ceil(h));
    }

    function paint(time) {
        if (!width || !height) return;
        // Main.DrawMenu scrolls the camera while clouds and stars update; the sky
        // and overlapping forest strips are composited here instead of SpriteBatch.
        const phase = (time % duration) / duration;
        const day = phase < .6;
        const progress = day ? phase / .6 : (phase - .6) / .4;
        const heightOnArc = Math.sin(Math.PI * progress);
        const daylight = clamp(((day ? 1 : -1) * heightOnArc + .22) / .58);
        const twilight = Math.pow(1 - heightOnArc, 4);
        const top = mix([11, 16, 46], [65, 115, 182], daylight);
        const horizon = mix(mix([40, 47, 85], [155, 199, 235], daylight), [221, 126, 115], twilight * .62);
        const sky = ctx.createLinearGradient(0, 0, 0, height * .87);
        sky.addColorStop(0, rgb(top));
        sky.addColorStop(1, rgb(horizon));
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        const scale = Math.max(.64, Math.min(1.65, height / 710));
        if (daylight < .98) {
            for (const star of stars) {
                ctx.globalAlpha = (1 - daylight) * (.67 + .28 * Math.sin(time * 1.6 + star.phase));
                drawSprite(star.image, star.x * width, star.y * height, scale);
            }
        }
        ctx.globalAlpha = clamp(progress * 27) * clamp((1 - progress) * 27);
        drawSprite(day ? 'Sun' : 'Moon_0', width * (progress * 1.14 - .07),
            height * (.61 - .40 * heightOnArc), scale);

        ctx.globalAlpha = .25 + daylight * .53;
        for (const cloud of clouds) {
            const margin = 200 * scale;
            const span = width + margin * 2;
            const x = (cloud.x * span + reducedTime(time, cloud.speed, span)) % span - margin;
            drawSprite(cloud.image, x, cloud.y * height, scale * cloud.scale);
        }
        ctx.globalAlpha = 1;

        // Clip each row to the viewport (not to a separate scaled copy); rounding
        // tile width keeps repeated textures from leaving subpixel seams.
        for (const [id, depth, speed] of layers) {
            const image = images[`Background_${id}`];
            if (!image) continue;
            const y = Math.floor(height * depth);
            const tileWidth = Math.ceil(image.naturalWidth * Math.max(scale, height / 1150));
            const tileHeight = Math.ceil(Math.max(image.naturalHeight * scale, height - y));
            const x = -Math.floor(reducedTime(time, speed, tileWidth));
            for (let left = x; left < width; left += tileWidth) {
                ctx.drawImage(image, left, y, tileWidth, tileHeight);
            }
        }
        const shade = ctx.createLinearGradient(0, 0, 0, height);
        shade.addColorStop(0, `rgba(8,13,39,${.07 + .09 * (1 - daylight)})`);
        shade.addColorStop(.52, `rgba(8,13,39,${.12 + .34 * (1 - daylight)})`);
        shade.addColorStop(1, `rgba(8,13,39,${.29 + .40 * (1 - daylight)})`);
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, width, height);
    }

    const reducedTime = (time, speed, span) => (time * speed) % span;
    const paintStill = () => paint(reducedMotion.matches ? .27 * duration : elapsed);

    function resize() {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        if (!width || !height) return;
        // Cap total work on large devices; the source textures are pixel art.
        ratio = Math.min(devicePixelRatio || 1, 1.35, Math.sqrt(2_400_000 / (width * height)));
        const pixelsWide = Math.max(1, Math.round(width * ratio));
        const pixelsHigh = Math.max(1, Math.round(height * ratio));
        if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
            canvas.width = pixelsWide;
            canvas.height = pixelsHigh;
        }
        ctx.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
        ctx.imageSmoothingEnabled = false;
        paintStill();
    }

    function frame(now) {
        frameId = requestAnimationFrame(frame);
        if (previous === null) previous = now;
        const delta = now - previous;
        if (delta < 32) return;
        previous = now;
        elapsed += Math.min(delta, 100) / 1000;
        paint(elapsed);
    }

    function updateAnimation() {
        cancelAnimationFrame(frameId);
        previous = null;
        if (!document.hidden && !reducedMotion.matches) frameId = requestAnimationFrame(frame);
        paintStill();
    }

    const names = new Set([
        'Sun', 'Moon_0', ...layers.map(([id]) => `Background_${id}`),
        ...clouds.map(cloud => cloud.image), ...stars.map(star => star.image),
    ]);
    for (const name of names) {
        const image = new Image();
        image.onload = () => {
            images[name] = image;
            if (reducedMotion.matches) paintStill();
        };
        image.src = new URL(`${name}.png`, assetRoot).href;
    }
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', updateAnimation);
    reducedMotion.addEventListener('change', updateAnimation);
    resize();
    updateAnimation();
})();
