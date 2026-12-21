/* متابعة — كل حاجة في مكان واحد */
(function () {
  'use strict';

  var TZ = 'Africa/Cairo';
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

  function ar(s) {
    return String(s).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }

  function parts(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return null;
    var f = new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: false
    }).formatToParts(d).reduce(function (o, p) { o[p.type] = p.value; return o; }, {});
    return {
      y: +f.year, m: +f.month, d: +f.day,
      h: +f.hour % 24, mi: +f.minute, date: d
    };
  }

  function hour12(h) {
    var suffix = h < 12 ? 'ص' : 'م';
    var hh = h % 12; if (hh === 0) hh = 12;
    return { h: hh, suffix: suffix };
  }

  function isDateOnly(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }

  function fmtWhen(iso, withTime) {
    if (isDateOnly(iso)) {
      var q = String(iso).split('-');
      return ar(+q[2]) + ' ' + MONTHS[+q[1] - 1];
    }
    var p = parts(iso);
    if (!p) return '';
    var s = ar(p.d) + ' ' + MONTHS[p.m - 1];
    if (withTime) {
      var t = hour12(p.h);
      s += ' · ' + ar(t.h) + ':' + ar(('0' + p.mi).slice(-2)) + ' ' + t.suffix;
    }
    return s;
  }

  function rel(iso) {
    if (isDateOnly(iso)) {
      var today = parts(new Date().toISOString());
      var q = String(iso).split('-');
      var a = Date.UTC(+q[0], +q[1] - 1, +q[2]);
      var b = Date.UTC(today.y, today.m - 1, today.d);
      var days = Math.round((b - a) / 86400000);
      if (days <= 0) return 'النهاردة';
      if (days === 1) return 'أمبارح';
      if (days === 2) return 'قبل يومين';
      if (days < 11) return 'قبل ' + ar(days) + ' أيام';
      if (days < 30) return 'قبل ' + ar(days) + ' يوم';
      var mo = Math.floor(days / 30);
      if (mo === 1) return 'قبل شهر';
      if (mo === 2) return 'قبل شهرين';
      if (mo < 12) return 'قبل ' + ar(mo) + ' شهور';
      return 'قبل ' + ar(Math.floor(mo / 12)) + ' سنة';
    }
    var p = parts(iso);
    if (!p) return '';
    var mins = Math.round((Date.now() - p.date.getTime()) / 60000);
    if (mins < 0) mins = 0;
    if (mins < 1) return 'دلوقتى';
    if (mins < 60) {
      if (mins === 1) return 'قبل دقيقة';
      if (mins === 2) return 'قبل دقيقتين';
      if (mins < 11) return 'قبل ' + ar(mins) + ' دقايق';
      return 'قبل ' + ar(mins) + ' دقيقة';
    }
    var h = Math.floor(mins / 60);
    if (h < 24) {
      if (h === 1) return 'قبل ساعة';
      if (h === 2) return 'قبل ساعتين';
      if (h < 11) return 'قبل ' + ar(h) + ' ساعات';
      return 'قبل ' + ar(h) + ' ساعة';
    }
    var d = Math.floor(h / 24);
    if (d < 30) {
      if (d === 1) return 'قبل يوم';
      if (d === 2) return 'قبل يومين';
      if (d < 11) return 'قبل ' + ar(d) + ' أيام';
      return 'قبل ' + ar(d) + ' يوم';
    }
    var mo = Math.floor(d / 30);
    if (mo === 1) return 'قبل شهر';
    if (mo === 2) return 'قبل شهرين';
    if (mo < 12) return 'قبل ' + ar(mo) + ' شهور';
    var y = Math.floor(mo / 12);
    if (y === 1) return 'قبل سنة';
    if (y === 2) return 'قبل سنتين';
    return 'قبل ' + ar(y) + ' سنين';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  var STATE = { pub: ['منشور', 'pub'], sch: ['مجدول', 'sch'], prv: ['خاص', 'prv'] };

  function sectionHead(title, checkedAt, stale, hideWhen) {
    var when = hideWhen ? '' : (checkedAt ? 'آخر تحديث ' + rel(checkedAt) : 'لسه ما اتحدّثش');
    return '<div class="sec-head"><h2>' + esc(title) + '</h2><span class="when">' + esc(when) + '</span></div>' +
      (stale ? '<div class="warn">المصدر ما ردّش آخر مرة — اللى ظاهر هو آخر حاجة معروفة، وتاريخها تحت.</div>' : '');
  }

  function card(opts) {
    var tag = opts.url ? 'a' : 'div';
    var href = opts.url ? ' href="' + esc(opts.url) + '" target="_blank" rel="noopener"' : '';
    return '<' + tag + ' class="card"' + href + '>' + opts.inner + '</' + tag + '>';
  }

  function renderUpdates(sec) {
    var out = sectionHead('آخر تحديث', sec.checked_at, sec.stale, true);
    (sec.items || []).forEach(function (u) {
      var inner = '<div class="row-top"><span class="name">' + esc(u.title) + '</span>' +
        '<span class="chip upd">' + esc(u.kind) + '</span></div>' +
        '<div class="meta">' + esc(rel(u.at)) + (u.where ? ' · ' + esc(u.where) : '') + '</div>';
      out += card({ url: u.url, inner: inner });
    });
    if (!(sec.items || []).length) out += '<div class="empty">مفيش جديد النهاردة</div>';
    return '<section id="updates">' + out + '</section>';
  }

  function renderWork(sec) {
    var out = sectionHead('الشغال دلوقتى', sec.checked_at, sec.stale, true);
    (sec.items || []).forEach(function (it) {
      var meta = [];
      if (it.updated_at) meta.push('آخر تحديث ' + rel(it.updated_at));
      if (it.source) meta.push(it.source);
      var inner = '<div class="row-top"><span class="name">' + esc(it.title) + '</span>' +
        (it.url ? '<span class="chev">‹</span>' : '') + '</div>' +
        '<div class="line">' + esc(it.line) + '</div>' +
        (meta.length ? '<div class="meta">' + meta.map(function (m) { return '<span class="mi">' + esc(m) + '</span>'; }).join('') + '</div>' : '');
      out += card({ url: it.url, inner: inner });
    });
    if (!(sec.items || []).length) out += '<div class="empty">مفيش حاجة شغالة دلوقتى</div>';
    return '<section id="work">' + out + '</section>';
  }

  function renderVideos(sec) {
    var out = sectionHead('الفيديوهات', sec.checked_at, sec.stale);
    (sec.channels || []).forEach(function (ch) {
      out += '<div class="chan"><div class="chan-head"><span>' + esc(ch.name) + '</span>' +
        (ch.url ? '<a href="' + esc(ch.url) + '" target="_blank" rel="noopener">القناة</a>' : '') + '</div>';
      if (!ch.videos || !ch.videos.length) {
        out += '<div class="empty">' + esc(ch.note || 'مفيش فيديوهات لسه') + '</div>';
      } else {
        ch.videos.forEach(function (v) {
          var st = STATE[v.state] || STATE.pub;
          var inner = '<div class="vid"><div><div class="t">' + esc(v.title) + '</div>' +
            '<div class="when">' + esc(fmtWhen(v.at, true)) + '</div></div>' +
            '<span class="chip ' + st[1] + '">' + st[0] + '</span></div>';
          out += card({ url: v.url, inner: inner });
        });
      }
      out += '</div>';
    });
    return '<section id="videos">' + out + '</section>';
  }

  function renderApps(sec) {
    var out = sectionHead('التطبيقات', sec.checked_at, sec.stale);
    (sec.items || []).forEach(function (a) {
      var inner = '<div class="row-top"><span class="name">' + esc(a.name) + '</span>' +
        '<span class="chip ' + (a.live ? 'live' : 'down') + '">' + (a.live ? 'التحميل شغال' : 'الرابط مش شغال') + '</span></div>' +
        '<div class="line">الإصدار ' + esc(ar(a.version || '')) + (a.note ? ' · ' + esc(a.note) : '') + '</div>' +
        (a.updated_at ? '<div class="meta">آخر تحديث ' + esc(rel(a.updated_at)) + '</div>' : '');
      out += card({ url: a.url, inner: inner });
    });
    return '<section id="apps">' + out + '</section>';
  }

  function renderWaiting(sec) {
    var out = sectionHead('مستنى منك', sec.checked_at, sec.stale);
    (sec.items || []).forEach(function (w) {
      var inner = '<div class="row-top"><span class="name">' + esc(w.title) + '</span>' +
        (w.url ? '<span class="chev">‹</span>' : '') + '</div>' +
        '<div class="line">' + esc(w.detail) + '</div>' +
        (w.since ? '<div class="meta">من ' + esc(fmtWhen(w.since, false)) + '</div>' : '');
      out += card({ url: w.url, inner: inner });
    });
    if (!(sec.items || []).length) out += '<div class="empty">مفيش حاجة مستنية منك دلوقتى</div>';
    return '<section id="waiting">' + out + '</section>';
  }

  function render(data) {
    var app = document.getElementById('app');
    app.innerHTML =
      renderUpdates(data.updates || {}) +
      renderWork(data.work || {}) +
      renderVideos(data.videos || {}) +
      renderApps(data.apps || {}) +
      renderWaiting(data.waiting || {});

    var stamp = document.getElementById('stamp');
    stamp.textContent = data.built_at
      ? 'آخر تحديث للبيانات ' + rel(data.built_at) + ' · ' + fmtWhen(data.built_at, true)
      : 'البيانات مش محمّلة';

    document.getElementById('tabs').hidden = false;
    watchTabs();
  }

  function fail(err) {
    var app = document.getElementById('app');
    app.innerHTML = '<div class="warn">مش قادرين نجيب البيانات دلوقتى. ' +
      'افتح التطبيق تانى وانت متصل بالإنترنت.</div>' +
      '<button class="reload" style="width:auto;border-radius:12px;padding:12px 18px" onclick="location.reload()">جرّب تانى</button>';
    console.error(err);
  }

  function load() {
    var url = 'data.json?t=' + Date.now();
    fetch(url, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        try { localStorage.setItem('mutaabaa-data', JSON.stringify(d)); } catch (e) {}
        render(d);
      })
      .catch(function (e) {
        var cached = null;
        try { cached = JSON.parse(localStorage.getItem('mutaabaa-data') || 'null'); } catch (e2) {}
        if (cached) {
          render(cached);
          var stamp = document.getElementById('stamp');
          stamp.textContent = 'مفيش إنترنت — باضهر آخر نسخة محفوظة (' + rel(cached.built_at) + ')';
        } else {
          fail(e);
        }
      });
  }

  var tabsWatched = false;
  function watchTabs() {
    if (tabsWatched) return;
    tabsWatched = true;
    var links = [].slice.call(document.querySelectorAll('.tab'));
    var secs = ['updates', 'work', 'videos', 'apps', 'waiting'].map(function (id) { return document.getElementById(id); });
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var i = secs.indexOf(en.target);
        if (i < 0) return;
        links.forEach(function (l, j) { l.classList.toggle('active', i === j); });
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    secs.forEach(function (s) { if (s) io.observe(s); });
  }

  document.getElementById('reload').addEventListener('click', function () {
    var b = this;
    b.classList.add('busy');
    load();
    setTimeout(function () { b.classList.remove('busy'); }, 900);
  });

  load();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
