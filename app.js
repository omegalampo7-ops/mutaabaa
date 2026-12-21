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

  var DATA = null;
  var STATE = { pub: ['منشور', 'pub'], sch: ['مجدول', 'sch'], prv: ['خاص', 'prv'] };

  function sectionHead(title, checkedAt, stale, hideWhen, suffix) {
    var when = hideWhen ? '' : (checkedAt ? 'آخر تحديث ' + rel(checkedAt) + (suffix || '') : 'لسه ما اتحدّثش');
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
    var when = sec.live_at ? sec.live_at : sec.checked_at;
    var out = sectionHead('الفيديوهات', when, sec.stale, false, sec.live ? ' · من يوتيوب مباشرة' : '');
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

  // ---------- تحديث الفيديوهات مباشرة من يوتيوب (اختيارى، طرف تالت) ----------
  var LIVE_FEEDS = [
    { key: 'lampbook', rss: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCy_z3vKMnY2cr0rd94JVSKw' },
    { key: 'kids', rss: 'https://www.youtube.com/feeds/videos.xml?playlist_id=UUSO1zPJ8b7trqsdvYoeXP7Q' },
    { key: 'made', rss: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCbvjlTnuDkEUvtJr5QkCNrg' },
    { key: 'apps', rss: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCfN6qEn3szOLFClMD6U1PTA' }
  ];
  var LIVE_TTL = 3600000; // مرة كل ساعة بالكتير
  var LIVE = null;

  function liveCache() {
    try { return JSON.parse(localStorage.getItem('mutaabaa-live') || 'null'); } catch (e) { return null; }
  }

  function applyLive(data, cache) {
    if (!cache || !cache.channels) return data;
    var copy = JSON.parse(JSON.stringify(data));
    (copy.videos.channels || []).forEach(function (ch) {
      var fresh = cache.channels[ch.key];
      if (!fresh || !fresh.length) return;
      var sch = (ch.videos || []).filter(function (v) { return v.state === 'sch'; });
      ch.videos = sch.concat(fresh).slice(0, 10);
    });
    copy.videos.live = true;
    copy.videos.live_at = cache.at;

    // قسم «آخر تحديث» كمان يتحدّث من نفس البيانات الحية
    var vids = [];
    (copy.videos.channels || []).forEach(function (ch) {
      (ch.videos || []).forEach(function (v) {
        if (v.state !== 'pub') return;
        vids.push({ kind: 'فيديو جديد', title: v.title, at: v.at, url: v.url, where: ch.name });
      });
    });
    var apps = ((data.updates || {}).items || []).filter(function (u) { return u.kind !== 'فيديو جديد'; });
    var all = vids.concat(apps).sort(function (a, b) {
      return new Date(b.at) - new Date(a.at);
    }).slice(0, 5);
    if (all.length) {
      copy.updates = { checked_at: cache.at, items: all };
    }
    return copy;
  }

  function refreshLive(data, rerender) {
    var cache = liveCache();
    if (cache && cache.channels) { LIVE = cache; if (rerender) rerender(applyLive(data, cache)); }
    if (cache && (Date.now() - cache.at) < LIVE_TTL) return;
    var out = {}, done = 0;
    LIVE_FEEDS.forEach(function (f) {
      var u = 'https://api.rss2json.com/v1/api.json?count=12&rss_url=' + encodeURIComponent(f.rss);
      fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || j.status !== 'ok' || !j.items) return;
        out[f.key] = j.items.map(function (it) {
          return {
            id: (it.link || '').split('v=')[1] || it.guid || '',
            title: it.title || '',
            at: it.pubDate ? new Date(it.pubDate.replace(' ', 'T') + 'Z').toISOString() : '',
            state: 'pub',
            url: it.link || ''
          };
        }).filter(function (v) { return v.title && v.at; });
      }).catch(function () {}).then(function () {
        done++;
        if (done < LIVE_FEEDS.length) return;
        var keys = Object.keys(out);
        if (!keys.length) return; // فشل كامل: نسيب data.json زى ما هو
        var merged = { at: Date.now(), channels: {} };
        LIVE_FEEDS.forEach(function (f) {
          merged.channels[f.key] = out[f.key] || ((cache && cache.channels && cache.channels[f.key]) || []);
        });
        try { localStorage.setItem('mutaabaa-live', JSON.stringify(merged)); } catch (e) {}
        LIVE = merged;
        if (rerender) rerender(applyLive(data, merged));
      });
    });
  }

  function paint(data) {
    var app = document.getElementById('app');
    app.innerHTML =
      renderUpdates(data.updates || {}) +
      renderWork(data.work || {}) +
      renderVideos(data.videos || {}) +
      renderApps(data.apps || {}) +
      renderWaiting(data.waiting || {});
    watchTabs();
  }

  function render(data) {
    DATA = data;
    paint(applyLive(data, LIVE));
    refreshLive(data, function (d) {
      var v = document.getElementById('videos');
      if (v) {
        var t1 = document.createElement('div');
        t1.innerHTML = renderVideos(d.videos || {});
        v.replaceWith(t1.firstElementChild);
      }
      if (d.videos && d.videos.live_at) setStamps(data, d.videos.live_at);
      var u = document.getElementById('updates');
      if (u && d.updates) {
        var t2 = document.createElement('div');
        t2.innerHTML = renderUpdates(d.updates);
        u.replaceWith(t2.firstElementChild);
      }
    });

    setStamps(data, null);

    document.getElementById('tabs').hidden = false;
  }


  function setStamps(data, liveAt) {
    var stamp = document.getElementById('stamp');
    if (!stamp) return;
    var dataWhen = data && data.built_at ? fmtWhen(data.built_at, true) : '';
    var vids = liveAt
      ? 'الفيديوهات: من يوتيوب مباشرة · آخر تحديث ' + fmtWhen(liveAt, true)
      : 'الفيديوهات: آخر محاولة تحديث ' + (dataWhen || '—');
    var vers = 'الإصدارات والحالة: آخر تحديث ' + (dataWhen || '—');
    stamp.innerHTML = '<span style="display:block">' + esc(vids) + '</span>' +
                      '<span style="display:block">' + esc(vers) + '</span>';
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
