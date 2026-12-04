/* Стиль «Кинетика»: интерактив. Данные бизнеса правятся в SITE (название, город, адрес, телефон),
   ответы помощника в BOT_QA. Часы и иконки нарисованы здесь же в SVG (без чужих фото). */
(function () {
  "use strict";
  var SITE = {
    name: "Секунда", kind: "часовая мастерская", city: "ваш город", addr: "ул. Примерная, 1",
    phone: "+7 900 000-00-00", wa: "79000000000", hours: "пн–пт 10:00–19:00, сб 10:00–16:00, вс выходной"
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var rub = function (n) { return (Math.round(n / 10) * 10).toLocaleString("ru-RU") + " ₽"; };
  var fill = function (t) {
    return t.replace(/\{name\}/g, SITE.name).replace(/\{city\}/g, SITE.city).replace(/\{addr\}/g, SITE.addr)
      .replace(/\{phone\}/g, SITE.phone).replace(/\{hours\}/g, SITE.hours);
  };

  /* ================= SVG: часы ================= */
  var DIALS = {
    night: ["#2a2f38", "#0d0f14", "#e9e4da"], ivory: ["#fbf8f1", "#d9d2c4", "#22252b"],
    green: ["#2f5a46", "#0f241b", "#efe8d8"], blue: ["#2b4a78", "#0c1a33", "#eef0f4"]
  };
  var uid = 0;
  function watchSVG(dial) {
    var k = "w" + (++uid), D = DIALS[dial] || DIALS.night, i, s = "";
    var steel = 'url(#' + k + 's)', steelV = 'url(#' + k + 'v)';
    s += '<svg viewBox="0 0 400 760" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Часы со стальным браслетом">';
    s += '<defs><linearGradient id="' + k + 's" x1="0" x2="1"><stop offset="0" stop-color="#5f656e"/><stop offset=".18" stop-color="#dfe3e8"/><stop offset=".42" stop-color="#9ba1aa"/><stop offset=".6" stop-color="#f6f7f9"/><stop offset=".82" stop-color="#868c95"/><stop offset="1" stop-color="#4c5159"/></linearGradient>';
    s += '<linearGradient id="' + k + 'v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f8fa"/><stop offset=".45" stop-color="#9aa0a9"/><stop offset=".7" stop-color="#e6e9ed"/><stop offset="1" stop-color="#5a6068"/></linearGradient>';
    s += '<radialGradient id="' + k + 'd" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="' + D[0] + '"/><stop offset="1" stop-color="' + D[1] + '"/></radialGradient>';
    s += '<radialGradient id="' + k + 'g" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
    s += '<radialGradient id="' + k + 'm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e8cf98"/><stop offset="1" stop-color="#8a6a33"/></radialGradient></defs>';
    function links(y0, dir) {
      var o = "";
      for (i = 0; i < 8; i++) {
        var y = y0 + dir * i * 32, w = 74 + (7 - i) * 2.4;
        var cx = 200, top = dir > 0 ? y : y - 30;
        o += '<rect x="' + (cx - w) + '" y="' + top + '" width="' + (w * 2) + '" height="30" rx="5" fill="' + steel + '" stroke="#3c4048" stroke-width="1"/>';
        o += '<rect x="' + (cx - w * .36) + '" y="' + (top + 2) + '" width="' + (w * .72) + '" height="26" rx="6" fill="' + steelV + '" stroke="#555a62" stroke-width=".8"/>';
        o += '<line x1="' + (cx - w * .36 - 6) + '" y1="' + (top + 4) + '" x2="' + (cx - w * .36 - 6) + '" y2="' + (top + 26) + '" stroke="rgba(255,255,255,.5)" stroke-width="1.2"/>';
      }
      return o;
    }
    s += '<g class="part w-braTop">' + links(254, -1) + '</g>';
    s += '<g class="part w-braBot">' + links(506, 1) + '</g>';
    s += '<g class="part w-crown"><rect x="334" y="362" width="26" height="36" rx="6" fill="' + steel + '" stroke="#3c4048"/>';
    for (i = 0; i < 6; i++) s += '<line x1="' + (338 + i * 4) + '" y1="364" x2="' + (338 + i * 4) + '" y2="396" stroke="#4c5159" stroke-width="1"/>';
    s += '</g>';
    s += '<g class="part w-case"><path d="M112 262 Q120 236 160 232 L240 232 Q280 236 288 262 L288 498 Q280 524 240 528 L160 528 Q120 524 112 498 Z" fill="' + steel + '" stroke="#3c4048" stroke-width="1.5"/>';
    s += '<circle cx="200" cy="380" r="146" fill="' + steelV + '" stroke="#3c4048" stroke-width="1.5"/><circle cx="200" cy="380" r="138" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="2"/></g>';
    s += '<g class="part w-bezel"><circle cx="200" cy="380" r="128" fill="none" stroke="' + steel + '" stroke-width="18"/>';
    for (i = 0; i < 60; i++) {
      var a = i * 6 * Math.PI / 180, r1 = 120, r2 = i % 5 ? 128 : 134;
      s += '<line x1="' + (200 + Math.sin(a) * r1).toFixed(1) + '" y1="' + (380 - Math.cos(a) * r1).toFixed(1) + '" x2="' + (200 + Math.sin(a) * r2).toFixed(1) + '" y2="' + (380 - Math.cos(a) * r2).toFixed(1) + '" stroke="#3c4048" stroke-width="' + (i % 5 ? .8 : 1.6) + '"/>';
    }
    s += '</g>';
    s += '<g class="part w-dial"><circle cx="200" cy="380" r="114" fill="url(#' + k + 'd)" stroke="#2a2d33" stroke-width="2"/>';
    for (i = 0; i < 72; i++) {
      var b = i * 5 * Math.PI / 180;
      s += '<line x1="200" y1="380" x2="' + (200 + Math.sin(b) * 112).toFixed(1) + '" y2="' + (380 - Math.cos(b) * 112).toFixed(1) + '" stroke="' + D[2] + '" stroke-opacity=".05"/>';
    }
    for (i = 0; i < 12; i++) {
      if (i === 3) continue;
      var c = i * 30, big = i % 3 === 0;
      s += '<rect x="' + (big ? 195 : 197) + '" y="276" width="' + (big ? 10 : 6) + '" height="' + (big ? 22 : 16) + '" rx="1.5" fill="' + steelV + '" stroke="#2a2d33" stroke-width=".6" transform="rotate(' + c + ' 200 380)"/>';
    }
    s += '<rect x="282" y="370" width="26" height="20" rx="2" fill="#f4f1ea" stroke="' + steel + '" stroke-width="2"/><text class="w-date" x="295" y="385" text-anchor="middle" font-family="Manrope,Arial" font-size="13" font-weight="700" fill="#1a1c20">' + new Date().getDate() + '</text>';
    s += '<text x="200" y="330" text-anchor="middle" font-family="Inter Tight,Manrope,Arial" font-size="13" letter-spacing="4" fill="' + D[2] + '">СЕКУНДА</text>';
    s += '<text x="200" y="345" text-anchor="middle" font-family="Manrope,Arial" font-size="6.5" letter-spacing="2" fill="' + D[2] + '" fill-opacity=".6">AUTOMATIC · 60M</text>';
    /* «открытое сердце»: окно с балансом */
    s += '<circle cx="200" cy="440" r="31" fill="#0a0b0d" stroke="' + steel + '" stroke-width="3"/>';
    s += '<g class="w-bal"><circle cx="200" cy="440" r="22" fill="none" stroke="url(#' + k + 'm)" stroke-width="3"/>';
    s += '<line x1="178" y1="440" x2="222" y2="440" stroke="url(#' + k + 'm)" stroke-width="2.5"/><line x1="200" y1="418" x2="200" y2="462" stroke="url(#' + k + 'm)" stroke-width="2.5"/>';
    s += '<path d="M200 440 m-12 0 a12 12 0 1 1 12 12 a9 9 0 1 1 -9 -9" fill="none" stroke="#c9a46a" stroke-width=".9" opacity=".8"/></g>';
    s += '<circle cx="200" cy="440" r="3" fill="#b0233a"/></g>';
    s += '<g class="part w-hands">';
    s += '<g class="w-h"><path d="M195 384 L197 318 L200 308 L203 318 L205 384 Z" fill="' + steelV + '" stroke="#2a2d33"/></g>';
    s += '<g class="w-m"><path d="M196.5 386 L198 288 L200 278 L202 288 L203.5 386 Z" fill="' + steelV + '" stroke="#2a2d33"/></g>';
    s += '<g class="w-s"><line x1="200" y1="404" x2="200" y2="274" stroke="#c9a46a" stroke-width="1.6"/><circle cx="200" cy="300" r="3.2" fill="#c9a46a"/></g>';
    s += '<circle cx="200" cy="380" r="5" fill="#c9a46a" stroke="#2a2d33"/></g>';
    s += '<g class="part w-glass"><circle cx="200" cy="380" r="114" fill="url(#' + k + 'g)"/><path d="M118 330 A92 92 0 0 1 196 290" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/></g>';
    return s + '</svg>';
  }
  /* механизм для тёмной сцены */
  function gear(cx, cy, r, teeth, cls, op) {
    var o = '<g class="' + cls + '" style="transform-origin:' + cx + 'px ' + cy + 'px">';
    o += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#c9a46a" stroke-width="6" stroke-dasharray="' + (2 * Math.PI * r / teeth / 2).toFixed(2) + '" opacity="' + op + '"/>';
    o += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r - 6) + '" fill="none" stroke="#e6cf9f" stroke-width="1.5" opacity="' + op + '"/>';
    for (var i = 0; i < 5; i++) {
      var a = i * 72 * Math.PI / 180;
      o += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * (r - 6)).toFixed(1) + '" y2="' + (cy + Math.sin(a) * (r - 6)).toFixed(1) + '" stroke="#e6cf9f" stroke-width="2.5" opacity="' + op + '"/>';
    }
    return o + '<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="#b0233a"/></g>';
  }
  function movementSVG() {
    var s = '<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Механизм часов">';
    s += '<style>.g1{animation:spin 20s linear infinite}.g2{animation:spin 12s linear infinite reverse}.g3{animation:spin 7s linear infinite}.bl{animation:osc .5s ease-in-out infinite alternate;transform-origin:270px 260px}@keyframes osc{from{transform:rotate(-120deg)}to{transform:rotate(120deg)}}</style>';
    s += '<circle cx="200" cy="200" r="190" fill="#0d1016" stroke="#c9a46a" stroke-width="2"/><circle cx="200" cy="200" r="178" fill="none" stroke="#3a3122" stroke-width="1"/>';
    s += '<path d="M60 150 Q200 60 330 140" fill="none" stroke="#2c2a26" stroke-width="22" stroke-linecap="round"/>';
    s += gear(150, 170, 62, 36, "g1", .95) + gear(238, 150, 38, 24, "g2", .85) + gear(130, 270, 30, 18, "g3", .8);
    s += '<path d="M90 300 Q180 330 300 300" fill="none" stroke="#2c2a26" stroke-width="18" stroke-linecap="round"/>';
    s += '<g class="bl"><circle cx="270" cy="260" r="46" fill="none" stroke="#e6cf9f" stroke-width="4"/><line x1="224" y1="260" x2="316" y2="260" stroke="#e6cf9f" stroke-width="3"/><line x1="270" y1="214" x2="270" y2="306" stroke="#e6cf9f" stroke-width="3"/>';
    s += '<path d="M270 260 m-20 0 a20 20 0 1 1 20 20 a15 15 0 1 1 -15 -15 a10 10 0 1 1 10 10" fill="none" stroke="#c9a46a" stroke-width="1.2"/></g>';
    [[86, 200], [314, 200], [200, 86], [200, 314], [150, 170], [238, 150]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="#b0233a"/>'; });
    return s + '</svg>';
  }
  /* иконки (линейные, в цвет текста) */
  var IC = {
    gear: '<circle cx="32" cy="32" r="9"/><path d="M32 10v6M32 48v6M10 32h6M48 32h6M16.4 16.4l4.3 4.3M43.3 43.3l4.3 4.3M16.4 47.6l4.3-4.3M43.3 20.7l4.3-4.3"/><circle cx="32" cy="32" r="17"/>',
    battery: '<circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="14"/><path d="M28 32h8M32 28v8"/>',
    crystal: '<circle cx="32" cy="32" r="21"/><path d="M20 26a14 14 0 0 1 10-8"/><path d="M44 40l6 6M40 44l4 4"/>',
    bracelet: '<rect x="22" y="6" width="20" height="10" rx="2"/><rect x="22" y="18" width="20" height="10" rx="2"/><rect x="22" y="36" width="20" height="10" rx="2"/><rect x="22" y="48" width="20" height="10" rx="2"/><path d="M28 6v10M36 6v10M28 48v10M36 48v10"/>',
    polish: '<path d="M32 8l4 12 12 4-12 4-4 12-4-12-12-4 12-4z"/><path d="M50 40l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    drop: '<path d="M32 8C24 22 18 30 18 38a14 14 0 0 0 28 0c0-8-6-16-14-30z"/><path d="M26 40a6 6 0 0 0 6 6"/>',
    watch: '<rect x="24" y="4" width="16" height="12" rx="2"/><rect x="24" y="48" width="16" height="12" rx="2"/><circle cx="32" cy="32" r="16"/><path d="M32 24v8l6 4"/><path d="M48 30h3"/>',
    clock: '<circle cx="32" cy="32" r="22"/><path d="M32 18v14l9 6"/>',
    pin: '<path d="M32 58s18-18 18-32a18 18 0 0 0-36 0c0 14 18 32 18 32z"/><circle cx="32" cy="26" r="6"/>',
    car: '<path d="M10 40l4-12c1-3 3-4 6-4h24c3 0 5 1 6 4l4 12v10H10z"/><circle cx="20" cy="50" r="4"/><circle cx="44" cy="50" r="4"/><path d="M10 40h44"/>',
    walk: '<circle cx="34" cy="10" r="4"/><path d="M34 18l-6 14 8 6 2 16M28 32l-8 8M36 24l10 6M30 40l-6 14"/>',
    phone: '<path d="M18 8h10l4 12-6 4a32 32 0 0 0 14 14l4-6 12 4v10a4 4 0 0 1-4 4C28 60 4 36 4 12a4 4 0 0 1 4-4z"/>',
    chat: '<path d="M10 14h44v28H30l-12 10V42h-8z"/><path d="M20 24h24M20 32h16"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[name] || IC.watch) + '</svg>';
  }
  // вместо рисованных часов — фотореалистичные рендеры из магазина «Секунда» (styles/magazin/sekunda/img)
  var PHOTO = { night: "grafit", green: "izumrud", blue: "okean", silver: "serebro" };
  $$("[data-watch]").forEach(function (el) {
    el.classList.add("photo");
    el.innerHTML = '<img src="../../magazin/sekunda/img/' + (PHOTO[el.dataset.watch] || "grafit") + '_p34.webp" alt="Часы со стальным браслетом, студийное фото" decoding="async">';
  });
  $$("[data-movement]").forEach(function (el) { el.innerHTML = movementSVG(); });
  $$("[data-ic]").forEach(function (el) { el.innerHTML = icon(el.dataset.ic); });

  /* стрелки идут по-настоящему, баланс качается */
  function tick() {
    var d = new Date(), sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
    $$(".w-h").forEach(function (g) { g.setAttribute("transform", "rotate(" + (hr * 30).toFixed(2) + " 200 380)"); });
    $$(".w-m").forEach(function (g) { g.setAttribute("transform", "rotate(" + (min * 6).toFixed(2) + " 200 380)"); });
    $$(".w-s").forEach(function (g) { g.setAttribute("transform", "rotate(" + (Math.floor(sec * 8) / 8 * 6).toFixed(2) + " 200 380)"); });
    var t = performance.now() / 1000;
    $$(".w-bal").forEach(function (g) { g.setAttribute("transform", "rotate(" + (Math.sin(t * Math.PI * 4) * 150).toFixed(1) + " 200 440)"); });
  }
  tick();
  if (!reduce) (function loop() { tick(); requestAnimationFrame(loop); })(); else setInterval(tick, 1000);

  /* ================= шапка: подсветка активной вкладки ================= */
  var top = $(".top");
  var setTop = function () { if (top) document.documentElement.style.setProperty("--top-h", top.offsetHeight + "px"); };
  var tabs = $(".tabs"), pill = $(".tabs .pill");
  function movePill(a) {
    if (!a || !pill) return;
    pill.style.left = a.offsetLeft + "px"; pill.style.width = a.offsetWidth + "px";
  }
  var cur = $('.tabs a[aria-current="page"]');
  if (tabs) {
    $$("a", tabs).forEach(function (a) {
      a.addEventListener("mouseenter", function () { movePill(a); });
    });
    tabs.addEventListener("mouseleave", function () { movePill(cur); });
  }
  function onResize() { setTop(); movePill(cur); }
  onResize(); window.addEventListener("resize", onResize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);

  /* ================= прокрутка: закреплённые сцены ================= */
  var pins = $$(".pin");
  var ease = function (x) { return 1 - Math.pow(1 - x, 3); };
  var steps = $$(".build .steps li");
  function onScroll() {
    var vh = window.innerHeight;
    pins.forEach(function (sec) {
      var th = top ? top.offsetHeight : 0, r = sec.getBoundingClientRect(), len = r.height - (vh - th);
      if (r.bottom < -50 || r.top > vh + 50) return;
      var p = reduce ? 1 : clamp((th - r.top) / (len || 1), 0, 1);
      sec.style.setProperty("--p", p.toFixed(4));
      if (sec.classList.contains("build")) {
        var a = reduce ? 1 : ease(clamp((p - 0.08) / 0.62, 0, 1));
        sec.style.setProperty("--a", a.toFixed(4));
        var n = Math.min(steps.length - 1, Math.floor(p * steps.length));
        steps.forEach(function (li, i) { li.classList.toggle("on", i === n); });
      }
      sec._p = p;
    });
  }
  if (pins.length) {
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }

  /* ================= тёмная сцена: золотые волны частиц ================= */
  var cv = $(".dark canvas");
  if (cv && cv.getContext) {
    var ctx = cv.getContext("2d"), W = 0, H = 0, dpr = 1, vis = false, sec = cv.closest(".pin");
    var size = function () {
      dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size(); window.addEventListener("resize", size);
    var N = window.innerWidth < 700 ? 38 : 64;
    function draw(ts) {
      var t = ts / 1000, p = sec && sec._p || 0;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      var amp = H * (0.16 + p * 0.12), step = W < 700 ? 18 : 14;
      for (var i = 0; i < N; i++) {
        var k = i / N, hue = 36 + k * 10;
        ctx.beginPath();
        for (var x = -40; x <= W + 40; x += step) {
          var u = x / W;
          var y = H * (0.5 - 0.18 * Math.sin(u * 2.2 + 0.6)) +
            Math.sin(u * 5.2 + t * 0.6 + k * 2.4) * amp * (0.35 + k * 0.65) +
            Math.sin(u * 11 - t * 0.9 + k * 6) * amp * 0.12 +
            Math.cos(u * 3 + t * 0.35) * amp * 0.4 * (1 - k);
          if (x < 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "hsla(" + hue + ",62%," + (62 + k * 16) + "%," + (0.08 + k * 0.16) + ")";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      /* искры вдоль волны */
      for (var j = 0; j < 90; j++) {
        var px = ((j * 97.3 + t * 40 * (1 + (j % 5) * .2)) % (W + 80)) - 40, ku = (j % N) / N, uu = px / W;
        var py = H * (0.5 - 0.18 * Math.sin(uu * 2.2 + 0.6)) + Math.sin(uu * 5.2 + t * 0.6 + ku * 2.4) * amp * (0.35 + ku * 0.65) + Math.cos(uu * 3 + t * 0.35) * amp * 0.4 * (1 - ku);
        ctx.fillStyle = "rgba(246,226,180," + (0.25 + 0.5 * Math.abs(Math.sin(t * 2 + j))) + ")";
        ctx.fillRect(px, py, 1.6, 1.6);
      }
      ctx.globalCompositeOperation = "source-over";
      if (vis && !reduce) requestAnimationFrame(draw);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        var was = vis; vis = es[0].isIntersecting;
        if (vis && !was) requestAnimationFrame(draw);
      }).observe(cv);
    }
    requestAnimationFrame(draw);
  }

  /* ================= появление и счётчики ================= */
  var rv = $$(".rv");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add("in"); });
  var cio = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      var el = e.target, to = parseFloat(el.dataset.count), t0;
      (function st(t) {
        if (!t0) t0 = t;
        var q = reduce ? 1 : Math.min((t - t0) / 1600, 1), v = Math.round(to * (1 - Math.pow(1 - q, 3)));
        el.textContent = v.toLocaleString("ru-RU");
        if (q < 1) requestAnimationFrame(st);
      })(performance.now());
    });
  }, { threshold: 0.5 }) : null;
  $$("[data-count]").forEach(function (el) { if (cio) cio.observe(el); else el.textContent = el.dataset.count; });

  /* ================= вкладки услуг ================= */
  var st = $$(".stab");
  st.forEach(function (b) {
    b.addEventListener("click", function () {
      st.forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      $$(".spanel").forEach(function (p) { p.hidden = p.id !== b.getAttribute("aria-controls"); });
    });
  });

  /* ================= калькулятор ================= */
  var cf = $("#calc");
  if (cf) {
    var TYPE = { "Кварц": 1, "Механика": 1.3, "Автоподзавод": 1.5, "Хронограф": 2 };
    var CLS = { "Повседневные": 1, "Средний класс": 1.4, "Премиум": 2.2 };
    var state = { type: "Кварц", cls: "Повседневные", qty: 1, urgent: false };
    $$(".opts", cf).forEach(function (g) {
      $$(".opt", g).forEach(function (b) {
        b.addEventListener("click", function () {
          $$(".opt", g).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
          state[g.dataset.k] = b.dataset.v; calc();
        });
      });
    });
    $$("input[type=checkbox]", cf).forEach(function (c) { c.addEventListener("change", calc); });
    var qo = $("#qty");
    $$(".counter button", cf).forEach(function (b) {
      b.addEventListener("click", function () { state.qty = clamp(state.qty + (+b.dataset.d), 1, 10); qo.textContent = state.qty; calc(); });
    });
    $("#urgent").addEventListener("change", function () { state.urgent = this.checked; calc(); });
    var sumEl = $("#sum"), termEl = $("#term"), list = $("#lines"), shown = 0, raf;
    function animateTo(v) {
      var from = shown, t0 = performance.now();
      cancelAnimationFrame(raf);
      (function f(t) {
        var q = reduce ? 1 : Math.min((t - t0) / 500, 1);
        shown = from + (v - from) * (1 - Math.pow(1 - q, 3));
        sumEl.textContent = rub(shown);
        if (q < 1) raf = requestAnimationFrame(f);
      })(t0);
    }
    function calc() {
      var total = 0, days = 0, lines = [];
      $$("input[type=checkbox]:checked", cf).forEach(function (c) {
        var base = +c.dataset.price, k = CLS[state.cls] * (c.dataset.simple ? 1 : TYPE[state.type]);
        if (c.dataset.only && c.dataset.only !== state.type) return;
        var v = base * k * state.qty;
        total += v; days = Math.max(days, +c.dataset.days);
        lines.push([c.dataset.name, v]);
      });
      if (state.qty >= 3 && total) { lines.push(["Скидка за 3+ часов −10%", -total * 0.1]); total *= 0.9; }
      if (state.urgent && total) { lines.push(["Срочно +30%", total * 0.3]); total *= 1.3; days = Math.max(0, Math.ceil(days / 2)); }
      animateTo(total);
      termEl.textContent = !total ? "Выберите работы" : days === 0 ? "Срок: при вас, 15–30 минут" : "Срок: " + days + " " + (days === 1 ? "день" : days < 5 ? "дня" : "дней");
      list.innerHTML = "";
      lines.forEach(function (l) {
        var li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b");
        a.textContent = l[0]; b.textContent = (l[1] < 0 ? "−" : "") + rub(Math.abs(l[1])); li.appendChild(a); li.appendChild(b); list.appendChild(li);
      });
      $$("[data-only]", cf).forEach(function (c) { c.closest(".chk").style.opacity = c.dataset.only === state.type ? 1 : .4; });
      var txt = "Расчёт: " + state.type + ", " + state.cls + ", часов: " + state.qty + ". " + lines.map(function (l) { return l[0]; }).join(", ") + ". Итого ≈ " + rub(total);
      $("#toBook").href = "kontakty.html?calc=" + encodeURIComponent(txt);
    }
    calc();
  }

  /* ================= контакты: запись ================= */
  var days = $("#days");
  if (days) {
    var DN = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"], chosen = { d: null, s: null };
    var slotsBox = $("#slots");
    var mk = function (tag, cls, txt) { var e = document.createElement(tag); e.className = cls; if (txt) e.textContent = txt; return e; };
    function slots(date) {
      slotsBox.innerHTML = ""; chosen.s = null;
      var end = date.getDay() === 6 ? 16 : 19, seed = date.getDate();
      for (var h = 10; h < end; h++) {
        var b = mk("button", "slot", h + ":00"); b.type = "button";
        b.disabled = (h * 7 + seed) % 5 === 0;
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () {
          $$(".slot", slotsBox).forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
          this.setAttribute("aria-pressed", "true"); chosen.s = this.textContent;
        });
        slotsBox.appendChild(b);
      }
    }
    var d0 = new Date(), first = true;
    for (var i = 0; i < 12; i++) {
      var d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i);
      if (d.getDay() === 0) continue;
      var b = mk("button", "day"); b.type = "button";
      b.innerHTML = "<small></small>"; b.firstChild.textContent = i === 0 ? "сегодня" : DN[d.getDay()];
      b.appendChild(document.createTextNode(d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0")));
      b._d = d; b.setAttribute("aria-pressed", first ? "true" : "false");
      if (first) { chosen.d = d; slots(d); first = false; }
      b.addEventListener("click", function () {
        $$(".day", days).forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        this.setAttribute("aria-pressed", "true"); chosen.d = this._d; slots(this._d);
      });
      days.appendChild(b);
    }
    var q = new URLSearchParams(location.search).get("calc");
    if (q) $("#msg").value = q;
    $("#book").addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = $("#ok"), n = $("#nm").value.trim();
      ok.textContent = "Спасибо" + (n ? ", " + n : "") + "! Заявка принята" + (chosen.s ? " на " + chosen.d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + " в " + chosen.s : "") + ". Мастер перезвонит в течение 15 минут. (Демо: заявка никуда не отправляется.)";
      ok.classList.add("show");
    });
    /* часы работы: сегодня и «открыто сейчас» */
    var now = new Date(), wd = now.getDay(), hh = now.getHours() + now.getMinutes() / 60;
    var li = $('.hours li[data-d~="' + wd + '"]'); if (li) li.classList.add("today");
    var open = wd >= 1 && wd <= 5 ? hh >= 10 && hh < 19 : wd === 6 ? hh >= 10 && hh < 16 : false;
    var stEl = $(".status");
    if (stEl) { stEl.classList.toggle("closed", !open); $("span", stEl).textContent = open ? "Открыто сейчас" : "Сейчас закрыто"; }
  }

  /* ================= помощник ================= */
  var BOT_QA = [
    { k: "цен стоим стоит сколько прайс дорого руб", a: "Ориентиры по ценам в мастерской «{name}»:\n• замена батарейки — от 400 ₽\n• чистка и смазка механизма — от 3 500 ₽\n• замена стекла — от 1 500 ₽\n• полировка — от 2 000 ₽\nТочную сумму посчитает калькулятор на вкладке «Калькулятор»." },
    { k: "батаре элемент питан кварц сел встал стоят", a: "Батарейку меняем при вас за 15–20 минут, от 400 ₽. Сразу проверяем ход и потребление, чтобы новая не села быстро." },
    { k: "срок долго когда готов сколько дней времени", a: "Батарейка и ремешок — при вас. Стекло — 1–2 дня. Чистка и смазка механики — 5–7 дней, хронографы — до 10. Срочно можно в 2 раза быстрее (+30%)." },
    { k: "гарант", a: "На работы даём гарантию: батарейка — 6 месяцев, обслуживание механизма — 12 месяцев. Все условия пишем в квитанции." },
    { k: "запис прийти очеред время свобод", a: "Записаться можно на вкладке «Контакты»: выберите день и время, оставьте телефон. Мастер подтвердит запись звонком." },
    { k: "адрес где наход как добрат проехат располож", a: "Мы находимся: {city}, {addr}. Схема проезда и ориентиры — на вкладке «Контакты»." },
    { k: "работа часы график открыт выходн суббот воскрес", a: "Режим работы: {hours}." },
    { k: "оплат карт налич перевод сбп", a: "Оплата наличными, картой или переводом по СБП. Предоплата не нужна: платите после проверки работы." },
    { k: "стекл царап разбит сапфир минерал", a: "Меняем минеральные и сапфировые стёкла, круглые и фигурные. Минеральное — от 1 500 ₽, сапфир — от 4 000 ₽, обычно 1–2 дня." },
    { k: "механ чистк смазк обслуживан отста спеш отстают спешат", a: "Механика требует чистки и смазки раз в 3–5 лет. Разбираем механизм полностью, моем, смазываем, регулируем ход на приборе. От 3 500 ₽, 5–7 дней." },
    { k: "браслет ремеш укорот звен застеж", a: "Подгоним браслет по руке при вас (от 300 ₽), поменяем ремешок (от 500 ₽), починим застёжку и добавим звенья, если есть подходящие." },
    { k: "полиров царапин корпус блеск", a: "Полируем корпус и браслет, сохраняя заводские грани и сатинирование. От 2 000 ₽, 2–3 дня." },
    { k: "вод влаг герметич запотел нырн плават", a: "Проверяем водозащиту на приборе (от 600 ₽), меняем прокладки. Если стекло запотело изнутри — несите сразу, влага портит механизм." },
    { k: "бренд марк швейцар япон дорог премиум ориент сейко касио", a: "Работаем с японскими, швейцарскими и российскими часами: от повседневных до премиальных. Для дорогих моделей используем оригинальные запчасти." },
    { k: "диагност оценк бесплат посмотр", a: "Диагностика бесплатная, если вы делаете ремонт у нас. Мастер скажет цену до начала работ, без сюрпризов." },
    { k: "выезд курьер достав забрат", a: "Можем забрать часы курьером по городу и вернуть после ремонта. Уточните по телефону {phone}." },
    { k: "настен напольн будильн кукушк", a: "Настенные и настольные часы тоже ремонтируем. Крупные напольные смотрим с выездом." },
    { k: "телефон позвон связ whatsapp ватсап телеграм", a: "Телефон: {phone}. Можно позвонить или написать в WhatsApp, кнопки есть на вкладке «Контакты»." },
    { k: "привет здравств добр", a: "Здравствуйте! Я помощник мастерской «{name}». Спросите о ценах, сроках, гарантии или записи." }
  ];
  var QUICK = ["Сколько стоит?", "Сроки ремонта", "Гарантия", "Записаться", "Где вы находитесь?"];
  var GENERIC = ["цен", "стоим", "стоит", "сколько", "прайс", "дорого", "руб", "срок", "долго", "когда", "времени", "дней", "работа"];
  var norm = function (s) { return s.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); };
  function answer(q) {
    var t = " " + norm(q) + " ", best = null, score = 0;
    BOT_QA.forEach(function (it) {
      var sc = 0;
      it.k.split(" ").forEach(function (w) { if (w && t.indexOf(" " + w) > -1) sc += GENERIC.indexOf(w) > -1 ? 1 : 3; });
      if (sc > score) { score = sc; best = it; }
    });
    return best ? fill(best.a) : fill("Хороший вопрос! Точно ответит мастер. Оставьте телефон на вкладке «Контакты» или напишите в WhatsApp: {phone}.");
  }
  var botBtn = document.createElement("button");
  botBtn.className = "bot-btn"; botBtn.type = "button"; botBtn.setAttribute("aria-label", "Открыть помощника");
  botBtn.innerHTML = icon("chat").replace('stroke="currentColor"', 'stroke="#1a140a"') + '<span class="dot"></span>';
  var bot = document.createElement("div");
  bot.className = "bot"; bot.setAttribute("role", "dialog"); bot.setAttribute("aria-label", "Помощник");
  bot.innerHTML = '<header><span class="av"></span><div><b></b><small>онлайн · отвечает сразу</small></div><button type="button" aria-label="Закрыть">×</button></header><div class="log" aria-live="polite"></div><div class="quick"></div><form><input placeholder="Напишите вопрос…" aria-label="Вопрос"><button aria-label="Отправить">➤</button></form><div class="note">Демо-помощник. Настоящий ИИ-консультант подключается к сайту отдельно</div>';
  $("b", bot).textContent = "Помощник «" + SITE.name + "»";
  $(".av", bot).innerHTML = watchSVG("night").replace("<svg ", '<svg style="width:22px;height:40px" ');
  document.body.appendChild(botBtn); document.body.appendChild(bot);
  var log = $(".log", bot), inp = $("input", bot), greeted = false;
  function say(text, who) {
    var m = document.createElement("div"); m.className = "msg " + who; m.textContent = text;
    log.appendChild(m); log.scrollTop = log.scrollHeight;
  }
  function reply(q) {
    say(q, "u");
    var ty = document.createElement("div"); ty.className = "msg b typing"; ty.innerHTML = "<i></i><i></i><i></i>";
    log.appendChild(ty); log.scrollTop = log.scrollHeight;
    setTimeout(function () { ty.remove(); say(answer(q), "b"); }, 700 + Math.random() * 500);
  }
  QUICK.forEach(function (q) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = q;
    b.addEventListener("click", function () { reply(q); });
    $(".quick", bot).appendChild(b);
  });
  function toggle(open) {
    bot.classList.toggle("open", open);
    if (open && !greeted) { greeted = true; setTimeout(function () { say(fill("Здравствуйте! Я помощник мастерской «{name}». Подскажу цены, сроки и запишу на удобное время."), "b"); }, 300); }
    if (open) setTimeout(function () { inp.focus(); }, 350);
  }
  botBtn.addEventListener("click", function () { toggle(!bot.classList.contains("open")); });
  $("header button", bot).addEventListener("click", function () { toggle(false); });
  $("form", bot).addEventListener("submit", function (e) { e.preventDefault(); var v = inp.value.trim(); if (v) { inp.value = ""; reply(v); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
})();
