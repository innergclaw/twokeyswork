/* Two Keys portal: Studio dashboard for Alexis and Mr G, project dashboard for clients. */
(() => {
  'use strict';

  const SB_URL = 'https://fvikbznvelmbckcyvepn.supabase.co';
  const SB_KEY = 'sb_publishable_Ad3ES-QZVISlO9wk3QWdlg_S2Q4GA96';
  const FN = SB_URL + '/functions/v1/portal-admin';
  const HELP_EMAIL = 'twokeyswork@gmail.com';
  const BUCKET = 'project-files';
  const MAX_FILE = 25 * 1024 * 1024;
  // Who the home views are built around (also stored per profile as studio_role)
  const ROLE_BY_EMAIL = { 'brownal215@gmail.com': 'creative', 'nasgfx215@gmail.com': 'build' };

  const sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'tk-portal' },
  });
  const app = document.getElementById('app');

  // ---------- vocabulary ----------
  const STAGES = [['onboarding', 'Onboarding'], ['audit', 'Audit'], ['design', 'Design'], ['build', 'Build'], ['review', 'Review'], ['launched', 'Launch']];
  const STATUS = { lead: 'Lead', onboarding: 'Onboarding', audit: 'Audit', design: 'Design', build: 'Build', review: 'Review', launched: 'Launched', care: 'Care plan', paused: 'Paused' };
  const STATUS_ORDER = ['lead', 'onboarding', 'audit', 'design', 'build', 'review', 'launched', 'care', 'paused'];
  const ACTIVE = ['onboarding', 'audit', 'design', 'build', 'review'];
  const PACKAGES = { 'One Key': 100000, 'Two Keys': 220000, 'Key Rings': null, Custom: null };
  const MS_STATUS = { upcoming: 'Upcoming', in_progress: 'In progress', done: 'Done' };
  const INV_STATUS = { draft: 'Draft', sent: 'Due', paid: 'Paid', void: 'Void' };
  const T_STATUS = [['todo', 'To do', 'var(--mute)'], ['in_progress', 'In progress', 'var(--brass)'], ['in_review', 'In review', 'var(--oxblood)'], ['done', 'Done', 'var(--ok)']];
  const T_LABEL = Object.fromEntries(T_STATUS.map(([k, l]) => [k, l]));
  const PRIORITY = { urgent: ['Urgent', 'var(--oxblood)', 'ox'], high: ['High', 'var(--brass)', 'brass'], normal: ['Normal', 'var(--mute)', 'mute'], low: ['Low', 'var(--rule)', 'mute'] };
  const TAGS = ['Design', 'Development', 'Content', 'SEO', 'Branding', 'Admin'];
  const P_PRIORITY = { high: ['High', 'ox'], normal: ['Normal', 'mute'], low: ['Low', 'mute'] };
  const CREATIVE = [['brief', 'Brief', 'Needs a creative brief'], ['assets', 'Assets', 'Waiting on logos, photos, copy'], ['review', 'Review', 'Creative ready for review'], ['approved', 'Approved', 'Creative signed off']];
  const CREATIVE_LABEL = Object.fromEntries(CREATIVE.map(([k, l]) => [k, l]));
  const MONO_COLORS = ['#7e3033', '#b8872c', '#3f6b4a', '#5c5047', '#8a5a12', '#2c2826'];

  const state = { user: null, profile: null, admins: [], tab: 'overview', view: readPref('tk-view', 'board'), poll: null, project: null, data: null };
  const isAdmin = () => !!state.profile && state.profile.role === 'admin';
  function readPref(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
  function savePref(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '');
  const money = (c, round) => (Number(c || 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: round ? 0 : 2, minimumFractionDigits: round ? 0 : 2 });
  const dateOnly = (d) => new Date(String(d).length === 10 ? d + 'T12:00:00' : d);
  const day = (d) => (d ? dateOnly(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const dayShort = (d) => (d ? dateOnly(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
  const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const size = (b) => (b == null ? '' : b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB');
  const today = () => { const t = new Date(); t.setHours(12, 0, 0, 0); return t; };
  const daysUntil = (d) => Math.round((dateOnly(d) - today()) / 86400000);
  const isLate = (d) => !!d && daysUntil(d) < 0;
  const ago = (ts) => {
    if (!ts) return '';
    const h = Math.floor((Date.now() - new Date(ts)) / 3600000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h`;
    const dd = Math.floor(h / 24);
    return `${dd} day${dd === 1 ? '' : 's'}`;
  };
  const initials = (name, email) => {
    const n = String(name || '').trim();
    if (n) return n.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return String(email || '?')[0].toUpperCase();
  };
  const personName = (p) => (p ? p.full_name || String(p.email || '').split('@')[0] : '');
  const firstName = (p) => (p && p.full_name ? p.full_name.split(' ')[0] : p ? personName(p) : '');
  const admin = (id) => state.admins.find((a) => a.id === id);
  const roleOf = (p) => (p ? p.studio_role || ROLE_BY_EMAIL[String(p.email || '').toLowerCase()] || null : null);
  const creativeLead = () => state.admins.find((a) => roleOf(a) === 'creative');
  const buildLead = () => state.admins.find((a) => roleOf(a) === 'build') || state.admins.find((a) => roleOf(a) !== 'creative');
  const avatar = (p, cls = '') => (p ? `<span class="avatar ${cls} ${roleOf(p) === 'creative' ? '' : 'ox'}" title="${esc(personName(p))}">${esc(initials(p.full_name, p.email))}</span>` : '');
  const monoColor = (s) => MONO_COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % MONO_COLORS.length];
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const toCents = (v) => { const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null; };
  const dollars = (c) => (c == null ? '' : (c / 100).toFixed(2).replace(/\.00$/, ''));
  const loading = (t) => `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>${esc(t)}</div>`;
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    dash: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    folder: I('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    check: I('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>'),
    coins: I('<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>'),
    home: I('<path d="m3 11 9-7 9 7"/><path d="M5 10v10h14V10"/>'),
    chat: I('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>'),
    file: I('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    stamp: I('<path d="M9 3h6l-1 7h3a2 2 0 0 1 2 2v3H5v-3a2 2 0 0 1 2-2h3z"/><path d="M5 19h14"/>'),
    receipt: I('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    out: I('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>'),
    search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    ball: I('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>'),
  };

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function fail(err, fallback) {
    console.error(err);
    toast(err && err.message && !/JWT|PGRST|violates|relation|policy|column|syntax/i.test(err.message) ? err.message : fallback || 'That didn’t save. Try again.');
  }
  async function fnCall(body) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(FN, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SB_KEY, ...(session ? { authorization: 'Bearer ' + session.access_token } : {}) },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
    return j;
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.textContent = label || 'Saving…'; } else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }
  function stopPoll() { if (state.poll) { clearInterval(state.poll); state.poll = null; } }
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

  // ---------- whose move ----------
  function moveOf(p) {
    if (!p.ball) return { key: 'none', label: 'Not set', short: 'Not set', cls: 'mute' };
    if (p.ball === 'client') return { key: 'client', label: 'Client’s move', short: 'Client', cls: 'mute' };
    const a = admin(p.ball);
    const name = a ? firstName(a) : 'Studio';
    return { key: p.ball, label: `${name}’s move`, short: name, cls: a && roleOf(a) === 'creative' ? 'brass' : 'ox', person: a };
  }
  function movePill(p, { since = true } = {}) {
    const m = moveOf(p);
    return `<span class="pill ${m.cls}" title="${esc(p.ball_note || '')}">${esc(m.label)}${since && p.ball_since ? ` · ${esc(ago(p.ball_since))}` : ''}</span>`;
  }
  function moveOptions(selected) {
    return `<option value="" ${!selected ? 'selected' : ''}>Not set</option>${state.admins.map((a) => `<option value="${a.id}" ${selected === a.id ? 'selected' : ''}>${esc(firstName(a))}</option>`).join('')}<option value="client" ${selected === 'client' ? 'selected' : ''}>Client</option>`;
  }

  // ---------- numbers ----------
  function finance(p, invoices) {
    const inv = invoices.filter((i) => i.project_id === p.id);
    const paid = inv.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount_cents, 0);
    const due = inv.filter((i) => i.status === 'sent').reduce((s, i) => s + i.amount_cents, 0);
    const invoiced = paid + due;
    const value = p.contract_value_cents || 0;
    return { value, paid, due, invoiced, balance: Math.max(0, value - paid), uninvoiced: Math.max(0, value - invoiced), paidPct: pct(paid, value) };
  }
  function progress(p, tasks, milestones) {
    const t = tasks.filter((x) => x.project_id === p.id);
    if (t.length) return pct(t.filter((x) => x.status === 'done').length, t.length);
    const m = milestones.filter((x) => x.project_id === p.id);
    if (m.length) return pct(m.filter((x) => x.status === 'done').length, m.length);
    if (p.status === 'launched' || p.status === 'care') return 100;
    const i = STAGES.findIndex(([s]) => s === p.status);
    return i < 0 ? 0 : pct(i, STAGES.length - 1);
  }
  const stagePill = (s) => `<span class="pill ${s === 'paused' || s === 'lead' ? 'mute' : s === 'launched' || s === 'care' ? 'ok' : s === 'review' ? 'ox' : 'brass'}">${esc(STATUS[s])}</span>`;
  const meter = (v, cls = '') => `<div class="meter ${cls}" role="img" aria-label="${v}%"><i style="width:${Math.min(100, Math.max(0, v))}%"></i></div>`;
  const launchText = (p) => {
    if (p.status === 'launched' || p.status === 'care') return ['Live', 'Launched'];
    if (!p.target_launch) return ['Not set', 'Target launch'];
    const n = daysUntil(p.target_launch);
    return [day(p.target_launch), n < 0 ? `${-n} day${n === -1 ? '' : 's'} past target` : n === 0 ? 'Launch day' : `Launch in ${n} day${n === 1 ? '' : 's'}`];
  };
  function moneyTotals(invoices) {
    const paid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount_cents, 0);
    const dueList = invoices.filter((i) => i.status === 'sent');
    const due = dueList.reduce((s, i) => s + i.amount_cents, 0);
    const overdue = dueList.filter((i) => isLate(i.due_date));
    return { invoiced: paid + due, paid, due, dueN: dueList.length, overdueN: overdue.length, overdue: overdue.reduce((s, i) => s + i.amount_cents, 0) };
  }
  function moneyStrip(invoices, projects) {
    const t = moneyTotals(invoices);
    const booked = projects.filter((p) => p.status !== 'paused').reduce((s, p) => s + (p.contract_value_cents || 0), 0);
    return `<div class="money" aria-label="Money">
      <div><small>Invoiced</small><b>${esc(money(t.invoiced, true))}</b><small>${booked ? esc(money(Math.max(0, booked - t.invoiced), true)) + ' of ' + esc(money(booked, true)) + ' booked still to bill' : 'Everything sent to clients'}</small></div>
      <div><small>Paid</small><b>${esc(money(t.paid, true))}</b>${meter(pct(t.paid, t.invoiced), 'ok')}</div>
      <div><small>Outstanding</small><b>${esc(money(t.due, true))}</b><small>${t.dueN} invoice${t.dueN === 1 ? '' : 's'} due${t.overdueN ? ` · <span style="color:var(--oxblood);font-weight:600">${t.overdueN} overdue (${esc(money(t.overdue, true))})</span>` : ''}</small></div>
    </div>`;
  }

  // SVG bar chart (no libraries)
  function barChart(series, { height = 200, color = 'var(--oxblood)', fmt = (v) => money(v, true) } = {}) {
    const W = 640, H = height, padB = 26, padT = 22;
    const max = Math.max(1, ...series.map((s) => s.value));
    const bw = W / series.length;
    const bars = series.map((s, i) => {
      const h = Math.round(((H - padB - padT) * s.value) / max);
      const x = i * bw + bw * 0.22, w = bw * 0.56, y = H - padB - h;
      return `<g><rect x="${x}" y="${padT}" width="${w}" height="${H - padB - padT}" rx="6" fill="var(--rule-soft)" opacity=".55"/>
        <rect x="${x}" y="${y}" width="${w}" height="${Math.max(h, s.value ? 3 : 0)}" rx="6" fill="${color}"/>
        ${s.value ? `<text class="val" x="${x + w / 2}" y="${y - 6}" text-anchor="middle">${esc(fmt(s.value))}</text>` : ''}
        <text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(s.label)}</text></g>`;
    }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.label + ' ' + fmt(s.value)).join(', '))}">${bars}</svg>`;
  }
  function monthlyCollected(invoices, months) {
    const out = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ key: d.getFullYear() + '-' + d.getMonth(), label: d.toLocaleDateString('en-US', { month: 'short' }), value: 0 });
    }
    invoices.filter((i) => i.status === 'paid' && i.paid_at).forEach((i) => {
      const d = new Date(i.paid_at);
      const m = out.find((o) => o.key === d.getFullYear() + '-' + d.getMonth());
      if (m) m.value += i.amount_cents;
    });
    return out;
  }

  // ---------- auth ----------
  function authCard(inner) {
    stopPoll();
    document.body.classList.add('is-auth');
    app.innerHTML = `<section class="auth"><div class="auth-card"><img src="../brand/keys-sm.webp" alt="" width="160" height="136">${inner}</div></section>`;
  }
  function renderAuth(msg) {
    state.profile = null;
    document.title = 'Sign in · Two Keys';
    authCard(`
      <h1>Welcome back</h1>
      <p class="lede">Sign in to your Two Keys dashboard.</p>
      <form class="form" id="signin" novalidate>
        <div class="field"><label for="si-email">Email</label><input id="si-email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="si-pass">Password</label><input id="si-pass" type="password" autocomplete="current-password" required></div>
        <p class="err" id="si-err" role="alert">${msg ? esc(msg) : ''}</p>
        <button class="btn btn-ox" type="submit">Sign in</button>
      </form>
      <p class="help">Forgot your password or need access? Email <a href="mailto:${HELP_EMAIL}?subject=Portal%20sign-in%20link">${HELP_EMAIL}</a> and we’ll send you a new sign-in link.</p>`);
    const form = document.getElementById('signin');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.querySelector('#si-email').value.trim();
      const password = form.querySelector('#si-pass').value;
      const err = form.querySelector('#si-err');
      if (!email || !password) { err.textContent = 'Enter your email and password.'; return; }
      const btn = form.querySelector('button');
      busy(btn, true, 'Signing in…');
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      busy(btn, false);
      if (error) { err.textContent = 'That email and password don’t match. Try again, or ask us for a new link.'; return; }
      enter(data.user);
    });
  }
  function renderSetPassword() {
    document.title = 'Set your password · Two Keys';
    authCard(`
      <h1>Set your password</h1>
      <p class="lede">You’ll use it with ${esc(state.profile.email)} to sign in from now on.</p>
      <form class="form" id="setpw" novalidate>
        <div class="field"><label for="sp-name">Your name</label><input id="sp-name" type="text" autocomplete="name" maxlength="120" value="${esc(state.profile.full_name || '')}"></div>
        <div class="field"><label for="sp-pass">New password</label><input id="sp-pass" type="password" autocomplete="new-password" minlength="10" required><small>At least 10 characters.</small></div>
        <div class="field"><label for="sp-pass2">Type it again</label><input id="sp-pass2" type="password" autocomplete="new-password" required></div>
        <p class="err" id="sp-err" role="alert"></p>
        <button class="btn btn-ox" type="submit">Save and continue</button>
      </form>`);
    const form = document.getElementById('setpw');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = form.querySelector('#sp-name').value.trim();
      const p1 = form.querySelector('#sp-pass').value;
      const p2 = form.querySelector('#sp-pass2').value;
      const err = form.querySelector('#sp-err');
      if (p1.length < 10) { err.textContent = 'Use at least 10 characters.'; return; }
      if (p1 !== p2) { err.textContent = 'The two passwords don’t match.'; return; }
      const btn = form.querySelector('button');
      busy(btn, true);
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) { busy(btn, false); err.textContent = /same|different/i.test(error.message) ? 'Choose a password you haven’t used here before.' : 'That password didn’t save. Try a longer one.'; return; }
      if (name) await sb.from('profiles').update({ full_name: name }).eq('id', state.user.id);
      await sb.rpc('mark_password_set');
      state.profile.must_set_password = false;
      if (name) state.profile.full_name = name;
      toast('Password saved. Welcome in.');
      enter(state.user);
    });
  }
  async function enter(user) {
    state.user = user;
    const { data: profile, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error || !profile) {
      await sb.auth.signOut({ scope: 'local' });
      return renderAuth('Your account isn’t set up yet. Ask Two Keys for a new link.');
    }
    state.profile = profile;
    if (profile.role === 'admin') {
      const { data } = await sb.from('profiles').select('id, email, full_name, role, studio_role').eq('role', 'admin').order('created_at');
      state.admins = (data || []).sort((a, b) => (roleOf(a) === 'creative' ? -1 : roleOf(b) === 'creative' ? 1 : 0));
    }
    if (profile.must_set_password) return renderSetPassword();
    route();
  }

  // ---------- shell ----------
  async function shell(active, opts = {}) {
    stopPoll();
    document.body.classList.remove('is-auth');
    const me = state.profile;
    const nav = isAdmin()
      ? [['#/', 'dash', 'Home'], ['#/projects', 'folder', 'Projects'], ['#/tasks', 'check', 'Tasks'], ['#/finance', 'coins', 'Finance']]
      : (opts.project ? [['overview', 'home', 'Overview'], ['messages', 'chat', 'Messages'], ['files', 'file', 'Files'], ['approvals', 'stamp', 'Approvals', opts.counts && opts.counts.approvals], ['invoices', 'receipt', 'Invoices', opts.counts && opts.counts.invoices]]
        .map(([t, i, l, n]) => [`#/project/${opts.project.id}${t === 'overview' ? '' : '/' + t}`, i, l, n, t]) : []);
    app.innerHTML = `<div class="shell" id="shell">
      <aside class="side" id="side" aria-label="Navigation">
        <a class="side-brand" href="#/"><img src="../brand/keys-sm.webp" alt="" width="160" height="136"><span><b>Two Keys</b><small>${isAdmin() ? 'Studio' : 'Client Portal'}</small></span></a>
        ${isAdmin() ? `<div class="side-search">${ICON.search}<label class="sr" for="side-q">Search projects</label><input id="side-q" type="search" placeholder="Search projects…" autocomplete="off"></div>` : ''}
        <div class="side-group"><h2>Menu</h2><nav class="nav">${nav.map(([href, icon, label, n, t]) => `<a href="${href}" ${(t || href) === active ? 'aria-current="page"' : ''}>${ICON[icon]}<span>${label}</span>${n ? `<span class="count">${n}</span>` : ''}</a>`).join('')}</nav></div>
        <div class="side-group" id="side-deadlines"></div>
        ${isAdmin() ? `<div class="side-group" id="side-projects"></div><div class="side-group"><h2>Team</h2><ul class="mini-list">${state.admins.map((a) => `<li><a href="#/?view=${roleOf(a) === 'creative' ? 'creative' : 'build'}">${avatar(a, 'sm')}<span class="txt"><span>${esc(personName(a))}</span><small>${roleOf(a) === 'creative' ? 'Creative' : 'Build'} · ${esc(firstName(a))}’s view</small></span></a></li>`).join('')}</ul></div>`
          : `<div class="side-group"><h2>Need help?</h2><ul class="mini-list"><li><a href="mailto:${HELP_EMAIL}"><span class="mono" style="--c:var(--oxblood)">@</span><span class="txt"><span>Email Two Keys</span><small>${HELP_EMAIL}</small></span></a></li></ul></div>`}
        <div class="side-foot">${avatar(isAdmin() ? admin(me.id) || me : me, 'sm')}<span class="who"><span>${esc(personName(me))}</span><small>${isAdmin() ? 'Studio' : 'Client'}</small></span><button type="button" id="sign-out" title="Sign out">${ICON.out}<span>Sign out</span></button></div>
      </aside>
      <main class="main" id="main" tabindex="-1"><div id="page">${loading('Loading…')}</div></main>
    </div>`;
    document.title = (isAdmin() ? 'Studio' : 'Client Portal') + ' · Two Keys';
    document.getElementById('sign-out').addEventListener('click', async () => { await sb.auth.signOut(); location.hash = ''; renderAuth(); });
    document.getElementById('side').addEventListener('click', (e) => { if (e.target.closest('a')) document.getElementById('shell').classList.remove('open'); });
    document.getElementById('main').addEventListener('click', (e) => {
      const sh = document.getElementById('shell');
      if (sh.classList.contains('open') && !e.target.closest('.menu-btn')) sh.classList.remove('open');
    });
    return document.getElementById('page');
  }
  const menuBtn = () => `<button class="btn btn-line btn-sm menu-btn" type="button" data-menu aria-controls="side">${ICON.menu}<span>Menu</span></button>`;
  function bindMenu(page) {
    page.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => document.getElementById('shell').classList.toggle('open')));
  }
  function sideDeadlines(items, title) {
    const el = document.getElementById('side-deadlines');
    if (!el) return;
    el.innerHTML = `<h2>${esc(title)}</h2><ul class="mini-list">${items.length ? items.slice(0, 5).map((d) => `
      <li><a href="${d.href}"><span class="mono" style="--c:${d.late ? 'var(--oxblood)' : monoColor(d.mono)}">${esc(String(d.mono || '?')[0].toUpperCase())}</span><span class="txt"><span>${esc(d.title)}</span><small>${esc(d.sub)}</small></span></a></li>`).join('') : '<li class="none">Nothing due soon.</li>'}</ul>`;
  }
  function sideProjects(projects, currentId) {
    const el = document.getElementById('side-projects');
    if (!el) return;
    const active = projects.filter((p) => p.status !== 'paused');
    const draw = (q) => {
      const list = active.filter((p) => !q || (p.name + ' ' + (p.business || '')).toLowerCase().includes(q));
      el.innerHTML = `<h2>Projects · ${active.length}</h2><ul class="mini-list">${list.length ? list.slice(0, 8).map((p) => `
        <li><a href="#/project/${p.id}" ${p.id === currentId ? 'aria-current="page"' : ''}><span class="mono" style="--c:${monoColor(p.name)}">${esc(p.name[0].toUpperCase())}</span><span class="txt"><span>${esc(p.name)}</span><small>${esc(moveOf(p).label)}</small></span></a></li>`).join('') : `<li class="none">${q ? 'No match.' : 'No projects yet.'}</li>`}
        <li><a href="#/projects"><span class="mono" style="--c:var(--smoke-2)">+</span><span class="txt"><span>All projects</span></span></a></li></ul>`;
    };
    draw('');
    const q = document.getElementById('side-q');
    if (q) q.addEventListener('input', () => draw(q.value.trim().toLowerCase()));
  }
  function deadlineItems(projects, tasks, invoices, milestones = []) {
    const items = [];
    const pn = (id) => { const p = projects.find((x) => x.id === id); return p ? p.name : ''; };
    tasks.filter((t) => t.status !== 'done' && t.due_date).forEach((t) => {
      items.push({ date: t.due_date, title: t.title, sub: `${pn(t.project_id)} · Task${isLate(t.due_date) ? ', late' : ''}`, href: `#/project/${t.project_id}/tasks`, mono: pn(t.project_id) || 'T', late: isLate(t.due_date), who: t.assignee_id, kind: 'task' });
    });
    milestones.filter((m) => m.status !== 'done' && m.due_date).forEach((m) => {
      items.push({ date: m.due_date, title: m.title, sub: `${pn(m.project_id)} · Client timeline`, href: `#/project/${m.project_id}`, mono: pn(m.project_id) || 'M', late: isLate(m.due_date), kind: 'step' });
    });
    projects.filter((p) => ACTIVE.includes(p.status) && p.target_launch).forEach((p) => {
      items.push({ date: p.target_launch, title: `${p.name} launch`, sub: isLate(p.target_launch) ? 'Past target launch' : 'Target launch', href: `#/project/${p.id}`, mono: p.name, late: isLate(p.target_launch), kind: 'launch' });
    });
    invoices.filter((i) => i.status === 'sent' && i.due_date).forEach((i) => {
      items.push({ date: i.due_date, title: `${i.title} · ${money(i.amount_cents, true)}`, sub: `${pn(i.project_id)} · Invoice${isLate(i.due_date) ? ', overdue' : ''}`, href: `#/project/${i.project_id}/invoices`, mono: '$', late: isLate(i.due_date), kind: 'invoice' });
    });
    return items.sort((a, b) => dateOnly(a.date) - dateOnly(b.date));
  }
  function deadlineList(items, highlightId) {
    if (!items.length) return '<p class="empty">Nothing due this week.</p>';
    return `<ul class="rows">${items.map((it) => {
      const dt = dateOnly(it.date);
      const mine = highlightId && it.who === highlightId;
      return `<li><span class="datebox ${it.late ? 'late' : ''}"><small>${esc(dt.toLocaleDateString('en-US', { month: 'short' }))}</small><b>${dt.getDate()}</b></span><div class="main-col"><a class="title" href="${it.href}">${esc(it.title)}</a><p class="meta">${esc(it.sub)}</p></div>${it.who ? `<div class="end">${mine ? '<span class="pill brass plain">Yours</span>' : ''}${avatar(admin(it.who), 'sm')}</div>` : ''}</li>`;
    }).join('')}</ul>`;
  }

  // ---------- routing ----------
  async function route() {
    stopPoll();
    if (!state.profile) return;
    const h = location.hash;
    const m = h.match(/^#\/project\/([0-9a-f-]{36})(?:\/(\w+))?$/);
    if (m) { state.tab = m[2] || 'overview'; return renderProject(m[1]); }
    if (isAdmin()) {
      const qs = new URLSearchParams(h.split('?')[1] || '');
      if (h.startsWith('#/projects')) return renderProjects();
      if (h.startsWith('#/tasks')) return renderTasks(qs.get('who'));
      if (h.startsWith('#/finance')) return renderFinance();
      return renderHome(qs.get('view') === 'build' ? 'build' : 'creative');
    }
    document.body.classList.remove('is-auth');
    app.innerHTML = loading('Loading your project…');
    const { data, error } = await sb.from('projects').select('id, name, business, status').order('created_at');
    if (error) return fail(error, 'Couldn’t load your project. Refresh to try again.');
    if (data.length === 1) { location.replace('#/project/' + data[0].id); return; }
    const page = await shell('');
    page.innerHTML = `<div class="topbar"><div><h1>${greeting()}${firstName(state.profile) ? ', <em>' + esc(firstName(state.profile)) + '</em>' : ''}</h1><p class="date">Your projects with Two Keys</p></div><div class="actions">${menuBtn()}</div></div>
      ${data.length ? `<div class="grid kpis">${data.map((p) => `<a class="card kpi" href="#/project/${p.id}" style="text-decoration:none;color:inherit"><span class="label">${stagePill(p.status)}</span><span class="big" style="font-size:1.6rem">${esc(p.name)}</span><span class="sub">${esc(p.business || '')}</span></a>`).join('')}</div>`
        : `<div class="card"><p class="empty">Your project isn’t connected yet. Email <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a> and we’ll set it up.</p></div>`}`;
    bindMenu(page);
  }
  window.addEventListener('hashchange', route);

  async function studioData() {
    const [pr, tk, iv, ms, ap, msg, fi, rq] = await Promise.all([
      sb.from('projects').select('*').order('created_at', { ascending: false }),
      sb.from('tasks').select('id, project_id, title, status, priority, tag, assignee_id, due_date, position, details, completed_at').order('position'),
      sb.from('invoices').select('*').order('created_at', { ascending: false }),
      sb.from('milestones').select('id, project_id, title, status, due_date'),
      sb.from('approvals').select('id, project_id, title, status, client_comment, decided_by_name, decided_at, handled_at, created_at'),
      sb.from('messages').select('id, project_id, author_name, author_role, body, created_at').order('created_at', { ascending: false }).limit(60),
      sb.from('files').select('id, project_id, name, uploader_name, uploader_role, created_at').order('created_at', { ascending: false }).limit(30),
      sb.from('inquiries').select('id, created_at, name, email, phone, business, online, missing, goal, timeline, source, status').in('status', ['new', 'contacted']).order('created_at', { ascending: false }).limit(25),
    ]);
    if (pr.error) throw pr.error;
    return { projects: pr.data, tasks: tk.data || [], invoices: iv.data || [], milestones: ms.data || [], approvals: ap.data || [], messages: msg.data || [], files: fi.data || [], requests: rq.data || [] };
  }

  function projectsTable(d, list) {
    if (!list.length) return `<p class="empty">No projects here yet.</p>`;
    return `<div class="table-wrap"><table class="data"><thead><tr><th>Project</th><th>Whose move</th><th>Stage</th><th>Progress</th><th class="r">Value</th><th>Paid</th><th class="nowrap">Launch</th></tr></thead><tbody>
      ${list.map((p) => {
        const f = finance(p, d.invoices);
        const pr = progress(p, d.tasks, d.milestones);
        const lt = launchText(p);
        return `<tr class="link" data-href="#/project/${p.id}"><td class="name"><a class="row-link" href="#/project/${p.id}">${esc(p.name)}</a><small>${esc([p.business, p.package].filter(Boolean).join(' · '))}</small></td>
          <td>${movePill(p)}${p.ball_note ? `<small class="due" style="display:block;margin-top:.25rem;max-width:14rem">${esc(p.ball_note)}</small>` : ''}</td>
          <td>${stagePill(p.status)}</td>
          <td><div class="prog">${meter(pr)}<span>${pr}%</span></div></td>
          <td class="r">${p.contract_value_cents != null ? esc(money(p.contract_value_cents, true)) : '<span class="due">Not set</span>'}</td>
          <td style="min-width:7rem">${f.value ? `<div class="split"><span>${esc(money(f.paid, true))}</span><span>${f.paidPct}%</span></div>${meter(f.paidPct, 'ok')}` : `<span class="due">${f.paid ? esc(money(f.paid, true)) : '·'}</span>`}</td>
          <td class="nowrap"><span class="due ${p.target_launch && isLate(p.target_launch) && ACTIVE.includes(p.status) ? 'late' : ''}">${esc(lt[0])}</span></td></tr>`;
      }).join('')}</tbody></table></div>`;
  }
  function bindRows(el) {
    el.querySelectorAll('tr[data-href]').forEach((tr) => tr.addEventListener('click', (e) => { if (!e.target.closest('a,button,select,input')) go(tr.dataset.href); }));
  }
  function projectRow(p) {
    return `<li style="align-items:flex-start"><span class="mono" style="--c:${monoColor(p.name)}">${esc(p.name[0].toUpperCase())}</span><div class="main-col"><a class="title" href="#/project/${p.id}">${esc(p.name)}</a><p class="meta">${p.ball_note ? esc(p.ball_note) : esc(STATUS[p.status])}</p></div><div class="end"><span class="due" style="white-space:nowrap">${p.ball_since ? esc(ago(p.ball_since)) : ''}</span></div></li>`;
  }

  // ---------- Studio: home (built around Alexis, Mr G one click away) ----------
  async function renderHome(view) {
    const page = await shell('#/');
    let d;
    try { d = await studioData(); } catch (e) { return fail(e, 'Couldn’t load the dashboard. Refresh to try again.'); }
    const her = creativeLead(), him = buildLead();
    const lead = view === 'creative' ? her : him;
    sideProjects(d.projects);
    sideDeadlines(deadlineItems(d.projects, d.tasks, d.invoices, d.milestones).filter((x) => daysUntil(x.date) <= 7), 'This week');

    const viewName = (who, fallback) => (who ? `${firstName(who)}’s view` : fallback);
    const myMove = d.projects.filter((p) => lead && p.ball === lead.id && p.status !== 'paused');
    const clientMove = d.projects.filter((p) => p.ball === 'client' && p.status !== 'paused');
    const unset = d.projects.filter((p) => !p.ball && ACTIVE.includes(p.status));

    let body = '';
    if (view === 'creative') {
      const creative = CREATIVE.slice(0, 3).map(([k, l, hint]) => [k, l, hint, d.projects.filter((p) => p.creative_status === k && p.status !== 'paused')]);
      const week = deadlineItems(d.projects, d.tasks, d.invoices, d.milestones).filter((x) => daysUntil(x.date) <= 7);
      const leads = d.projects.filter((p) => p.status === 'lead');
      body = `
        <div class="grid cols-main">
          <div class="stack">
            <section class="card"><div class="card-head"><h2>New requests</h2><span class="hint">From the twokeyswork.com form</span></div>
              ${d.requests.length ? `<ul class="rows">${d.requests.map((r) => `<li style="align-items:flex-start"><span class="mono" style="--c:${r.status === 'new' ? 'var(--oxblood)' : 'var(--brass)'}">${esc((r.business || r.name || '?')[0].toUpperCase())}</span>
                <div class="main-col"><p class="title">${esc(r.business || r.name)}</p><p class="meta">${esc(r.name)} · ${esc(when(r.created_at))}${r.source ? ' · ' + esc(r.source) : ''}</p>
                  <p class="meta" style="color:var(--ink);margin-top:.2rem">${esc([r.goal && 'Goal: ' + r.goal, r.missing && 'Missing: ' + r.missing, r.timeline && 'Timeline: ' + r.timeline].filter(Boolean).join(' · '))}</p>
                  <p class="meta" style="margin-top:.2rem"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.phone ? ' · ' + esc(r.phone) : ''}</p></div>
                <div class="end" style="flex-direction:column;align-items:flex-end">${r.status === 'new' ? '<span class="pill solid plain">New</span>' : '<span class="pill brass">Contacted</span>'}
                  <div class="actions" style="margin-top:.35rem">${r.status === 'new' ? `<button class="btn btn-line btn-sm" type="button" data-contacted="${r.id}">Mark contacted</button>` : ''}<button class="btn btn-ox btn-sm" type="button" data-start="${r.id}">Start project</button></div></div></li>`).join('')}</ul>` : '<p class="empty">No new requests. New form inquiries land here.</p>'}
              ${leads.length ? `<p class="label" style="margin:1.1rem 0 .4rem">Leads in conversation <span>${leads.length}</span></p><ul class="rows">${leads.map((p) => projectRow(p)).join('')}</ul>` : ''}
            </section>
            <section class="card"><div class="card-head"><h2>Waiting on creative</h2><span class="hint">Set the creative stage in each project</span></div>
              <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))">${creative.map(([k, l, hint, list]) => `
                <div class="col" style="min-height:8rem"><div class="col-head"><b style="--c:${k === 'brief' ? 'var(--mute)' : k === 'assets' ? 'var(--brass)' : 'var(--oxblood)'}">${l}</b><span>${list.length}</span></div><p class="due" style="padding:0 .25rem">${hint}</p>
                  ${list.map((p) => `<a class="tcard" href="#/project/${p.id}" style="text-decoration:none;color:inherit"><span class="t">${esc(p.name)}</span>${p.ball_note ? `<span class="d">${esc(p.ball_note)}</span>` : ''}<span class="foot">${movePill(p)}${p.target_launch ? `<span class="due ${isLate(p.target_launch) ? 'late' : ''}">${esc(dayShort(p.target_launch))}</span>` : ''}</span></a>`).join('') || '<p class="empty" style="padding:.25rem">Nothing here.</p>'}
                </div>`).join('')}</div>
            </section>
          </div>
          <div class="stack">
            <section class="card"><div class="card-head"><h2>Due this week</h2><span class="hint">${week.length} item${week.length === 1 ? '' : 's'}</span></div>${deadlineList(week, her && her.id)}</section>
            ${moveCard(lead, myMove, clientMove, unset, d)}
          </div>
        </div>`;
    } else {
      const builds = d.projects.filter((p) => p.status === 'build' || p.status === 'review');
      const changes = d.approvals.filter((a) => a.status === 'changes_requested' && !a.handled_at).sort((a, b) => new Date(a.decided_at) - new Date(b.decided_at));
      const renewals = d.projects.filter((p) => p.renewal_date && daysUntil(p.renewal_date) <= 60).sort((a, b) => dateOnly(a.renewal_date) - dateOnly(b.renewal_date));
      const pn = (id) => d.projects.find((p) => p.id === id) || { name: '' };
      body = `
        <div class="grid cols-main">
          <div class="stack">
            <section class="card"><div class="card-head"><h2>Builds in progress</h2><span class="hint">Projects in Build or Review</span></div>${projectsTable(d, builds)}</section>
            <section class="card"><div class="card-head"><h2>Change requests</h2><span class="hint">From client approvals, oldest first</span></div>
              ${changes.length ? `<ul class="rows">${changes.map((a) => `<li style="align-items:flex-start"><div class="main-col"><a class="title" href="#/project/${a.project_id}/approvals">${esc(pn(a.project_id).name)}: ${esc(a.title)}</a><p class="meta">${esc(a.decided_by_name || 'Client')} · ${esc(when(a.decided_at))} · waiting ${esc(ago(a.decided_at))}</p>${a.client_comment ? `<p class="quote">${esc(a.client_comment)}</p>` : ''}</div>
                <div class="end"><button class="btn btn-line btn-sm" type="button" data-handled="${a.id}">Mark handled</button></div></li>`).join('')}</ul>` : '<p class="empty">No open change requests.</p>'}
            </section>
          </div>
          <div class="stack">
            <section class="card"><div class="card-head"><h2>Renewals coming up</h2><span class="hint">Next 60 days</span></div>
              ${renewals.length ? `<ul class="rows">${renewals.map((p) => { const n = daysUntil(p.renewal_date); const dt = dateOnly(p.renewal_date); return `<li><span class="datebox ${n < 0 ? 'late' : ''}"><small>${esc(dt.toLocaleDateString('en-US', { month: 'short' }))}</small><b>${dt.getDate()}</b></span><div class="main-col"><a class="title" href="#/project/${p.id}/settings">${esc(p.name)}</a><p class="meta">${esc(p.renewal_note || 'Renewal')}${n < 0 ? ' · overdue' : n === 0 ? ' · today' : ` · in ${n} day${n === 1 ? '' : 's'}`}</p></div><div class="end">${p.monthly_fee_cents ? `<b style="font:500 1.1rem var(--display)">${esc(money(p.monthly_fee_cents, true))}</b><span class="due">/mo</span>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="empty">No renewals in the next 60 days. Add a renewal date in a project’s Settings.</p>'}
            </section>
            ${moveCard(lead, myMove, clientMove, unset, d)}
          </div>
        </div>`;
    }

    page.innerHTML = `
      <div class="topbar"><div><h1>${greeting()}, <em>${esc(firstName(state.profile) || 'there')}</em></h1><p class="date">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
        <div class="actions">${menuBtn()}<button class="btn btn-line" type="button" data-new-task>${ICON.plus}New task</button><button class="btn btn-ox" type="button" data-new-project>${ICON.plus}New project</button></div></div>
      ${moneyStrip(d.invoices, d.projects)}
      <div class="card-head" style="margin:1.5rem 0 1rem">
        <div class="view-toggle" role="group" aria-label="Whose view">
          <button type="button" data-home="creative" aria-pressed="${view === 'creative'}">${esc(viewName(her, 'Creative view'))}</button>
          <button type="button" data-home="build" aria-pressed="${view === 'build'}">${esc(viewName(him, 'Build view'))}</button>
        </div>
        <span class="hint">${view === 'creative' ? 'New requests, creative waiting, and this week’s due dates' : 'Builds in progress, change requests, and renewals'}</span>
      </div>
      ${body}`;
    bindMenu(page);
    bindRows(page);
    page.querySelectorAll('[data-home]').forEach((b) => b.addEventListener('click', () => go(b.dataset.home === 'build' ? '#/?view=build' : '#/')));
    page.querySelector('[data-new-project]').addEventListener('click', () => newProjectDialog());
    page.querySelector('[data-new-task]').addEventListener('click', () => taskDialog({ projects: d.projects }));
    page.querySelectorAll('[data-contacted]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await sb.from('inquiries').update({ status: 'contacted' }).eq('id', b.dataset.contacted);
      if (error) return fail(error);
      toast('Marked contacted.');
      route();
    }));
    page.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => newProjectDialog(d.requests.find((r) => r.id === b.dataset.start))));
    page.querySelectorAll('[data-handled]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await sb.from('approvals').update({ handled_at: new Date().toISOString() }).eq('id', b.dataset.handled);
      if (error) return fail(error);
      toast('Marked handled.');
      route();
    }));
  }
  function moveCard(lead, mine, client, unset, d) {
    const name = lead ? firstName(lead) : 'This person';
    return `<section class="card"><div class="card-head"><h2>Whose move</h2><a class="btn btn-ghost btn-sm" href="#/projects">All projects</a></div>
      <p class="label" style="margin-bottom:.4rem">${esc(name)}’s move <span>${mine.length}</span></p>
      ${mine.length ? `<ul class="rows">${mine.map((p) => projectRow(p)).join('')}</ul>` : `<p class="empty">Nothing on ${esc(name)} right now.</p>`}
      <p class="label" style="margin:1rem 0 .4rem">Waiting on clients <span>${client.length}</span></p>
      ${client.length ? `<ul class="rows">${client.map((p) => projectRow(p)).join('')}</ul>` : '<p class="empty">No one’s waiting on a client.</p>'}
      ${unset.length ? `<p class="label" style="margin:1rem 0 .4rem;color:var(--oxblood)">No one has the move <span>${unset.length}</span></p><ul class="rows">${unset.map((p) => projectRow(p)).join('')}</ul>` : ''}
    </section>`;
  }

  // ---------- Studio: projects ----------
  async function renderProjects() {
    const page = await shell('#/projects');
    let d;
    try { d = await studioData(); } catch (e) { return fail(e, 'Couldn’t load projects.'); }
    sideProjects(d.projects);
    sideDeadlines(deadlineItems(d.projects, d.tasks, d.invoices, d.milestones).filter((x) => daysUntil(x.date) <= 7), 'This week');
    let filter = 'active', q = '';
    const draw = () => {
      let list = d.projects;
      if (filter === 'active') list = list.filter((p) => ACTIVE.includes(p.status));
      else if (filter.startsWith('move:')) { const k = filter.slice(5); list = list.filter((p) => (k === 'none' ? !p.ball && ACTIVE.includes(p.status) : p.ball === k)); }
      else if (filter !== 'all') list = list.filter((p) => p.status === filter);
      if (q) list = list.filter((p) => (p.name + ' ' + (p.business || '') + ' ' + (p.package || '')).toLowerCase().includes(q));
      page.querySelector('#plist').innerHTML = projectsTable(d, list);
      page.querySelectorAll('[data-f]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.f === filter)));
      bindRows(page);
    };
    const counts = (s) => d.projects.filter((p) => p.status === s).length;
    const moveCount = (k) => d.projects.filter((p) => p.ball === k).length;
    page.innerHTML = `
      <div class="topbar"><div><h1>Projects</h1><p class="date">${d.projects.length} project${d.projects.length === 1 ? '' : 's'} · ${esc(money(d.projects.reduce((s, p) => s + (p.contract_value_cents || 0), 0), true))} booked</p></div>
        <div class="actions">${menuBtn()}<button class="btn btn-ox" type="button" data-new-project>${ICON.plus}New project</button></div></div>
      ${moneyStrip(d.invoices, d.projects)}
      <section class="card mt">
        <div class="card-head"><div class="chips" role="group" aria-label="Filter">
          <button class="chip" type="button" data-f="active">Active · ${d.projects.filter((p) => ACTIVE.includes(p.status)).length}</button>
          ${state.admins.map((a) => `<button class="chip" type="button" data-f="move:${a.id}">${esc(firstName(a))}’s move · ${moveCount(a.id)}</button>`).join('')}
          <button class="chip" type="button" data-f="move:client">Client’s move · ${moveCount('client')}</button>
          ${STATUS_ORDER.filter((s) => counts(s)).map((s) => `<button class="chip" type="button" data-f="${s}">${STATUS[s]} · ${counts(s)}</button>`).join('')}
          <button class="chip" type="button" data-f="all">All · ${d.projects.length}</button></div>
          <div style="width:min(100%,16rem)"><label class="sr" for="pq">Search</label><input id="pq" type="search" placeholder="Search projects…"></div></div>
        <div id="plist"></div>
      </section>`;
    bindMenu(page);
    page.querySelectorAll('[data-f]').forEach((c) => c.addEventListener('click', () => { filter = c.dataset.f; draw(); }));
    page.querySelector('#pq').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
    page.querySelector('[data-new-project]').addEventListener('click', () => newProjectDialog());
    draw();
  }

  // ---------- Studio: tasks ----------
  async function renderTasks(who) {
    const page = await shell('#/tasks');
    let d;
    try { d = await studioData(); } catch (e) { return fail(e, 'Couldn’t load tasks.'); }
    sideProjects(d.projects);
    sideDeadlines(deadlineItems(d.projects, d.tasks, d.invoices, d.milestones).filter((x) => daysUntil(x.date) <= 7), 'This week');
    let person = who || 'all';
    let show = 'open';
    const reload = () => renderTasks(person === 'all' ? null : person);
    const draw = () => {
      let list = d.tasks;
      if (person !== 'all') list = list.filter((t) => t.assignee_id === person);
      if (show === 'open') list = list.filter((t) => t.status !== 'done');
      page.querySelectorAll('[data-who]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.who === person)));
      page.querySelectorAll('[data-show]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.show === show)));
      page.querySelectorAll('[data-view]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.view === state.view)));
      const box = page.querySelector('#tlist');
      box.innerHTML = state.view === 'board' ? taskBoard(list, d.projects, { showDone: show !== 'open' }) : taskTable(list, d.projects);
      bindTasks(box, d.projects, list, reload);
    };
    page.innerHTML = `
      <div class="topbar"><div><h1>Tasks</h1><p class="date">${d.tasks.filter((t) => t.status !== 'done').length} open across ${d.projects.length} project${d.projects.length === 1 ? '' : 's'}</p></div>
        <div class="actions">${menuBtn()}<button class="btn btn-ox" type="button" data-new-task>${ICON.plus}New task</button></div></div>
      <section class="card">
        <div class="card-head">
          <div class="chips" role="group" aria-label="Whose tasks"><button class="chip" type="button" data-who="all">Everyone</button>${state.admins.map((a) => `<button class="chip" type="button" data-who="${a.id}">${a.id === state.profile.id ? 'Mine' : esc(firstName(a))}</button>`).join('')}</div>
          <div class="actions"><div class="chips" role="group" aria-label="Status"><button class="chip" type="button" data-show="open">Open</button><button class="chip" type="button" data-show="all">All</button></div>
          <div class="view-toggle" role="group" aria-label="View"><button type="button" data-view="board">Board</button><button type="button" data-view="table">Table</button></div></div>
        </div>
        <div id="tlist"></div>
      </section>`;
    bindMenu(page);
    page.querySelectorAll('[data-who]').forEach((c) => c.addEventListener('click', () => { person = c.dataset.who; draw(); }));
    page.querySelectorAll('[data-show]').forEach((c) => c.addEventListener('click', () => { show = c.dataset.show; draw(); }));
    page.querySelectorAll('[data-view]').forEach((c) => c.addEventListener('click', () => { state.view = c.dataset.view; savePref('tk-view', state.view); draw(); }));
    page.querySelector('[data-new-task]').addEventListener('click', () => taskDialog({ projects: d.projects, onSave: reload }));
    draw();
  }
  function taskCard(t, projects) {
    const p = projects && projects.find((x) => x.id === t.project_id);
    const [pl, pc] = PRIORITY[t.priority] || PRIORITY.normal;
    const late = t.status !== 'done' && isLate(t.due_date);
    return `<button class="tcard" type="button" data-task="${t.id}">
      <span class="top">${t.tag ? `<span class="pill plain brass">${esc(t.tag)}</span>` : '<span></span>'}<span title="${pl} priority"><span class="pdot" style="--c:${pc}"></span><span class="sr">${pl} priority</span></span></span>
      <span class="t">${esc(t.title)}</span>
      ${t.details ? `<span class="d">${esc(t.details)}</span>` : ''}
      ${p ? `<span class="proj">${esc(p.name)}</span>` : ''}
      <span class="foot"><span class="due ${late ? 'late' : ''}">${t.due_date ? (late ? 'Late · ' : 'Due ') + esc(dayShort(t.due_date)) : 'No due date'}</span>${avatar(admin(t.assignee_id), 'sm')}</span>
    </button>`;
  }
  function taskBoard(tasks, projects, { addInline = false, showDone = true } = {}) {
    const cols = showDone ? T_STATUS : T_STATUS.filter(([k]) => k !== 'done');
    return `<div class="board" style="grid-template-columns:repeat(${cols.length},minmax(14rem,1fr))">${cols.map(([k, label, c]) => {
      const list = tasks.filter((t) => t.status === k).sort((a, b) => (a.position - b.position) || String(a.due_date || '9').localeCompare(String(b.due_date || '9')));
      return `<section class="col" aria-label="${label}"><div class="col-head"><b style="--c:${c}">${label}</b><span>${list.length}</span></div>
        ${addInline ? `<form class="add-task" data-add="${k}"><label class="sr" for="add-${k}">Add a task to ${label}</label><input id="add-${k}" type="text" maxlength="200" placeholder="Add a task…"><button class="icon-btn" type="submit" title="Add">${ICON.plus}<span class="sr">Add</span></button></form>` : ''}
        ${list.map((t) => taskCard(t, addInline ? null : projects)).join('') || '<p class="empty" style="padding:.25rem">Nothing here.</p>'}
      </section>`;
    }).join('')}</div>`;
  }
  function taskTable(tasks, projects, { showProject = true } = {}) {
    if (!tasks.length) return '<p class="empty">No tasks here.</p>';
    const sorted = tasks.slice().sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
    return `<div class="table-wrap"><table class="data"><thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Tag</th><th>Assignee</th><th class="nowrap">Due</th></tr></thead><tbody>
      ${sorted.map((t) => {
        const p = projects.find((x) => x.id === t.project_id);
        const [pl, , pcls] = PRIORITY[t.priority] || PRIORITY.normal;
        const late = t.status !== 'done' && isLate(t.due_date);
        return `<tr class="link" data-task="${t.id}"><td class="name">${esc(t.title)}${showProject && p ? `<small>${esc(p.name)}</small>` : ''}</td>
          <td><span class="pill ${t.status === 'done' ? 'ok' : t.status === 'in_review' ? 'ox' : t.status === 'in_progress' ? 'brass' : 'mute'}">${T_LABEL[t.status]}</span></td>
          <td><span class="pill ${pcls}">${pl}</span></td><td>${t.tag ? esc(t.tag) : '<span class="due">·</span>'}</td>
          <td>${avatar(admin(t.assignee_id), 'sm') || '<span class="due">·</span>'}</td>
          <td class="nowrap"><span class="due ${late ? 'late' : ''}">${t.due_date ? esc(dayShort(t.due_date)) : '·'}</span></td></tr>`;
      }).join('')}</tbody></table></div>`;
  }
  function bindTasks(el, projects, tasks, after, projectId) {
    el.querySelectorAll('[data-task]').forEach((b) => b.addEventListener('click', () => {
      const t = tasks.find((x) => x.id === b.dataset.task);
      if (t) taskDialog({ task: t, projects, projectId, onSave: after });
    }));
    el.querySelectorAll('form[data-add]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = f.querySelector('input');
      const title = input.value.trim();
      if (!title) return;
      input.disabled = true;
      const pos = tasks.filter((t) => t.status === f.dataset.add).reduce((m, t) => Math.max(m, t.position), 0) + 1;
      const { error } = await sb.from('tasks').insert({ project_id: projectId, title, status: f.dataset.add, position: pos, assignee_id: state.profile.id });
      input.disabled = false;
      if (error) return fail(error);
      after();
    }));
  }
  function taskDialog({ task, projects, projectId, onSave }) {
    const t = task || { status: 'todo', priority: 'normal', project_id: projectId || '', assignee_id: state.profile.id };
    const d = dialog(`<h2>${task ? 'Edit task' : 'New task'}</h2>
      <form class="form" id="tf">
        ${!projectId ? `<div class="field"><label for="tf-p">Project</label><select id="tf-p" required><option value="">Choose a project</option>${(projects || []).map((p) => `<option value="${p.id}" ${p.id === t.project_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="tf-title">Task</label><input id="tf-title" type="text" maxlength="200" required value="${esc(t.title || '')}"></div>
        <div class="field"><label for="tf-details">Details</label><textarea id="tf-details" maxlength="2000">${esc(t.details || '')}</textarea></div>
        <div class="form-row">
          <div class="field"><label for="tf-status">Status</label><select id="tf-status">${T_STATUS.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label for="tf-prio">Priority</label><select id="tf-prio">${Object.entries(PRIORITY).map(([k, [l]]) => `<option value="${k}" ${t.priority === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <div class="form-row">
          <div class="field"><label for="tf-tag">Tag</label><select id="tf-tag"><option value="">None</option>${TAGS.map((x) => `<option ${t.tag === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          <div class="field"><label for="tf-who">Assignee</label><select id="tf-who"><option value="">Unassigned</option>${state.admins.map((a) => `<option value="${a.id}" ${t.assignee_id === a.id ? 'selected' : ''}>${esc(personName(a))}</option>`).join('')}</select></div>
          <div class="field"><label for="tf-due">Due date</label><input id="tf-due" type="date" value="${esc(t.due_date || '')}"></div>
        </div>
        <p class="err" role="alert"></p>
        <div class="form-actions"><button class="btn btn-ox" type="submit">${task ? 'Save task' : 'Add task'}</button><button class="btn btn-ghost" type="button" data-close>Cancel</button>
          ${task && !projectId ? `<a class="btn btn-ghost" href="#/project/${t.project_id}/tasks" data-close>Open project</a>` : ''}
          ${task ? `<button class="btn btn-ghost" type="button" id="tf-del" style="margin-left:auto">Delete</button>` : ''}</div>
      </form>`);
    const f = d.querySelector('form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pid = projectId || f.querySelector('#tf-p').value;
      const title = f.querySelector('#tf-title').value.trim();
      if (!pid) { f.querySelector('.err').textContent = 'Choose a project.'; return; }
      if (!title) { f.querySelector('.err').textContent = 'Name the task.'; return; }
      const status = f.querySelector('#tf-status').value;
      const rec = {
        project_id: pid, title, details: f.querySelector('#tf-details').value.trim() || null, status,
        priority: f.querySelector('#tf-prio').value, tag: f.querySelector('#tf-tag').value || null,
        assignee_id: f.querySelector('#tf-who').value || null, due_date: f.querySelector('#tf-due').value || null,
        completed_at: status === 'done' ? (task && task.completed_at) || new Date().toISOString() : null,
      };
      const btn = f.querySelector('[type=submit]');
      busy(btn, true);
      const { error } = task ? await sb.from('tasks').update(rec).eq('id', task.id) : await sb.from('tasks').insert(rec);
      busy(btn, false);
      if (error) return fail(error);
      d.close();
      toast(task ? 'Task saved.' : 'Task added.');
      if (onSave) onSave(); else route();
    });
    const del = d.querySelector('#tf-del');
    if (del) del.addEventListener('click', async () => {
      if (!confirm('Delete this task?')) return;
      const { error } = await sb.from('tasks').delete().eq('id', task.id);
      if (error) return fail(error);
      d.close();
      toast('Task deleted.');
      if (onSave) onSave(); else route();
    });
  }

  // ---------- Studio: finance ----------
  async function renderFinance() {
    const page = await shell('#/finance');
    let d;
    try { d = await studioData(); } catch (e) { return fail(e, 'Couldn’t load finance.'); }
    sideProjects(d.projects);
    sideDeadlines(deadlineItems(d.projects, [], d.invoices).filter((x) => daysUntil(x.date) <= 14), 'Invoices due');
    const live = d.projects.filter((p) => p.status !== 'paused');
    const rows = live.map((p) => ({ p, f: finance(p, d.invoices) }));
    const sum = (k) => rows.reduce((s, r) => s + r.f[k], 0);
    const mrr = live.reduce((s, p) => s + (p.monthly_fee_cents || 0), 0);
    let filter = 'sent';
    const drawInv = () => {
      const list = d.invoices.filter((i) => filter === 'all' || i.status === filter);
      page.querySelectorAll('[data-if]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.if === filter)));
      page.querySelector('#ilist').innerHTML = list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Invoice</th><th>Status</th><th class="nowrap">Due</th><th class="r">Amount</th></tr></thead><tbody>
        ${list.map((i) => { const p = d.projects.find((x) => x.id === i.project_id); const late = i.status === 'sent' && isLate(i.due_date); return `<tr class="link" data-href="#/project/${i.project_id}/invoices"><td class="name">${esc(i.title)}<small>${esc(p ? p.name : '')}</small></td><td><span class="pill ${i.status === 'paid' ? 'ok' : i.status === 'sent' ? (late ? 'solid' : 'ox') : 'mute'}">${late ? 'Overdue' : INV_STATUS[i.status]}</span></td><td class="nowrap">${i.status === 'paid' && i.paid_at ? 'Paid ' + esc(dayShort(i.paid_at)) : i.due_date ? esc(dayShort(i.due_date)) : '·'}</td><td class="r">${esc(money(i.amount_cents))}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<p class="empty">No invoices here.</p>';
      bindRows(page);
    };
    page.innerHTML = `
      <div class="topbar"><div><h1>Finance</h1><p class="date">Contract values, invoices and payments across every project</p></div><div class="actions">${menuBtn()}</div></div>
      ${moneyStrip(d.invoices, d.projects)}
      <div class="grid kpis mt">
        <div class="card kpi"><span class="label">Booked value</span><span class="big">${esc(money(sum('value'), true))}</span><span class="sub">${rows.filter((r) => r.f.value).length} project${rows.filter((r) => r.f.value).length === 1 ? '' : 's'} with a contract value</span></div>
        <div class="card kpi"><span class="label">Collected of booked</span><span class="big">${pct(sum('paid'), sum('value'))}%</span><div>${meter(pct(sum('paid'), sum('value')), 'ok')}</div></div>
        <div class="card kpi dark"><span class="label">Not invoiced yet</span><span class="big">${esc(money(sum('uninvoiced'), true))}</span><span class="sub">Booked value still to bill</span></div>
        <div class="card kpi hl"><span class="label">Monthly care plans</span><span class="big">${esc(money(mrr, true))}<small>/mo</small></span><span class="sub">${esc(money(mrr * 12, true))} a year</span></div>
      </div>
      <div class="grid cols-main">
        <div class="stack">
          <section class="card"><div class="card-head"><h2>Collected by month</h2><span class="hint">Paid invoices, last 12 months</span></div>${barChart(monthlyCollected(d.invoices, 12), { height: 220 })}</section>
          <section class="card"><div class="card-head"><h2>By project</h2></div>${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Project</th><th class="r">Value</th><th class="r">Invoiced</th><th class="r">Paid</th><th class="r">Balance</th><th class="r">Monthly</th></tr></thead><tbody>
            ${rows.map(({ p, f }) => `<tr class="link" data-href="#/project/${p.id}/invoices"><td class="name">${esc(p.name)}<small>${esc([p.package, STATUS[p.status]].filter(Boolean).join(' · '))}</small></td><td class="r">${p.contract_value_cents != null ? esc(money(f.value, true)) : '·'}</td><td class="r">${esc(money(f.invoiced, true))}</td><td class="r">${esc(money(f.paid, true))}</td><td class="r"><b>${esc(money(f.balance, true))}</b></td><td class="r">${p.monthly_fee_cents ? esc(money(p.monthly_fee_cents, true)) : '·'}</td></tr>`).join('')}
            <tr><td class="name">Total</td><td class="r"><b>${esc(money(sum('value'), true))}</b></td><td class="r"><b>${esc(money(sum('invoiced'), true))}</b></td><td class="r"><b>${esc(money(sum('paid'), true))}</b></td><td class="r"><b>${esc(money(sum('balance'), true))}</b></td><td class="r"><b>${esc(money(mrr, true))}</b></td></tr>
            </tbody></table></div>` : '<p class="empty">No projects yet.</p>'}</section>
        </div>
        <section class="card"><div class="card-head"><h2>Invoices</h2></div>
          <div class="chips" style="margin-bottom:.8rem" role="group" aria-label="Invoice status"><button class="chip" type="button" data-if="sent">Due</button><button class="chip" type="button" data-if="paid">Paid</button><button class="chip" type="button" data-if="draft">Drafts</button><button class="chip" type="button" data-if="all">All</button></div>
          <div id="ilist"></div></section>
      </div>`;
    bindMenu(page);
    bindRows(page);
    page.querySelectorAll('[data-if]').forEach((c) => c.addEventListener('click', () => { filter = c.dataset.if; drawInv(); }));
    drawInv();
  }

  // ---------- dialogs ----------
  function dialog(html) {
    const d = document.createElement('dialog');
    d.innerHTML = `<div class="dlg">${html}</div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
    d.showModal();
    return d;
  }
  function projectFields(p, { withMove = false } = {}) {
    p = p || {};
    return `
      <div class="field"><label for="pf-name">Project name</label><input id="pf-name" name="name" type="text" maxlength="160" required value="${esc(p.name || '')}"></div>
      <div class="form-row">
        <div class="field"><label for="pf-business">Business</label><input id="pf-business" name="business" type="text" maxlength="160" value="${esc(p.business || '')}"></div>
        <div class="field"><label for="pf-package">Package</label><select id="pf-package" name="package"><option value="">Not set</option>${Object.keys(PACKAGES).map((x) => `<option ${p.package === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="pf-value">Contract value (USD)</label><input id="pf-value" name="value" type="text" inputmode="decimal" placeholder="2200" value="${esc(dollars(p.contract_value_cents))}"></div>
        <div class="field"><label for="pf-fee">Monthly care (USD)</label><input id="pf-fee" name="fee" type="text" inputmode="decimal" placeholder="0" value="${esc(dollars(p.monthly_fee_cents))}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="pf-status">Stage</label><select id="pf-status" name="status">${STATUS_ORDER.map((s) => `<option value="${s}" ${(p.status || 'onboarding') === s ? 'selected' : ''}>${STATUS[s]}</option>`).join('')}</select></div>
        <div class="field"><label for="pf-creative">Creative stage</label><select id="pf-creative" name="creative"><option value="">Not started</option>${CREATIVE.map(([k, l]) => `<option value="${k}" ${p.creative_status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="pf-priority">Priority</label><select id="pf-priority" name="priority">${Object.entries(P_PRIORITY).map(([k, [l]]) => `<option value="${k}" ${(p.priority || 'normal') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      </div>
      ${withMove ? `<div class="form-row"><div class="field"><label for="pf-ball">Whose move</label><select id="pf-ball" name="ball">${moveOptions(p.ball)}</select></div><div class="field"><label for="pf-note">Next move</label><input id="pf-note" name="ball_note" type="text" maxlength="200" placeholder="Book the kickoff call" value="${esc(p.ball_note || '')}"></div></div>` : ''}
      <div class="form-row">
        <div class="field"><label for="pf-start">Start date</label><input id="pf-start" name="start_date" type="date" value="${esc(p.start_date || '')}"></div>
        <div class="field"><label for="pf-launch">Target launch</label><input id="pf-launch" name="target_launch" type="date" value="${esc(p.target_launch || '')}"></div>
        <div class="field"><label for="pf-owner">Project lead</label><select id="pf-owner" name="owner"><option value="">None</option>${state.admins.map((a) => `<option value="${a.id}" ${p.owner_id === a.id ? 'selected' : ''}>${esc(personName(a))}</option>`).join('')}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="pf-renew">Renewal date</label><input id="pf-renew" name="renewal_date" type="date" value="${esc(p.renewal_date || '')}"></div>
        <div class="field"><label for="pf-renew-note">Renewal is for</label><input id="pf-renew-note" name="renewal_note" type="text" maxlength="160" placeholder="Care plan, domain, hosting" value="${esc(p.renewal_note || '')}"></div>
      </div>
      <div class="field"><label for="pf-url">Website address</label><input id="pf-url" name="site_url" type="url" placeholder="https://" maxlength="300" value="${esc(p.site_url || '')}"></div>
      <div class="field"><label for="pf-summary">Scope summary (the client sees this)</label><textarea id="pf-summary" name="summary" maxlength="1000" style="min-height:4rem">${esc(p.summary || '')}</textarea></div>`;
  }
  function readProject(form) {
    const f = new FormData(form);
    const url = String(f.get('site_url') || '').trim();
    const value = String(f.get('value') || '').trim();
    const fee = String(f.get('fee') || '').trim();
    const rec = {
      name: String(f.get('name') || '').trim(),
      business: String(f.get('business') || '').trim() || null,
      package: f.get('package') || null,
      contract_value_cents: value ? toCents(value) : null,
      monthly_fee_cents: fee ? toCents(fee) : null,
      status: f.get('status') || 'onboarding',
      creative_status: f.get('creative') || null,
      priority: f.get('priority') || 'normal',
      owner_id: f.get('owner') || null,
      start_date: f.get('start_date') || null,
      target_launch: f.get('target_launch') || null,
      renewal_date: f.get('renewal_date') || null,
      renewal_note: String(f.get('renewal_note') || '').trim() || null,
      site_url: url ? safeUrl(url) || null : null,
      summary: String(f.get('summary') || '').trim() || null,
    };
    if (f.has('ball')) { rec.ball = f.get('ball') || null; rec.ball_note = String(f.get('ball_note') || '').trim() || null; }
    return rec;
  }
  function checkMoney(form, rec) {
    if (form.elements.value.value.trim() && rec.contract_value_cents == null) return 'Enter the contract value as a number, like 2200.';
    if (form.elements.fee.value.trim() && rec.monthly_fee_cents == null) return 'Enter the monthly fee as a number, like 99.';
    return '';
  }
  function wirePackagePrice(form) {
    const pkg = form.querySelector('#pf-package');
    const val = form.querySelector('#pf-value');
    pkg.addEventListener('change', () => { const c = PACKAGES[pkg.value]; if (c && !val.value.trim()) val.value = dollars(c); });
  }
  const DEFAULT_STEPS = ['Onboarding and kickoff call', 'Digital presence audit', 'Creative direction and design', 'Build and content', 'Review and revisions', 'Launch'];
  function newProjectDialog(request) {
    const her = creativeLead();
    const seed = request ? {
      name: request.business || request.name, business: request.business, owner_id: (her || state.profile).id,
      ball: (her || state.profile).id, ball_note: 'Book the kickoff call', creative_status: 'brief',
      summary: [request.goal && 'Goal: ' + request.goal, request.missing && 'What’s missing: ' + request.missing, request.online && 'Online now: ' + request.online, request.timeline && 'Timeline: ' + request.timeline].filter(Boolean).join('\n'),
    } : { owner_id: state.profile.id, ball: (her || state.profile).id, creative_status: 'brief' };
    const d = dialog(`<h2>${request ? 'Start project from request' : 'New project'}</h2>
      ${request ? `<p class="lead">From ${esc(request.name)} (${esc(request.email)}). The request moves out of New requests once the project exists.</p>` : ''}
      <form class="form" id="np">${projectFields(seed, { withMove: true })}
        <label class="check"><input type="checkbox" name="steps" checked> Add the standard six-step client timeline</label>
        <p class="err" role="alert"></p>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Create project</button><button class="btn btn-ghost" type="button" data-close>Cancel</button></div>
      </form>`);
    const form = d.querySelector('form');
    wirePackagePrice(form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rec = readProject(form);
      if (!rec.name) { form.querySelector('.err').textContent = 'Give the project a name.'; return; }
      const m = checkMoney(form, rec);
      if (m) { form.querySelector('.err').textContent = m; return; }
      if (request) rec.intake_id = request.id;
      const btn = form.querySelector('[type=submit]');
      busy(btn, true, 'Creating…');
      const { data, error } = await sb.from('projects').insert(rec).select().single();
      if (error) { busy(btn, false); return fail(error); }
      if (form.elements.steps.checked) await sb.from('milestones').insert(DEFAULT_STEPS.map((t, i) => ({ project_id: data.id, position: i + 1, title: t })));
      if (request) await sb.from('inquiries').update({ status: 'won' }).eq('id', request.id);
      d.close();
      toast('Project created. Invite the client from Settings.');
      go('#/project/' + data.id + '/settings');
    });
  }
  function inviteDialog({ role, project, email = '', name = '' }) {
    const forClient = role !== 'admin';
    const d = dialog(`<h2>${forClient ? (email ? 'New sign-in link' : 'Invite client') : 'Invite teammate'}</h2>
      <p class="lead">${forClient ? `They’ll see <b>${esc(project.name)}</b> only.` : 'Teammates get full Studio access to every project.'} The link works once and lasts 7 days. They choose their own password.</p>
      <form class="form" id="inv">
        <div class="field"><label for="iv-email">Email</label><input id="iv-email" type="email" required value="${esc(email)}"></div>
        <div class="field"><label for="iv-name">Name</label><input id="iv-name" type="text" maxlength="120" value="${esc(name)}"></div>
        <p class="err" role="alert"></p>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Create link</button><button class="btn btn-ghost" type="button" data-close>Cancel</button></div>
      </form><div id="inv-out" hidden></div>`);
    const form = d.querySelector('form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const em = form.querySelector('#iv-email').value.trim();
      const nm = form.querySelector('#iv-name').value.trim();
      const btn = form.querySelector('[type=submit]');
      busy(btn, true, 'Creating…');
      try {
        const r = await fnCall({ action: 'create_invite', email: em, full_name: nm, role: forClient ? 'client' : 'admin', project_id: forClient ? project.id : null });
        const first = nm ? nm.split(' ')[0] : '';
        const subject = forClient ? `Your ${project.name} project dashboard` : 'Your Two Keys Studio access';
        const body = `${first ? 'Hi ' + first + ',' : 'Hi,'}\n\n${forClient ? 'Your Two Keys project dashboard is ready. Use this link to set your password and see your timeline, messages, files, approvals and invoices in one place:' : 'Here’s your access to the Two Keys Studio dashboard. Use this link to set your password:'}\n\n${r.link}\n\nThe link works once and expires in 7 days. After that, sign in any time at https://twokeyswork.com/portal/\n\nTwo Keys`;
        form.hidden = true;
        const out = d.querySelector('#inv-out');
        out.hidden = false;
        out.innerHTML = `<div class="linkbox"><b>Link ready for ${esc(em)}</b><code>${esc(r.link)}</code>
          <div class="form-actions"><button class="btn btn-ox btn-sm" type="button" id="cp">Copy link</button><a class="btn btn-line btn-sm" href="mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Open in email</a></div></div>
          <p class="lead" style="margin:.8rem 0 0">Send it only to ${esc(em)}. Anyone with the link can claim this account.</p>
          <div class="form-actions" style="margin-top:1rem"><button class="btn btn-ghost" type="button" data-done>Done</button></div>`;
        out.querySelector('[data-done]').addEventListener('click', () => { d.close(); if (forClient && state.project) refresh(); });
        out.querySelector('#cp').addEventListener('click', async () => { try { await navigator.clipboard.writeText(r.link); toast('Link copied.'); } catch { toast('Select the link and copy it.'); } });
      } catch (err) { busy(btn, false); form.querySelector('.err').textContent = err.message; }
    });
  }

  // ---------- project ----------
  async function loadProject(id) {
    const q = (t, sel, order = 'created_at', asc = true) => sb.from(t).select(sel).eq('project_id', id).order(order, { ascending: asc });
    const jobs = [sb.from('projects').select('*').eq('id', id).maybeSingle(), q('milestones', '*', 'position'), q('messages', '*'), q('files', '*', 'created_at', false), q('approvals', '*', 'created_at', false), q('invoices', '*', 'created_at', false)];
    if (isAdmin()) jobs.push(q('internal_notes', '*', 'created_at', false), sb.from('project_members').select('user_id, added_at, profiles(email, full_name, must_set_password)').eq('project_id', id), q('tasks', '*', 'position'), sb.from('projects').select('id, name, business, status, ball'));
    else jobs.push(sb.rpc('project_progress', { p: id }));
    const r = await Promise.all(jobs);
    if (r[0].error) throw r[0].error;
    const out = { project: r[0].data, milestones: r[1].data || [], messages: r[2].data || [], files: r[3].data || [], approvals: r[4].data || [], invoices: r[5].data || [], notes: [], members: [], tasks: [], projects: [] };
    if (isAdmin()) { out.notes = r[6].data || []; out.members = r[7].data || []; out.tasks = r[8].data || []; out.projects = r[9].data || []; }
    else { out.taskCounts = (r[6].data || [])[0] || { tasks_total: 0, tasks_done: 0 }; }
    return out;
  }
  async function refresh() {
    try { state.data = await loadProject(state.project.id); } catch (e) { return fail(e); }
    state.project = state.data.project;
    paintProject();
  }
  async function renderProject(id) {
    document.body.classList.remove('is-auth');
    if (!document.getElementById('page')) app.innerHTML = loading('Loading project…');
    try { state.data = await loadProject(id); } catch (e) { return fail(e, 'Couldn’t load this project. Refresh to try again.'); }
    if (!state.data.project) {
      const page = await shell('');
      page.innerHTML = `<div class="card"><h2 style="font:500 1.4rem var(--display)">Project not found</h2><p class="empty">It may have been removed, or your account isn’t connected to it. <a href="#/">Go back</a></p></div>`;
      return;
    }
    state.project = state.data.project;
    paintProject();
  }
  function clientProgress(d) {
    const tc = d.taskCounts || { tasks_total: 0 };
    if (tc.tasks_total) return pct(tc.tasks_done, tc.tasks_total);
    return progress(d.project, [], d.milestones);
  }
  function tabList(d) {
    const pending = d.approvals.filter((a) => a.status === 'pending').length;
    const changes = d.approvals.filter((a) => a.status === 'changes_requested' && !a.handled_at).length;
    const due = d.invoices.filter((i) => i.status === 'sent').length;
    if (isAdmin()) return [['overview', 'Overview'], ['tasks', 'Tasks', d.tasks.filter((t) => t.status !== 'done').length, true], ['messages', 'Messages'], ['files', 'Files'], ['approvals', 'Approvals', changes], ['invoices', 'Invoices'], ['notes', 'Internal notes'], ['settings', 'Settings']];
    return [['overview', 'Overview'], ['messages', 'Messages'], ['files', 'Files'], ['approvals', 'Approvals', pending], ['invoices', 'Invoices', due]];
  }
  function track(status) {
    if (status === 'paused') return `<p class="track-note">This project is paused. We’ll pick it back up together.</p>`;
    if (status === 'lead') return `<p class="track-note">Lead. Not signed yet. Move it to Onboarding in Settings once they sign.</p>`;
    const idx = status === 'care' ? STAGES.length : STAGES.findIndex(([s]) => s === status);
    return `<ol class="track" aria-label="Project stage">${STAGES.map(([s, label], i) => `<li class="${i < idx || (status === 'launched' && i === idx) ? 'done' : i === idx ? 'now' : ''}" ${i === idx ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>`;
  }
  function moveBar(p) {
    const m = moveOf(p);
    if (!isAdmin()) {
      const yours = p.ball === 'client';
      return `<div class="move ${yours ? 'yours' : ''}">${ICON.ball}<div><b>${yours ? 'Your move' : 'Two Keys has the next move'}</b><span>${p.ball_note ? esc(p.ball_note) : yours ? 'We’re waiting on you for the next step.' : 'We’re working on it. Nothing needed from you right now.'}</span></div></div>`;
    }
    return `<form class="move ${m.key === 'none' ? 'unset' : m.key === 'client' ? '' : 'yours'}" id="move-form">${ICON.ball}
      <div class="move-fields">
        <div class="field"><label for="mv-ball">Whose move</label><select id="mv-ball">${moveOptions(p.ball)}</select></div>
        <div class="field" style="flex:1"><label for="mv-note">Next move</label><input id="mv-note" type="text" maxlength="200" placeholder="What has to happen next" value="${esc(p.ball_note || '')}"></div>
        <button class="btn btn-ox btn-sm" type="submit">Pass the move</button>
      </div>
      <span class="move-since">${p.ball_since ? `${esc(m.label)} for ${esc(ago(p.ball_since))}` : 'No one has the move yet'}</span></form>`;
  }

  async function paintProject() {
    const d = state.data, p = d.project;
    const tabs = tabList(d);
    if (!tabs.some(([k]) => k === state.tab)) state.tab = 'overview';
    const counts = { approvals: d.approvals.filter((a) => a.status === 'pending').length, invoices: d.invoices.filter((i) => i.status === 'sent').length };
    const page = await shell(isAdmin() ? '#/projects' : state.tab, isAdmin() ? {} : { project: p, counts });
    if (isAdmin()) {
      sideProjects(d.projects, p.id);
      sideDeadlines(deadlineItems([p], d.tasks, d.invoices, d.milestones), 'This project’s dates');
    } else {
      const next = d.milestones.filter((m) => m.status !== 'done').slice(0, 4).map((m) => ({ date: m.due_date || '9999-12-31', title: m.title, sub: m.due_date ? (m.status === 'in_progress' ? 'In progress · ' : 'Due ') + dayShort(m.due_date) : MS_STATUS[m.status], href: `#/project/${p.id}`, mono: m.title }));
      sideDeadlines(next, 'Next steps');
    }
    const f = finance(p, d.invoices);
    const prog = isAdmin() ? progress(p, d.tasks, d.milestones) : clientProgress(d);
    const lt = launchText(p);
    const lead = admin(p.owner_id);
    const site = safeUrl(p.site_url);
    page.innerHTML = `
      ${isAdmin() ? `<p class="crumb"><a href="#/projects">Projects</a> / ${esc(p.name)}</p>` : ''}
      <div class="p-head">
        <div><h1>${esc(p.name)}</h1>${p.business ? `<p class="biz">${esc(p.business)}</p>` : ''}
          <div class="tags">${stagePill(p.status)}${p.package ? `<span class="pill plain">${esc(p.package)}</span>` : ''}${isAdmin() && p.creative_status ? `<span class="pill brass">Creative: ${esc(CREATIVE_LABEL[p.creative_status])}</span>` : ''}${isAdmin() && p.priority !== 'normal' ? `<span class="pill ${P_PRIORITY[p.priority][1]}">${P_PRIORITY[p.priority][0]} priority</span>` : ''}
          ${isAdmin() && lead ? `<span class="pill plain" style="gap:.4rem;padding-left:.2rem">${avatar(lead, 'sm')}Lead: ${esc(firstName(lead))}</span>` : ''}
          ${site ? `<a class="pill plain" href="${esc(site)}" target="_blank" rel="noopener" style="text-decoration:none">View site ↗</a>` : ''}</div></div>
        <div class="actions">${menuBtn()}${isAdmin() ? `<button class="btn btn-line" type="button" data-invite>Invite client</button><button class="btn btn-ox" type="button" data-addtask>${ICON.plus}Add task</button>` : `<button class="btn btn-ox" type="button" data-go="messages">${ICON.chat}Message us</button>`}</div>
      </div>
      ${moveBar(p)}
      <div class="money">
        <div><small>${isAdmin() ? 'Contract value' : 'Your investment'}</small><b>${p.contract_value_cents != null ? esc(money(f.value, true)) : '<span style="font-size:1rem">To be confirmed</span>'}</b>${p.monthly_fee_cents ? `<small>+ ${esc(money(p.monthly_fee_cents, true))}/mo care plan</small>` : ''}</div>
        <div><small>Invoiced</small><b>${esc(money(f.invoiced, true))}</b>${f.value ? `<small>${esc(money(f.uninvoiced, true))} still to bill</small>` : ''}</div>
        <div><small>Paid</small><b>${esc(money(f.paid, true))}</b>${f.invoiced ? meter(pct(f.paid, f.invoiced), 'ok') : ''}</div>
        <div><small>Outstanding</small><b>${esc(money(f.due, true))}</b><small>${f.due ? 'Due now' : 'Nothing due'}</small></div>
        <div><small>Progress</small><b>${prog}%</b>${meter(prog)}</div>
        <div><small>${esc(lt[1])}</small><b style="font-size:1.2rem">${esc(lt[0])}</b></div>
      </div>
      ${track(p.status)}
      <div class="tabs" role="tablist">${tabs.map(([k, label, n, quiet]) => `<button type="button" role="tab" aria-selected="${k === state.tab}" data-tab="${k}">${label}${n ? `<span class="count" ${quiet ? 'style="background:var(--rule);color:var(--ink)"' : ''}>${n}</span>` : ''}</button>`).join('')}</div>
      <div id="tab"></div>`;
    bindMenu(page);
    page.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    page.querySelectorAll('.p-head [data-go]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.go)));
    const inv = page.querySelector('[data-invite]');
    if (inv) inv.addEventListener('click', () => inviteDialog({ role: 'client', project: p }));
    const at = page.querySelector('[data-addtask]');
    if (at) at.addEventListener('click', () => taskDialog({ projectId: p.id, onSave: () => { state.tab = 'tasks'; history.replaceState(null, '', `#/project/${p.id}/tasks`); refresh(); } }));
    const mf = page.querySelector('#move-form');
    if (mf) mf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ball = mf.querySelector('#mv-ball').value || null;
      const note = mf.querySelector('#mv-note').value.trim() || null;
      const btn = mf.querySelector('button');
      busy(btn, true);
      const { error } = await sb.from('projects').update({ ball, ball_note: note }).eq('id', p.id);
      busy(btn, false);
      if (error) return fail(error);
      toast(ball ? `${moveOf({ ball }).label} now.` : 'Move cleared.');
      refresh();
    });
    const tab = page.querySelector('#tab');
    ({ overview: tabOverview, tasks: tabTasks, messages: tabMessages, files: tabFiles, approvals: tabApprovals, invoices: tabInvoices, notes: tabNotes, settings: tabSettings })[state.tab](tab);
  }
  function setTab(t) {
    state.tab = t;
    history.replaceState(null, '', '#/project/' + state.project.id + (t === 'overview' ? '' : '/' + t));
    paintProject();
  }
  function bindCommon(el) {
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.go)));
    el.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => download(b.dataset.dl, b)));
  }

  // ----- Overview -----
  function tabOverview(el) {
    const d = state.data, p = d.project;
    const pending = d.approvals.filter((a) => a.status === 'pending');
    const due = d.invoices.filter((i) => i.status === 'sent');
    const lastMsg = d.messages[d.messages.length - 1];
    const byStatus = T_STATUS.map(([k, l, c]) => [l, d.tasks.filter((t) => t.status === k).length, c]);
    el.innerHTML = `<div class="grid cols-main">
      <div class="stack">
        ${p.summary ? `<section class="card"><div class="card-head"><h2>Scope</h2></div><p style="white-space:pre-wrap">${esc(p.summary)}</p></section>` : ''}
        <section class="card"><div class="card-head"><h2>Timeline</h2>${isAdmin() ? '<span class="hint">The client sees this</span>' : ''}</div>
          ${d.milestones.length ? `<ol class="steps">${d.milestones.map((m) => `<li class="${m.status}"><div class="row">
              <div><p class="title">${esc(m.title)}</p><p class="meta">${esc(MS_STATUS[m.status])}${m.due_date ? ' · ' + (m.status === 'done' ? 'Done ' : 'Due ') + esc(day(m.due_date)) : ''}</p>${m.details ? `<p class="details">${esc(m.details)}</p>` : ''}</div>
              ${isAdmin() ? `<div class="actions"><label class="sr" for="ms-${m.id}">Status for ${esc(m.title)}</label><select id="ms-${m.id}" data-ms="${m.id}">${Object.entries(MS_STATUS).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn btn-ghost btn-sm" type="button" data-ms-del="${m.id}">Remove</button></div>` : ''}
            </div></li>`).join('')}</ol>` : `<p class="empty">${isAdmin() ? 'No steps yet. Add the first one below.' : 'Your timeline will appear here once we kick off.'}</p>`}
          ${isAdmin() ? `<form class="form" id="ms-add" style="margin-top:.75rem;border-top:1px solid var(--rule-soft);padding-top:1rem">
            <div class="form-row"><div class="field"><label for="ms-title">New step</label><input id="ms-title" type="text" maxlength="160" required></div><div class="field"><label for="ms-due">Due date</label><input id="ms-due" type="date"></div></div>
            <div class="field"><label for="ms-details">Details for the client (optional)</label><input id="ms-details" type="text" maxlength="2000"></div>
            <div class="form-actions"><button class="btn btn-line btn-sm" type="submit">Add step</button></div></form>` : ''}
        </section>
      </div>
      <div class="stack">
        ${isAdmin() ? `<section class="card"><div class="card-head"><h2>Tasks</h2><button class="btn btn-ghost btn-sm" type="button" data-go="tasks">Open board</button></div>
          ${d.tasks.length ? `<div style="display:grid;gap:.7rem">${byStatus.map(([l, n, c]) => `<div><div class="split"><span><span class="pdot" style="--c:${c}"></span> ${l}</span><span>${n}</span></div>${meter(pct(n, d.tasks.length))}</div>`).join('')}</div>` : '<p class="empty">No tasks yet.</p>'}</section>` : ''}
        <section class="card"><div class="card-head"><h2>${isAdmin() ? 'With the client' : 'Waiting on you'}</h2></div>
          ${pending.length || due.length ? `<ul class="rows">
            ${pending.map((a) => `<li><div class="main-col"><p class="title">${esc(a.title)}</p><p class="meta">Approval requested ${esc(dayShort(a.created_at))}</p></div><div class="end"><button class="btn btn-ox btn-sm" type="button" data-go="approvals">${isAdmin() ? 'View' : 'Review'}</button></div></li>`).join('')}
            ${due.map((i) => `<li><div class="main-col"><p class="title">${esc(i.title)}</p><p class="meta">${esc(money(i.amount_cents))}${i.due_date ? ' · due ' + esc(dayShort(i.due_date)) : ''}</p></div><div class="end"><button class="btn btn-line btn-sm" type="button" data-go="invoices">${isAdmin() ? 'View' : 'Pay'}</button></div></li>`).join('')}
          </ul>` : `<p class="empty">${isAdmin() ? 'Nothing waiting on the client.' : 'You’re all caught up.'}</p>`}
        </section>
        <section class="card"><div class="card-head"><h2>Latest message</h2><button class="btn btn-ghost btn-sm" type="button" data-go="messages">Open</button></div>
          ${lastMsg ? `<p class="due">${esc(lastMsg.author_name || '')}${lastMsg.author_role === 'admin' ? ' · Two Keys' : ''} · ${esc(when(lastMsg.created_at))}</p><p style="margin-top:.3rem;white-space:pre-wrap;overflow-wrap:anywhere">${esc(lastMsg.body.length > 260 ? lastMsg.body.slice(0, 260) + '…' : lastMsg.body)}</p>` : '<p class="empty">No messages yet.</p>'}
        </section>
        <section class="card"><div class="card-head"><h2>Recent files</h2><button class="btn btn-ghost btn-sm" type="button" data-go="files">All files</button></div>
          ${d.files.length ? `<ul class="rows">${d.files.slice(0, 4).map((x) => `<li><div class="main-col"><p class="title">${esc(x.name)}</p><p class="meta">${esc(x.uploader_name || '')} · ${esc(dayShort(x.created_at))}</p></div><div class="end"><button class="btn btn-ghost btn-sm" type="button" data-dl="${x.id}">Download</button></div></li>`).join('')}</ul>` : '<p class="empty">No files yet.</p>'}
        </section>
      </div>
    </div>`;
    bindCommon(el);
    if (!isAdmin()) return;
    el.querySelectorAll('[data-ms]').forEach((s) => s.addEventListener('change', async () => {
      const st = s.value;
      const { error } = await sb.from('milestones').update({ status: st, completed_at: st === 'done' ? new Date().toISOString() : null }).eq('id', s.dataset.ms);
      if (error) return fail(error);
      toast('Step updated.');
      refresh();
    }));
    el.querySelectorAll('[data-ms-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Remove this step from the client timeline?')) return;
      const { error } = await sb.from('milestones').delete().eq('id', b.dataset.msDel);
      if (error) return fail(error);
      refresh();
    }));
    const f = el.querySelector('#ms-add');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = f.querySelector('#ms-title').value.trim();
      if (!title) return;
      const pos = d.milestones.reduce((m, x) => Math.max(m, x.position), 0) + 1;
      const { error } = await sb.from('milestones').insert({ project_id: p.id, position: pos, title, due_date: f.querySelector('#ms-due').value || null, details: f.querySelector('#ms-details').value.trim() || null });
      if (error) return fail(error);
      toast('Step added.');
      refresh();
    });
  }

  // ----- Tasks (admins) -----
  function tabTasks(el) {
    const d = state.data;
    el.innerHTML = `<div class="card-head"><div class="view-toggle" role="group" aria-label="View"><button type="button" data-view="board" aria-pressed="${state.view === 'board'}">Board</button><button type="button" data-view="table" aria-pressed="${state.view === 'table'}">Table</button></div><span class="hint">Internal. Clients see the timeline and progress, not this list.</span></div>
      <div id="tb">${state.view === 'board' ? taskBoard(d.tasks, [], { addInline: true }) : `<section class="card">${taskTable(d.tasks, [], { showProject: false })}</section>`}</div>`;
    el.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { state.view = b.dataset.view; savePref('tk-view', state.view); tabTasks(el); }));
    bindTasks(el, [d.project], d.tasks, refresh, d.project.id);
  }

  // ----- Messages -----
  function tabMessages(el) {
    const d = state.data, me = state.user.id;
    el.innerHTML = `<section class="card" style="max-width:880px">
      <div class="card-head"><h2>Messages</h2><span class="hint">${isAdmin() ? 'The client sees this thread' : 'Mr G and Alexis see every message here'}</span></div>
      <div class="thread" id="thread">${d.messages.length ? d.messages.map((m) => `
        <div class="msg ${m.author_id === me ? 'mine' : ''}"><div class="who-line"><b>${esc(m.author_id === me ? 'You' : m.author_name || '')}</b>${m.author_role === 'admin' && m.author_id !== me ? '<span>Two Keys</span>' : ''}<span>${esc(when(m.created_at))}</span></div>
          <p>${esc(m.body)}</p>${isAdmin() ? `<button class="link-btn" type="button" data-msg-del="${m.id}">Delete</button>` : ''}</div>`).join('') : '<p class="empty">No messages yet. Start the conversation below.</p>'}</div>
      <form class="composer" id="composer"><label class="sr" for="msg-body">Message</label>
        <textarea id="msg-body" maxlength="5000" placeholder="${isAdmin() ? 'Write to the client…' : 'Write to Mr G and Alexis…'}" required></textarea>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Send message</button><span class="hint" style="font-size:.8rem;color:var(--mute)">Ctrl + Enter sends</span></div></form>
    </section>`;
    const th = el.querySelector('#thread');
    th.scrollTop = th.scrollHeight;
    const form = el.querySelector('#composer');
    const ta = form.querySelector('textarea');
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = ta.value.trim();
      if (!body) return;
      const btn = form.querySelector('button');
      busy(btn, true, 'Sending…');
      const { error } = await sb.from('messages').insert({ project_id: d.project.id, body });
      busy(btn, false);
      if (error) return fail(error, 'Message didn’t send. Try again.');
      ta.value = '';
      refresh();
    });
    el.querySelectorAll('[data-msg-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this message for everyone?')) return;
      const { error } = await sb.from('messages').delete().eq('id', b.dataset.msgDel);
      if (error) return fail(error);
      refresh();
    }));
    const count = d.messages.length;
    state.poll = setInterval(async () => {
      if (document.hidden || ta.value.trim()) return;
      const { count: n } = await sb.from('messages').select('id', { count: 'exact', head: true }).eq('project_id', d.project.id);
      if (n != null && n !== count) refresh();
    }, 20000);
  }

  // ----- Files -----
  function tabFiles(el) {
    const d = state.data;
    el.innerHTML = `<section class="card">
      <div class="card-head"><h2>Files</h2><span class="hint">${d.files.length} file${d.files.length === 1 ? '' : 's'}</span></div>
      <form class="form" id="up" style="margin-bottom:1.1rem;padding-bottom:1.1rem;border-bottom:1px solid var(--rule-soft)">
        <div class="field"><label for="up-file">${isAdmin() ? 'Share a file with the client' : 'Send us a file'}</label><input id="up-file" type="file" multiple required><small>${isAdmin() ? 'Up to 25 MB each.' : 'Logos, photos, menus, copy, anything we need. Up to 25 MB each.'}</small></div>
        ${isAdmin() ? `<label class="check"><input type="checkbox" id="up-deliv" checked> Mark as a deliverable from Two Keys</label>` : ''}
        <div class="form-actions"><button class="btn btn-ox" type="submit">Upload</button><span id="up-status" class="hint" style="font-size:.84rem;color:var(--mute)"></span></div>
      </form>
      ${d.files.length ? `<ul class="rows">${d.files.map((x) => `<li>
        <div class="main-col"><p class="title">${esc(x.name)}</p><p class="meta">${esc(x.uploader_name || '')}${x.uploader_role === 'admin' ? ' · Two Keys' : ''} · ${esc(dayShort(x.created_at))}${x.size_bytes != null ? ' · ' + esc(size(x.size_bytes)) : ''}</p></div>
        <div class="end">${x.kind === 'deliverable' ? '<span class="pill ox">Deliverable</span>' : ''}<button class="btn btn-line btn-sm" type="button" data-dl="${x.id}">Download</button>${isAdmin() ? `<button class="btn btn-ghost btn-sm" type="button" data-file-del="${x.id}">Delete</button>` : ''}</div></li>`).join('')}</ul>` : '<p class="empty">No files yet.</p>'}
    </section>`;
    bindCommon(el);
    const form = el.querySelector('#up');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const files = Array.from(form.querySelector('#up-file').files);
      if (!files.length) return;
      const big = files.find((x) => x.size > MAX_FILE);
      if (big) { toast(`${big.name} is over 25 MB. Send a share link in Messages instead.`); return; }
      const btn = form.querySelector('[type=submit]');
      const status = form.querySelector('#up-status');
      busy(btn, true, 'Uploading…');
      const deliv = isAdmin() && form.querySelector('#up-deliv').checked;
      let n = 0;
      for (const fl of files) {
        status.textContent = `Uploading ${n + 1} of ${files.length}…`;
        const clean = fl.name.replace(/[^\w.\-]+/g, '_').slice(-100) || 'file';
        const path = `${d.project.id}/${crypto.randomUUID()}-${clean}`;
        const up = await sb.storage.from(BUCKET).upload(path, fl, { contentType: fl.type || 'application/octet-stream', upsert: false });
        if (up.error) { busy(btn, false); status.textContent = ''; return fail(up.error, `${fl.name} didn’t upload. Try again.`); }
        const { error } = await sb.from('files').insert({ project_id: d.project.id, name: fl.name.slice(0, 200), path, size_bytes: fl.size, mime: (fl.type || '').slice(0, 120) || null, kind: deliv ? 'deliverable' : 'client_upload' });
        if (error) { busy(btn, false); status.textContent = ''; return fail(error); }
        n++;
      }
      busy(btn, false);
      toast(n === 1 ? 'File uploaded.' : `${n} files uploaded.`);
      refresh();
    });
    el.querySelectorAll('[data-file-del]').forEach((b) => b.addEventListener('click', async () => {
      const x = d.files.find((y) => y.id === b.dataset.fileDel);
      if (!x || !confirm(`Delete ${x.name}? This can’t be undone.`)) return;
      await sb.storage.from(BUCKET).remove([x.path]);
      const { error } = await sb.from('files').delete().eq('id', x.id);
      if (error) return fail(error);
      toast('File deleted.');
      refresh();
    }));
  }
  async function download(id, btn) {
    const x = state.data.files.find((y) => y.id === id);
    if (!x) return;
    busy(btn, true, 'Opening…');
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(x.path, 120, { download: x.name });
    busy(btn, false);
    if (error) return fail(error, 'Couldn’t open that file. Try again.');
    const a = document.createElement('a');
    a.href = data.signedUrl;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ----- Approvals -----
  function tabApprovals(el) {
    const d = state.data;
    const fileName = (id) => { const x = d.files.find((y) => y.id === id); return x ? x.name : ''; };
    const tag = (a) => a.status === 'approved' ? '<span class="pill ok">Approved</span>' : a.status === 'changes_requested' ? (a.handled_at && isAdmin() ? '<span class="pill mute">Changes handled</span>' : '<span class="pill warn">Changes requested</span>') : '<span class="pill ox">Waiting for approval</span>';
    el.innerHTML = `<div class="grid ${isAdmin() ? 'cols-main' : ''}">
      <section class="card" ${isAdmin() ? '' : 'style="max-width:880px"'}><div class="card-head"><h2>Approvals</h2></div>
        ${d.approvals.length ? d.approvals.map((a) => {
          const link = safeUrl(a.link_url);
          return `<article class="approval"><div class="top"><div><p style="font-weight:600">${esc(a.title)}</p><p class="due">Requested ${esc(day(a.created_at))}</p></div>${tag(a)}</div>
            ${a.details ? `<p class="details">${esc(a.details)}</p>` : ''}
            <div class="form-actions">${link ? `<a class="btn btn-line btn-sm" href="${esc(link)}" target="_blank" rel="noopener">Open preview ↗</a>` : ''}${a.file_id && fileName(a.file_id) ? `<button class="btn btn-line btn-sm" type="button" data-dl="${a.file_id}">Download ${esc(fileName(a.file_id))}</button>` : ''}
              ${isAdmin() && a.status === 'changes_requested' && !a.handled_at ? `<button class="btn btn-line btn-sm" type="button" data-handled="${a.id}">Mark handled</button>` : ''}${isAdmin() ? `<button class="btn btn-ghost btn-sm" type="button" data-ap-del="${a.id}">Delete</button>` : ''}</div>
            ${a.status !== 'pending' ? `<p class="due" style="margin-top:.6rem">${a.status === 'approved' ? 'Approved' : 'Changes requested'} by ${esc(a.decided_by_name || '')} · ${esc(when(a.decided_at))}</p>${a.client_comment ? `<p class="quote">${esc(a.client_comment)}</p>` : ''}` : ''}
            ${a.status === 'pending' && !isAdmin() ? `<form class="decide" data-ap="${a.id}"><div class="field"><label for="c-${a.id}">Comments (needed if you’d like changes)</label><textarea id="c-${a.id}" maxlength="2000" style="min-height:4rem"></textarea></div>
              <div class="form-actions"><button class="btn btn-ox btn-sm" type="submit" value="approved">Approve</button><button class="btn btn-line btn-sm" type="submit" value="changes_requested">Request changes</button></div></form>` : ''}
          </article>`;
        }).join('') : `<p class="empty">${isAdmin() ? 'No approvals yet.' : 'Nothing to approve right now. We’ll add designs and copy here when they’re ready for you.'}</p>`}
      </section>
      ${isAdmin() ? `<section class="card"><div class="card-head"><h2>Ask for approval</h2></div>
        <form class="form" id="ap-new">
          <div class="field"><label for="ap-title">What needs approval</label><input id="ap-title" type="text" maxlength="160" required placeholder="Homepage design"></div>
          <div class="field"><label for="ap-details">Note for the client</label><textarea id="ap-details" maxlength="2000"></textarea></div>
          <div class="field"><label for="ap-link">Preview link</label><input id="ap-link" type="url" placeholder="https://"></div>
          <div class="field"><label for="ap-file">Or attach a project file</label><select id="ap-file"><option value="">None</option>${d.files.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
          <label class="check"><input type="checkbox" id="ap-pass" checked> Pass the move to the client</label>
          <div class="form-actions"><button class="btn btn-ox" type="submit">Send for approval</button></div>
        </form></section>` : ''}
    </div>`;
    bindCommon(el);
    el.querySelectorAll('form.decide').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const decision = e.submitter ? e.submitter.value : 'approved';
      const comment = f.querySelector('textarea').value.trim();
      if (decision === 'changes_requested' && !comment) { toast('Tell us what you’d like changed.'); f.querySelector('textarea').focus(); return; }
      if (decision === 'approved' && !confirm('Approve this? We’ll move ahead based on your approval.')) return;
      const { error } = await sb.rpc('decide_approval', { approval: f.dataset.ap, decision, comment: comment || null });
      if (error) return fail(error, 'That didn’t go through. Refresh and try again.');
      toast(decision === 'approved' ? 'Approved. Thank you!' : 'Got it. We’ll make the changes.');
      refresh();
    }));
    if (!isAdmin()) return;
    el.querySelectorAll('[data-handled]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await sb.from('approvals').update({ handled_at: new Date().toISOString() }).eq('id', b.dataset.handled);
      if (error) return fail(error);
      toast('Marked handled.');
      refresh();
    }));
    const f = el.querySelector('#ap-new');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const link = f.querySelector('#ap-link').value.trim();
      if (link && !safeUrl(link)) { toast('Preview link must start with https://'); return; }
      const title = f.querySelector('#ap-title').value.trim();
      const { error } = await sb.from('approvals').insert({ project_id: d.project.id, title, details: f.querySelector('#ap-details').value.trim() || null, link_url: link || null, file_id: f.querySelector('#ap-file').value || null });
      if (error) return fail(error);
      if (f.querySelector('#ap-pass').checked) await sb.from('projects').update({ ball: 'client', ball_note: `Review and approve: ${title}`.slice(0, 200) }).eq('id', d.project.id);
      toast('Sent to the client for approval.');
      refresh();
    });
    el.querySelectorAll('[data-ap-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this approval request?')) return;
      const { error } = await sb.from('approvals').delete().eq('id', b.dataset.apDel);
      if (error) return fail(error);
      refresh();
    }));
  }

  // ----- Invoices -----
  function tabInvoices(el) {
    const d = state.data, p = d.project;
    const f = finance(p, d.invoices);
    el.innerHTML = `<div class="grid ${isAdmin() ? 'cols-main' : ''}">
      <section class="card" ${isAdmin() ? '' : 'style="max-width:880px"'}>
        <div class="card-head"><h2>Invoices</h2>${f.value ? `<span class="hint">${f.paidPct}% of ${esc(money(f.value, true))} paid</span>` : ''}</div>
        ${f.value ? `<div style="margin-bottom:1.1rem">${meter(f.paidPct, 'ok')}</div>` : ''}
        ${d.invoices.length ? `<ul class="rows">${d.invoices.map((i) => {
          const pay = safeUrl(i.pay_url);
          const late = i.status === 'sent' && isLate(i.due_date);
          return `<li><div class="main-col"><p class="title">${esc(i.title)}</p><p class="meta">${i.status === 'paid' && i.paid_at ? 'Paid ' + esc(day(i.paid_at)) : i.due_date ? (late ? 'Overdue since ' : 'Due ') + esc(day(i.due_date)) : 'Created ' + esc(day(i.created_at))}</p></div>
            <div class="end"><b style="font:500 1.25rem var(--display)">${esc(money(i.amount_cents))}</b><span class="pill ${i.status === 'paid' ? 'ok' : i.status === 'sent' ? (late ? 'solid' : 'ox') : 'mute'}">${late ? 'Overdue' : INV_STATUS[i.status]}</span>
              ${i.status === 'sent' && pay ? `<a class="btn btn-ox btn-sm" href="${esc(pay)}" target="_blank" rel="noopener">${isAdmin() ? 'Payment link' : 'Pay now'}</a>` : ''}
              ${isAdmin() ? `${i.status === 'draft' ? `<button class="btn btn-line btn-sm" type="button" data-inv="${i.id}" data-to="sent">Send to client</button>` : ''}${i.status === 'sent' ? `<button class="btn btn-line btn-sm" type="button" data-inv="${i.id}" data-to="paid">Mark paid</button>` : ''}${i.status !== 'void' && i.status !== 'paid' ? `<button class="btn btn-ghost btn-sm" type="button" data-inv="${i.id}" data-to="void">Void</button>` : ''}${i.status === 'draft' || i.status === 'void' ? `<button class="btn btn-ghost btn-sm" type="button" data-inv-del="${i.id}">Delete</button>` : ''}` : ''}
            </div></li>`;
        }).join('')}</ul>` : '<p class="empty">No invoices yet.</p>'}
        ${isAdmin() ? '' : '<p class="due" style="margin-top:1rem">Payments go through our secure Stripe checkout. Questions about an invoice? Send us a message.</p>'}
      </section>
      ${isAdmin() ? `<section class="card"><div class="card-head"><h2>New invoice</h2></div>
        ${f.uninvoiced ? `<p class="due" style="margin:-.4rem 0 .9rem">${esc(money(f.uninvoiced, true))} of the contract isn’t invoiced yet.</p>` : ''}
        <form class="form" id="inv-new">
          <div class="field"><label for="in-title">Title</label><input id="in-title" type="text" maxlength="160" required placeholder="Deposit, 50%"></div>
          <div class="form-row"><div class="field"><label for="in-amt">Amount (USD)</label><input id="in-amt" type="text" inputmode="decimal" required placeholder="${f.uninvoiced ? esc(dollars(Math.round(f.uninvoiced / 2))) : '1100'}"></div><div class="field"><label for="in-due">Due date</label><input id="in-due" type="date"></div></div>
          <div class="field"><label for="in-pay">Stripe payment link</label><input id="in-pay" type="url" placeholder="https://buy.stripe.com/…"><small>Create the link in Stripe first, then paste it here.</small></div>
          <div class="field"><label for="in-status">Save as</label><select id="in-status"><option value="draft">Draft (client can’t see it yet)</option><option value="sent">Send to client now</option></select></div>
          <div class="form-actions"><button class="btn btn-ox" type="submit">Save invoice</button></div>
        </form></section>` : ''}
    </div>`;
    if (!isAdmin()) return;
    const form = el.querySelector('#inv-new');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amt = toCents(form.querySelector('#in-amt').value);
      const pay = form.querySelector('#in-pay').value.trim();
      if (amt == null) { toast('Enter the amount as a number, like 1100.'); return; }
      if (pay && !/^https:\/\//i.test(pay)) { toast('Payment link must start with https://'); return; }
      const status = form.querySelector('#in-status').value;
      if (status === 'sent' && !pay && !confirm('Send without a payment link? The client will see it as due with no Pay button.')) return;
      const { error } = await sb.from('invoices').insert({ project_id: p.id, title: form.querySelector('#in-title').value.trim(), amount_cents: amt, due_date: form.querySelector('#in-due').value || null, pay_url: pay || null, status });
      if (error) return fail(error);
      toast(status === 'sent' ? 'Invoice sent to the client’s dashboard.' : 'Draft saved.');
      refresh();
    });
    el.querySelectorAll('[data-inv]').forEach((b) => b.addEventListener('click', async () => {
      const to = b.dataset.to;
      const label = { sent: 'Show this invoice to the client as due?', paid: 'Mark this invoice as paid?', void: 'Void this invoice? The client will see it as void.' }[to];
      if (!confirm(label)) return;
      const { error } = await sb.from('invoices').update({ status: to, paid_at: to === 'paid' ? new Date().toISOString() : null }).eq('id', b.dataset.inv);
      if (error) return fail(error);
      refresh();
    }));
    el.querySelectorAll('[data-inv-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this invoice?')) return;
      const { error } = await sb.from('invoices').delete().eq('id', b.dataset.invDel);
      if (error) return fail(error);
      refresh();
    }));
  }

  // ----- Internal notes -----
  function tabNotes(el) {
    const d = state.data;
    el.innerHTML = `<section class="card" style="max-width:880px">
      <div class="card-head"><h2>Internal notes</h2><span class="pill mute">Only the Studio sees this</span></div>
      <form class="composer" id="note-new" style="border-top:0;padding-top:0;margin-bottom:1rem"><label class="sr" for="note-body">New note</label>
        <textarea id="note-body" maxlength="5000" placeholder="Notes, decisions, things to remember…" required></textarea>
        <div class="form-actions"><button class="btn btn-ox btn-sm" type="submit">Add note</button></div></form>
      ${d.notes.length ? `<ul class="rows">${d.notes.map((n) => `<li>
        <div class="main-col" style="display:flex;gap:.7rem;align-items:flex-start"><input type="checkbox" data-note="${n.id}" ${n.done ? 'checked' : ''} aria-label="Done" style="margin-top:.3rem;width:1.05rem;height:1.05rem;flex:none">
          <div style="min-width:0"><p style="white-space:pre-wrap;overflow-wrap:anywhere;${n.done ? 'text-decoration:line-through;color:var(--mute)' : ''}">${esc(n.body)}</p><p class="meta">${esc(n.author_name || '')} · ${esc(when(n.created_at))}</p></div></div>
        <div class="end"><button class="btn btn-ghost btn-sm" type="button" data-note-del="${n.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="empty">No notes yet.</p>'}
    </section>`;
    const f = el.querySelector('#note-new');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = f.querySelector('textarea').value.trim();
      if (!body) return;
      const { error } = await sb.from('internal_notes').insert({ project_id: d.project.id, body });
      if (error) return fail(error);
      refresh();
    });
    el.querySelectorAll('[data-note]').forEach((c) => c.addEventListener('change', async () => {
      const { error } = await sb.from('internal_notes').update({ done: c.checked }).eq('id', c.dataset.note);
      if (error) return fail(error);
      refresh();
    }));
    el.querySelectorAll('[data-note-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this note?')) return;
      const { error } = await sb.from('internal_notes').delete().eq('id', b.dataset.noteDel);
      if (error) return fail(error);
      refresh();
    }));
  }

  // ----- Settings -----
  function tabSettings(el) {
    const d = state.data, p = d.project;
    el.innerHTML = `<div class="grid cols-main">
      <section class="card"><div class="card-head"><h2>Project details</h2></div>
        <form class="form" id="pf">${projectFields(p)}<p class="err" role="alert"></p><div class="form-actions"><button class="btn btn-ox" type="submit">Save changes</button></div></form>
      </section>
      <div class="stack">
        <section class="card"><div class="card-head"><h2>Client access</h2><button class="btn btn-ox btn-sm" type="button" id="inv-client">Invite client</button></div>
          ${d.members.length ? `<ul class="rows">${d.members.map((m) => `<li><div class="main-col"><p class="title">${esc((m.profiles && m.profiles.full_name) || '')}</p><p class="meta" style="overflow-wrap:anywhere">${esc(m.profiles ? m.profiles.email : '')}${m.profiles && m.profiles.must_set_password ? ' · hasn’t set a password yet' : ''}</p></div>
            <div class="end"><button class="btn btn-line btn-sm" type="button" data-relink="${m.user_id}">New sign-in link</button><button class="btn btn-ghost btn-sm" type="button" data-unlink="${m.user_id}">Remove</button></div></li>`).join('')}</ul>` : '<p class="empty">No client has access yet. Invite them to give them their dashboard.</p>'}
        </section>
        <section class="card"><div class="card-head"><h2>Delete project</h2></div>
          <p class="empty" style="margin-bottom:.8rem">Removes the project with its tasks, messages, files, approvals and invoices for everyone. This can’t be undone.</p>
          <button class="btn btn-line btn-sm" type="button" id="p-del">Delete project</button></section>
      </div>
    </div>`;
    const f = el.querySelector('#pf');
    wirePackagePrice(f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rec = readProject(f);
      if (!rec.name) { f.querySelector('.err').textContent = 'Give the project a name.'; return; }
      const m = checkMoney(f, rec);
      if (m) { f.querySelector('.err').textContent = m; return; }
      const btn = f.querySelector('[type=submit]');
      busy(btn, true);
      const { error } = await sb.from('projects').update(rec).eq('id', p.id);
      busy(btn, false);
      if (error) return fail(error);
      toast('Project saved.');
      refresh();
    });
    el.querySelector('#inv-client').addEventListener('click', () => inviteDialog({ role: 'client', project: p }));
    el.querySelectorAll('[data-relink]').forEach((b) => b.addEventListener('click', () => {
      const m = d.members.find((x) => x.user_id === b.dataset.relink);
      inviteDialog({ role: 'client', project: p, email: m.profiles.email, name: m.profiles.full_name || '' });
    }));
    el.querySelectorAll('[data-unlink]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Remove this person’s access to the project? Their account stays, but they won’t see this project.')) return;
      const { error } = await sb.from('project_members').delete().eq('project_id', p.id).eq('user_id', b.dataset.unlink);
      if (error) return fail(error);
      toast('Access removed.');
      refresh();
    }));
    el.querySelector('#p-del').addEventListener('click', async () => {
      const typed = prompt(`Type the project name to delete it for good:\n${p.name}`);
      if (typed == null) return;
      if (typed.trim() !== p.name) { toast('The name didn’t match. Nothing was deleted.'); return; }
      if (d.files.length) await sb.storage.from(BUCKET).remove(d.files.map((x) => x.path));
      const { error } = await sb.from('projects').delete().eq('id', p.id);
      if (error) return fail(error);
      toast('Project deleted.');
      go('#/projects');
    });
  }

  // ---------- start ----------
  async function boot() {
    const invite = new URLSearchParams(location.search).get('invite');
    if (invite) {
      history.replaceState(null, '', location.pathname);
      app.innerHTML = loading('Checking your link…');
      try {
        await sb.auth.signOut({ scope: 'local' });
        const r = await fnCall({ action: 'redeem', token: invite });
        const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'recovery' });
        if (error) throw new Error('This link didn’t work. Ask Two Keys for a new one.');
      } catch (e) { return renderAuth(e.message); }
    }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return renderAuth();
    enter(session.user);
  }
  boot();
})();
