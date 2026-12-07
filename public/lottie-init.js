(function () {
  document.querySelectorAll('[data-lottie]').forEach(function (frame) {
    if (typeof window.lottie === 'undefined') {
      frame.textContent = frame.textContent || '';
      return;
    }

    try {
      window.lottie.loadAnimation({
        container: frame,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: frame.dataset.lottie,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          progressiveLoad: false,
        },
      });
    } catch (error) {
      frame.removeAttribute('data-lottie');
    }
  });
})();