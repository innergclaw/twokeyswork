/* Two Keys v2 — page behaviour. No dependencies. */
(() => {
  const root = document.documentElement;

  /* ---------- Hero keys: short, non-blocking, skippable ---------- */
  if (root.classList.contains('keys-in')) {
    const settle = () => {
      root.classList.add('settled');
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => removeEventListener(t, settle));
    };
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => addEventListener(t, settle, { passive: true }));
    setTimeout(settle, 2200);
  }

  /* ---------- Mobile menu ---------- */
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.getElementById('primary-nav');
  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); }
  });

  /* ---------- Before / after comparison sliders ---------- */
  document.querySelectorAll('.compare').forEach(frame => {
    const input = frame.querySelector('input[type=range]');
    const lock = frame.querySelector('.tag-before');
    const key = frame.querySelector('.tag-after');
    // Each icon fades out once the divider reaches it: the key goes when you
    // slide toward the locked site, the lock goes when you slide toward the redesign.
    const hideCovered = v => {
      const box = frame.getBoundingClientRect();
      if (!box.width) return;
      const pct = x => ((x - box.left) / box.width) * 100;
      const l = lock.getBoundingClientRect(), k = key.getBoundingClientRect();
      lock.classList.toggle('gone', v < pct(l.right));
      key.classList.toggle('gone', v > pct(k.left));
    };
    const set = value => {
      const v = Math.max(0, Math.min(100, value));
      frame.style.setProperty('--pos', v + '%');
      hideCovered(v);
      input.value = Math.round(v);
      input.setAttribute('aria-valuetext', `${Math.round(v)}% locked site, ${100 - Math.round(v)}% unlocked redesign`);
    };
    const fromPointer = e => {
      const box = frame.getBoundingClientRect();
      set(((e.clientX - box.left) / box.width) * 100);
    };
    let dragging = false;

    input.addEventListener('input', () => set(Number(input.value)));

    frame.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      dragging = true;
      frame.setPointerCapture(e.pointerId);
      // Touch waits for movement so a vertical scroll doesn't jump the divider.
      if (e.pointerType !== 'touch') { fromPointer(e); e.preventDefault(); }
      input.focus({ preventScroll: true });
    });
    frame.addEventListener('pointermove', e => { if (dragging) fromPointer(e); });
    const stop = () => { dragging = false; };
    frame.addEventListener('pointerup', stop);
    frame.addEventListener('pointercancel', stop);
    frame.addEventListener('lostpointercapture', stop);

    set(50);
  });

  /* ---------- "Inquire" links pre-fill the goal field ---------- */
  const goal = document.getElementById('f-goal');
  if (goal) {
  document.querySelectorAll('[data-interest]').forEach(link => {
    link.addEventListener('click', () => {
      const line = `I’m interested in ${link.dataset.interest}.`;
      if (!goal.value.trim()) goal.value = line + ' ';
      else if (!goal.value.includes(line)) goal.value = line + '\n' + goal.value;
    });
  });

  /* ---------- Inquiry form ----------
     Sends to Supabase project two-keys-inquiries, table `inquiries`.
     Each answer has its own column; `message` keeps a readable summary.
     Visitors can only insert; status and notes are set from the dashboard. */
  const form = document.getElementById('inquiry-form');
  const status = document.getElementById('form-status');
  const button = form.querySelector('button[type=submit]');
  const fields = [...form.querySelectorAll('.fields input, .fields textarea')];
  const ENDPOINT = 'https://fvikbznvelmbckcyvepn.supabase.co/rest/v1/inquiries';
  const PUBLISHABLE_KEY = 'sb_publishable_Ad3ES-QZVISlO9wk3QWdlg_S2Q4GA96';

  const check = field => {
    const value = field.value.trim();
    let ok = value.length > 0;
    if (ok && field.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
    if (ok && field.type === 'tel') ok = /^[+()\d\s.\-]+$/.test(value) && value.replace(/\D/g, '').length >= 10;
    field.setAttribute('aria-invalid', String(!ok));
    document.getElementById(field.id + '-err').hidden = ok;
    return ok;
  };
  fields.forEach(f => {
    f.addEventListener('blur', () => { if (f.value) check(f); });
    f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') check(f); });
  });

  const say = (text, tone) => {
    status.className = 'form-status' + (tone ? ' ' + tone : '');
    status.textContent = text;
    status.focus({ preventScroll: false });
  };

  /* Pop-up shown once the send has a real result */
  const dialog = document.getElementById('sent-dialog');
  const popup = (ok, firstName) => {
    dialog.classList.toggle('failed', !ok);
    document.getElementById('sent-title').textContent = ok ? 'Inquiry received' : 'Your inquiry didn’t send';
    document.getElementById('sent-body').textContent = ok
      ? `Thank you${firstName ? ', ' + firstName : ''}. We’ll reach out by email or phone to set up your complimentary 15-minute consultation.`
      : 'Your answers are still in the form. Check your connection and try again.';
    document.getElementById('sent-close').textContent = ok ? 'Close' : 'Try again';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else alert(document.getElementById('sent-title').textContent);
  };
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); }); // click outside closes
  dialog.addEventListener('close', () => button.focus());

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;

    const invalid = fields.filter(f => !check(f));
    if (invalid.length) {
      say(`Please complete ${invalid.length === 1 ? 'the highlighted field' : `the ${invalid.length} highlighted fields`}. Enter N/A or Not sure yet if a question doesn’t fit.`, 'bad');
      invalid[0].focus();
      return;
    }

    const v = name => form.elements[name].value.trim();

    // Honeypot: bots fill hidden fields. Show the normal confirmation, send nothing.
    if (form.elements.website.value) { form.reset(); popup(true); return; }

    // Where the visitor came from (UTM tags or ?ref=), for this visit only. No cookies.
    const source = (() => {
      const q = new URLSearchParams(location.search);
      const parts = ['utm_source', 'utm_medium', 'utm_campaign'].map(k => (q.get(k) || '').trim()).filter(Boolean);
      if (!parts.length && q.get('ref')) parts.push(q.get('ref').trim());
      const tag = parts.map(x => x.replace(/[^\w .:/+-]/g, '').slice(0, 40)).filter(Boolean).join(' / ');
      try { if (tag) sessionStorage.setItem('tk-source', tag); return tag || sessionStorage.getItem('tk-source') || ''; } catch { return tag; }
    })();

    const payload = {
      name: v('name'),
      email: v('email'),
      business: v('business'),
      phone: v('phone'),
      online: v('online'),
      missing: v('missing'),
      goal: v('goal'),
      timeline: v('timeline'),
      source: source ? 'twokeyswork.com / ' + source : 'twokeyswork.com',
      page: location.pathname,
      // Full readable summary, kept for email and older views
      message: [
        `Phone: ${v('phone')}`,
        `Online: ${v('online')}`,
        `What's missing: ${v('missing')}`,
        `Goal: ${v('goal')}`,
        `Timeline: ${v('timeline')}`,
        `Source: ${source ? 'twokeyswork.com / ' + source : 'twokeyswork.com'}`
      ].join('\n\n')
    };

    button.disabled = true;
    const label = button.textContent;
    button.textContent = 'Sending…';
    say('Sending your inquiry…');

    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE_KEY, Prefer: 'return=minimal' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      fields.forEach(f => f.removeAttribute('aria-invalid'));
      const firstName = payload.name.split(/\s+/)[0];
      say('Inquiry received. We’ll reach out to set up your complimentary 15-minute consultation.', 'ok');
      popup(true, firstName);
    } catch {
      say('Your inquiry didn’t send. Your answers are still here, so try again in a moment.', 'bad');
      popup(false);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  } /* end inquiry block (absent on faq.html) */

  /* ---------- Section navigation: step up and down the page ---------- */
  const secNav = document.getElementById('sec-nav');
  if (secNav) {
    const secs = [...document.querySelectorAll('main > section[id]')];
    const up = secNav.querySelector('[data-dir="-1"]');
    const down = secNav.querySelector('[data-dir="1"]');
    const current = () => {
      const y = innerHeight * 0.35;
      let i = 0;
      secs.forEach((s, n) => { if (s.getBoundingClientRect().top <= y) i = n; });
      return i;
    };
    secNav.addEventListener('click', e => {
      const btn = e.target.closest('.sec-nav-btn');
      if (!btn || btn.disabled) return;
      const dir = Number(btn.dataset.dir);
      const i = current();
      // Going up from mid-section first returns to the top of that section.
      if (dir < 0 && secs[i].getBoundingClientRect().top < -8) { secs[i].scrollIntoView({ block: 'start' }); return; }
      const next = secs[Math.max(0, Math.min(secs.length - 1, i + dir))];
      next.scrollIntoView({ block: 'start' });
    });
    const update = () => {
      const atTop = scrollY < 24;
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 24;
      secNav.classList.toggle('is-hidden', atTop);
      up.disabled = atTop;
      down.disabled = atEnd || current() === secs.length - 1;
    };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  }

  document.getElementById('year').textContent = new Date().getFullYear();
})();
