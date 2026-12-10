// src/GiftUI.jsx
// Gift progress strip (home screen) and the gift screen (see count, claim with a parent).
// Everything is worked out on the server; this file only shows it and sends the claim.

import { useState, useEffect } from 'react';
import { useStore } from './lib/store';
import { claimReward } from './lib/supabase_sync';

function toast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, {
    position: 'fixed', top: '70px', left: '50%', transform: 'translateX(-50%)',
    background: '#1B1440', color: '#fff', borderRadius: '99px', padding: '10px 22px',
    fontSize: '15px', fontFamily: 'inherit', fontWeight: '700', zIndex: '9999', pointerEvents: 'none',
    animation: 'fadeToast 2.4s ease-in-out forwards', whiteSpace: 'nowrap',
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

const STATUS_LABEL = {
  requested: 'Requested', approved: 'Approved', shipped: 'On the way 🚚',
  rejected: 'Not approved', cancelled: 'Cancelled',
};

// ── Home screen strip ───────────────────────────────────────────────────────
export function GiftStrip({ onOpen }) {
  const { isLoggedIn, gift, user } = useStore();

  // tell the student when new top buddies were added since last time
  useEffect(() => {
    if (!isLoggedIn || !gift || !gift.paid || !user?.supabaseId) return;
    const key = 'primr-gift-seen-' + user.supabaseId;
    let seen = null;
    try { const v = localStorage.getItem(key); seen = v === null ? null : Number(v); } catch (e) { /* storage blocked */ }
    if (seen === null && gift.balance === 0) return;
    if (seen === null || gift.balance > seen) {
      const added = gift.balance - (seen || 0);
      if (added > 0) toast(`${added} new top buddy${added > 1 ? 's' : ''}! Your buddy count is ${gift.balance} 🎉`);
    }
    try { localStorage.setItem(key, String(gift.balance)); } catch (e) { /* storage blocked */ }
  }, [isLoggedIn, gift?.balance, gift?.paid, user?.supabaseId]);

  // once per new week block (1-7, 8-14, 15-21, 22-end), India time
  useEffect(() => {
    if (!isLoggedIn || !gift || !user?.supabaseId) return;
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
    const d = ist.getUTCDate();
    const blk = d <= 7 ? 1 : d <= 14 ? 2 : d <= 21 ? 3 : 4;
    const id = `${ist.getUTCFullYear()}-${ist.getUTCMonth() + 1}-${blk}`;
    const key = 'primr-week-seen-' + user.supabaseId;
    try {
      const prev = localStorage.getItem(key);
      localStorage.setItem(key, id);
      if (prev && prev !== id) setTimeout(() => toast('A new week begins! Your buddies are waiting to grow again. 🐣'), 600);
    } catch (e) { /* storage blocked */ }
  }, [isLoggedIn, !!gift, user?.supabaseId]);

  if (!isLoggedIn || !gift) return null;
  const tiers = gift.tiers || [];
  if (!tiers.length) return null;
  const bal = gift.balance || 0;
  const claimable = tiers.filter(t => t.can_claim);
  const top = claimable[claimable.length - 1];
  const next = tiers.find(t => t.cost > bal);
  const last = tiers[tiers.length - 1];

  let text, cta = null;
  if (!gift.paid) {
    text = 'Subscribe to start collecting buddies towards a gift. 🎁';
  } else if (top && top.tier === last.tier) {
    text = `You have ${bal} buddies! Pick your bigger gift. Ask a parent to help you claim it. 🎁`;
    cta = 'Claim';
  } else if (top) {
    text = `You've unlocked a gift! 🎁 Pick one now${next ? `, or keep going for the bigger gift at ${next.cost}` : ''}.`;
    cta = 'Claim';
  } else if (next) {
    const gap = next.cost - bal;
    text = gap <= 5
      ? `Almost there! Just ${gap} more buddies and you can pick your gift! 🎁`
      : `Your buddy count is ${bal}. Reach ${next.cost} to get a gift of your choice! 🎁`;
  } else {
    text = `Your buddy count is ${bal}. 🎁`;
  }
  const goal = next ? next.cost : last.cost;
  const pct = Math.max(0, Math.min(100, Math.round((bal / goal) * 100)));

  return (
    <div style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 10, padding: '10px 14px', marginBottom: 14, cursor: 'pointer' }} onClick={onOpen}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 20 }}>🎁</span>
        <span style={{ color: '#fff', fontWeight: 700, fontSize: 12.5, lineHeight: 1.4, flex: 1 }}>{text}</span>
        {cta && (
          <span style={{ background: '#F2A93B', color: '#1B1440', fontWeight: 800, fontSize: 12, padding: '6px 12px', borderRadius: 8 }}>{cta}</span>
        )}
      </div>
      {gift.paid && (
        <div style={{ marginTop: 8 }}>
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
            <div style={{ width: pct + '%', height: '100%', background: '#F2A93B', borderRadius: 99, transition: 'width 0.6s ease' }} />
          </div>
          {gift.pending > 0 && (
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, marginTop: 5 }}>
              +{gift.pending} top buddy{gift.pending > 1 ? 's' : ''} on the way. Counted when this week ends.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Gift screen ─────────────────────────────────────────────────────────────
const EMPTY_FORM = { parentName: '', phone: '', address1: '', address2: '', city: '', state: '', pincode: '', consent: false };

const FIELD_MSG = {
  parent_name: "Please enter the parent's name.",
  phone: 'Please enter a 10-digit mobile number.',
  address: 'Please enter the full delivery address.',
  city: 'Please enter the city.',
  state: 'Please enter the state.',
  pincode: 'Please enter a 6-digit pincode.',
};

function checkForm(f) {
  if (f.parentName.trim().length < 2) return FIELD_MSG.parent_name;
  let ph = f.phone.replace(/\D/g, '');
  if (ph.length === 12 && ph.startsWith('91')) ph = ph.slice(2);
  if (!/^[6-9]\d{9}$/.test(ph)) return FIELD_MSG.phone;
  if (f.address1.trim().length < 5) return FIELD_MSG.address;
  if (f.city.trim().length < 2) return FIELD_MSG.city;
  if (f.state.trim().length < 2) return FIELD_MSG.state;
  if (!/^[1-9]\d{5}$/.test(f.pincode.trim())) return FIELD_MSG.pincode;
  if (!f.consent) return 'Please tick the box to agree.';
  return null;
}

export function GiftScreen({ goHome }) {
  const { gift, user, sessionToken, refreshGift } = useStore();
  const [step, setStep]   = useState('main');       // main | pick | form | done
  const [tier, setTier]   = useState(null);
  const [giftId, setGiftId] = useState(null);
  const [form, setForm]   = useState(EMPTY_FORM);
  const [busy, setBusy]   = useState(false);
  const [err, setErr]     = useState('');

  useEffect(() => { refreshGift(); }, []);

  const tiers = gift?.tiers || [];
  const bal = gift?.balance || 0;
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function submit() {
    const bad = checkForm(form);
    if (bad) { setErr(bad); return; }
    setBusy(true); setErr('');
    const r = await claimReward({
      studentId: user.supabaseId, token: sessionToken, tier: tier.tier, giftId,
      parentName: form.parentName, phone: form.phone, address1: form.address1, address2: form.address2,
      city: form.city, state: form.state, pincode: form.pincode, consent: form.consent,
    });
    setBusy(false);
    if (!r.ok) { setErr('Could not reach the server. Please check the connection and try again.'); return; }
    const d = r.data;
    if (d.status === 'ok') { await refreshGift(); setStep('done'); return; }
    if (d.status === 'bad_input') { setErr(FIELD_MSG[d.field] || 'Please check the details.'); return; }
    if (d.status === 'not_enough') { await refreshGift(); setErr('Not enough buddies yet for this gift.'); return; }
    if (d.status === 'no_consent') { setErr('Please tick the box to agree.'); return; }
    if (d.status === 'session_replaced') { setErr('Please sign in again.'); return; }
    setErr('Something went wrong. Please try again.');
  }

  const header = (
    <div style={{ background: 'linear-gradient(135deg,#1e1b4b,#4338ca)', padding: '20px 18px 40px' }}>
      <button className="back-btn" onClick={() => (step === 'main' || step === 'done' ? goHome() : setStep(step === 'form' ? 'pick' : 'main'))}>← Back</button>
      <div style={{ fontFamily: "'Syne',system-ui", fontSize: 24, fontWeight: 800, color: '#fff', margin: '14px 0 4px' }}>🎁 My Gifts</div>
      <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Collect top buddies and pick a real gift</div>
    </div>
  );

  if (!gift) {
    return (
      <div style={{ minHeight: '100dvh' }}>
        {header}
        <div style={{ padding: '30px 16px', textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
      </div>
    );
  }

  // ── done ──
  if (step === 'done') {
    return (
      <div style={{ minHeight: '100dvh' }}>
        {header}
        <div style={{ padding: '10px 16px 40px', marginTop: -12 }}>
          <div className="info-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 46 }}>🎉</div>
            <div style={{ fontFamily: "'Syne',system-ui", fontSize: 18, fontWeight: 800, color: '#1B1440', margin: '8px 0' }}>Gift requested!</div>
            <div style={{ fontSize: 13.5, color: '#4b5563', lineHeight: 1.6 }}>
              We will call the parent on the number given to confirm the delivery. Your buddy count is now {bal}.
            </div>
            <button className="primary-btn" style={{ marginTop: 16 }} onClick={() => { setStep('main'); setForm(EMPTY_FORM); }}>See my gifts</button>
          </div>
        </div>
      </div>
    );
  }

  // ── pick a gift ──
  if (step === 'pick' && tier) {
    return (
      <div style={{ minHeight: '100dvh' }}>
        {header}
        <div style={{ padding: '10px 16px 40px', marginTop: -12 }}>
          <div style={{ fontFamily: "'Syne',system-ui", fontSize: 15, fontWeight: 700, color: '#1B1440', margin: '14px 0 10px' }}>Pick your gift ({tier.cost} buddies)</div>
          {(tier.gifts || []).map(g => (
            <div key={g.id} className="info-card" onClick={() => setGiftId(g.id)}
              style={{ marginBottom: 10, cursor: 'pointer', border: giftId === g.id ? '2px solid #F2A93B' : '2px solid transparent' }}>
              <div style={{ fontWeight: 800, color: '#1B1440', fontSize: 14.5 }}>{giftId === g.id ? '✅ ' : ''}{g.name}</div>
              {g.description && <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 4 }}>{g.description}</div>}
            </div>
          ))}
          <button className="primary-btn" style={{ marginTop: 8, opacity: giftId ? 1 : 0.5 }} disabled={!giftId}
            onClick={() => { setErr(''); setStep('form'); }}>Continue</button>
        </div>
      </div>
    );
  }

  // ── parent details ──
  if (step === 'form' && tier) {
    return (
      <div style={{ minHeight: '100dvh' }}>
        {header}
        <div style={{ padding: '10px 16px 40px', marginTop: -12 }}>
          <div className="info-card" style={{ marginTop: 14 }}>
            <div style={{ background: '#FEF3C7', color: '#92400E', borderRadius: 10, padding: '10px 12px', fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, marginBottom: 14 }}>
              👨‍👩‍👧 Please give this device to a parent or guardian. They will enter the delivery address and agree to its use.
            </div>
            {err && <div className="error-box">{err}</div>}
            <label className="lbl">Parent or guardian name</label>
            <input className="field" value={form.parentName} onChange={e => setF('parentName', e.target.value)} maxLength={80} autoComplete="name" />
            <label className="lbl">Mobile number</label>
            <input className="field" value={form.phone} onChange={e => setF('phone', e.target.value)} inputMode="tel" maxLength={16} autoComplete="tel" />
            <label className="lbl">Address</label>
            <input className="field" value={form.address1} onChange={e => setF('address1', e.target.value)} maxLength={200} placeholder="House / flat, street" autoComplete="address-line1" />
            <input className="field" value={form.address2} onChange={e => setF('address2', e.target.value)} maxLength={200} placeholder="Area, landmark (optional)" autoComplete="address-line2" />
            <label className="lbl">City</label>
            <input className="field" value={form.city} onChange={e => setF('city', e.target.value)} maxLength={80} autoComplete="address-level2" />
            <label className="lbl">State</label>
            <input className="field" value={form.state} onChange={e => setF('state', e.target.value)} maxLength={80} autoComplete="address-level1" />
            <label className="lbl">Pincode</label>
            <input className="field" value={form.pincode} onChange={e => setF('pincode', e.target.value)} inputMode="numeric" maxLength={6} autoComplete="postal-code" />
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 12.5, color: '#374151', lineHeight: 1.5, margin: '4px 0 14px', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.consent} onChange={e => setF('consent', e.target.checked)} style={{ marginTop: 3, width: 18, height: 18, flexShrink: 0 }} />
              <span>I am the parent or guardian. I agree that PRIMR may use this name, phone number and address only to deliver this gift. I understand that {tier.cost} buddies will be used for it.</span>
            </label>
            <button className="primary-btn" disabled={busy} onClick={submit} style={{ opacity: busy ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Request my gift'}</button>
          </div>
        </div>
      </div>
    );
  }

  // ── main ──
  const goal = (tiers.find(t => t.cost > bal) || tiers[tiers.length - 1] || { cost: 1 }).cost;
  return (
    <div style={{ minHeight: '100dvh' }}>
      {header}
      <div style={{ padding: '10px 16px 40px', marginTop: -12 }}>
        <div className="info-card" style={{ marginTop: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 700 }}>Your buddy count</div>
          <div style={{ fontFamily: "'Syne',system-ui", fontSize: 44, fontWeight: 800, color: '#1B1440', lineHeight: 1.1 }}>🏅 {bal}</div>
          {gift.pending > 0 && gift.paid && (
            <div style={{ fontSize: 12, color: '#92400E', marginTop: 4 }}>+{gift.pending} on the way. Counted when this week ends.</div>
          )}
          {!gift.paid && (
            <div style={{ fontSize: 12.5, color: '#92400E', background: '#FEF3C7', borderRadius: 10, padding: '8px 10px', marginTop: 10, lineHeight: 1.5 }}>
              Buddies earned during the free trial do not count towards gifts. Subscribe to start collecting.
            </div>
          )}
        </div>

        {tiers.map(t => {
          const pct = Math.max(0, Math.min(100, Math.round((bal / t.cost) * 100)));
          return (
            <div key={t.tier} className="info-card" style={{ marginTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 800, color: '#1B1440', fontSize: 14.5 }}>🎁 {t.label}</div>
                <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 700 }}>{Math.min(bal, t.cost)} / {t.cost}</div>
              </div>
              <div style={{ height: 8, borderRadius: 99, background: '#f3f4f6', overflow: 'hidden', margin: '10px 0' }}>
                <div style={{ width: pct + '%', height: '100%', background: '#F2A93B', borderRadius: 99, transition: 'width 0.6s ease' }} />
              </div>
              {t.can_claim
                ? <button className="primary-btn" style={{ padding: 12 }} onClick={() => { setTier(t); setGiftId(null); setStep('pick'); }}>Claim this gift</button>
                : <div style={{ fontSize: 12.5, color: '#6b7280' }}>{t.cost - bal} more buddies to go</div>}
            </div>
          );
        })}

        <div className="info-card" style={{ marginTop: 12, fontSize: 12.5, color: '#4b5563', lineHeight: 1.6 }}>
          <div style={{ fontWeight: 800, color: '#1B1440', marginBottom: 6 }}>How it works</div>
          Each week you can earn one top buddy in every subject: the Bear, Butterfly, Fox or Frog. They all add up to one count. A week is counted when it ends. When you have enough, pick a gift and ask a parent to enter the address. The buddies you use are taken off your count, and any extra stay.
        </div>

        {(gift.claims || []).length > 0 && (
          <div className="info-card" style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 800, color: '#1B1440', marginBottom: 8, fontSize: 14 }}>My gift requests</div>
            {gift.claims.map(c => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 0', borderTop: '1px solid #f3f4f6', fontSize: 12.5 }}>
                <div style={{ color: '#111', fontWeight: 700 }}>{c.gift}<div style={{ color: '#9ca3af', fontWeight: 400 }}>{c.date}</div></div>
                <div style={{ color: '#4338ca', fontWeight: 800, whiteSpace: 'nowrap' }}>{STATUS_LABEL[c.status] || c.status}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
