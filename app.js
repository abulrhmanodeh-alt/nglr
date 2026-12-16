// 💜 لوحة نجلر — Firebase (قراءة مباشرة) + أوامر للبوت عبر nglr_commands
(function () {
  'use strict';
  const CFG = window.NGLR;
  firebase.initializeApp(CFG.firebase);
  const auth = firebase.auth(), db = firebase.firestore();
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const C = (n) => db.collection('nglr_' + n);
  let GID = null, G = null, TK = [], AP = [], ST = [], unsub = [];

  // ---------- أدوات ----------
  function el(tag, attrs, kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } (kids || []).forEach((c) => c != null && e.append(c)); return e; }
  let tt; function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(tt); tt = setTimeout(() => (t.className = 'toast'), 3200); }
  const ago = (ms) => { if (!ms) return '—'; const s = (Date.now() - ms) / 1000; if (s < 60) return 'الحين'; if (s < 3600) return `قبل ${Math.floor(s / 60)} د`; if (s < 86400) return `قبل ${Math.floor(s / 3600)} س`; return `قبل ${Math.floor(s / 86400)} يوم`; };
  const fmt = (n) => (n ?? 0).toLocaleString('ar-SA');
  const empty = (t, s) => el('div', { class: 'empty' }, [el('b', { text: t }), s || '']);
  const av = (u) => el('img', { src: u || 'https://cdn.discordapp.com/embed/avatars/0.png', alt: '', loading: 'lazy' });

  function cmd(type, payload) {
    return C('commands').add({ uid: auth.currentUser.uid, gid: GID, type, payload: JSON.parse(JSON.stringify(payload || {})), status: 'pending', at: Date.now() }).then((ref) => new Promise((ok, no) => {
      const t = setTimeout(() => { un(); no(new Error('البوت ما رد — تأكد إنه شغّال')); }, 25000);
      const un = ref.onSnapshot((s) => { const d = s.data(); if (!d) return; if (d.status === 'done') { clearTimeout(t); un(); ok(d.result || {}); } else if (d.status === 'error') { clearTimeout(t); un(); no(new Error(d.error)); } });
    }));
  }

  // ---------- الدخول ----------
  function show(id) { ['gate', 'picker', 'app'].forEach((x) => ($('#' + x).hidden = x !== id)); }
  function gate(msg) { if (msg) $('#gateMsg').textContent = msg; show('gate'); }
  $('#loginBtn').addEventListener('click', (e) => {
    e.preventDefault();
    const st = Math.random().toString(36).slice(2); try { sessionStorage.setItem('ng_state', st); } catch {}
    location.href = `https://discord.com/oauth2/authorize?client_id=${CFG.clientId}&response_type=token&scope=identify%20guilds&state=${st}&redirect_uri=${encodeURIComponent(CFG.site)}`;
  });
  $('#logout').addEventListener('click', async () => { unsub.forEach((u) => u()); try { localStorage.removeItem('ng_gid'); } catch {} await auth.signOut(); gate('تم تسجيل الخروج.'); });

  async function start() {
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('error')) { history.replaceState(null, '', location.pathname); return gate('ما تم السماح — جرّب مرة ثانية.'); }
    if (h.get('access_token')) {
      history.replaceState(null, '', location.pathname);
      let st = null; try { st = sessionStorage.getItem('ng_state'); } catch {}
      if (st && h.get('state') !== st) return gate('رابط الدخول غير صالح، جرّب مرة ثانية.');
      if (!auth.currentUser) await auth.signInAnonymously();
      $('#gateMsg').textContent = '⏳ جاري التحقق من حسابك…'; show('gate');
      await C('sessions').doc(auth.currentUser.uid).set({ token: h.get('access_token'), status: 'pending', at: Date.now() });
    }
    auth.onAuthStateChanged((u) => {
      if (!u) return gate();
      const un = C('sessions').doc(u.uid).onSnapshot((s) => {
        const d = s.data();
        if (!d) return gate();
        if (d.status === 'pending') return gate('⏳ جاري التحقق من حسابك… (البوت لازم يكون شغّال)');
        if (d.status === 'error') return gate(d.error || 'صار خطأ، سجّل دخول من جديد.');
        $('#meAv').src = d.user?.avatar || ''; $('#meName').textContent = d.user?.name || '—';
        const gs = d.guilds || [];
        if (!gs.length) return gate('ما لقيت سيرفر فيه بوت نجلر وعندك فيه صلاحية «إدارة السيرفر».');
        let saved = null; try { saved = localStorage.getItem('ng_gid'); } catch {}
        if (gs.length === 1 || gs.includes(saved)) return open(gs.includes(saved) ? saved : gs[0]);
        picker(gs);
      }, () => gate('انتهت الجلسة — سجّل دخول من جديد.'));
      unsub.push(un);
    });
  }

  async function picker(ids) {
    show('picker'); const box = $('#pickList'); box.replaceChildren();
    for (const id of ids) {
      const d = (await C('guilds').doc(id).get().catch(() => null))?.data();
      box.append(el('button', { class: 'nav', onclick: () => open(id) }, [av(d?.icon), ' ', d?.name || id]));
    }
  }

  // ---------- فتح السيرفر ----------
  function open(gid) {
    if (GID === gid) return show('app');
    GID = gid; try { localStorage.setItem('ng_gid', gid); } catch {}
    unsub.slice(1).forEach((u) => u()); unsub = unsub.slice(0, 1);
    show('app');
    unsub.push(C('guilds').doc(gid).onSnapshot((s) => { G = s.data() || null; renderGuild(); }, (e) => toast(e.message, true)));
    unsub.push(C('tickets').where('gid', '==', gid).onSnapshot((s) => { TK = s.docs.map((d) => d.data()).sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0)); renderAll(); }, (e) => toast(e.message, true)));
    unsub.push(C('apps').where('gid', '==', gid).onSnapshot((s) => { AP = s.docs.map((d) => d.data()).sort((a, b) => (b.at || 0) - (a.at || 0)); renderApps(); badges(); }, (e) => toast(e.message, true)));
    unsub.push(C('stats').where('gid', '==', gid).onSnapshot((s) => { ST = s.docs.map((d) => d.data()); renderOverview(); }, () => {}));
  }

  // ---------- التنقل ----------
  function go(page) {
    $$('.nav[data-page]').forEach((b) => (b.dataset.page === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    $$('.main > section').forEach((s) => (s.hidden = s.dataset.page !== page));
    $('#side').classList.remove('open'); scrollTo({ top: 0 });
    if (page === 'settings') fillSettings();
  }
  $$('.nav[data-page]').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));
  document.addEventListener('click', (e) => { if (e.target.closest('.menu')) $('#side').classList.toggle('open'); });

  function badges() {
    const o = TK.filter((t) => t.status === 'open').length, p = AP.filter((a) => a.status === 'pending').length;
    $('#bOpen').hidden = !o; $('#bOpen').textContent = o; $('#bApps').hidden = !p; $('#bApps').textContent = p;
  }
  function renderAll() { renderOverview(); renderTickets(); renderTeam(); badges(); }

  function renderGuild() {
    if (!G) return;
    $('#gIcon').src = G.icon || 'https://cdn.discordapp.com/embed/avatars/0.png'; $('#gName').textContent = G.name;
    $('#updated').textContent = `آخر تحديث ${ago(G.updatedAt)} • البوت ${G.bot?.name || ''} • البنق ${G.bot?.ping ?? '—'}ms`;
    $('#sMembers').textContent = fmt(G.members);
    const sel = $('#mCh'), cur = sel.value; sel.replaceChildren(...(G.channels || []).map((c) => el('option', { value: c.id, text: '# ' + c.name })));
    if (cur) sel.value = cur;
    renderTeam(); renderOverview();
  }

  // ---------- نظرة عامة ----------
  function renderOverview() {
    const open = TK.filter((t) => t.status === 'open'), closed = TK.filter((t) => t.status === 'closed');
    $('#sOpen').textContent = fmt(open.length); $('#sClosed').textContent = fmt(closed.length);
    $('#sApps').textContent = fmt(AP.filter((a) => a.status === 'pending').length);
    const td = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), s = ST.find((x) => x.day === td) || {};
    $('#sJoins').textContent = `اليوم: +${fmt(s.joins || 0)} دخول • ${fmt(s.leaves || 0)} خروج • ${fmt(s.messages || 0)} رسالة`;
    // رسم آخر 14 يوم
    const days = [...Array(14)].map((_, i) => new Date(Date.now() + 3 * 3600e3 - (13 - i) * 86400e3).toISOString().slice(0, 10));
    const per = days.map((d) => TK.filter((t) => t.openedAt && new Date(t.openedAt + 3 * 3600e3).toISOString().slice(0, 10) === d).length);
    const max = Math.max(1, ...per);
    $('#chart').replaceChildren(...days.map((d, i) => el('div', { class: 'b', title: `${d}: ${per[i]} تذكرة` }, [el('div', { class: 'bar' + (per[i] ? '' : ' zero'), style: `height:${(per[i] / max) * 100}%;animation-delay:${i * 30}ms` }), el('span', { class: 'd', text: d.slice(8) })])));
    $('#chartSum').textContent = `${fmt(per.reduce((a, b) => a + b, 0))} تذكرة`;
    // آخر التذاكر
    const r = TK.slice(0, 6);
    $('#recent').replaceChildren(...(r.length ? r.map(tkRow) : [empty('ما فيه تذاكر للحين', 'أول ما أحد يفتح تذكرة تطلع هنا')]));
    // حسب النوع
    const types = (G?.types || []).map((t) => ({ ...t, n: TK.filter((x) => x.type === t.value).length })).sort((a, b) => b.n - a.n);
    const tot = Math.max(1, TK.length);
    $('#byType').replaceChildren(...(TK.length ? types.filter((t) => t.n).map((t) => el('div', { class: 'row' }, [el('span', { text: t.emoji, 'aria-hidden': 'true' }), el('div', { class: 't' }, [el('b', { text: t.label }), el('small', { text: `${Math.round((t.n / tot) * 100)}%` })]), el('span', { class: 'pill num', text: fmt(t.n) })])) : [empty('لا بيانات', '')]));
    // أكثر إداري
    const by = {}; TK.forEach((t) => { if (t.claimedBy) { by[t.claimedBy] = by[t.claimedBy] || { n: 0, name: t.claimedByName }; by[t.claimedBy].n++; } });
    const top = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 5);
    const sm = Object.fromEntries((G?.staff || []).map((x) => [x.id, x]));
    $('#topStaff').replaceChildren(...(top.length ? top.map(([id, x], i) => el('div', { class: 'row' }, [av(sm[id]?.avatar), el('div', { class: 't' }, [el('b', { text: `${['🥇', '🥈', '🥉'][i] || ''} ${sm[id]?.name || x.name || id}` }), el('small', { text: sm[id]?.role || '' })]), el('span', { class: 'pill num', text: `${fmt(x.n)} تذكرة` })])) : [empty('ما أحد استلم تذاكر للحين', '')]));
  }

  // ---------- التذاكر ----------
  let tkF = 'open';
  $('#tkTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; tkF = b.dataset.f; $$('#tkTabs .tab').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderTickets(); });
  $('#tkSearch').addEventListener('input', () => renderTickets());
  function tkRow(t) {
    return el('div', { class: 'row' }, [av(t.userAvatar), el('div', { class: 't' }, [el('b', { text: `${t.emoji || '🎫'} #${String(t.n).padStart(4, '0')} — ${t.userName || t.userId}` }), el('small', { text: `${t.label || t.type} • ${ago(t.openedAt)}${t.claimedByName ? ' • مع ' + t.claimedByName : ''}` })]),
      el('span', { class: 'pill ' + t.status, text: t.status === 'open' ? 'مفتوحة' : 'مقفلة' }), el('button', { class: 'btn sm', text: 'عرض', onclick: () => tkView(t) })]);
  }
  function renderTickets() {
    const q = $('#tkSearch').value.trim().toLowerCase();
    const l = TK.filter((t) => (tkF === 'all' || t.status === tkF) && (!q || `${t.n} ${t.userName} ${t.label}`.toLowerCase().includes(q)));
    $('#tkList').replaceChildren(...(l.length ? l.slice(0, 200).map(tkRow) : [empty(tkF === 'open' ? 'ما فيه تذاكر مفتوحة 🎉' : 'ما فيه نتائج', '')]));
  }
  function dlg(title, kids) { $('#dlgT').textContent = title; $('#dlgB').replaceChildren(...kids); $('#dlg').showModal(); }
  $('#dlgX').addEventListener('click', () => $('#dlg').close());
  function tkView(t) {
    const qa = Object.entries(t.answers || {}).map(([k, v]) => el('dl', { class: 'qa' }, [el('dt', { text: k }), el('dd', { text: v || '—' })]));
    dlg(`${t.emoji || '🎫'} تذكرة #${String(t.n).padStart(4, '0')}`, [
      el('dl', { class: 'qa' }, [el('dt', { text: 'العميل' }), el('dd', { text: `${t.userName || ''} (${t.userId})` })]),
      el('dl', { class: 'qa' }, [el('dt', { text: 'النوع' }), el('dd', { text: t.label || t.type })]),
      el('dl', { class: 'qa' }, [el('dt', { text: 'الحالة' }), el('dd', { text: t.status === 'open' ? `مفتوحة — ${ago(t.openedAt)}` : `مقفلة ${ago(t.closedAt)} بواسطة ${t.closedByName || '—'} • ${t.messages || 0} رسالة` })]),
      ...qa,
      t.transcript ? el('dl', { class: 'qa' }, [el('dt', { text: 'نسخة المحادثة' }), el('pre', { class: 'transcript', text: t.transcript })]) : null,
      t.status === 'open' ? el('a', { class: 'btn', href: `https://discord.com/channels/${GID}/${t.channelId}`, target: '_blank', rel: 'noopener', text: 'افتح التذكرة في ديسكورد ↗' }) : null
    ]);
  }

  // ---------- التقديمات ----------
  let apF = 'pending';
  $('#apTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; apF = b.dataset.f; $$('#apTabs .tab').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderApps(); });
  const AST = { pending: 'تنتظر', accepted: 'مقبول', rejected: 'مرفوض' };
  function renderApps() {
    const l = AP.filter((a) => (apF === 'pending' ? a.status === 'pending' : a.status !== 'pending'));
    $('#apList').replaceChildren(...(l.length ? l.map((a) => el('div', { class: 'row' }, [av(a.userAvatar), el('div', { class: 't' }, [el('b', { text: `#${a.n} — ${a.userName || a.userId}` }), el('small', { text: `${ago(a.at)}${a.byName ? ' • ' + a.byName : ''}` })]),
      el('span', { class: 'pill ' + a.status, text: AST[a.status] || a.status }), el('button', { class: 'btn sm', text: 'عرض', onclick: () => apView(a) })])) : [empty(apF === 'pending' ? 'ما فيه طلبات جديدة' : 'ما فيه طلبات', '')]));
  }
  function apView(a) {
    const kids = [el('dl', { class: 'qa' }, [el('dt', { text: 'المتقدم' }), el('dd', { text: `${a.userName || ''} (${a.userId})` })]),
      ...Object.entries(a.answers || {}).map(([k, v]) => el('dl', { class: 'qa' }, [el('dt', { text: k }), el('dd', { text: v })]))];
    if (a.status === 'pending') {
      const act = async (ok, b) => { b.disabled = true; try { await cmd('appDecide', { n: a.n, ok }); toast(ok ? '✅ انقبل وأخذ رتبة Support' : 'انرفض الطلب'); $('#dlg').close(); } catch (e) { toast(e.message, true); b.disabled = false; } };
      const y = el('button', { class: 'btn ok', text: '✅ قبول' }), n = el('button', { class: 'btn bad', text: '❌ رفض' });
      y.onclick = () => act(true, y); n.onclick = () => act(false, n);
      kids.push(el('div', { class: 'actions' }, [y, n]));
    } else kids.push(el('p', { class: 'hint', text: `${AST[a.status]} بواسطة ${a.byName || '—'}` }));
    dlg(`📝 طلب تقديم #${a.n}`, kids);
  }

  // ---------- الإرسال ----------
  function prev() {
    const p = $('#mPrev'); p.replaceChildren();
    if ($('#mText').value) p.append(el('div', { text: $('#mText').value, style: 'white-space:pre-wrap' }));
    $('#embBox').hidden = !$('#mEmb').checked;
    if ($('#mEmb').checked && ($('#eTitle').value || $('#eDesc').value)) {
      const col = /^#[0-9a-f]{6}$/i.test($('#eColor').value) ? $('#eColor').value : '#8b5cf6';
      const img = /^https:\/\//.test($('#eImg').value) ? el('img', { src: $('#eImg').value, alt: '' }) : null;
      p.append(el('div', { class: 'emb', style: `border-inline-start-color:${col}` }, [$('#eTitle').value ? el('b', { text: $('#eTitle').value }) : null, el('p', { text: $('#eDesc').value }), img]));
    }
    if (!p.childNodes.length) p.append(el('span', { text: 'اكتب شي عشان تشوف المعاينة', style: 'color:#949ba4' }));
  }
  $('#sendForm').addEventListener('input', prev); prev();
  $('#sendForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    try {
      await cmd('sendMessage', { channelId: $('#mCh').value, content: $('#mText').value, ping: $('#mPing').checked, embed: $('#mEmb').checked ? { title: $('#eTitle').value, description: $('#eDesc').value, color: $('#eColor').value, image: $('#eImg').value } : null });
      toast('✅ انرسلت الرسالة');
    } catch (err) { toast(err.message, true); }
    b.disabled = false;
  });

  // ---------- الفريق ----------
  function renderTeam() {
    const st = G?.staff || [];
    $('#teamList').replaceChildren(...(st.length ? st.map((m) => {
      const mine = TK.filter((t) => t.claimedBy === m.id), cl = mine.filter((t) => t.status === 'closed').length;
      return el('div', { class: 'row' }, [av(m.avatar), el('div', { class: 't' }, [el('b', { text: m.name }), el('small', { text: m.role })]), el('span', { class: 'pill num', text: `${fmt(mine.length)} استلام • ${fmt(cl)} مقفلة` })]);
    }) : [empty('ما فيه إداريين للحين', 'أعطِ رتب Owner / Manager / Support للفريق')]));
  }

  // ---------- الإعدادات ----------
  const hm = (a) => (a ? `${String(a[0]).padStart(2, '0')}:${String(a[1]).padStart(2, '0')}` : '');
  const toHm = (v) => (v ? v.split(':').map(Number) : undefined);
  let filled = false;
  function fillSettings() {
    if (!G) return; const s = G.settings || {};
    $('#sHours').value = s.hours || ''; $('#sOpenT').value = hm(s.open); $('#sCloseT').value = hm(s.close);
    $('#sTitle').value = s.panelTitle || ''; $('#sNote').value = s.panelNote || '';
    $('#gInv').checked = !!s.guard?.invites; $('#gSpam').checked = !!s.guard?.spam; $('#gMen').checked = !!s.guard?.mentions; $('#sAuto').checked = !!s.autoRole;
    $('#sTypes').replaceChildren(...(G.types || []).map((t) => { const cb = el('input', { type: 'checkbox', 'data-type': t.value }); cb.checked = !(s.disabledTypes || []).includes(t.value); return el('label', { class: 'check' }, [cb, `${t.emoji} ${t.label}`]); }));
    filled = true;
  }
  $('#setForm').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!filled) return; const b = e.submitter; b.disabled = true;
    try {
      await cmd('saveSettings', { hours: $('#sHours').value, open: toHm($('#sOpenT').value), close: toHm($('#sCloseT').value), panelTitle: $('#sTitle').value, panelNote: $('#sNote').value,
        disabledTypes: $$('[data-type]').filter((x) => !x.checked).map((x) => x.dataset.type), guard: { invites: $('#gInv').checked, spam: $('#gSpam').checked, mentions: $('#gMen').checked }, autoRole: $('#sAuto').checked });
      toast('✅ انحفظت الإعدادات وانعادت لوحة التذاكر');
    } catch (err) { toast(err.message, true); }
    b.disabled = false;
  });
  $('#reposts').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return; b.disabled = true;
    try { await cmd('repost', { which: b.dataset.r }); toast('✅ انعاد نشرها'); } catch (err) { toast(err.message, true); }
    b.disabled = false;
  });

  start().catch((e) => gate('صار خطأ: ' + e.message));
})();
