(() => {
    'use strict';

    const audio = document.getElementById('title-menu-music');
    if (!audio) return;
    const status = document.getElementById('title-menu-music-status');
    const selector = 'button[data-music-toggle]';
    let requested = false;
    let playing = false;
    let attempt = 0;

    audio.volume = .35;

    function updateButtons() {
        for (const button of document.querySelectorAll(selector)) {
            button.setAttribute('aria-pressed', String(playing));
            button.title = requested ? '暂停背景音乐' : '播放背景音乐';
        }
    }

    function reportFailure() {
        if (!requested) return;
        requested = playing = false;
        updateButtons();
        if (status) status.textContent = '无法播放背景音乐，请重试。';
    }

    audio.addEventListener('playing', () => {
        if (!requested) return;
        playing = true;
        updateButtons();
    });
    audio.addEventListener('pause', () => {
        if (!audio.paused) return;
        requested = playing = false;
        updateButtons();
    });
    audio.addEventListener('error', reportFailure);

    // The Blazor navigation can mount or be replaced after this script has run.
    const app = document.getElementById('app');
    if (app) {
        new MutationObserver(records => {
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
                        updateButtons();
                        return;
                    }
                }
            }
        }).observe(app, { childList: true, subtree: true });
    }
    updateButtons();

    document.addEventListener('click', event => {
        const button = event.target instanceof Element && event.target.closest(selector);
        if (!button || button.disabled) return;
        if (status) status.textContent = '';
        const current = ++attempt;
        if (requested) {
            requested = playing = false;
            audio.pause();
            updateButtons();
            return;
        }
        requested = true;
        updateButtons();
        if (audio.error) audio.load();
        // Call synchronously in the actual click, never on page load or navigation.
        audio.play().catch(() => {
            if (attempt === current) reportFailure();
        });
    });
})();
