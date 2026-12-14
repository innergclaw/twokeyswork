/* Two Keys portal: clients follow their project; Mr G and Alexis run every project. */
(() => {
  'use strict';

  const SB_URL = 'https://fvikbznvelmbckcyvepn.supabase.co';
  const SB_KEY = 'sb_publishable_Ad3ES-QZVISlO9wk3QWdlg_S2Q4GA96';
  const FN = SB_URL + '/functions/v1/portal-admin';
  const HELP_EMAIL = 'twokeyswork@gmail.com';
  const BUCKET = 'project-files';
  const MAX_FILE = 25 * 1024 * 1024;

  const sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'tk-portal' },
  });

  const view = document.getElementById('view');
  const STAGES = [['onboarding', 'Onboarding'], ['audit', 'Audit'], ['design', 'Design'], ['build', 'Build'], ['review', 'Review'], ['launched', 'Launch']];
  const STATUS = { onboarding: 'Onboarding', audit: 'Audit', design: 'Design', build: 'Build', review: 'Review', launched: 'Launched', care: 'Care plan', paused: 'Paused' };
  const STATUS_ORDER = ['onboarding', 'audit', 'design', 'build', 'review', 'launched', 'care', 'paused'];
  const PACKAGES = ['One Key', 'Two Keys', 'Key Rings', 'Custom'];
  const MS_STATUS = { upcoming: 'Upcoming', in_progress: 'In progress', done: 'Done' };
  const INV_STATUS = { draft: 'Draft', sent: 'Due', paid: 'Paid', void: 'Void' };

  const state = { user: null, profile: null, project: null, data: null, tab: 'overview', poll: null };
  const isAdmin = () => state.profile && state.profile.role === 'admin';

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '');
  const money = (c) => (Number(c || 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const day = (d) => (d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const size = (b) => (b == null ? '' : b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB');
  const firstName = (p) => (p && p.full_name ? p.full_name.split(' ')[0] : '');
  const loading = (t) => `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>${esc(t)}</div>`;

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
    toast((err && err.message && !/JWT|PGRST|violates|relation|policy/i.test(err.message)) ? err.message : (fallback || 'That didn’t save. Try again.'));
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
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = label || 'Saving…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }

  function stopPoll() { if (state.poll) { clearInterval(state.poll); state.poll = null; } }

  function setBar() {
    const who = document.getElementById('who');
    who.hidden = !state.profile;
    document.getElementById('who-name').textContent = state.profile ? (state.profile.full_name || state.profile.email) : '';
    document.getElementById('bar-label').textContent = isAdmin() ? 'Studio' : 'Client Portal';
    document.title = (isAdmin() ? 'Studio' : 'Client Portal') + ' · Two Keys';
  }

  // ---------- auth ----------
  function renderAuth(msg) {
    stopPoll();
    document.body.classList.add('is-auth');
    state.profile = null;
    setBar();
    view.innerHTML = `
      <section class="auth">
        <div class="auth-card">
          <img src="../brand/keys-sm.webp" alt="" width="160" height="136">
          <h1>Welcome back</h1>
          <p class="lede">Sign in to follow your project with Two Keys.</p>
          <form class="form" id="signin" novalidate>
            <div class="field"><label for="si-email">Email</label><input id="si-email" type="email" autocomplete="email" required></div>
            <div class="field"><label for="si-pass">Password</label><input id="si-pass" type="password" autocomplete="current-password" required></div>
            <p class="err" id="si-err" role="alert">${msg ? esc(msg) : ''}</p>
            <button class="btn btn-ox" type="submit">Sign in</button>
          </form>
          <p class="help">Forgot your password or need access? Email <a href="mailto:${HELP_EMAIL}?subject=Portal%20sign-in%20link">${HELP_EMAIL}</a> and we’ll send you a new sign-in link.</p>
        </div>
      </section>`;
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
    stopPoll();
    document.body.classList.add('is-auth');
    view.innerHTML = `
      <section class="auth">
        <div class="auth-card">
          <img src="../brand/keys-sm.webp" alt="" width="160" height="136">
          <h1>Set your password</h1>
          <p class="lede">You’ll use it with ${esc(state.profile.email)} to sign in from now on.</p>
          <form class="form" id="setpw" novalidate>
            <div class="field"><label for="sp-name">Your name</label><input id="sp-name" type="text" autocomplete="name" maxlength="120" value="${esc(state.profile.full_name || '')}"></div>
            <div class="field"><label for="sp-pass">New password</label><input id="sp-pass" type="password" autocomplete="new-password" minlength="10" required><small>At least 10 characters.</small></div>
            <div class="field"><label for="sp-pass2">Type it again</label><input id="sp-pass2" type="password" autocomplete="new-password" required></div>
            <p class="err" id="sp-err" role="alert"></p>
            <button class="btn btn-ox" type="submit">Save and continue</button>
          </form>
        </div>
      </section>`;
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
      setBar();
      toast('Password saved. Welcome in.');
      route();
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
    setBar();
    if (profile.must_set_password) return renderSetPassword();
    route();
  }

  // ---------- routing ----------
  async function route() {
    stopPoll();
    document.body.classList.remove('is-auth');
    if (!state.profile) return;
    const m = location.hash.match(/^#\/project\/([0-9a-f-]{36})(?:\/(\w+))?$/);
    if (m) { state.tab = m[2] || 'overview'; return renderProject(m[1]); }
    if (isAdmin()) return renderBoard();
    // Clients: straight to their project, or a short list if they have several
    view.innerHTML = loading('Loading your project…');
    const { data, error } = await sb.from('projects').select('id, name, business, status').order('created_at');
    if (error) return fail(error, 'Couldn’t load your project. Refresh to try again.');
    if (data.length === 1) { location.replace('#/project/' + data[0].id); return; }
    view.innerHTML = `<div class="wrap">
      <div class="page-head"><div><h1>Hello${firstName(state.profile) ? ', ' + esc(firstName(state.profile)) : ''}</h1><p class="sub">Your projects with Two Keys</p></div></div>
      ${data.length ? `<div class="cards" style="margin-top:1.5rem">${data.map((p) => `
        <a class="card" href="#/project/${p.id}" style="text-decoration:none;color:inherit"><h3>${esc(p.name)}</h3><p class="meta">${esc(p.business || '')}</p><div class="flags"><span class="tag tag-ox">${esc(STATUS[p.status])}</span></div></a>`).join('')}</div>`
        : `<p class="empty" style="margin-top:1.5rem">Your project isn’t connected yet. Email <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a> and we’ll set it up.</p>`}
    </div>`;
  }
  window.addEventListener('hashchange', route);

  // ---------- admin board ----------
  async function renderBoard() {
    view.innerHTML = loading('Loading projects…');
    const [pr, ms, ap, iv] = await Promise.all([
      sb.from('projects').select('*').order('created_at', { ascending: false }),
      sb.from('messages').select('project_id, author_role, created_at').order('created_at', { ascending: false }).limit(500),
      sb.from('approvals').select('project_id, status'),
      sb.from('invoices').select('project_id, status, amount_cents'),
    ]);
    if (pr.error) return fail(pr.error, 'Couldn’t load projects. Refresh to try again.');
    const latest = {};
    (ms.data || []).forEach((m) => { if (!latest[m.project_id]) latest[m.project_id] = m; });
    const pend = {}; const changes = {};
    (ap.data || []).forEach((a) => {
      if (a.status === 'pending') pend[a.project_id] = (pend[a.project_id] || 0) + 1;
      if (a.status === 'changes_requested') changes[a.project_id] = (changes[a.project_id] || 0) + 1;
    });
    const due = (iv.data || []).filter((i) => i.status === 'sent').reduce((s, i) => s + i.amount_cents, 0);
    const projects = pr.data;
    const active = projects.filter((p) => !['launched', 'care', 'paused'].includes(p.status)).length;
    const waiting = projects.filter((p) => latest[p.id] && latest[p.id].author_role === 'client').length;

    const lanes = STATUS_ORDER.map((s) => [s, projects.filter((p) => p.status === s)]).filter(([, list]) => list.length);
    view.innerHTML = `<div class="wrap">
      <div class="board-head">
        <div><h1 style="font:500 clamp(2rem,4vw,3rem)/1.05 var(--display)">Studio</h1><p class="sub" style="font:italic 400 1.15rem/1.3 var(--display);color:var(--oxblood);margin-top:.35rem">Every Two Keys project in one place</p></div>
        <div class="form-actions"><button class="btn btn-line" type="button" id="invite-team">Invite teammate</button><button class="btn btn-ox" type="button" id="new-project">New project</button></div>
      </div>
      <div class="stats">
        <div><b>${active}</b><span>Active projects</span></div>
        <div><b>${waiting}</b><span>Clients waiting on a reply</span></div>
        <div><b>${Object.values(pend).reduce((a, b) => a + b, 0)}</b><span>Approvals with clients</span></div>
        <div><b>${money(due)}</b><span>Invoices due</span></div>
      </div>
      <div class="board">
        ${lanes.length ? lanes.map(([s, list]) => `
          <section class="lane"><h2>${esc(STATUS[s])} <span>${list.length}</span></h2>
            <div class="cards">${list.map((p) => `
              <button class="card" type="button" data-open="${p.id}">
                <h3>${esc(p.name)}</h3>
                <p class="meta">${esc([p.business, p.package].filter(Boolean).join(' · '))}${p.target_launch ? ' · Launch ' + esc(day(p.target_launch)) : ''}</p>
                <div class="flags">
                  ${latest[p.id] && latest[p.id].author_role === 'client' ? '<span class="tag tag-fill">Client waiting</span>' : ''}
                  ${changes[p.id] ? `<span class="tag tag-warn">Changes requested</span>` : ''}
                  ${pend[p.id] ? `<span class="tag tag-mute">${pend[p.id]} awaiting approval</span>` : ''}
                </div>
              </button>`).join('')}</div>
          </section>`).join('') : `<div class="panel"><h2>No projects yet</h2><p class="empty">Create the first project, then invite the client from its Settings tab.</p></div>`}
      </div>
    </div>`;
    view.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => { location.hash = '#/project/' + b.dataset.open; }));
    document.getElementById('new-project').addEventListener('click', newProjectDialog);
    document.getElementById('invite-team').addEventListener('click', () => inviteDialog({ role: 'admin' }));
  }

  function dialog(html) {
    const d = document.createElement('dialog');
    d.innerHTML = `<div class="dlg">${html}</div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
    d.showModal();
    return d;
  }

  function projectFields(p) {
    p = p || {};
    return `
      <div class="field"><label for="pf-name">Project name</label><input id="pf-name" name="name" type="text" maxlength="160" required value="${esc(p.name || '')}"></div>
      <div class="field"><label for="pf-business">Business</label><input id="pf-business" name="business" type="text" maxlength="160" value="${esc(p.business || '')}"></div>
      <div class="form-row">
        <div class="field"><label for="pf-package">Package</label><select id="pf-package" name="package"><option value="">Not set</option>${PACKAGES.map((x) => `<option ${p.package === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="field"><label for="pf-status">Stage</label><select id="pf-status" name="status">${STATUS_ORDER.map((s) => `<option value="${s}" ${(p.status || 'onboarding') === s ? 'selected' : ''}>${STATUS[s]}</option>`).join('')}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="pf-start">Start date</label><input id="pf-start" name="start_date" type="date" value="${esc(p.start_date || '')}"></div>
        <div class="field"><label for="pf-launch">Target launch</label><input id="pf-launch" name="target_launch" type="date" value="${esc(p.target_launch || '')}"></div>
      </div>
      <div class="field"><label for="pf-url">Website address</label><input id="pf-url" name="site_url" type="url" placeholder="https://" maxlength="300" value="${esc(p.site_url || '')}"></div>`;
  }

  function readProject(form) {
    const f = new FormData(form);
    const url = String(f.get('site_url') || '').trim();
    return {
      name: String(f.get('name') || '').trim(),
      business: String(f.get('business') || '').trim() || null,
      package: f.get('package') || null,
      status: f.get('status') || 'onboarding',
      start_date: f.get('start_date') || null,
      target_launch: f.get('target_launch') || null,
      site_url: url ? (safeUrl(url) || null) : null,
    };
  }

  const DEFAULT_STEPS = ['Onboarding and kickoff call', 'Digital presence audit', 'Creative direction and design', 'Build and content', 'Review and revisions', 'Launch'];

  function newProjectDialog() {
    const d = dialog(`<h2>New project</h2>
      <form class="form" id="np">${projectFields()}
        <label style="display:flex;gap:.5rem;align-items:center;font-size:.92rem"><input type="checkbox" name="steps" checked> Add the standard six-step timeline</label>
        <p class="err" role="alert"></p>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Create project</button><button class="btn btn-ghost" type="button" data-close>Cancel</button></div>
      </form>`);
    const form = d.querySelector('form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rec = readProject(form);
      if (!rec.name) { form.querySelector('.err').textContent = 'Give the project a name.'; return; }
      const btn = form.querySelector('[type=submit]');
      busy(btn, true, 'Creating…');
      const { data, error } = await sb.from('projects').insert(rec).select().single();
      if (error) { busy(btn, false); return fail(error); }
      if (form.steps.checked) {
        await sb.from('milestones').insert(DEFAULT_STEPS.map((t, i) => ({ project_id: data.id, position: i + 1, title: t })));
      }
      d.close();
      toast('Project created. Invite the client from Settings.');
      location.hash = '#/project/' + data.id + '/settings';
    });
  }

  function inviteDialog({ role, project, email = '', name = '' }) {
    const forClient = role !== 'admin';
    const d = dialog(`<h2>${forClient ? (email ? 'New sign-in link' : 'Invite client') : 'Invite teammate'}</h2>
      <p style="color:var(--mute);margin:-.4rem 0 1rem">${forClient ? `They’ll get access to <b>${esc(project.name)}</b> only.` : 'Teammates get full studio access to every project.'} The link works once and lasts 7 days. They set their own password.</p>
      <form class="form" id="inv">
        <div class="field"><label for="iv-email">Email</label><input id="iv-email" type="email" required value="${esc(email)}"></div>
        <div class="field"><label for="iv-name">Name</label><input id="iv-name" type="text" maxlength="120" value="${esc(name)}"></div>
        <p class="err" role="alert"></p>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Create link</button><button class="btn btn-ghost" type="button" data-close>Cancel</button></div>
      </form>
      <div id="inv-out" hidden></div>`);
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
        const subject = forClient ? `Your ${project.name} project portal` : 'Your Two Keys studio access';
        const body = `${first ? 'Hi ' + first + ',' : 'Hi,'}\n\n${forClient
          ? `Your Two Keys project dashboard is ready. Use this link to set your password and see your timeline, messages, files, approvals and invoices in one place:`
          : `Here’s your access to the Two Keys studio dashboard. Use this link to set your password:`}\n\n${r.link}\n\nThe link works once and expires in 7 days. After that, sign in any time at https://twokeyswork.com/portal/\n\nTwo Keys`;
        form.hidden = true;
        const out = d.querySelector('#inv-out');
        out.hidden = false;
        out.innerHTML = `<div class="linkbox"><b>Link ready for ${esc(em)}</b><code>${esc(r.link)}</code>
          <div class="form-actions"><button class="btn btn-ox btn-sm" type="button" id="cp">Copy link</button>
          <a class="btn btn-line btn-sm" href="mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Open in email</a></div></div>
          <p style="color:var(--mute);font-size:.88rem;margin-top:.8rem">Send it from your own email or text. Anyone with the link can claim this account, so send it only to ${esc(em)}.</p>
          <div class="form-actions" style="margin-top:1rem"><button class="btn btn-ghost" type="button" data-close>Done</button></div>`;
        out.querySelector('[data-close]').addEventListener('click', () => d.close());
        out.querySelector('#cp').addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(r.link); toast('Link copied.'); } catch { toast('Select the link and copy it.'); }
        });
      } catch (err) {
        busy(btn, false);
        form.querySelector('.err').textContent = err.message;
      }
    });
  }

  // ---------- project ----------
  async function loadProject(id) {
    const q = (t, sel, order = 'created_at', asc = true) => sb.from(t).select(sel).eq('project_id', id).order(order, { ascending: asc });
    const tasks = [
      sb.from('projects').select('*').eq('id', id).maybeSingle(),
      q('milestones', '*', 'position'),
      q('messages', '*'),
      q('files', '*', 'created_at', false),
      q('approvals', '*', 'created_at', false),
      q('invoices', '*', 'created_at', false),
    ];
    if (isAdmin()) {
      tasks.push(q('internal_notes', '*', 'created_at', false));
      tasks.push(sb.from('project_members').select('user_id, added_at, profiles(email, full_name, must_set_password)').eq('project_id', id));
    }
    const [p, mi, me, fi, ap, iv, no, mb] = await Promise.all(tasks);
    if (p.error) throw p.error;
    return {
      project: p.data,
      milestones: mi.data || [], messages: me.data || [], files: fi.data || [],
      approvals: ap.data || [], invoices: iv.data || [],
      notes: no ? no.data || [] : [], members: mb ? mb.data || [] : [],
    };
  }

  async function refresh() {
    const d = await loadProject(state.project.id);
    state.data = d;
    state.project = d.project;
    paint();
  }

  async function renderProject(id) {
    view.innerHTML = loading('Loading project…');
    try {
      state.data = await loadProject(id);
    } catch (e) { return fail(e, 'Couldn’t load this project. Refresh to try again.'); }
    if (!state.data.project) {
      view.innerHTML = `<div class="wrap"><div class="panel"><h2>Project not found</h2><p class="empty">It may have been removed, or your account isn’t connected to it. <a href="#/">Go back</a></p></div></div>`;
      return;
    }
    state.project = state.data.project;
    paint();
  }

  function tabsFor() {
    const d = state.data;
    const pendingForClient = d.approvals.filter((a) => a.status === 'pending').length;
    const changes = d.approvals.filter((a) => a.status === 'changes_requested').length;
    const due = d.invoices.filter((i) => i.status === 'sent').length;
    const t = [['overview', 'Overview'], ['messages', 'Messages'], ['files', 'Files'], ['approvals', 'Approvals', isAdmin() ? changes : pendingForClient], ['invoices', 'Invoices', isAdmin() ? 0 : due]];
    if (isAdmin()) t.push(['notes', 'Internal notes'], ['settings', 'Settings']);
    return t;
  }

  function track(status) {
    if (status === 'paused') return `<p class="track-note" style="margin-top:2rem">This project is paused. We’ll pick it back up together.</p>`;
    const idx = status === 'care' ? STAGES.length : STAGES.findIndex(([s]) => s === status);
    return `<ol class="track" aria-label="Project stage">${STAGES.map(([s, label], i) =>
      `<li class="${i < idx || (status === 'launched' && i === idx) ? 'done' : i === idx ? 'now' : ''}" ${i === idx ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>
      ${status === 'care' ? '<p class="track-note">Launched. Your site is now on its care plan.</p>' : ''}`;
  }

  function paint() {
    stopPoll();
    const p = state.project;
    const tabs = tabsFor();
    if (!tabs.some(([k]) => k === state.tab)) state.tab = 'overview';
    const site = safeUrl(p.site_url);
    view.innerHTML = `<div class="wrap">
      ${isAdmin() ? '<a class="back" href="#/">← All projects</a>' : ''}
      <div class="page-head">
        <div><h1>${esc(p.name)}</h1>${p.business ? `<p class="sub">${esc(p.business)}</p>` : ''}</div>
        <div class="facts">
          ${p.package ? `<span>Package <b>${esc(p.package)}</b></span>` : ''}
          <span>Stage <b>${esc(STATUS[p.status])}</b></span>
          ${p.target_launch ? `<span>Target launch <b>${esc(day(p.target_launch))}</b></span>` : ''}
          ${site ? `<span><a href="${esc(site)}" target="_blank" rel="noopener">View site</a></span>` : ''}
        </div>
      </div>
      ${track(p.status)}
      <div class="tabs" role="tablist">${tabs.map(([k, label, n]) => `<button type="button" role="tab" aria-selected="${k === state.tab}" data-tab="${k}">${label}${n ? `<span class="count">${n}</span>` : ''}</button>`).join('')}</div>
      <div id="tab"></div>
    </div>`;
    view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      state.tab = b.dataset.tab;
      history.replaceState(null, '', '#/project/' + p.id + (state.tab === 'overview' ? '' : '/' + state.tab));
      paint();
    }));
    const tab = document.getElementById('tab');
    ({ overview: tabOverview, messages: tabMessages, files: tabFiles, approvals: tabApprovals, invoices: tabInvoices, notes: tabNotes, settings: tabSettings })[state.tab](tab);
  }

  // ----- Overview -----
  function tabOverview(el) {
    const d = state.data;
    const pending = d.approvals.filter((a) => a.status === 'pending');
    const due = d.invoices.filter((i) => i.status === 'sent');
    const lastMsg = d.messages[d.messages.length - 1];
    el.innerHTML = `<div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Timeline</h2></div>
        ${d.milestones.length ? `<ol class="steps">${d.milestones.map((m) => `
          <li class="${m.status}">
            <div class="rows" style="display:block"><div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start">
              <div><p class="title">${esc(m.title)}</p><p class="meta">${esc(MS_STATUS[m.status])}${m.due_date ? ' · ' + (m.status === 'done' ? 'Done' : 'Due') + ' ' + esc(day(m.due_date)) : ''}</p>
              ${m.details ? `<p class="details">${esc(m.details)}</p>` : ''}</div>
              ${isAdmin() ? `<div class="side" style="display:flex;gap:.3rem;align-items:center">
                <label class="sr" for="ms-${m.id}">Status for ${esc(m.title)}</label>
                <select id="ms-${m.id}" data-ms="${m.id}" style="min-height:2.1rem;padding:.2rem .5rem;width:auto">${Object.entries(MS_STATUS).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
                <button class="btn btn-ghost btn-sm" type="button" data-ms-del="${m.id}" aria-label="Remove ${esc(m.title)}">Remove</button></div>` : ''}
            </div></div>
          </li>`).join('')}</ol>` : `<p class="empty">${isAdmin() ? 'No steps yet. Add the first one below.' : 'Your timeline will appear here once we kick off.'}</p>`}
        ${isAdmin() ? `<form class="form" id="ms-add" style="margin-top:1rem;border-top:1px solid var(--rule-soft);padding-top:1rem">
          <div class="form-row"><div class="field"><label for="ms-title">New step</label><input id="ms-title" type="text" maxlength="160" required></div>
          <div class="field"><label for="ms-due">Due date</label><input id="ms-due" type="date"></div></div>
          <div class="field"><label for="ms-details">Details for the client (optional)</label><input id="ms-details" type="text" maxlength="2000"></div>
          <div class="form-actions"><button class="btn btn-line btn-sm" type="submit">Add step</button></div></form>` : ''}
      </section>
      <div>
        <section class="panel"><div class="panel-head"><h2>${isAdmin() ? 'With the client' : 'Waiting on you'}</h2></div>
          ${pending.length || due.length ? `<ul class="rows">
            ${pending.map((a) => `<li><div class="main"><p class="title">${esc(a.title)}</p><p class="meta">Approval requested ${esc(day(a.created_at))}</p></div><div class="side"><button class="btn btn-ox btn-sm" type="button" data-go="approvals">${isAdmin() ? 'View' : 'Review'}</button></div></li>`).join('')}
            ${due.map((i) => `<li><div class="main"><p class="title">${esc(i.title)}</p><p class="meta">${esc(money(i.amount_cents))}${i.due_date ? ' · due ' + esc(day(i.due_date)) : ''}</p></div><div class="side"><button class="btn btn-line btn-sm" type="button" data-go="invoices">${isAdmin() ? 'View' : 'Pay'}</button></div></li>`).join('')}
          </ul>` : `<p class="empty">${isAdmin() ? 'Nothing waiting on the client.' : 'You’re all caught up.'}</p>`}
        </section>
        <section class="panel"><div class="panel-head"><h2>Latest message</h2><button class="btn btn-ghost btn-sm" type="button" data-go="messages">Open messages</button></div>
          ${lastMsg ? `<p class="meta" style="font-size:.85rem;color:var(--mute)">${esc(lastMsg.author_name || '')}${lastMsg.author_role === 'admin' ? ' · Two Keys' : ''} · ${esc(when(lastMsg.created_at))}</p><p style="margin-top:.3rem;white-space:pre-wrap;overflow-wrap:anywhere">${esc(lastMsg.body.length > 280 ? lastMsg.body.slice(0, 280) + '…' : lastMsg.body)}</p>`
            : `<p class="empty">No messages yet. Say hello any time.</p>`}
        </section>
        <section class="panel"><div class="panel-head"><h2>Recent files</h2><button class="btn btn-ghost btn-sm" type="button" data-go="files">All files</button></div>
          ${d.files.length ? `<ul class="rows">${d.files.slice(0, 4).map((f) => `<li><div class="main"><p class="title">${esc(f.name)}</p><p class="meta">${esc(f.uploader_name || '')} · ${esc(day(f.created_at))}</p></div><div class="side"><button class="btn btn-ghost btn-sm" type="button" data-dl="${f.id}">Download</button></div></li>`).join('')}</ul>`
            : `<p class="empty">No files yet.</p>`}
        </section>
      </div>
    </div>`;
    bindCommon(el);
    if (isAdmin()) {
      el.querySelectorAll('[data-ms]').forEach((s) => s.addEventListener('change', async () => {
        const st = s.value;
        const { error } = await sb.from('milestones').update({ status: st, completed_at: st === 'done' ? new Date().toISOString() : null }).eq('id', s.dataset.ms);
        if (error) return fail(error);
        toast('Step updated.');
        refresh();
      }));
      el.querySelectorAll('[data-ms-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Remove this step from the timeline?')) return;
        const { error } = await sb.from('milestones').delete().eq('id', b.dataset.msDel);
        if (error) return fail(error);
        refresh();
      }));
      const f = el.querySelector('#ms-add');
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = f.querySelector('#ms-title').value.trim();
        if (!title) return;
        const pos = state.data.milestones.reduce((m, x) => Math.max(m, x.position), 0) + 1;
        const { error } = await sb.from('milestones').insert({ project_id: state.project.id, position: pos, title, due_date: f.querySelector('#ms-due').value || null, details: f.querySelector('#ms-details').value.trim() || null });
        if (error) return fail(error);
        toast('Step added.');
        refresh();
      });
    }
  }

  function bindCommon(el) {
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      state.tab = b.dataset.go;
      history.replaceState(null, '', '#/project/' + state.project.id + '/' + state.tab);
      paint();
      window.scrollTo({ top: document.querySelector('.tabs').offsetTop - 80, behavior: 'smooth' });
    }));
    el.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => download(b.dataset.dl, b)));
  }

  // ----- Messages -----
  function tabMessages(el) {
    const d = state.data;
    const me = state.user.id;
    el.innerHTML = `<section class="panel" style="max-width:860px">
      <div class="panel-head"><h2>Messages</h2><span class="meta" style="font-size:.85rem;color:var(--mute)">${isAdmin() ? 'The client sees this thread' : 'Mr G and Alexis see every message here'}</span></div>
      <div class="thread" id="thread">${d.messages.length ? d.messages.map((m) => `
        <div class="msg ${m.author_id === me ? 'mine' : ''}">
          <div class="who-line"><b>${esc(m.author_id === me ? 'You' : m.author_name || '')}</b>${m.author_role === 'admin' && m.author_id !== me ? '<span>Two Keys</span>' : ''}<span>${esc(when(m.created_at))}</span></div>
          <p>${esc(m.body)}</p>
          ${isAdmin() ? `<button class="link-btn" type="button" data-msg-del="${m.id}" style="color:inherit;font-size:.78rem;opacity:.7">Delete</button>` : ''}
        </div>`).join('') : '<p class="empty">No messages yet. Start the conversation below.</p>'}</div>
      <form class="composer" id="composer">
        <label class="sr" for="msg-body">Message</label>
        <textarea id="msg-body" maxlength="5000" placeholder="${isAdmin() ? 'Write to the client…' : 'Write to Mr G and Alexis…'}" required></textarea>
        <div class="form-actions"><button class="btn btn-ox" type="submit">Send message</button><span class="meta" style="font-size:.82rem;color:var(--mute)">Ctrl + Enter sends</span></div>
      </form>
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
      const { error } = await sb.from('messages').insert({ project_id: state.project.id, body });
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
    // Check for new messages every 20 seconds while this tab is open
    const count = d.messages.length;
    state.poll = setInterval(async () => {
      if (document.hidden || ta.value.trim()) return;
      const { count: n } = await sb.from('messages').select('id', { count: 'exact', head: true }).eq('project_id', state.project.id);
      if (n != null && n !== count) refresh();
    }, 20000);
  }

  // ----- Files -----
  function tabFiles(el) {
    const d = state.data;
    el.innerHTML = `<section class="panel">
      <div class="panel-head"><h2>Files</h2></div>
      <form class="form" id="up" style="margin-bottom:1.25rem;padding-bottom:1.25rem;border-bottom:1px solid var(--rule-soft)">
        <div class="field"><label for="up-file">${isAdmin() ? 'Share a file with the client' : 'Send us a file'}</label>
          <input id="up-file" type="file" multiple required>
          <small>${isAdmin() ? 'Up to 25 MB each.' : 'Logos, photos, menus, copy, anything we need. Up to 25 MB each.'}</small></div>
        ${isAdmin() ? `<label style="display:flex;gap:.5rem;align-items:center;font-size:.92rem"><input type="checkbox" id="up-deliv" checked> Mark as a deliverable from Two Keys</label>` : ''}
        <div class="form-actions"><button class="btn btn-ox" type="submit">Upload</button><span id="up-status" class="meta" style="font-size:.85rem;color:var(--mute)"></span></div>
      </form>
      ${d.files.length ? `<ul class="rows">${d.files.map((f) => `<li>
        <div class="main"><p class="title" style="overflow-wrap:anywhere">${esc(f.name)}</p><p class="meta">${esc(f.uploader_name || '')}${f.uploader_role === 'admin' ? ' · Two Keys' : ''} · ${esc(day(f.created_at))}${f.size_bytes != null ? ' · ' + esc(size(f.size_bytes)) : ''}</p></div>
        <div class="side">${f.kind === 'deliverable' ? '<span class="tag tag-ox">Deliverable</span>' : ''}
          <button class="btn btn-line btn-sm" type="button" data-dl="${f.id}">Download</button>
          ${isAdmin() ? `<button class="btn btn-ghost btn-sm" type="button" data-file-del="${f.id}">Delete</button>` : ''}</div>
      </li>`).join('')}</ul>` : '<p class="empty">No files yet.</p>'}
    </section>`;
    bindCommon(el);
    const form = el.querySelector('#up');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const files = Array.from(form.querySelector('#up-file').files);
      if (!files.length) return;
      const big = files.find((f) => f.size > MAX_FILE);
      if (big) { toast(`${big.name} is over 25 MB. Send a smaller file or a share link in Messages.`); return; }
      const btn = form.querySelector('[type=submit]');
      const status = form.querySelector('#up-status');
      busy(btn, true, 'Uploading…');
      const deliv = isAdmin() && form.querySelector('#up-deliv').checked;
      let done = 0;
      for (const f of files) {
        status.textContent = `Uploading ${done + 1} of ${files.length}…`;
        const clean = f.name.replace(/[^\w.\-]+/g, '_').slice(-100) || 'file';
        const path = `${state.project.id}/${crypto.randomUUID()}-${clean}`;
        const up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false });
        if (up.error) { busy(btn, false); status.textContent = ''; return fail(up.error, `${f.name} didn’t upload. Try again.`); }
        const { error } = await sb.from('files').insert({ project_id: state.project.id, name: f.name.slice(0, 200), path, size_bytes: f.size, mime: (f.type || '').slice(0, 120) || null, kind: deliv ? 'deliverable' : 'client_upload' });
        if (error) { busy(btn, false); status.textContent = ''; return fail(error); }
        done++;
      }
      busy(btn, false);
      toast(done === 1 ? 'File uploaded.' : `${done} files uploaded.`);
      refresh();
    });
    el.querySelectorAll('[data-file-del]').forEach((b) => b.addEventListener('click', async () => {
      const f = state.data.files.find((x) => x.id === b.dataset.fileDel);
      if (!f || !confirm(`Delete ${f.name}? This can’t be undone.`)) return;
      await sb.storage.from(BUCKET).remove([f.path]);
      const { error } = await sb.from('files').delete().eq('id', f.id);
      if (error) return fail(error);
      toast('File deleted.');
      refresh();
    }));
  }

  async function download(id, btn) {
    const f = state.data.files.find((x) => x.id === id);
    if (!f) return;
    busy(btn, true, 'Opening…');
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(f.path, 120, { download: f.name });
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
    const fileName = (id) => { const f = d.files.find((x) => x.id === id); return f ? f.name : ''; };
    const tag = (a) => a.status === 'approved' ? '<span class="tag tag-ok">Approved</span>' : a.status === 'changes_requested' ? '<span class="tag tag-warn">Changes requested</span>' : '<span class="tag tag-ox">Waiting for approval</span>';
    el.innerHTML = `<div class="${isAdmin() ? 'grid2' : ''}">
      <section class="panel" ${isAdmin() ? '' : 'style="max-width:860px"'}><div class="panel-head"><h2>Approvals</h2></div>
        ${d.approvals.length ? d.approvals.map((a) => {
          const link = safeUrl(a.link_url);
          return `<article class="approval">
            <div class="top"><div><p class="title" style="font-weight:600">${esc(a.title)}</p><p class="meta" style="font-size:.85rem;color:var(--mute)">Requested ${esc(day(a.created_at))}</p></div>${tag(a)}</div>
            ${a.details ? `<p class="details">${esc(a.details)}</p>` : ''}
            <div class="form-actions">
              ${link ? `<a class="btn btn-line btn-sm" href="${esc(link)}" target="_blank" rel="noopener">Open preview</a>` : ''}
              ${a.file_id && fileName(a.file_id) ? `<button class="btn btn-line btn-sm" type="button" data-dl="${a.file_id}">Download ${esc(fileName(a.file_id))}</button>` : ''}
              ${isAdmin() ? `<button class="btn btn-ghost btn-sm" type="button" data-ap-del="${a.id}">Delete</button>` : ''}
            </div>
            ${a.status !== 'pending' ? `<p class="meta" style="font-size:.88rem;color:var(--mute);margin-top:.6rem">${a.status === 'approved' ? 'Approved' : 'Changes requested'} by ${esc(a.decided_by_name || '')} · ${esc(when(a.decided_at))}</p>
              ${a.client_comment ? `<p style="margin-top:.3rem;padding:.6rem .8rem;background:var(--ivory);border-left:2px solid var(--brass);white-space:pre-wrap">${esc(a.client_comment)}</p>` : ''}` : ''}
            ${a.status === 'pending' && !isAdmin() ? `<form class="decide" data-ap="${a.id}">
              <div class="field"><label for="c-${a.id}">Comments (needed if you’d like changes)</label><textarea id="c-${a.id}" maxlength="2000" style="min-height:4rem"></textarea></div>
              <div class="form-actions"><button class="btn btn-ox btn-sm" type="submit" value="approved">Approve</button><button class="btn btn-line btn-sm" type="submit" value="changes_requested">Request changes</button></div>
            </form>` : ''}
          </article>`;
        }).join('') : `<p class="empty">${isAdmin() ? 'No approvals yet.' : 'Nothing to approve right now. We’ll add designs and copy here when they’re ready for you.'}</p>`}
      </section>
      ${isAdmin() ? `<section class="panel"><h2>Ask for approval</h2>
        <form class="form" id="ap-new">
          <div class="field"><label for="ap-title">What needs approval</label><input id="ap-title" type="text" maxlength="160" required placeholder="Homepage design"></div>
          <div class="field"><label for="ap-details">Note for the client</label><textarea id="ap-details" maxlength="2000"></textarea></div>
          <div class="field"><label for="ap-link">Preview link</label><input id="ap-link" type="url" placeholder="https://"></div>
          <div class="field"><label for="ap-file">Or attach a project file</label><select id="ap-file"><option value="">None</option>${d.files.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div>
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
    if (isAdmin()) {
      const f = el.querySelector('#ap-new');
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const link = f.querySelector('#ap-link').value.trim();
        if (link && !safeUrl(link)) { toast('Preview link must start with https://'); return; }
        const { error } = await sb.from('approvals').insert({ project_id: state.project.id, title: f.querySelector('#ap-title').value.trim(), details: f.querySelector('#ap-details').value.trim() || null, link_url: link || null, file_id: f.querySelector('#ap-file').value || null });
        if (error) return fail(error);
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
  }

  // ----- Invoices -----
  function tabInvoices(el) {
    const d = state.data;
    const tag = (i) => ({ draft: 'tag-mute', sent: 'tag-ox', paid: 'tag-ok', void: 'tag-mute' }[i.status]);
    const outstanding = d.invoices.filter((i) => i.status === 'sent').reduce((s, i) => s + i.amount_cents, 0);
    const paid = d.invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount_cents, 0);
    el.innerHTML = `<div class="${isAdmin() ? 'grid2' : ''}">
      <section class="panel" ${isAdmin() ? '' : 'style="max-width:860px"'}>
        <div class="panel-head"><h2>Invoices</h2></div>
        <div class="stats" style="margin:0 0 1.25rem"><div><b>${money(outstanding)}</b><span>Due now</span></div><div><b>${money(paid)}</b><span>Paid</span></div></div>
        ${d.invoices.length ? `<ul class="rows">${d.invoices.map((i) => {
          const pay = safeUrl(i.pay_url);
          return `<li><div class="main"><p class="title">${esc(i.title)}</p><p class="meta">${i.status === 'paid' && i.paid_at ? 'Paid ' + esc(day(i.paid_at)) : i.due_date ? 'Due ' + esc(day(i.due_date)) : 'Created ' + esc(day(i.created_at))}</p></div>
            <div class="side"><span class="amount">${esc(money(i.amount_cents))}</span><span class="tag ${tag(i)}">${esc(INV_STATUS[i.status])}</span>
              ${i.status === 'sent' && pay ? `<a class="btn btn-ox btn-sm" href="${esc(pay)}" target="_blank" rel="noopener">${isAdmin() ? 'Payment link' : 'Pay now'}</a>` : ''}
              ${isAdmin() ? `
                ${i.status === 'draft' ? `<button class="btn btn-line btn-sm" type="button" data-inv="${i.id}" data-to="sent">Send to client</button>` : ''}
                ${i.status === 'sent' ? `<button class="btn btn-line btn-sm" type="button" data-inv="${i.id}" data-to="paid">Mark paid</button>` : ''}
                ${i.status !== 'void' && i.status !== 'paid' ? `<button class="btn btn-ghost btn-sm" type="button" data-inv="${i.id}" data-to="void">Void</button>` : ''}
                ${i.status === 'draft' || i.status === 'void' ? `<button class="btn btn-ghost btn-sm" type="button" data-inv-del="${i.id}">Delete</button>` : ''}` : ''}
            </div></li>`;
        }).join('')}</ul>` : `<p class="empty">No invoices yet.</p>`}
        ${isAdmin() ? '' : '<p class="meta" style="font-size:.85rem;color:var(--mute);margin-top:1rem">Payments go through our secure Stripe checkout. Questions about an invoice? Send us a message.</p>'}
      </section>
      ${isAdmin() ? `<section class="panel"><h2>New invoice</h2>
        <form class="form" id="inv-new">
          <div class="field"><label for="in-title">Title</label><input id="in-title" type="text" maxlength="160" required placeholder="Deposit, 50%"></div>
          <div class="form-row"><div class="field"><label for="in-amt">Amount (USD)</label><input id="in-amt" type="number" min="0" step="0.01" required></div>
          <div class="field"><label for="in-due">Due date</label><input id="in-due" type="date"></div></div>
          <div class="field"><label for="in-pay">Stripe payment link</label><input id="in-pay" type="url" placeholder="https://buy.stripe.com/…"><small>Create the link in Stripe first, then paste it here.</small></div>
          <div class="field"><label for="in-status">Save as</label><select id="in-status"><option value="draft">Draft (client can’t see it yet)</option><option value="sent">Send to client now</option></select></div>
          <div class="form-actions"><button class="btn btn-ox" type="submit">Save invoice</button></div>
        </form></section>` : ''}
    </div>`;
    if (!isAdmin()) return;
    const f = el.querySelector('#inv-new');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amt = Math.round(parseFloat(f.querySelector('#in-amt').value) * 100);
      const pay = f.querySelector('#in-pay').value.trim();
      if (!(amt >= 0)) { toast('Enter the amount.'); return; }
      if (pay && !/^https:\/\//i.test(pay)) { toast('Payment link must start with https://'); return; }
      const status = f.querySelector('#in-status').value;
      if (status === 'sent' && !pay && !confirm('Send without a payment link? The client will see it as due with no Pay button.')) return;
      const { error } = await sb.from('invoices').insert({ project_id: state.project.id, title: f.querySelector('#in-title').value.trim(), amount_cents: amt, due_date: f.querySelector('#in-due').value || null, pay_url: pay || null, status });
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

  // ----- Internal notes (admins only) -----
  function tabNotes(el) {
    const d = state.data;
    el.innerHTML = `<section class="panel" style="max-width:860px">
      <div class="panel-head"><h2>Internal notes</h2><span class="tag tag-mute">Only you and Alexis see this</span></div>
      <form class="composer" id="note-new" style="border-top:0;padding-top:0;margin-bottom:1rem">
        <label class="sr" for="note-body">New note or task</label>
        <textarea id="note-body" maxlength="5000" placeholder="Notes, to-dos, decisions…" required></textarea>
        <div class="form-actions"><button class="btn btn-ox btn-sm" type="submit">Add note</button></div>
      </form>
      ${d.notes.length ? `<ul class="rows">${d.notes.map((n) => `<li>
        <div class="main" style="display:flex;gap:.7rem;align-items:flex-start">
          <input type="checkbox" data-note="${n.id}" ${n.done ? 'checked' : ''} aria-label="Done" style="margin-top:.3rem;width:1.05rem;height:1.05rem">
          <div><p style="white-space:pre-wrap;overflow-wrap:anywhere;${n.done ? 'text-decoration:line-through;color:var(--mute)' : ''}">${esc(n.body)}</p>
          <p class="meta">${esc(n.author_name || '')} · ${esc(when(n.created_at))}</p></div></div>
        <div class="side"><button class="btn btn-ghost btn-sm" type="button" data-note-del="${n.id}">Delete</button></div>
      </li>`).join('')}</ul>` : '<p class="empty">No notes yet.</p>'}
    </section>`;
    const f = el.querySelector('#note-new');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = f.querySelector('textarea').value.trim();
      if (!body) return;
      const { error } = await sb.from('internal_notes').insert({ project_id: state.project.id, body });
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

  // ----- Settings (admins only) -----
  function tabSettings(el) {
    const d = state.data;
    el.innerHTML = `<div class="grid2">
      <section class="panel"><h2>Project details</h2>
        <form class="form" id="pf">${projectFields(state.project)}
          <div class="form-actions"><button class="btn btn-ox" type="submit">Save changes</button></div>
        </form>
      </section>
      <div>
        <section class="panel"><div class="panel-head"><h2>Client access</h2><button class="btn btn-ox btn-sm" type="button" id="inv-client">Invite client</button></div>
          ${d.members.length ? `<ul class="rows">${d.members.map((m) => `<li>
            <div class="main"><p class="title">${esc((m.profiles && m.profiles.full_name) || '')}</p><p class="meta" style="overflow-wrap:anywhere">${esc(m.profiles ? m.profiles.email : '')}${m.profiles && m.profiles.must_set_password ? ' · hasn’t set a password yet' : ''}</p></div>
            <div class="side"><button class="btn btn-line btn-sm" type="button" data-relink="${m.user_id}">New sign-in link</button><button class="btn btn-ghost btn-sm" type="button" data-unlink="${m.user_id}">Remove</button></div>
          </li>`).join('')}</ul>` : '<p class="empty">No client has access yet. Invite them to give them their dashboard.</p>'}
        </section>
        <section class="panel"><h2>Remove project</h2>
          <p class="empty" style="margin-bottom:.8rem">Deletes the project with its messages, files, approvals and invoices for everyone. This can’t be undone.</p>
          <button class="btn btn-line btn-sm" type="button" id="p-del">Delete project</button>
        </section>
      </div>
    </div>`;
    const f = el.querySelector('#pf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rec = readProject(f);
      if (!rec.name) { toast('Give the project a name.'); return; }
      const btn = f.querySelector('[type=submit]');
      busy(btn, true);
      const { error } = await sb.from('projects').update(rec).eq('id', state.project.id);
      busy(btn, false);
      if (error) return fail(error);
      toast('Project saved.');
      refresh();
    });
    el.querySelector('#inv-client').addEventListener('click', () => inviteDialog({ role: 'client', project: state.project }));
    el.querySelectorAll('[data-relink]').forEach((b) => b.addEventListener('click', () => {
      const m = d.members.find((x) => x.user_id === b.dataset.relink);
      inviteDialog({ role: 'client', project: state.project, email: m.profiles.email, name: m.profiles.full_name || '' });
    }));
    el.querySelectorAll('[data-unlink]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Remove this person’s access to the project? Their account stays, but they won’t see this project.')) return;
      const { error } = await sb.from('project_members').delete().eq('project_id', state.project.id).eq('user_id', b.dataset.unlink);
      if (error) return fail(error);
      toast('Access removed.');
      refresh();
    }));
    el.querySelector('#p-del').addEventListener('click', async () => {
      const typed = prompt(`Type the project name to delete it for good:\n${state.project.name}`);
      if (typed == null) return;
      if (typed.trim() !== state.project.name) { toast('The name didn’t match. Nothing was deleted.'); return; }
      if (d.files.length) await sb.storage.from(BUCKET).remove(d.files.map((x) => x.path));
      const { error } = await sb.from('projects').delete().eq('id', state.project.id);
      if (error) return fail(error);
      toast('Project deleted.');
      location.hash = '#/';
    });
  }

  // ---------- start ----------
  document.getElementById('sign-out').addEventListener('click', async () => {
    await sb.auth.signOut();
    location.hash = '';
    renderAuth();
  });

  async function boot() {
    const params = new URLSearchParams(location.search);
    const invite = params.get('invite');
    if (invite) {
      history.replaceState(null, '', location.pathname);
      view.innerHTML = loading('Checking your link…');
      try {
        await sb.auth.signOut({ scope: 'local' });
        const r = await fnCall({ action: 'redeem', token: invite });
        const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'recovery' });
        if (error) throw new Error('This link didn’t work. Ask Two Keys for a new one.');
      } catch (e) {
        return renderAuth(e.message);
      }
    }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return renderAuth();
    enter(session.user);
  }

  boot();
})();
