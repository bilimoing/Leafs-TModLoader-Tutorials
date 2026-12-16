(() => {
  const root = document.documentElement;
  const key = 'tutorial-theme';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  root.dataset.theme = ['light', 'dark'].includes(saved) ? saved
    : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

  const chromeObserver = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const part = target.matches('.site-header') ? 'header' : 'footer';
      root.style.setProperty(`--measured-${part}-height`, `${target.offsetHeight}px`);
    }
  });

  function addCopyButton(pre) {
    if (pre.querySelector('.copy-code')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code';
    button.textContent = '复制代码';
    let reset;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(pre.querySelector('code')?.textContent || '');
        button.textContent = '已复制';
      } catch { button.textContent = '请手动选择复制'; }
      clearTimeout(reset);
      reset = setTimeout(() => { button.textContent = '复制代码'; }, 2000);
    };
    pre.append(button);
  }

  function enhanceImage(img) {
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    const fail = () => {
      img.classList.add('image-failed');
      img.alt = '图片暂时无法加载，请查看原文或稍后重试';
    };
    img.onerror = fail;
    if (img.complete && !img.naturalWidth) fail();
  }

  window.tutorialSite = {
    observeChrome() {
      chromeObserver.disconnect();
      document.querySelectorAll('.site-header, .site-footer').forEach(el => chromeObserver.observe(el));
    },
    scrollToHeading(id) {
      const target = document.getElementById(id);
      if (!target?.closest('.markdown')) return false;
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      return true;
    },
    isMobile() { return matchMedia('(max-width: 800px)').matches; },
    toggleTheme() {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch {}
    },
    enhance() {
      window.tutorialHighlight?.();
      document.querySelectorAll('.markdown pre').forEach(addCopyButton);
      document.querySelectorAll('.markdown img').forEach(enhanceImage);
      document.querySelectorAll('.markdown a').forEach(link => {
        if (['http:', 'https:'].includes(link.protocol) && link.origin !== location.origin) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
      });
      if (!location.hash) window.scrollTo(0, 0);
      else {
        try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch {}
      }
    }
  };

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const input = document.querySelector('.search-box input');
    const active = document.activeElement;
    if (input && active === input && ['Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
      input.blur();
    } else if (event.key === '/' && !event.ctrlKey && !event.altKey && !event.metaKey &&
               !active?.matches('input, textarea, select') && !active?.isContentEditable && input) {
      event.preventDefault();
      input.focus();
    }
  });
})();
