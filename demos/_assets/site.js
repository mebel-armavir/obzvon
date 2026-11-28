/* Интерактив демо-сайтов. Данные сайта лежат в window.SITE (генерирует tools/build.py). */
(function () {
  "use strict";
  var S = window.SITE || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rub = function (n) { return Math.round(n / 10) * 10 === 0 ? "0 ₽" : (Math.round(n / 10) * 10).toLocaleString("ru-RU") + " ₽"; };
  var fill = function (t) {
    return String(t).replace(/\{name\}/g, S.name).replace(/\{city\}/g, S.city || "")
      .replace(/\{where\}/g, S.where || S.city || "").replace(/\{phone\}/g, S.phone || "указанному на сайте");
  };

  /* ---------- меню ---------- */
  var top = $(".top");
  var setTop = function () { if (top) document.documentElement.style.setProperty("--top-h", top.offsetHeight + "px"); };
  setTop(); window.addEventListener("resize", setTop);
  var burger = $(".burger");
  if (burger) burger.addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    burger.setAttribute("aria-expanded", open);
  });

  /* ---------- появление при прокрутке ---------- */
  var rv = $$(".rv, .step");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    rv.forEach(function (el) { io.observe(el); });
  }
  setTimeout(function () { rv.forEach(function (el) { el.classList.add("in"); }); }, 3500);

  /* ---------- счётчики ---------- */
  $$("[data-count]").forEach(function (el) {
    var to = parseFloat(el.dataset.count), dec = (el.dataset.count.split(".")[1] || "").length, t0;
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min((t - t0) / 1400, 1), v = to * (1 - Math.pow(1 - p, 3));
      el.textContent = v.toFixed(dec).replace(".", ",");
      if (p < 1) requestAnimationFrame(step);
    }
    setTimeout(function () { requestAnimationFrame(step); }, 400);
  });

  /* ---------- вкладки услуг ---------- */
  var tabs = $$(".tab");
  tabs.forEach(function (t) {
    t.addEventListener("click", function () {
      tabs.forEach(function (x) { x.setAttribute("aria-selected", x === t); });
      $$(".panel").forEach(function (p) { p.hidden = p.id !== t.getAttribute("aria-controls"); });
    });
  });

  /* ---------- калькулятор ---------- */
  var box = $("#calc");
  if (box && S.calc) {
    var C = S.calc, vals = {}, labels = {};
    var form = $(".calc-form", box), sumEl = $(".sum", box), rows = $(".rows", box);
    C.fields.forEach(function (f) {
      var w = document.createElement("div"); w.className = "field";
      if (f.type === "range") {
        vals[f.id] = f.value;
        w.innerHTML = '<label for="c-' + f.id + '"><span></span><output></output></label><input type="range" id="c-' + f.id + '">';
        w.querySelector("span").textContent = f.label;
        var r = w.querySelector("input"), o = w.querySelector("output");
        r.min = f.min; r.max = f.max; r.step = f.step; r.value = f.value;
        var show = function () { o.textContent = String(r.value).replace(".", ",") + " " + (f.unit || ""); };
        show();
        r.addEventListener("input", function () { vals[f.id] = parseFloat(r.value); show(); calc(); });
        labels[f.id] = function () { return f.label + ": " + String(vals[f.id]).replace(".", ",") + " " + (f.unit || ""); };
      } else if (f.type === "select") {
        vals[f.id] = f.options[0][1];
        w.innerHTML = '<span class="lbl"></span><div class="opts" role="group"></div>';
        w.querySelector(".lbl").textContent = f.label;
        var opts = w.querySelector(".opts"), chosen = f.options[0][0];
        f.options.forEach(function (op, i) {
          var b = document.createElement("button"); b.type = "button"; b.className = "opt";
          b.setAttribute("aria-pressed", i === 0); b.textContent = op[0];
          b.addEventListener("click", function () {
            $$(".opt", opts).forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
            vals[f.id] = op[1]; chosen = op[0]; calc();
          });
          opts.appendChild(b);
        });
        labels[f.id] = function () { return f.label + ": " + chosen; };
      } else {
        vals[f.id] = 0;
        w.innerHTML = '<label class="toggle"><span></span><input type="checkbox"></label>';
        w.querySelector("span").textContent = f.label + " (+" + rub(f.price) + ")";
        var cb = w.querySelector("input");
        cb.addEventListener("change", function () { vals[f.id] = cb.checked ? f.price : 0; calc(); });
        labels[f.id] = function () { return vals[f.id] ? f.label : ""; };
      }
      form.appendChild(w);
    });
    var ids = C.fields.map(function (f) { return f.id; });
    var fn = new Function(ids.join(","), "return (" + C.formula + ");");
    var shown = 0, anim;
    var calc = function () {
      var total = Math.max(0, fn.apply(null, ids.map(function (k) { return vals[k]; })));
      cancelAnimationFrame(anim);
      var from = shown, t0;
      (function tick(t) {
        if (!t0) t0 = t;
        var p = Math.min((t - t0) / 450, 1);
        shown = from + (total - from) * (1 - Math.pow(1 - p, 3));
        sumEl.textContent = rub(shown);
        if (p < 1) anim = requestAnimationFrame(tick);
      })(performance.now());
      rows.innerHTML = "";
      ids.forEach(function (k) {
        var t = labels[k](); if (!t) return;
        var d = document.createElement("div"); d.textContent = t; rows.appendChild(d);
      });
      var link = $(".calc-book", box);
      if (link) link.href = "kontakty.html?calc=" + encodeURIComponent("Расчёт: " + rub(total));
      box.dataset.total = Math.round(total);
    };
    calc();
  }

  /* ---------- запись: дни и время ---------- */
  var days = $(".days");
  if (days) {
    var names = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"], picked = { day: "", time: "" };
    for (var i = 0; i < 7; i++) {
      var d = new Date(); d.setDate(d.getDate() + i);
      var b = document.createElement("button"); b.type = "button"; b.className = "day";
      b.innerHTML = (i === 0 ? "сегодня" : i === 1 ? "завтра" : names[d.getDay()]) + "<b>" + d.getDate() + "</b>";
      b.dataset.label = d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
      b.setAttribute("aria-pressed", i === 0);
      days.appendChild(b);
    }
    picked.day = $(".day").dataset.label;
    var slotsBox = $(".slots");
    var renderSlots = function (seed) {
      slotsBox.innerHTML = "";
      ["09:00", "10:30", "12:00", "13:30", "15:00", "16:30", "18:00"].forEach(function (t, k) {
        var s = document.createElement("button"); s.type = "button"; s.className = "slot"; s.textContent = t;
        s.setAttribute("aria-pressed", "false");
        if ((k * 7 + seed) % 5 === 0) s.disabled = true;
        s.addEventListener("click", function () {
          $$(".slot").forEach(function (x) { x.setAttribute("aria-pressed", x === s); }); picked.time = t;
        });
        slotsBox.appendChild(s);
      });
      picked.time = "";
    };
    renderSlots(1);
    $$(".day").forEach(function (b, k) {
      b.addEventListener("click", function () {
        $$(".day").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        picked.day = b.dataset.label; renderSlots(k + 2);
      });
    });
    var q = new URLSearchParams(location.search).get("calc");
    var note = $("#f-note"); if (q && note) note.value = q;
    var f = $(".book");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = $(".ok", f);
      ok.hidden = false;
      ok.textContent = "Это демо-сайт, заявка никуда не ушла. На настоящем сайте «" + S.name + "» получит её в Telegram: " +
        picked.day + (picked.time ? " в " + picked.time : "") + ". Администратор перезвонит и подтвердит запись.";
    });
  }

  /* ---------- чат-помощник ---------- */
  var norm = function (t) { return String(t).toLowerCase().replace(/ё/g, "е").replace(/[^\wа-я0-9\s]/g, " ").replace(/\s+/g, " ").trim(); };
  var answer = function (q) {
    var t = " " + norm(q) + " ", best = null, score = 0;
    (S.faq || []).forEach(function (item) {
      var s = 0;
      item[0].forEach(function (k) {
        var nk = norm(k);
        var hit = t.indexOf(nk) !== -1 || nk.split(" ").every(function (w) { return t.indexOf(w) !== -1; });
        if (hit) s += nk.length > 4 ? 2 : 1;
      });
      if (norm(item[1]) === norm(q)) s += 10;
      if (s > score) { score = s; best = item; }
    });
    if (best) return fill(best[2]);
    if (/привет|здравств|добрый/.test(t)) return fill("Здравствуйте! Я помощник «{name}». Спросите про цены, сроки, запись или адрес.");
    if (/спасиб/.test(t)) return "Пожалуйста! Если появятся вопросы, пишите.";
    return fill("Тут лучше уточнить у администратора: позвоните {phone} или оставьте номер на странице «Контакты», и вам перезвонят.");
  };
  var btn = $(".bot-btn"), panel = $(".bot");
  if (btn && panel) {
    var log = $(".bot-log", panel), started = false;
    var add = function (text, who) {
      var m = document.createElement("div"); m.className = "msg " + who; m.textContent = text;
      log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
    };
    var reply = function (text) {
      var ty = document.createElement("div"); ty.className = "msg bot-m typing"; ty.innerHTML = "<i></i><i></i><i></i>";
      log.appendChild(ty); log.scrollTop = log.scrollHeight;
      setTimeout(function () { ty.remove(); add(text, "bot-m"); }, 650 + Math.min(text.length * 8, 900));
    };
    var ask = function (q) { if (!q.trim()) return; add(q, "me"); reply(answer(q)); };
    var toggle = function (open) {
      panel.hidden = !open; btn.setAttribute("aria-expanded", open);
      if (open && !started) { started = true; reply(fill("Здравствуйте! Я онлайн-помощник «{name}». Отвечу про цены, сроки и запись. Что подсказать?")); }
      if (open) setTimeout(function () { $(".bot-form input", panel).focus(); }, 50);
    };
    btn.addEventListener("click", function () { toggle(panel.hidden); });
    $(".bot-head button", panel).addEventListener("click", function () { toggle(false); });
    (S.quick || []).forEach(function (q) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = q;
      b.addEventListener("click", function () { ask(q); });
      $(".bot-quick", panel).appendChild(b);
    });
    $(".bot-form", panel).addEventListener("submit", function (e) {
      e.preventDefault(); var i = $("input", this); ask(i.value); i.value = "";
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) toggle(false); });
  }
})();
