// 3D globe of where visitors come from. Data: data/visitors.json, refreshed daily
// from Google Analytics by .github/workflows/visitor-globe.yml.
// globe.gl (~2 MB) and the earth texture load only when the globe scrolls into view.
(function () {
  var GLOBE_JS = 'https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js';
  var IMG = 'https://cdn.jsdelivr.net/npm/three-globe@2.45.7/example/img/';
  var TEXTURES = {
    light: IMG + 'earth-blue-marble.jpg',
    dark: IMG + 'earth-night.jpg'
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function theme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function caption(el, data) {
    if (!data.updated || !data.points.length) {
      el.textContent = 'Visitor locations will appear here after the first daily update.';
      return;
    }
    var cities = data.points.length;
    el.textContent =
      data.total_visits.toLocaleString() + ' visits from ' +
      cities.toLocaleString() + (cities === 1 ? ' city' : ' cities') + ' in ' +
      data.countries.toLocaleString() + (data.countries === 1 ? ' country' : ' countries') +
      ' \u00b7 updated ' + data.updated + ' \u00b7 ';
    var credit = document.createElement('a');
    credit.href = 'https://www.geonames.org/';
    credit.target = '_blank';
    credit.rel = 'noopener';
    credit.textContent = 'city data: GeoNames';
    el.appendChild(credit);
  }

  function init(container, captionEl) {
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    Promise.all([
      loadScript(GLOBE_JS),
      fetch(container.getAttribute('data-src'), { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
    ]).then(function (results) {
      var data = results[1];
      var points = data.points || [];
      var max = points.reduce(function (m, p) { return Math.max(m, p.visits); }, 1);
      var scale = function (p) { return Math.sqrt(p.visits / max); };

      // Measure before globe.gl mounts: it first draws a window-sized canvas.
      var width = container.clientWidth;
      var height = container.clientHeight;
      container.textContent = '';
      var globe = Globe({ animateIn: !reduceMotion })(container)
        .width(width)
        .height(height)
        .backgroundColor('rgba(0,0,0,0)')
        .globeImageUrl(TEXTURES[theme()])
        .atmosphereColor(theme() === 'dark' ? '#6cb4ff' : '#9cc9ff')
        .atmosphereAltitude(0.18)
        .pointsData(points)
        .pointLat('lat')
        .pointLng('lng')
        .pointColor(function () { return '#f5a54a'; })
        .pointAltitude(function (p) { return 0.01 + 0.25 * scale(p); })
        .pointRadius(function (p) { return 0.25 + 0.55 * scale(p); })
        .pointsMerge(false)
        .pointLabel(function (p) {
          return '<div class="globe-label"><b>' + escapeHtml(p.city) + '</b>, ' + escapeHtml(p.country) +
            '<br>' + p.visits.toLocaleString() + (p.visits === 1 ? ' visit' : ' visits') + '</div>';
        })
        .ringsData(reduceMotion ? [] : points.slice(0, 8))
        .ringLat('lat')
        .ringLng('lng')
        .ringColor(function () { return function (t) { return 'rgba(245,165,74,' + (1 - t) + ')'; }; })
        .ringMaxRadius(3)
        .ringPropagationSpeed(1.5)
        .ringRepeatPeriod(1600);

      // Start over the busiest visitor region.
      if (points.length) globe.pointOfView({ lat: points[0].lat, lng: points[0].lng, altitude: 2.2 }, 0);

      var controls = globe.controls();
      controls.enableZoom = false; // keep page scrolling working over the globe
      controls.autoRotate = !reduceMotion;
      controls.autoRotateSpeed = 0.5;

      new MutationObserver(function () {
        globe.globeImageUrl(TEXTURES[theme()]).atmosphereColor(theme() === 'dark' ? '#6cb4ff' : '#9cc9ff');
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      window.addEventListener('resize', function () {
        // Shrink first so the canvas doesn't hold the layout open, then fit the container.
        globe.width(0);
        globe.width(container.clientWidth).height(container.clientHeight);
      });

      caption(captionEl, data);
    }).catch(function (err) {
      container.textContent = '';
      container.style.display = 'none';
      captionEl.textContent = 'The visitor globe could not be loaded.';
      if (window.console) console.warn('visitor globe:', err);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var container = document.getElementById('visitor-globe');
    var captionEl = document.getElementById('visitor-globe-caption');
    if (!container || !captionEl) return;

    if (!('IntersectionObserver' in window)) { init(container, captionEl); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        init(container, captionEl);
      }
    }, { rootMargin: '300px' });
    io.observe(container);
  });
})();
