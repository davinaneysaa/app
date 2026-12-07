(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!reducedMotion) {
    const layers = Array.from(document.querySelectorAll('[data-parallax]'));
    let ticking = false;

    function updateParallax() {
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      layers.forEach(function (layer) {
        const speed = Number(layer.dataset.parallax) || 0;
        layer.style.transform = `translate3d(0, ${(-scrollY * speed * 0.008).toFixed(2)}px, 0)`;
      });
      ticking = false;
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateParallax);
      }
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    updateParallax();
  }

  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  document.querySelectorAll('[data-nav]').forEach(function (link) {
    const href = link.getAttribute('href') || '/';
    const target = href.replace(/\/+$/, '') || '/';
    if (currentPath === target || currentPath.startsWith(`${target}/`)) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
})();