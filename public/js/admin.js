import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';

      const cfg = window.SUPABASE_CFG || {};
      const $ = (id) => document.getElementById(id);
      const loginView = $('login-view');
      const dashView = $('dash-view');

      if (!cfg.url || !cfg.anonKey) {
        loginView.hidden = false;
        $('login-note').hidden = false;
        $('login-form').querySelector('button').disabled = true;
      } else {
        const supa = createClient(cfg.url, cfg.anonKey);
        let allRows = [];
        let rangeDays = 30;

        // ---------- auth ----------
        const { data: { session } } = await supa.auth.getSession();
        if (session) enter(); else loginView.hidden = false;

        $('login-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const err = $('login-error');
          err.hidden = true;
          const { error } = await supa.auth.signInWithPassword({
            email: $('lg-email').value.trim(),
            password: $('lg-pass').value,
          });
          if (error) { err.textContent = error.message; err.hidden = false; return; }
          enter();
        });

        $('btn-logout').addEventListener('click', async () => {
          await supa.auth.signOut();
          location.reload();
        });
        $('btn-refresh').addEventListener('click', load);

        document.querySelectorAll('#range-filters [data-days]').forEach((b) => {
          b.addEventListener('click', () => {
            rangeDays = b.dataset.days === 'all' ? 'all' : +b.dataset.days;
            document.querySelectorAll('#range-filters [data-days]').forEach((x) =>
              x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
            render();
          });
        });

        async function enter() {
          loginView.hidden = true;
          dashView.hidden = false;
          await load();
        }

        // ---------- data ----------
        async function load() {
          const { data, error } = await supa
            .from('events')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(10000);
          if (error) { alert('Load failed: ' + error.message); return; }
          allRows = data || [];
          $('dash-updated').textContent = 'updated ' + new Date().toLocaleTimeString();
          render();
        }

        // ---------- aggregation + render ----------
        const dayKey = (d) => {
          const x = new Date(d);
          return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
        };
        const fmt = (n) => n.toLocaleString();
        const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const device = (ua) => /mobile|iphone|android/i.test(ua || '') ? 'mobile' : 'desktop';
        const flagOf = (cc) => cc && /^[A-Za-z]{2}$/.test(cc)
          ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))
          : '';
        const regionName = (() => {
          try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { return null; }
        })();

        function render() {
          const cutoff = rangeDays === 'all' ? 0 : Date.now() - rangeDays * 864e5;
          const rows = allRows.filter((r) => new Date(r.created_at).getTime() >= cutoff);
          const views = rows.filter((r) => r.type === 'pageview');
          const clicks = rows.filter((r) => r.type === 'click');
          const copies = rows.filter((r) => r.type === 'copy');
          const sects = rows.filter((r) => r.type === 'section_view');
          const today = dayKey(new Date());

          $('t-visitors').textContent = fmt(new Set(views.map((r) => r.visitor_id)).size);
          $('t-views').textContent = fmt(views.length);
          $('t-views-today').textContent = fmt(views.filter((r) => dayKey(r.created_at) === today).length) + ' today';
          $('t-clicks').textContent = fmt(clicks.length);
          $('t-copies').textContent = fmt(copies.length);
          $('t-cv').textContent = fmt(clicks.filter((r) => (r.data?.href || '').includes('resume')).length);

          drawLine(views);
          const BTN_NAMES = {
            'theme-toggle': 'Theme (dark/light)', 'cv-open': 'CV open', 'brand-home': 'Logo → top',
            'nav-about': 'Nav: about', 'nav-experience': 'Nav: experience', 'nav-menu': 'Mobile menu', 'hero-cv': 'Résumé (hero)', 'hero-contact': 'Contact (hero)', 'nav-work': 'Nav: work', 'nav-stack': 'Nav: stack', 'nav-contact': 'Nav: contact',
            'hero-view-work': 'View work', 'hero-github': 'GitHub (hero)', 'email': 'Email link',
            'social-github': 'GitHub (social)', 'social-linkedin': 'LinkedIn', 'social-x': 'X', 'social-instagram': 'Instagram',
            'contact-send': 'Send message', 'all-repos': 'All repos', 'project-durian-leaf': 'Project: Durian Leaf',
          };
          drawBars('bars-buttons', tally(clicks.filter((r) => r.data?.button),
            (r) => BTN_NAMES[r.data.button] || r.data.button));
          drawBars('bars-clicks', tally(clicks, (r) => r.data?.text || r.data?.href || '(unknown)'));

          const SECTION_IDS = ['work', 'experience', 'stack', 'about', 'education', 'awards', 'writing', 'contact'];
          const secCount = new Map(SECTION_IDS.map((id) => [id, 0]));
          sects.forEach((r) => {
            const k = r.data?.section;
            if (k) secCount.set(k, (secCount.get(k) || 0) + 1);
          });
          drawBars('bars-sections', [...secCount.entries()].sort((a, b) => b[1] - a[1]));

          fillCopies(copies.slice(0, 20));
          fillEvents(rows.slice(0, 60));
        }

        function tally(rows, keyFn, n = 5) {
          const m = new Map();
          rows.forEach((r) => { const k = keyFn(r); m.set(k, (m.get(k) || 0) + 1); });
          return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
        }

        function drawBars(elId, entries) {
          const el = $(elId);
          if (!entries.length) { el.innerHTML = '<div class="empty-note">no data yet</div>'; return; }
          const max = Math.max(1, entries[0][1]);
          el.innerHTML = entries.map(([label, n]) => `
            <div class="bar-row" title="${esc(label)} — ${n}">
              <span class="bar-row__label">${esc(label)}</span>
              <span class="bar-row__track"><span class="bar-row__fill" style="width:${(n / max) * 100}%"></span></span>
              <span class="bar-row__count">${fmt(n)}</span>
            </div>`).join('');
        }

        // ---------- line chart (canvas, crosshair tooltip) ----------
        let lineDays = [];
        function drawLine(views) {
          const canvas = $('line-chart');
          const ctx = canvas.getContext('2d');
          const dpr = window.devicePixelRatio || 1;
          const W = canvas.clientWidth, H = canvas.clientHeight;
          canvas.width = W * dpr; canvas.height = H * dpr;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);

          const cs = getComputedStyle(document.documentElement);
          const ink = cs.getPropertyValue('--accent').trim();
          const grid = cs.getPropertyValue('--line').trim();
          const faint = cs.getPropertyValue('--faint').trim();

          lineDays = [];
          if (rangeDays === 1) {
            $('line-title').textContent = 'Pageviews per hour';
            const hourKey = (d) => { const x = new Date(d); return dayKey(x) + ' ' + x.getHours(); };
            const byHour = new Map();
            views.forEach((r) => { const k = hourKey(r.created_at); byHour.set(k, (byHour.get(k) || 0) + 1); });
            for (let i = 23; i >= 0; i--) {
              const d = new Date(Date.now() - i * 3600e3);
              lineDays.push({ label: String(d.getHours()).padStart(2, '0') + ':00', n: byHour.get(hourKey(d)) || 0 });
            }
          } else {
            $('line-title').textContent = 'Pageviews per day';
            let days = rangeDays;
            if (days === 'all') {
              const oldest = views.length
                ? new Date(views[views.length - 1].created_at).getTime()
                : Date.now();
              days = Math.max(7, Math.min(730, Math.ceil((Date.now() - oldest) / 864e5) + 1));
            }
            const byDay = new Map();
            views.forEach((r) => { const k = dayKey(r.created_at); byDay.set(k, (byDay.get(k) || 0) + 1); });
            for (let i = days - 1; i >= 0; i--) {
              const d = new Date(Date.now() - i * 864e5);
              lineDays.push({ label: (d.getMonth() + 1) + '/' + d.getDate(), n: byDay.get(dayKey(d)) || 0 });
            }
          }
          const PAD = { l: 34, r: 14, t: 12, b: 24 };
          const max = Math.max(4, ...lineDays.map((d) => d.n));
          const x = (i) => PAD.l + (i / (lineDays.length - 1)) * (W - PAD.l - PAD.r);
          const y = (n) => PAD.t + (1 - n / max) * (H - PAD.t - PAD.b);

          // recessive grid: 3 horizontal lines + y labels
          ctx.strokeStyle = grid; ctx.fillStyle = faint;
          ctx.font = '10px "IBM Plex Mono", monospace';
          ctx.lineWidth = 1;
          [0, 0.5, 1].forEach((f) => {
            const v = Math.round(max * f);
            ctx.beginPath(); ctx.moveTo(PAD.l, y(v)); ctx.lineTo(W - PAD.r, y(v)); ctx.stroke();
            ctx.fillText(String(v), 6, y(v) + 3);
          });
          // x labels: first / middle / last
          [0, Math.floor(lineDays.length / 2), lineDays.length - 1].forEach((i) => {
            ctx.fillText(lineDays[i].label, x(i) - 10, H - 8);
          });

          // the series: 2px ink line
          ctx.strokeStyle = ink; ctx.lineWidth = 2;
          ctx.beginPath();
          lineDays.forEach((d, i) => { i ? ctx.lineTo(x(i), y(d.n)) : ctx.moveTo(x(i), y(d.n)); });
          ctx.stroke();

          // direct label on the latest point only
          const last = lineDays[lineDays.length - 1];
          ctx.fillStyle = ink;
          ctx.beginPath(); ctx.arc(x(lineDays.length - 1), y(last.n), 3, 0, Math.PI * 2); ctx.fill();
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          ctx.fillText(String(last.n), x(lineDays.length - 1) - 14, y(last.n) - 8);

          // crosshair + tooltip
          const tip = $('line-tip');
          canvas.onmousemove = (e) => {
            const rect = canvas.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const i = Math.round(((mx - PAD.l) / (W - PAD.l - PAD.r)) * (lineDays.length - 1));
            if (i < 0 || i >= lineDays.length) { tip.style.display = 'none'; return; }
            tip.style.display = 'block';
            tip.style.left = x(i) + 'px';
            tip.style.top = y(lineDays[i].n) + 'px';
            tip.textContent = lineDays[i].label + ' · ' + lineDays[i].n + ' views';
          };
          canvas.onmouseleave = () => { tip.style.display = 'none'; };
        }

        // ---------- tables ----------
        const vid = (r) => (r.visitor_id || '').slice(-6);
        const when = (r) => new Date(r.created_at).toLocaleString(undefined,
          { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

        function fillCopies(rows) {
          const tb = $('copies-table').querySelector('tbody');
          tb.innerHTML = rows.length
            ? rows.map((r) => `<tr>
                <td class="t-time">${when(r)}</td>
                <td class="t-detail">“${esc(r.data?.text)}”</td>
                <td>${flagOf(r.data?.country)} ${esc(vid(r))}</td>
              </tr>`).join('')
            : '<tr><td colspan="3"><div class="empty-note">nothing copied yet</div></td></tr>';
        }

        function detail(r) {
          if (r.type === 'pageview') return esc(r.path) + (r.referrer ? ' ← ' + esc(r.referrer) : '');
          if (r.type === 'click') return esc(r.data?.text || '') + (r.data?.href ? ' → ' + esc(r.data.href) : '');
          if (r.type === 'copy') return '“' + esc(r.data?.text) + '”';
          if (r.type === 'section_view') return '#' + esc(r.data?.section);
          return '';
        }

        function fillEvents(rows) {
          const tb = $('events-table').querySelector('tbody');
          tb.innerHTML = rows.length
            ? rows.map((r) => `<tr>
                <td class="t-time">${when(r)}</td>
                <td class="t-type"><span class="badge badge--${r.type}">${r.type}</span></td>
                <td class="t-detail">${detail(r)}</td>
                <td>${flagOf(r.data?.country)} ${esc(vid(r))}</td>
                <td>${device(r.ua)} · ${esc(r.lang || '')}</td>
              </tr>`).join('')
            : '<tr><td colspan="5"><div class="empty-note">no events yet — visit the site to generate some</div></td></tr>';
        }

        window.addEventListener('resize', () => { if (!dashView.hidden) render(); });

        // ================= content editor =================
        const SECTION_NAMES = {
          hero: 'Hero', 'meta-strip': 'Meta strip', work: 'Projects', experience: 'Experience',
          stack: 'Stack', about: 'About', education: 'Education', awards: 'Awards',
          writing: 'Writing', contact: 'Contact', footer: 'Footer',
        };
        // sections that support adding NEW items from the CMS (cloned on the live site)
        const EXTRA_DEFS = {
          experience: { key: 'extra.exp', label: 'experience entries',
            fields: [['time', 'Jan 2027 — Present'], ['role', 'Company / role name'], ['sub', 'Position · City'], ['desc', 'What you did there']] },
          awards: { key: 'extra.awards', label: 'awards',
            fields: [['place', '1st place'], ['name', 'Competition name'], ['sub', 'Organizer · Year'], ['desc', 'Short description']] },
          writing: { key: 'extra.writing', label: 'posts',
            fields: [['date', '2027.01'], ['name', 'Post title']] },
        };
        let cmsLoaded = false;
        let cmsOverrides = new Map();
        let cmsExtras = new Map();

        document.querySelectorAll('[data-tab]').forEach((b) => {
          b.addEventListener('click', () => {
            document.querySelectorAll('[data-tab]').forEach((x) =>
              x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
            const tab = b.dataset.tab;
            $('view-analytics').hidden = tab !== 'analytics';
            $('view-content').hidden = tab !== 'content';
            if (tab === 'content' && !cmsLoaded) loadCms();
          });
        });

        async function loadCms() {
          cmsLoaded = true;
          const groupsEl = $('cms-groups');
          try {
            const [pageRes, ovRes] = await Promise.all([
              fetch('/', { cache: 'no-store' }),
              supa.from('content').select('key,value'),
            ]);
            if (ovRes.error) throw new Error(ovRes.error.message +
              ' — did you run supabase/content.sql?');
            cmsOverrides = new Map();
            cmsExtras = new Map();
            (ovRes.data || []).forEach((r) => {
              if (r.key.startsWith('extra.')) cmsExtras.set(r.key, r.value?.items || []);
              else cmsOverrides.set(r.key, r.value?.text ?? '');
            });

            const doc = new DOMParser().parseFromString(await pageRes.text(), 'text/html');
            const groups = new Map();
            doc.querySelectorAll('[data-cms]').forEach((el) => {
              const key = el.getAttribute('data-cms');
              const sec = el.closest('section[id], .meta-strip, header.hero, footer, nav');
              let g = 'misc';
              if (sec) g = sec.id || (sec.classList.contains('hero') ? 'hero'
                : sec.classList.contains('meta-strip') ? 'meta-strip'
                : sec.tagName.toLowerCase());
              const def = el.textContent.trim().replace(/\s+/g, ' ');
              if (!groups.has(g)) groups.set(g, []);
              groups.get(g).push({ key, def });
            });

            groupsEl.innerHTML = '';
            groups.forEach((fields, g) => {
              const editedCount = fields.filter((f) => cmsOverrides.has(f.key)).length;
              const extraDef = EXTRA_DEFS[g];
              const extraItems = extraDef ? (cmsExtras.get(extraDef.key) || []) : [];

              const det = document.createElement('details');
              det.className = 'cms-group';
              const meta = [fields.length + ' fields'];
              if (editedCount) meta.push(editedCount + ' edited');
              if (extraItems.length) meta.push(extraItems.length + ' added');
              det.innerHTML =
                '<summary class="cms-group__head">' +
                  '<span class="cms-group__name">' + esc(SECTION_NAMES[g] || g) + '</span>' +
                  '<span class="cms-group__meta">' + esc(meta.join(' · ')) +
                    ((editedCount || extraItems.length) ? ' <b class="cms-dot">●</b>' : '') +
                  ' <span class="cms-group__chev">▾</span></span>' +
                '</summary>';
              const body = document.createElement('div');
              body.className = 'cms-group__body';

              fields.forEach((f) => {
                const cur = cmsOverrides.has(f.key) ? cmsOverrides.get(f.key) : f.def;
                const wrap = document.createElement('div');
                wrap.className = 'cms-field';
                const edited = cmsOverrides.has(f.key);
                wrap.innerHTML =
                  '<div class="cms-field__head">' +
                    '<span class="cms-field__key">' + esc(f.key) + (edited ? ' <b class="cms-dot">●</b>' : '') + '</span>' +
                    (edited ? '<button type="button" class="cms-revert" data-key="' + esc(f.key) + '">revert</button>' : '') +
                  '</div>';
                const ta = document.createElement('textarea');
                ta.className = 'contact-form__input cms-input';
                ta.rows = Math.min(6, Math.max(1, Math.ceil(cur.length / 80)));
                ta.value = cur;
                ta.dataset.key = f.key;
                ta.dataset.def = f.def;
                wrap.appendChild(ta);
                body.appendChild(wrap);
              });

              // "+ add item" editor for sections that support it
              if (extraDef) {
                const ex = document.createElement('div');
                ex.className = 'cms-extras';
                ex.dataset.extra = extraDef.key;
                ex.innerHTML = '<div class="cms-extras__head">ADDED ' + esc(extraDef.label.toUpperCase()) +
                  ' <span class="cms-group__meta">(saved items appear on the live site)</span></div>' +
                  '<div class="cms-extras__list"></div>' +
                  '<button type="button" class="btn-ghost cms-add">+ ADD</button>';
                const list = ex.querySelector('.cms-extras__list');
                const addItem = (values) => {
                  const item = document.createElement('div');
                  item.className = 'cms-item';
                  item.innerHTML = '<button type="button" class="cms-item__remove">✕ REMOVE</button>' +
                    extraDef.fields.map(([f, ph]) =>
                      '<div class="cms-field__head"><span class="cms-field__key">' + esc(f) + '</span></div>' +
                      '<textarea class="contact-form__input cms-input cms-item__input" rows="1" data-f="' + esc(f) +
                        '" placeholder="' + esc(ph) + '"></textarea>').join('');
                  extraDef.fields.forEach(([f]) => {
                    item.querySelector('[data-f="' + f + '"]').value = (values && values[f]) || '';
                  });
                  item.querySelector('.cms-item__remove').addEventListener('click', () => item.remove());
                  list.appendChild(item);
                };
                extraItems.forEach(addItem);
                ex.querySelector('.cms-add').addEventListener('click', () => addItem());
                body.appendChild(ex);
              }

              det.appendChild(body);
              groupsEl.appendChild(det);
            });

            groupsEl.querySelectorAll('.cms-revert').forEach((b) => {
              b.addEventListener('click', async (e) => {
                e.preventDefault();
                await supa.from('content').delete().eq('key', b.dataset.key);
                cmsLoaded = false; loadCms();
              });
            });
          } catch (e) {
            groupsEl.innerHTML = '<div class="empty-note">Failed to load: ' + esc(e.message) + '</div>';
            cmsLoaded = false;
          }
        }

        $('cms-save').addEventListener('click', async () => {
          const status = $('cms-status');
          status.textContent = 'saving…';
          const upserts = [];
          const deletes = [];
          document.querySelectorAll('.cms-input:not(.cms-item__input)').forEach((ta) => {
            const key = ta.dataset.key;
            const cur = ta.value.trim();
            const def = ta.dataset.def;
            const ov = cmsOverrides.has(key) ? cmsOverrides.get(key) : null;
            if (cur === def) { if (ov !== null) deletes.push(key); return; }
            if (cur !== ov) upserts.push({ key, value: { text: cur }, updated_at: new Date().toISOString() });
          });
          // added items (experience / awards / writing)
          document.querySelectorAll('.cms-extras').forEach((ex) => {
            const key = ex.dataset.extra;
            const items = [...ex.querySelectorAll('.cms-item')].map((b) =>
              Object.fromEntries([...b.querySelectorAll('[data-f]')].map((i) => [i.dataset.f, i.value.trim()])))
              .filter((it) => Object.values(it).some((v) => v));
            const prev = JSON.stringify(cmsExtras.get(key) || []);
            if (items.length) {
              if (JSON.stringify(items) !== prev)
                upserts.push({ key, value: { items }, updated_at: new Date().toISOString() });
            } else if (cmsExtras.has(key)) {
              deletes.push(key);
            }
          });
          try {
            if (upserts.length) {
              const { error } = await supa.from('content').upsert(upserts);
              if (error) throw new Error(error.message);
            }
            if (deletes.length) {
              const { error } = await supa.from('content').delete().in('key', deletes);
              if (error) throw new Error(error.message);
            }
            status.textContent = '✓ saved (' + upserts.length + ' changed, ' + deletes.length + ' reverted)';
            cmsLoaded = false; loadCms();
          } catch (e) {
            status.textContent = '✗ ' + e.message;
          }
        });
      }
