// Monthly plans: the plan cards, the "start a plan" dialog, and the subscriber's home screen.
// Uses globals from common.js and app.js (S, $, api, renderAll, openAddressModal …).

const PM = { planId: null, people: 1 };                       // "start a plan" dialog state
const PE = { extraPeople: 0, extraIds: new Set(), note: '', busy: false }; // edits to tomorrow's plan lunch

const KIND_LABEL = (k) => ({ curry: 'Fry / curry', chutney: 'Chutney', sambar: 'Sambar', rasam: 'Rasam' }[k] || kindOf(k).label);
const planOf = (id) => (S.info.settings.plans || []).find((p) => p.id === id);
function planStartDate() {
  const { date, open, menu } = S.info;
  return open || !menu ? date : addDaysISO(date, 1);
}
function syncPlanEdits() {
  const t = S.me?.plan?.tomorrow;
  PE.extraPeople = t ? t.extraPeople || 0 : 0;
  PE.extraIds = new Set(t ? t.extraIds || [] : []);
  PE.note = t ? t.note || '' : '';
}
function planEditsDirty() {
  const t = S.me?.plan?.tomorrow;
  if (!t) return false;
  const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  return PE.extraPeople !== (t.extraPeople || 0) || !same(PE.extraIds, new Set(t.extraIds || [])) || PE.note !== (t.note || '');
}

// ---------- plan cards (for people without a plan) ----------
function renderPlans() {
  const sec = $('#plans');
  if (S.me?.plan) { sec.hidden = true; return; }
  sec.hidden = false;
  const plans = S.info.settings.plans || [];
  const last = S.me?.lastPlan;
  $('#plansBody').innerHTML = `
    ${last && last.state === 'completed' ? `<div class="chef-note" style="margin:0 0 18px"><span style="font-size:1.4rem">🎉</span><div><b>Your ${esc(last.planName)} plan is complete.</b><br>Thank you for eating with us! Pick a plan below to keep the lunches coming.</div></div>` : ''}
    <div class="plan-grid">${plans.map((p, i) => `
      <article class="plan-card ${i === 0 ? 'featured' : ''}">
        ${i === 0 ? '<span class="plan-flag">Most popular</span>' : ''}
        <h3>${esc(p.name)}</h3>
        <p class="plan-desc">${esc(p.desc)}</p>
        <div class="plan-price"><b>${rupee(p.dailyPrice * p.meals)}</b><span>per person · ${p.meals} lunches</span></div>
        <p class="plan-daily">${rupee(p.dailyPrice)} a day per person · <span class="free-del">Free delivery</span></p>
        <ul class="plan-kinds">${[...new Set(p.kinds.filter((k) => !['rice', 'roti', 'curd'].includes(k)).map((k) => ['sambar', 'rasam'].includes(k) ? 'Sambar or rasam' : KIND_LABEL(k)))]
          .map((l) => `<li>✓ ${esc(l)}</li>`).join('')}</ul>
        <button class="btn ${i === 0 ? 'btn-primary' : 'btn-soft'} btn-block" data-plan="${esc(p.id)}">Choose ${esc(p.name)}</button>
      </article>`).join('')}</div>
    <div class="plan-rules">
      <div><b>🗓 Lunch every cooking day</b><span>Your lunch is booked automatically whenever the kitchen posts a menu.</span></div>
      <div><b>⏸ Skip any day</b><span>Cancel by ${fmtTime(S.info.settings.cutoffTime)} the night before. That lunch stays in your plan.</span></div>
      <div><b>🛵 Free delivery</b><span>No delivery charge on any plan lunch${S.info.settings.deliveryCharge ? ` (one-day orders pay ${rupee(S.info.settings.deliveryCharge)})` : ''}.</span></div>
      <div><b>➕ Add more anytime</b><span>Add a guest or an extra dish for a day and pay only for the extra.</span></div>
    </div>`;
  $('#plansBody').querySelectorAll('[data-plan]').forEach((b) => b.onclick = () => openPlanModal(b.dataset.plan));
}

// ---------- "start a plan" dialog ----------
function openPlanModal(planId) {
  PM.planId = planId; PM.people = Math.min(S.me?.user.household || PM.people || 1, S.info.settings.maxPeople);
  if (S.me && !S.me.user.addresses.find((a) => a.id === S.addressId)) S.addressId = S.me.user.defaultAddressId;
  renderPlanModal();
}
function closeModal() { $('#modalRoot').innerHTML = ''; }

function renderPlanModal() {
  const p = planOf(PM.planId);
  if (!p) return closeModal();
  const st = S.info.settings;
  const root = $('#modalRoot');
  const head = `<h3 id="pmt">Start your ${esc(p.name)} plan</h3><p class="sub">${p.meals} lunches · ${rupee(p.dailyPrice)} a day per person</p>`;
  if (!S.me) {
    root.innerHTML = `<div class="modal-bg" id="mbg"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="pmt">${head}
      ${authFormHTML('p')}<button class="btn btn-ghost btn-block" type="button" id="mclose" style="margin-top:6px">Cancel</button></div></div>`;
    bindAuthForm('p', renderPlanModal, () => {
      const cont = () => {
        renderAll();
        if (S.me.plan) { closeModal(); toast('You already have a plan. Here it is!'); return; }
        S.addressId = S.me.user.defaultAddressId; PM.people = Math.min(S.me.user.household || 1, st.maxPeople);
        renderPlanModal();
      };
      if (!S.me.user.onboarded) openOnboarding(cont); else cont();
    });
  } else {
    const u = S.me.user;
    const total = p.dailyPrice * p.meals * PM.people;
    root.innerHTML = `<div class="modal-bg" id="mbg"><div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="pmt">${head}
      <div class="form">
        <div class="field"><label>How many people?</label>
          <div class="people" style="--n:${st.maxPeople}">${Array.from({ length: st.maxPeople }, (_, i) => i + 1).map((n) => `
            <button type="button" class="pp ${PM.people === n ? 'on' : ''}" data-pmp="${n}"><span class="plates">${'<i></i>'.repeat(n)}</span><b>${n}</b><small>${n === 1 ? 'person' : 'people'}</small></button>`).join('')}</div></div>
        <div class="field"><label>Deliver to</label>
          <div class="addr-list">${u.addresses.map((a) => `
            <div class="addr ${S.addressId === a.id ? 'on' : ''}" data-pma="${a.id}" role="radio" aria-checked="${S.addressId === a.id}" tabindex="0">
              <span class="radio"></span><div class="addr-body"><b>${esc(a.label)}</b><p>${esc(addrText(a))}</p></div></div>`).join('')}
            <button type="button" class="add-addr" id="pmAddAddr">+ Add a new address</button></div></div>
        <div class="plan-total">
          <div><span>${rupee(p.dailyPrice)} × ${p.meals} lunches × ${PM.people} ${PM.people === 1 ? 'person' : 'people'}</span><b>${rupee(total)}</b></div>
          <p>🛵 <b>Free delivery</b> every day. First lunch on <b>${fmtDate(planStartDate())}</b>. The kitchen will call you to confirm and share how to pay.</p>
        </div>
        <button class="btn btn-primary" id="pmStart" ${S.addressId ? '' : 'disabled'}>Start my plan</button>
        <button class="btn btn-ghost" type="button" id="mclose">Cancel</button>
      </div></div></div>`;
    root.querySelectorAll('[data-pmp]').forEach((b) => b.onclick = () => { PM.people = +b.dataset.pmp; renderPlanModal(); });
    root.querySelectorAll('[data-pma]').forEach((d) => {
      d.onclick = () => { S.addressId = d.dataset.pma; renderPlanModal(); };
      d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.click(); } };
    });
    $('#pmAddAddr').onclick = () => openAddressModal(renderPlanModal);
    $('#pmStart').onclick = startPlan;
  }
  $('#mclose').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
}

async function startPlan() {
  const btn = $('#pmStart'); btn.disabled = true; btn.textContent = 'Starting…';
  try {
    const r = await api('/api/subscribe', { method: 'POST', body: { planId: PM.planId, people: PM.people, addressId: S.addressId } });
    closeModal();
    await loadMe(); renderAll();
    $('#order').scrollIntoView({ behavior: 'smooth' });
    toast(r.replacedOrder ? 'Plan started! Your one-day order for tomorrow is now part of the plan.' : 'Your plan has started 🎉 The kitchen will call you to confirm.');
  } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = 'Start my plan'; }
}

// ---------- subscriber home ----------
function ringSVG(left, total) {
  const r = 52, c = 2 * Math.PI * r, frac = total ? left / total : 0;
  return `<svg class="ring" viewBox="0 0 128 128" role="img" aria-label="${left} of ${total} lunches left">
    <circle cx="64" cy="64" r="${r}" class="ring-bg"/>
    <circle cx="64" cy="64" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}" transform="rotate(-90 64 64)"/>
    <text x="64" y="62" class="ring-num">${left}</text><text x="64" y="84" class="ring-lbl">of ${total} left</text></svg>`;
}

function renderPlanHome() {
  const P = S.me.plan, t = P.tomorrow, { menu, open, settings, date } = S.info;
  const canChange = open && minutesLeft() > 0;
  $('#orderTitle').textContent = 'Your monthly plan';
  $('#orderSub').textContent = `${P.planName} plan · ${P.people} ${P.people === 1 ? 'person' : 'people'}`;

  let tomorrowHTML;
  if (!t && P.upcomingStart) {
    tomorrowHTML = `<div class="empty"><div class="big">🗓</div><h3>Your first lunch is on ${fmtDate(P.upcomingStart, { weekday: 'long', day: 'numeric', month: 'short' })}</h3><p>We'll show that day's menu here as soon as it's posted.</p></div>`;
  } else if (!menu) {
    tomorrowHTML = `<div class="empty"><div class="big">👩‍🍳</div><h3>Tomorrow's menu isn't posted yet</h3><p>Your lunch will be booked automatically as soon as it is.</p></div>`;
  } else if (!t) {
    tomorrowHTML = `<div class="empty"><div class="big">🍽</div><h3>No plan lunch tomorrow</h3><p>Your plan has no lunches left for tomorrow.</p></div>`;
  } else if (t.status === 'skipped') {
    tomorrowHTML = `<div class="skipped">
      <div class="big">⏸</div><h3>You've cancelled tomorrow's lunch</h3>
      <p>No problem. This day won't be counted, so you still have <b>${P.left} lunches</b> on your plan.</p>
      ${canChange ? `<button class="btn btn-primary" id="restoreMeal">Bring my lunch back</button>` : `<p class="hint">Changes for tomorrow are closed.</p>`}</div>`;
  } else {
    const inc = menu.items.filter((i) => (t.includedIds || []).includes(i.id));
    const extras = menu.items.filter((i) => !(t.includedIds || []).includes(i.id));
    const chosenExtras = extras.filter((i) => PE.extraIds.has(i.id));
    const perHeadAll = perHead(inc.concat(chosenExtras));
    const extraCost = PE.extraPeople * perHeadAll + P.people * perHead(chosenExtras);
    const maxExtra = Math.max(0, settings.maxPeople - P.people);
    tomorrowHTML = `
      <div class="tm-block"><p class="tm-label">Included in your plan</p>
        <ul class="inc-list">${inc.map((i) => `<li>${bowlSVG(i.kind, 34)}<span>${esc(i.name)}</span><em>✓ Included</em></li>`).join('')}</ul></div>
      ${extras.length ? `<div class="tm-block"><p class="tm-label">Add more dishes <small>for everyone in your order</small></p>
        <div class="pick-grid">${extras.map((it) => `
          <button class="pick ${PE.extraIds.has(it.id) ? 'on' : ''}" data-extra="${esc(it.id)}" aria-pressed="${PE.extraIds.has(it.id)}" ${canChange ? '' : 'disabled'}>${bowlSVG(it.kind, 40)}
            <span class="pick-txt"><b>${esc(it.name)}</b><small><span class="pp-price">+${rupee(itemPrice(it))}</span> / person</small></span><span class="pcheck"></span></button>`).join('')}</div></div>` : ''}
      <div class="tm-block"><p class="tm-label">People</p>
        <div class="people-row">
          <div class="ppl-fixed"><b>${P.people}</b><span>on your plan</span></div>
          ${maxExtra ? `<div class="stepper" role="group" aria-label="Extra people">
            <button class="step-btn" id="pmMinus" ${PE.extraPeople <= 0 || !canChange ? 'disabled' : ''} aria-label="One fewer extra person">−</button>
            <div class="step-val"><b>${PE.extraPeople}</b><span>extra ${PE.extraPeople === 1 ? 'person' : 'people'}</span></div>
            <button class="step-btn" id="pmPlus" ${PE.extraPeople >= maxExtra || !canChange ? 'disabled' : ''} aria-label="Add a person">+</button>
          </div>` : ''}
        </div>
        ${maxExtra ? `<p class="hint">Each extra person is ${rupee(perHeadAll)} for tomorrow. Up to ${settings.maxPeople} people in total.</p>` : ''}</div>
      <div class="field"><label for="pnote">Note for the kitchen (optional)</label>
        <textarea id="pnote" maxlength="200" placeholder="Less spicy, call on arrival…" ${canChange ? '' : 'disabled'}>${esc(PE.note)}</textarea></div>
      <div class="extra-bar"><div><span>Extra to pay on delivery</span><b>${extraCost ? rupee(extraCost) : '₹0'}</b></div>
        <small>${extraCost ? `${PE.extraPeople ? `${PE.extraPeople} × ${rupee(perHeadAll)}` : ''}${PE.extraPeople && chosenExtras.length ? ' + ' : ''}${chosenExtras.length ? `${P.people} × ${rupee(perHead(chosenExtras))} for added dishes` : ''}` : 'Your plan covers everything above.'}</small></div>
      ${canChange ? `<div class="tm-actions">
          <button class="btn btn-primary" id="savePlanDay" ${planEditsDirty() && !PE.busy ? '' : 'disabled'}>${PE.busy ? 'Saving…' : planEditsDirty() ? 'Save changes' : 'Saved ✓'}</button>
          <button class="btn btn-ghost danger" id="skipMeal">Cancel tomorrow's lunch</button></div>
        <p class="hint">You can make changes until ${fmtTime(settings.cutoffTime)} tonight.</p>`
        : `<p class="hint">Changes for tomorrow are closed. The kitchen is getting your lunch ready.</p>`}`;
  }

  const addr = P.address;
  $('#orderBody').innerHTML = `<div class="plan-home">
    <div class="card tm-card">
      <div class="tm-head"><h3>Tomorrow's lunch</h3><span>${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' })} · ${esc(settings.deliveryWindow)}</span></div>
      ${tomorrowHTML}
    </div>
    <aside class="card plan-side">
      ${ringSVG(P.left, P.meals)}
      <h3>${esc(P.planName)} plan</h3>
      <p class="plan-left-line">${P.left === 0 ? 'Tomorrow is your last lunch on this plan.' : `${P.left} ${P.left === 1 ? 'lunch' : 'lunches'} left${t && t.status === 'confirmed' ? ', after tomorrow' : ''}`}</p>
      <div class="ticket-row"><span>People</span><b>${P.people}</b></div>
      <div class="ticket-row"><span>Deliver to</span><b>${esc(addr.label)} · ${esc(addrText(addr))}</b></div>
      <div class="ticket-row"><span>Plan price</span><b>${rupee(P.amount)}</b></div>
      <div class="ticket-row"><span>Payment</span><b>${P.paid ? '<span class="pill ok">Paid ✓</span>' : '<span class="pill due">Due</span>'}</b></div>
      ${P.paid ? '' : payQRHTML(settings, P.amount, 'Plan ' + P.id)}
      <p class="hint">Started ${fmtDate(P.startDate, { day: 'numeric', month: 'short' })}. Skipped days are not counted.</p>
    </aside></div>`;

  const body = $('#orderBody');
  body.querySelectorAll('[data-extra]').forEach((b) => b.onclick = () => {
    const id = b.dataset.extra; PE.extraIds.has(id) ? PE.extraIds.delete(id) : PE.extraIds.add(id); renderPlanHome();
  });
  const minus = $('#pmMinus'), plus = $('#pmPlus');
  if (minus) minus.onclick = () => { PE.extraPeople = Math.max(0, PE.extraPeople - 1); renderPlanHome(); };
  if (plus) plus.onclick = () => { PE.extraPeople += 1; renderPlanHome(); };
  const note = $('#pnote');
  if (note) note.oninput = () => {
    PE.note = note.value;
    const sb = $('#savePlanDay'); if (sb) { const d = planEditsDirty(); sb.disabled = !d; sb.textContent = d ? 'Save changes' : 'Saved ✓'; }
  };
  const save = $('#savePlanDay'); if (save) save.onclick = () => planDay({ extraPeople: PE.extraPeople, extraItems: [...PE.extraIds], note: PE.note }, 'Tomorrow’s lunch updated ✓');
  const skip = $('#skipMeal');
  if (skip) skip.onclick = () => {
    if (skip.dataset.armed) return planDay({ skip: true }, 'Tomorrow’s lunch cancelled. It stays in your plan.');
    skip.dataset.armed = '1'; skip.textContent = 'Tap again to cancel tomorrow';
    setTimeout(() => { if (skip.isConnected) { delete skip.dataset.armed; skip.textContent = 'Cancel tomorrow\'s lunch'; } }, 4000);
  };
  const restore = $('#restoreMeal'); if (restore) restore.onclick = () => planDay({ skip: false }, 'Your lunch is back on for tomorrow 🎉');
}

async function planDay(body, msg) {
  PE.busy = true; renderPlanHome();
  try {
    const r = await api('/api/plan/tomorrow', { method: 'POST', body });
    S.me.plan = r.plan; PE.busy = false; syncPlanEdits();
    renderPlanHome(); renderHero(); toast(msg);
  } catch (e) { PE.busy = false; renderPlanHome(); toast(e.message, true); }
}
