import { useState, useEffect, useRef } from 'react';
import { useStore, SUBJECTS } from './lib/store';
import {
  sessionEndMessage, strengthSummary,
  getTimers, DIFF_LABEL,
  SUBJECT_REWARDS, buddyNudgeMessage, isTournamentQualified,
} from './lib/engine';
import { PracticeClient, flushLeftoverAnswers } from './lib/practice_client';
import { fetchBuddyHistory } from './lib/supabase_sync';
import { GiftStrip, GiftScreen } from './GiftUI';
import { topicBreakdown } from './lib/progress_view';
import { AuthPrompt, SignupScreen, SigninScreen, ForgotPasswordScreen, ForgotPINScreen } from './lib/auth_screens';

const fmt = s => `${Math.floor(s/60)}:${(s%60).toString().padStart(2,'0')}`;
const tl  = t => t.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
// A buddy's drawn picture (files live in public/buddies)
function BuddyPic({ src, size }) {
  return <img src={src} alt="" width={size} height={size} style={{ display:'block', margin:'0 auto' }} />;
}

const genPin = () => String(Math.floor(100000 + Math.random() * 900000));

const OK_MSGS    = ["You got it! ⭐","Doing great! 🔥","Awesome! 🎉","Brilliant! 🚀","Keep it up! 💪","Superstar! 🌟","Nailed it! ✨","Amazing! 🏆"];
const WRONG_MSGS = ["Almost! Keep going 💪","Good try! Next one! 🚀","You've got this! 💫","Learning in action! ⭐"];

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Syne:wght@700;800&family=Quicksand:wght@700;800&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
body{-webkit-font-smoothing:antialiased;}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
@keyframes fadeToast{0%{opacity:0;transform:translateX(-50%) translateY(-8px)}15%{opacity:1;transform:translateX(-50%) translateY(0)}80%{opacity:1}100%{opacity:0}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
@keyframes levelUp{0%{opacity:0;transform:translateX(-50%) scale(0.8)}20%{opacity:1;transform:translateX(-50%) scale(1.05)}80%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) scale(1)}}
.subj-card{background:#fff;border-radius:18px;padding:18px;cursor:pointer;position:relative;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,0.07);animation:fadeUp 0.4s both;transition:transform 0.15s,box-shadow 0.15s;}
.subj-card:active{transform:scale(0.97);}
.info-card{background:#fff;border-radius:18px;padding:18px;box-shadow:0 2px 12px rgba(0,0,0,0.06);}
.q-card{white-space:pre-line;background:#fff;border-radius:18px;padding:20px;margin-bottom:16px;font-size:17px;font-weight:700;color:#111;line-height:1.5;box-shadow:0 4px 16px rgba(0,0,0,0.07);}
.opt-btn{background:#fff;border:1.5px solid #e5e7eb;border-radius:13px;padding:13px 14px;text-align:left;font-size:14px;font-weight:600;color:#111;cursor:pointer;font-family:inherit;display:flex;align-items:center;gap:11px;transition:all 0.15s;width:100%;}
.primary-btn{width:100%;padding:15px;border:none;border-radius:13px;background:#F2A93B;color:#1B1440;font-family:inherit;font-weight:800;font-size:15px;cursor:pointer;}
.secondary-btn{width:100%;padding:13px;border:1.5px solid #e5e7eb;border-radius:13px;background:#fff;color:#374151;font-family:inherit;font-weight:700;font-size:14px;cursor:pointer;margin-top:10px;}
.field{width:100%;padding:13px 15px;border:1.5px solid #e5e7eb;border-radius:11px;font-family:inherit;font-size:15px;color:#111;outline:none;margin-bottom:14px;}
.field:focus{border-color:#4338ca;}
.ghost-btn{background:rgba(255,255,255,0.15);border:none;color:#fff;border-radius:8px;padding:7px 13px;cursor:pointer;font-family:inherit;font-weight:700;font-size:13px;white-space:nowrap;}
.back-btn{background:rgba(255,255,255,0.15);border:none;color:#fff;border-radius:8px;padding:6px 13px;cursor:pointer;font-family:inherit;font-weight:700;font-size:13px;}
.spinner{width:36px;height:36px;border:3px solid #e5e7eb;border-top-color:#4338ca;border-radius:50%;animation:spin 0.7s linear infinite;}
.pin-box{display:flex;gap:10px;justify-content:center;margin:16px 0;}
.pin-digit{width:46px;height:54px;border:2px solid #e5e7eb;border-radius:12px;font-size:22px;font-weight:800;text-align:center;font-family:inherit;color:#111;outline:none;transition:border-color 0.15s;}
.pin-digit:focus{border-color:#4338ca;}
.pin-digit.pin-error{border-color:#dc2626;background:#fee2e2;}
.error-box{color:#dc2626;font-size:13px;font-weight:600;padding:10px 14px;background:#fee2e2;border-radius:10px;margin-bottom:12px;}
.lbl{display:block;font-size:13px;font-weight:700;color:#374151;margin-bottom:6px;}
.level-toast{position:fixed;top:80px;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#059669,#0D9488);color:#fff;border-radius:14px;padding:14px 22px;font-size:14px;font-weight:700;z-index:9999;pointer-events:none;animation:levelUp 3.5s ease-in-out forwards;white-space:nowrap;text-align:center;box-shadow:0 8px 24px rgba(5,150,105,0.4);}
@media(min-width:480px){body>div{max-width:480px;margin:0 auto;box-shadow:0 0 60px rgba(0,0,0,0.12);}}
`;

function showToast(msg, bg='#1B1440') {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, {
    position:'fixed', top:'70px', left:'50%', transform:'translateX(-50%)',
    background:bg, color:'#fff', borderRadius:'99px', padding:'10px 22px',
    fontSize:'15px', fontWeight:'700', zIndex:'9999', pointerEvents:'none',
    animation:'fadeToast 2s ease-in-out forwards', whiteSpace:'nowrap'
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2100);
}

function showLevelUpToast(msg) {
  const t = document.createElement('div');
  t.className = 'level-toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}

export default function App() {
  const [screen, setScreen]               = useState('home');
  const [activeSubject, setActiveSubject] = useState(null);
  const [sessionResult, setSessionResult] = useState(null);
  const [lostPractice, setLostPractice]   = useState(false);
  const { isLoggedIn, trialDaysLeft } = useStore();

  // Expose store for diagnostic access in console
  window.__primr = useStore;

  useEffect(() => {
    async function checkSession() {
      const st = useStore.getState();
      if (!st.isLoggedIn) return;
      const valid = await st.verifySession();
      if (!valid) { setScreen('kicked_out'); return; }
      // answers left over from a closed tab or a lost connection, then fresh progress
      const cur = useStore.getState();
      await flushLeftoverAnswers(cur.user?.supabaseId, cur.sessionToken);
      cur.refreshProgress();
      cur.refreshGift();
    }
    checkSession();
  }, []);

  // Trial warning — show banner when 7 days or less remaining
  const daysLeft  = trialDaysLeft ? trialDaysLeft() : null;
  const showTrialWarning = isLoggedIn && daysLeft !== null && daysLeft <= 7 && daysLeft > 0;

  function onLoginRequired(mandatory = false) {
    if (mandatory) setScreen('auth_prompt_mandatory');
    else setScreen('auth_prompt');
  }

  const subj = SUBJECTS.find(s => s.id === activeSubject);

  function startSubject(sid) {
    useStore.getState().startSession(sid);
    setActiveSubject(sid);
    setScreen('practice');
  }

  async function onSessionEnd(result) {
    if (result.skipEndScreen) { goHome(); return; }
    // The account was signed in on another device meanwhile: the last answers
    // could not be saved. Say so clearly instead of showing a normal result.
    if (result.replaced) {
      useStore.setState({ user: null, isLoggedIn: false, sessionToken: null, activeSession: null });
      setLostPractice(!!result.lost || result.questionsAnswered > 0);
      setScreen('kicked_out');
      return;
    }
    const ended = await useStore.getState().endSession(result.subject, result.questionsAnswered, result.level || '6');
    if (result.saved === false) {
      showToast('Progress will sync when your connection is back', '#b45309');
    }
    setSessionResult({ ...result, buddyChange: ended?.buddyChange || null });
    setScreen('session_end');
  }

  function goHome() { setScreen('home'); }

  return (
    <div style={{ fontFamily:"'Nunito',system-ui,sans-serif", minHeight:'100dvh', background:'#f0effe', overflowX:'hidden' }}>
      <style>{CSS}</style>

      {/* Trial warning banner — shown on home screen when 7 days or less left */}
      {showTrialWarning && screen === 'home' && (
        <div style={{ background:'#fef3c7', borderBottom:'1px solid #fcd34d', padding:'10px 16px', display:'flex', alignItems:'center', justifyContent:'space-between', gap:12 }}>
          <div style={{ fontSize:13, color:'#92400e', fontWeight:600 }}>
            ⏰ Your free trial ends in {daysLeft} day{daysLeft !== 1 ? 's' : ''}
          </div>
          <button style={{ background:'#d97706', border:'none', color:'#fff', borderRadius:8, padding:'6px 14px', cursor:'pointer', fontFamily:'inherit', fontWeight:700, fontSize:12 }}>
            Subscribe Now
          </button>
        </div>
      )}

      {screen === 'home'                  && <HomeScreen           setScreen={setScreen} startSubject={startSubject} />}
      {screen === 'practice'              && <PracticeScreen       setScreen={setScreen} subject={activeSubject} subj={subj} onEnd={onSessionEnd} onLoginRequired={onLoginRequired} />}
      {screen === 'session_end'           && <SessionEndScreen     setScreen={setScreen} result={sessionResult} subj={subj} startSubject={startSubject} goHome={goHome} />}
      {screen === 'gift'                  && <GiftScreen           goHome={goHome} />}
      {screen === 'report'                && <StudentReport        setScreen={setScreen} goHome={goHome} />}
      {screen === 'signin'                && <SigninScreen         setScreen={setScreen} goHome={goHome} />}
      {screen === 'signup'                && <SignupScreen         setScreen={setScreen} goHome={goHome} />}
      {screen === 'signup_done'           && <SignupDone           setScreen={setScreen} goHome={goHome} />}
      {screen === 'auth_prompt'           && <AuthPrompt           setScreen={setScreen} goHome={goHome} mandatory={false} onContinue={() => { useStore.getState().markSoftPromptSeen(activeSubject); setScreen('practice'); }} />}
      {screen === 'auth_prompt_mandatory' && <AuthPrompt           setScreen={setScreen} goHome={goHome} mandatory={true} />}
      {screen === 'trial_expired'         && <TrialExpiredScreen   setScreen={setScreen} goHome={goHome} />}
      {screen === 'daily_limit'           && <DailyLimitScreen     setScreen={setScreen} goHome={goHome} />}
      {screen === 'kicked_out'            && <KickedOutScreen      setScreen={setScreen} goHome={goHome} lost={lostPractice} />}
      {screen === 'forgot_password'       && <ForgotPasswordScreen setScreen={setScreen} goHome={goHome} />}
      {screen === 'forgot_pin'            && <ForgotPINScreen      setScreen={setScreen} goHome={goHome} />}
      {screen === 'parent_signin'         && <SigninScreen         setScreen={setScreen} goHome={goHome} parentOnly={true} />}
      {screen === 'parent_pin'            && <ParentChangePin      setScreen={setScreen} goHome={goHome} />}
      {screen === 'parent_dash'           && <ParentDashboard      setScreen={setScreen} goHome={goHome} />}
    </div>
  );
}

// ─── HOME ──────────────────────────────────────────────────────────────────
function HomeScreen({ setScreen, startSubject }) {
  const { user, isLoggedIn, topicRecords, sessionHistory, lastSession, rewardState } = useStore();
  const name       = user?.name?.split(' ')[0] || 'Superstar';
  const hasHistory = isLoggedIn && sessionHistory.length > 0;
  const q          = lastSession?.questionsAnswered || 0;
  const greeting   = isLoggedIn && hasHistory ? `Welcome back, ${name}! 👋` : isLoggedIn ? `Welcome, ${name}! 👋` : 'Welcome! 👋';
  const sub        = !isLoggedIn
    ? "Ready to start your learning journey? Let's go! 🚀"
    : hasHistory && q > 0
      ? `You practised ${q} questions last time — amazing! Let's try ${Math.max(5, Math.round(q * 0.4))} more today! 🚀`
      : "Ready to start your learning journey? Let's go! 🚀";

  // Rewards banner: show a nudge for whichever subject is closest to
  // leveling up its buddy this week (smallest gap = most motivating to show).
  const rewardBanner = (() => {
    if (!isLoggedIn) return null;
    let best = null, bestGap = Infinity;
    for (const sid of Object.keys(SUBJECT_REWARDS)) {
      const r = rewardState?.[sid];
      if (!r || !r.hasAnyAnswer || r.buddyStage >= 3) continue;
      const streakGoal = [3, 5, 7].find(t => t > r.daysThisWeek);
      const volumeGoal = [31, 51, 71].find(t => t > r.volumeThisWeek);
      const gap = Math.min(
        streakGoal ? streakGoal - r.daysThisWeek : 99,
        volumeGoal ? volumeGoal - r.volumeThisWeek : 99
      );
      if (gap < bestGap) { bestGap = gap; best = sid; }
    }
    if (!best) return null;
    return buddyNudgeMessage(best, rewardState[best]);
  })();

  function avgForSubj(sid) {
    const ks = Object.keys(topicRecords).filter(k => k.startsWith(sid + '_'));
    if (!ks.length) return null;
    const sc = ks.map(k => {
      const r = topicRecords[k];
      return r.answered >= 3 ? Math.round((r.correct / r.answered) * 100) : null;
    }).filter(s => s !== null);
    return sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  }

  return (
    <div>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b 0%,#4338ca 60%,#7c3aed 100%)', padding:'0 0 52px', position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', top:-60, right:-60, width:220, height:220, borderRadius:'50%', background:'rgba(255,255,255,0.04)', pointerEvents:'none' }}/>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, padding:'18px' }}>
          <div style={{ minWidth:0, flex:'1 1 auto' }}>
            <div style={{ fontFamily:"'Syne',system-ui", fontSize:22, fontWeight:800, color:'#fff', whiteSpace:'nowrap' }}>📊 PRIMR</div>
            <div style={{ fontSize:10.5, color:'rgba(255,255,255,0.55)', marginTop:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>Adaptive Learning · Grades 5–10</div>
          </div>
          <div style={{ display:'flex', gap:6, flexShrink:0 }}>
            <button className="ghost-btn" style={{ padding:'7px 10px', fontSize:12 }} onClick={() => setScreen('report')}>🏆 Rewards</button>
            {isLoggedIn
              ? <button className="ghost-btn" style={{ padding:'7px 10px', fontSize:12 }} onClick={() => { useStore.getState().logout(); showToast('Signed out 👋'); }}>Sign out</button>
              : <button className="ghost-btn" style={{ padding:'7px 10px', fontSize:12 }} onClick={() => setScreen('signin')}>Sign in</button>
            }
          </div>
        </div>
        <div style={{ padding:'6px 18px 0' }}>
          <h1 style={{ fontFamily:"'Quicksand',system-ui", fontSize:23, fontWeight:800, color:'#fff', margin:'0 0 6px' }}>{greeting}</h1>
          <p style={{ color:'rgba(255,255,255,0.8)', fontSize:13, margin:'0 0 12px', lineHeight:1.5 }}>{sub}</p>
          {user?.streak > 1 && (
            <div style={{ background:'rgba(255,255,255,0.15)', borderRadius:10, padding:'8px 14px', marginBottom:14, display:'inline-flex', alignItems:'center', gap:8 }}>
              <span style={{ fontSize:20 }}>🔥</span>
              <span style={{ color:'#fff', fontWeight:700, fontSize:13 }}>{user.streak} day streak! Keep it going!</span>
            </div>
          )}
          {rewardBanner && (
            <div style={{ background:'rgba(255,255,255,0.15)', borderRadius:10, padding:'8px 14px', marginBottom:14, display:'flex', alignItems:'center', gap:8, cursor:'pointer' }}
              onClick={() => setScreen('report')}>
              <span style={{ fontSize:18 }}>🏆</span>
              <span style={{ color:'#fff', fontWeight:700, fontSize:12.5, lineHeight:1.4 }}>{rewardBanner}</span>
            </div>
          )}
          <GiftStrip onOpen={() => setScreen('gift')} />
          <div style={{ display:'flex', gap:8 }}>
            {SUBJECTS.map(s => {
              const rw       = rewardState?.[s.id];
              const hasAny   = rw?.hasAnyAnswer;
              const rewards  = SUBJECT_REWARDS[s.id];
              const buddyIcon = hasAny ? rewards.icon[rw.buddyStage - 1] : rewards.icon[0];
              const titleName = hasAny ? rewards.title[rw.titleTier - 1] : null;
              return (
                <div key={s.id} style={{ flex:1, background:'rgba(255,255,255,0.1)', borderRadius:12, padding:'10px 6px', textAlign:'center', cursor: isLoggedIn ? 'pointer' : 'default' }}
                  onClick={() => isLoggedIn && setScreen('report')}>
                  <div style={{ opacity: isLoggedIn && hasAny ? 1 : 0.4, filter: isLoggedIn && hasAny ? 'none' : 'grayscale(100%)' }}><BuddyPic src={buddyIcon} size={30} /></div>
                  <div style={{ fontFamily:"'Syne',system-ui", fontSize:11, fontWeight:700, color:'#fff', marginTop:3, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                    {isLoggedIn ? (titleName || 'Start!') : '—'}
                  </div>
                  <div style={{ fontSize:9, color:'rgba(255,255,255,0.5)' }}>{isLoggedIn ? s.short : 'sign in'}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div style={{ padding:'0 14px', marginTop:-20 }}>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:15, fontWeight:700, color:'#1B1440', margin:'28px 0 10px' }}>Pick a subject to practise</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:11 }}>
          {SUBJECTS.map((s, i) => {
            const avg  = avgForSubj(s.id);
            const sess = sessionHistory.filter(h=>(h.subject||'').toLowerCase()===s.id.toLowerCase()).length;
            const rw   = rewardState?.[s.id];
            const buddyIcon = rw?.hasAnyAnswer ? SUBJECT_REWARDS[s.id].icon[rw.buddyStage - 1] : null;
            return (
              <div key={s.id} className="subj-card" style={{ animationDelay:`${i * 60}ms`, borderTop:`4px solid ${s.color}` }} onClick={() => startSubject(s.id)}>
                {buddyIcon && isLoggedIn && (
                  <div style={{ position:'absolute', top:10, right:10, width:26, height:26, borderRadius:'50%', background:s.light, display:'flex', alignItems:'center', justifyContent:'center' }} title={`${SUBJECT_REWARDS[s.id].buddy[rw.buddyStage - 1]} — this week's buddy`}>
                    <BuddyPic src={buddyIcon} size={22} />
                  </div>
                )}
                <div style={{ width:46, height:46, borderRadius:12, background:s.color, display:'flex', alignItems:'center', justifyContent:'center', fontSize:22, marginBottom:10, color:'#fff', boxShadow:`0 6px 14px ${s.color}55` }}>{s.icon}</div>
                <div style={{ fontFamily:"'Syne',system-ui", fontSize:12, fontWeight:700, color:'#111', marginBottom:2, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{s.label}</div>
                <div style={{ fontSize:11, color:'#9ca3af', marginBottom:10 }}>adaptive · mixed topics</div>
                {avg !== null && isLoggedIn ? (
                  <>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                      <span style={{ fontSize:11, color:'#6b7280' }}>{sess} session{sess!==1?'s':''}</span>
                      <span style={{ fontSize:11, fontWeight:700, color:s.color }}>{avg}%</span>
                    </div>
                    <div style={{ background:'#f3f4f6', borderRadius:99, height:5 }}>
                      <div style={{ background:s.color, borderRadius:99, height:5, width:`${avg}%` }}/>
                    </div>
                  </>
                ) : sess > 0 && isLoggedIn ? (
                  <div style={{ fontSize:11, color:'#6b7280' }}>{sess} session{sess!==1?'s':''}</div>
                ) : (
                <div style={{ fontSize:11, color:'#9ca3af', fontStyle:'italic' }}>Tap to start!</div>
                )}
                <div style={{ position:'absolute', bottom:12, right:12, width:26, height:26, borderRadius:7, background:s.light, display:'flex', alignItems:'center', justifyContent:'center', color:s.color, fontWeight:800, fontSize:13 }}>→</div>
              </div>
            );
          })}
        </div>
        {!isLoggedIn && (
          <div style={{ background:'linear-gradient(135deg,#F2A93B,#F0654B)', borderRadius:14, padding:'14px 18px', color:'#1B1440', fontWeight:800, fontSize:13, cursor:'pointer', textAlign:'center', marginTop:14 }}
            onClick={() => setScreen('signup')}>
            📬 Register to save your progress →
          </div>
        )}
        <div style={{ display:'flex', gap:10, marginTop:12 }}>
          <button style={{ flex:1, background:'#fff', border:'1.5px solid #e5e7eb', color:'#1B1440', borderRadius:12, padding:'10px 8px', cursor:'pointer', fontFamily:'inherit', fontWeight:700, fontSize:13 }}
            onClick={() => setScreen('parent_signin')}>👨‍👩‍👧 Parent Login</button>
          <button style={{ flex:1, background:'#fff', border:'1.5px solid #e5e7eb', color:'#1B1440', borderRadius:12, padding:'10px 8px', cursor:'pointer', fontFamily:'inherit', fontWeight:700, fontSize:13 }}
            onClick={() => { window.location.href = 'https://primr-admin.vercel.app/'; }}>🏫 School Login</button>
        </div>
        <div style={{ height:20 }}/>
      </div>
    </div>
  );
}

// ─── SIGNUP DONE ────────────────────────────────────────────────────────────
function SignupDone({ setScreen, goHome }) {
  const { user } = useStore();
  const pin = user?.parentPin || '------';
  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,#059669,#0D9488)', padding:'32px 20px 48px', textAlign:'center' }}>
        <div style={{ fontSize:56, marginBottom:8 }}>🎉</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', marginBottom:6 }}>Welcome, {user?.name?.split(' ')[0]}!</div>
        <div style={{ color:'rgba(255,255,255,0.85)', fontSize:14 }}>Your account is ready. Here's something important:</div>
      </div>
      <div style={{ flex:1, padding:'24px 20px', background:'#fff', borderTopLeftRadius:22, borderTopRightRadius:22, marginTop:-18 }}>
        <div style={{ background:'#f0fdf4', border:'2px solid #86efac', borderRadius:16, padding:20, textAlign:'center', marginBottom:20 }}>
          <div style={{ fontSize:13, fontWeight:700, color:'#15803d', marginBottom:4 }}>🔑 Parent Access PIN</div>
          <div style={{ fontFamily:"'Syne',system-ui", fontSize:36, fontWeight:800, color:'#166534', letterSpacing:6, margin:'12px 0' }}>{pin}</div>
          <div style={{ fontSize:12, color:'#166534', lineHeight:1.6 }}>Share this with your parent so they can view your full progress report.</div>
          <div style={{ fontSize:11, color:'#15803d', marginTop:10, fontWeight:600, background:'#dcfce7', borderRadius:8, padding:'8px 12px' }}>
            ⚠ Your parent will set a private PIN on their first login.
          </div>
        </div>
        <button style={{ width:'100%', padding:12, border:'1.5px solid #86efac', borderRadius:12, background:'#f0fdf4', color:'#15803d', fontFamily:'inherit', fontWeight:700, fontSize:14, cursor:'pointer', marginBottom:14 }}
          onClick={() => { navigator.clipboard.writeText(pin).then(()=>showToast('PIN copied! 📋','#059669')).catch(()=>showToast(pin,'#059669')); }}>
          📋 Copy PIN
        </button>
        <button className="primary-btn" onClick={goHome}>Let's Start Learning! 🚀</button>
      </div>
    </div>
  );
}

// ─── KICKED OUT ─────────────────────────────────────────────────────────────
function KickedOutScreen({ setScreen, goHome, lost }) {
  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'32px 20px 48px', textAlign:'center' }}>
        <div style={{ fontSize:56, marginBottom:8 }}>📱</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', marginBottom:6 }}>
          Signed in elsewhere
        </div>
        <div style={{ color:'rgba(255,255,255,0.85)', fontSize:14, lineHeight:1.6 }}>
          Your account was signed in on another device. Only one login is allowed at a time.
        </div>
      </div>
      <div style={{ flex:1, padding:'24px 20px', background:'#fff', borderTopLeftRadius:22, borderTopRightRadius:22, marginTop:-18 }}>
        <div style={{ background:'#fef3c7', borderRadius:16, padding:20, marginBottom:20, textAlign:'center' }}>
          <div style={{ fontSize:13, fontWeight:700, color:'#92400e', marginBottom:4 }}>
            {lost ? "This practice couldn't be saved" : 'Your progress is saved'}
          </div>
          <div style={{ fontSize:13, color:'#6b7280', lineHeight:1.6 }}>
            {lost
              ? 'You signed in on another device, so the practice you just finished could not be saved. Your earlier progress is safe. Sign in again to continue.'
              : 'All your answers and progress have been saved. Sign in again to continue.'}
          </div>
        </div>
        <button style={{ width:'100%', padding:15, border:'none', borderRadius:13, background:'#4338ca', color:'#fff', fontFamily:'inherit', fontWeight:800, fontSize:15, cursor:'pointer', marginBottom:10 }}
          onClick={() => setScreen('signin')}>
          Sign In Again →
        </button>
        <button style={{ width:'100%', padding:13, border:'1.5px solid #e5e7eb', borderRadius:13, background:'#fff', color:'#374151', fontFamily:'inherit', fontWeight:700, fontSize:14, cursor:'pointer' }}
          onClick={goHome}>
          Go to Home
        </button>
      </div>
    </div>
  );
}

// ─── TRIAL EXPIRED ─────────────────────────────────────────────────────────
function TrialExpiredScreen({ setScreen, goHome }) {
  const { user } = useStore();
  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'32px 20px 48px', textAlign:'center' }}>
        <div style={{ fontSize:56, marginBottom:8 }}>⏰</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', marginBottom:6 }}>
          Your free trial has ended
        </div>
        <div style={{ color:'rgba(255,255,255,0.85)', fontSize:14, lineHeight:1.6 }}>
          You had 30 days of free access. Subscribe to continue your learning journey!
        </div>
      </div>
      <div style={{ flex:1, padding:'24px 20px', background:'#fff', borderTopLeftRadius:22, borderTopRightRadius:22, marginTop:-18 }}>
        <div style={{ background:'#f0effe', borderRadius:16, padding:20, marginBottom:16, textAlign:'center' }}>
          <div style={{ fontSize:32, marginBottom:8 }}>📊</div>
          <div style={{ fontSize:14, fontWeight:700, color:'#4338ca', marginBottom:4 }}>Your progress is safe!</div>
          <div style={{ fontSize:13, color:'#6b7280', lineHeight:1.6 }}>
            All your topic progress and session history is saved. Subscribe to continue from where you left off.
          </div>
        </div>
        <div style={{ background:'linear-gradient(135deg,#F2A93B,#F0654B)', borderRadius:16, padding:20, marginBottom:16, textAlign:'center' }}>
          <div style={{ fontSize:13, fontWeight:700, color:'rgba(27,20,64,0.75)', marginBottom:4 }}>PRIMR Premium</div>
          <div style={{ fontFamily:"'Syne',system-ui", fontSize:28, fontWeight:800, color:'#1B1440', marginBottom:4 }}>₹299 / month</div>
          <div style={{ fontSize:12, color:'rgba(27,20,64,0.7)', marginBottom:16 }}>Unlimited questions · All subjects · Progress tracking</div>
          <button style={{ width:'100%', padding:14, border:'none', borderRadius:12, background:'#1B1440', color:'#fff', fontFamily:'inherit', fontWeight:800, fontSize:15, cursor:'pointer' }}>
            Subscribe Now →
          </button>
        </div>
        <button style={{ width:'100%', padding:13, border:'1.5px solid #e5e7eb', borderRadius:13, background:'#fff', color:'#374151', fontFamily:'inherit', fontWeight:700, fontSize:14, cursor:'pointer' }}
          onClick={() => setScreen('report')}>
          📊 View My Progress
        </button>
      </div>
    </div>
  );
}

// ─── DAILY LIMIT ───────────────────────────────────────────────────────────
function DailyLimitScreen({ setScreen, goHome }) {
  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'32px 20px 48px', textAlign:'center' }}>
        <div style={{ fontSize:56, marginBottom:8 }}>🌙</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', marginBottom:6 }}>Great work today!</div>
        <div style={{ color:'rgba(255,255,255,0.85)', fontSize:14, lineHeight:1.6 }}>
          You have practised a lot today. Rest your brain and come back tomorrow for more.
        </div>
      </div>
      <div style={{ flex:1, padding:'24px 20px', background:'#fff', borderTopLeftRadius:22, borderTopRightRadius:22, marginTop:-18 }}>
        <div style={{ background:'#f0effe', borderRadius:16, padding:20, marginBottom:16, textAlign:'center' }}>
          <div style={{ fontSize:14, fontWeight:700, color:'#4338ca', marginBottom:4 }}>Your progress is saved</div>
          <div style={{ fontSize:13, color:'#6b7280', lineHeight:1.6 }}>See your buddies and strengths while you wait for tomorrow.</div>
        </div>
        <button className="primary-btn" onClick={() => setScreen('report')}>📊 See My Progress</button>
        <button className="secondary-btn" onClick={goHome}>Go to Home</button>
      </div>
    </div>
  );
}

// Shows **bold** markers in question text as real bold (used by "bold sentence" questions)
function RichText({ text }) {
  const parts = String(text == null ? '' : text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.length > 4 && p.startsWith('**') && p.endsWith('**')
      ? <strong key={i}>{p.slice(2, -2)}</strong>
      : <span key={i}>{p}</span>
  );
}

// ─── PRACTICE ──────────────────────────────────────────────────────────────
// Questions come from the server, a few at a time. The screen keeps a small
// buffer ahead of the student, remembers answers until the server has them,
// and keeps trying quietly when the connection is weak.
function PracticeScreen({ setScreen, subject, subj, onEnd, onLoginRequired }) {
  const { isTrialExpired, guestStatus } = useStore();

  const [current,   setCurrent]   = useState(null);
  const [selected,  setSelected]  = useState(null);
  const [answered,  setAnswered]  = useState(false);
  const [isLate,    setIsLate]    = useState(false);
  const [timer,     setTimer]     = useState(60);
  const [timerMax,  setTimerMax]  = useState(60);
  const [qCount,    setQCount]    = useState(0);
  const [, setTick]               = useState(0);        // re-draw when the client changes
  const [notice,    setNotice]    = useState('');       // message instead of a question
  const timerRef   = useRef(null);
  const clientRef  = useRef(null);
  const currentRef = useRef(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    const st = useStore.getState();
    const auth = st.isLoggedIn && st.user?.supabaseId
      ? { kind: 'student', studentId: st.user.supabaseId, token: st.sessionToken }
      : { kind: 'guest' };
    const c = new PracticeClient({
      subject, auth,
      guestApi: {
        get:      () => useStore.getState().guest,
        create:   () => useStore.getState().createGuest(),
        reset:    () => useStore.getState().resetGuest(),
        softSeen: () => !!useStore.getState().softPromptSeen[subject],
      },
      onChange: () => setTick(t => t + 1),
      onUnlock: (msg) => showLevelUpToast(msg),
      onGuest:  (g) => useStore.getState().syncGuestCounts(subject, g.answered),
    });
    clientRef.current = c;
    c.start();
    return () => { c.destroy(); clearInterval(timerRef.current); };
  }, []);

  // when a question is wanted and the buffer was empty, try again as soon as something arrives
  useEffect(() => {
    if (!currentRef.current && clientRef.current && !leavingRef.current) loadNext();
  });

  function setQuestion(res) {
    currentRef.current = res;
    setCurrent(res);
  }

  async function leaveTo(target, extra) {
    // hand over the last answers, then go
    if (leavingRef.current) return;
    leavingRef.current = true;
    clearInterval(timerRef.current);
    const c = clientRef.current;
    const r = await c.finish();
    const level = c.lastLevel;
    const answeredNow = c.answered;
    if (target === 'end') {
      onEnd({ subject, questionsAnswered: answeredNow, subj, level, saved: r.saved, replaced: r.replaced, lost: r.lost,
              skipEndScreen: answeredNow === 0, ...extra });
      return;
    }
    if (r.replaced) { onEnd({ subject, questionsAnswered: answeredNow, subj, level, replaced: true, lost: r.lost }); return; }
    if (answeredNow > 0) await useStore.getState().endSession(subject, answeredNow, level);
    else useStore.getState().endSession(subject, 0, level);
    if (target === 'login_hard') onLoginRequired(true);
    else if (target === 'login_soft') onLoginRequired(false);
    else setScreen(target);
  }

  function loadNext() {
    const c = clientRef.current;
    if (!c || leavingRef.current) return;

    // trial over?
    if (isTrialExpired && isTrialExpired()) { leaveTo('trial_expired'); return; }

    // guest limits (the server enforces the hard limit too)
    const status = guestStatus ? guestStatus(subject) : 'ok';
    if (status === 'hard') { leaveTo('login_hard'); return; }
    if (status === 'soft') { leaveTo('login_soft'); return; }

    const q = c.take();
    if (!q) {
      // nothing ready: either still on the way, or the server said there is no more for now
      setQuestion(null);
      if (c.terminal === 'replaced')          { leaveTo('end', { replaced: true }); return; }
      if (c.terminal === 'trial_ended')       { leaveTo('trial_expired'); return; }
      if (c.terminal === 'daily_limit')       { leaveTo('daily_limit'); return; }
      if (c.terminal === 'guest_limit')       { leaveTo('login_hard'); return; }
      if (c.terminal === 'no_questions' || c.terminal === 'error') {
        setNotice(c.answered > 0
          ? 'You have seen everything we have for now. Great work! Come back soon for more.'
          : 'We could not find a question for you right now. Please try again in a little while.');
      }
      return;
    }

    const { shown } = getTimers(subject, q.category || '', q.difficulty || 'easy');
    setNotice('');
    setQuestion({ question: q });
    setSelected(null);
    setAnswered(false);
    setIsLate(false);
    setTimer(shown);
    setTimerMax(shown);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimer(prev => {
        if (prev <= 1) { clearInterval(timerRef.current); setIsLate(true); return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  function handleAnswer(opt) {
    if (answered) return;
    clearInterval(timerRef.current);

    const q    = current.question;
    const opts = q.opts || [q.option_a, q.option_b, q.option_c, q.option_d];

    // Convert letter answer (A/B/C/D) to actual option text
    const rawAns  = q.ans || q.answer || '';
    const ansText = rawAns.length === 1 && 'ABCD'.includes(rawAns.toUpperCase())
      ? opts['ABCD'.indexOf(rawAns.toUpperCase())]
      : rawAns;

    const correct  = opt === ansText;
    const diff     = q.difficulty || 'easy';
    const category = q.category   || '';

    const { mastery } = getTimers(subject, category, diff);
    const timeTaken   = timerMax - timer;
    const late        = mastery !== null ? (timeTaken > mastery || timer <= 0) : false;

    const answerGivenLetter = 'ABCD'[opts.indexOf(opt)];

    setSelected(opt);
    setAnswered(true);
    setIsLate(late);

    // The server works out the score from the answer; the phone only remembers it until it is sent
    clientRef.current.answer(q, answerGivenLetter, timeTaken, correct);
    useStore.getState().recordLocalAnswer(subject, correct);
    setQCount(c => c + 1);

    showToast(correct
      ? OK_MSGS[Math.floor(Math.random() * OK_MSGS.length)]
      : WRONG_MSGS[Math.floor(Math.random() * WRONG_MSGS.length)]
    );
  }

  function handlePracticeLater() { leaveTo('end'); }

  const client = clientRef.current;

  if (notice) return (
    <div style={{ minHeight:'100dvh', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16, padding:24, textAlign:'center' }}>
      <div style={{ fontSize:44 }}>🎉</div>
      <div style={{ color:'#374151', fontWeight:700, lineHeight:1.6 }}>{notice}</div>
      <button className="primary-btn" style={{ maxWidth:260 }} onClick={handlePracticeLater}>Done</button>
    </div>
  );

  if (!current) return (
    <div style={{ minHeight:'100dvh', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16, padding:24, textAlign:'center' }}>
      {client?.waiting ? (
        <>
          <div style={{ fontSize:40 }}>📶</div>
          <div style={{ color:'#374151', fontWeight:800, fontSize:16 }}>Waiting for connection…</div>
          <div style={{ color:'#6b7280', fontWeight:600, fontSize:13, lineHeight:1.6, maxWidth:300 }}>
            Your answers are safe. We will carry on as soon as the internet is back.
          </div>
          <button className="secondary-btn" style={{ maxWidth:220 }} onClick={() => client.retryNow()}>Try now</button>
          <button style={{ background:'none', border:'none', color:'#6b7280', fontFamily:'inherit', fontWeight:700, fontSize:13, cursor:'pointer' }} onClick={handlePracticeLater}>Practice Later</button>
        </>
      ) : (
        <>
          <div className="spinner"/>
          <div style={{ color:'#6b7280', fontWeight:600 }}>Getting your questions…</div>
        </>
      )}
    </div>
  );

  const q         = current.question;
  const opts      = q.opts || [q.option_a, q.option_b, q.option_c, q.option_d];
  const rawAnswer = q.ans || q.answer || '';
  // Convert letter answer (A/B/C/D) to actual option text for display
  const ans = rawAnswer.length === 1 && 'ABCD'.includes(rawAnswer.toUpperCase())
    ? opts['ABCD'.indexOf(rawAnswer.toUpperCase())]
    : rawAnswer;
  const pct       = Math.max(0, Math.round((timer / timerMax) * 100));
  const diffLabel = q.difficulty ? q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1) : 'Easy';

  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:subj?.color || '#4338ca', padding:'14px 16px' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
          <button className="back-btn" onClick={handlePracticeLater}>Practice Later</button>
          <div style={{ flex:1, textAlign:'center', fontSize:12, color:'rgba(255,255,255,0.85)', fontWeight:600 }}>
            {subj?.short} · {qCount} answered{client?.waiting ? ' · 📶 reconnecting' : ''}
          </div>
          <span style={{ fontSize:18 }}>{subj?.icon}</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ flex:1, background:'rgba(255,255,255,0.25)', borderRadius:99, height:6, overflow:'hidden' }}>
            <div style={{ background:'#fff', borderRadius:99, height:6, width:`${pct}%`, transition:'width 1s linear', animation:timer===0?'pulse 1s ease-in-out infinite':'none' }}/>
          </div>
          <div style={{ fontSize:13, fontWeight:700, color:timer<=15&&timer>0?'#fbbf24':timer===0?'#fca5a5':'#fff', minWidth:36, textAlign:'right' }}>
            {timer === 0 ? '⏰' : fmt(timer)}
          </div>
        </div>
        {timer === 0 && !answered && (
          <div style={{ fontSize:11, color:'rgba(255,255,255,0.8)', marginTop:4, textAlign:'center' }}>Time's up — but you can still answer! ⏰</div>
        )}
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:'16px 14px 100px' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:13 }}>
          <span style={{ fontSize:11, color:'#9ca3af', fontWeight:600 }}>{tl(q.topic || '')}</span>
          <span style={{ fontSize:11, fontWeight:700, background:subj?.light, color:subj?.color, borderRadius:99, padding:'3px 11px' }}>{diffLabel}</span>
        </div>
        <div className="q-card"><RichText text={q.q || q.question} /></div>
        <div style={{ display:'flex', flexDirection:'column', gap:10, marginBottom:14 }}>
          {opts.map((opt, i) => {
            const isCorrect = opt === ans;
            const isSel     = opt === selected;
            let bg='#fff', border='1.5px solid #e5e7eb', color='#111', bBg='#f3f4f6', bColor='#6b7280';
            if (answered) {
              if (isCorrect)  { bg='#dcfce7'; border='2px solid #16a34a'; color='#15803d'; bBg='#16a34a'; bColor='#fff'; }
              else if (isSel) { bg='#fee2e2'; border='2px solid #dc2626'; color='#dc2626'; bBg='#dc2626'; bColor='#fff'; }
            } else if (isSel) { bg=subj?.light; border=`2px solid ${subj?.color}`; color=subj?.color; }
            return (
              <button key={i} className="opt-btn" disabled={answered} onClick={() => handleAnswer(opt)}
                style={{ background:bg, border, color, cursor:answered?'default':'pointer' }}>
                <span style={{ width:27, height:27, borderRadius:7, background:bBg, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color:bColor, flexShrink:0 }}>
                  {answered && isCorrect ? '✓' : answered && isSel && !isCorrect ? '✗' : 'ABCD'[i]}
                </span>
                {opt}
              </button>
            );
          })}
        </div>
        {answered && (
          <>
            <div style={{ borderRadius:13, padding:14, background:selected===ans?'#dcfce7':'#fee2e2', display:'flex', gap:9, alignItems:'flex-start', marginBottom:12 }}>
              <span style={{ fontSize:18 }}>{selected===ans?'🎉':'💡'}</span>
              <div>
                <div style={{ fontWeight:700, fontSize:14, color:selected===ans?'#15803d':'#dc2626' }}>
                  {selected===ans ? (isLate ? 'Correct! (Take your time next time ⏱)' : 'Correct!') : `Answer: ${ans}`}
                </div>
                {(q.exp || q.explanation) && <div style={{ fontSize:12, color:'#4b5563', marginTop:3, lineHeight:1.5 }}><RichText text={q.exp || q.explanation} /></div>}
              </div>
            </div>
            <button className="primary-btn" style={{ background:subj?.color }} onClick={loadNext}>Next Question →</button>
            <button onClick={async () => {
              const qId = q.id;
              if (!qId) return;
              try {
                const { reportQuestion } = await import('./lib/supabase_sync');
                const st = useStore.getState();
                const res = await reportQuestion(qId, st.user?.supabaseId, st.sessionToken, 'student_report');
                if (!res?.success) throw new Error(res?.error || 'report failed');
                clientRef.current.drop(qId);
                showToast('Question reported — thank you! 👍', '#6b7280');
                loadNext();
              } catch(e) {
                showToast('Could not report — try again', '#dc2626');
              }
            }} style={{ width:'100%', padding:'8px 0', border:'none', background:'none', color:'#9ca3af', fontFamily:'inherit', fontSize:12, cursor:'pointer', marginTop:4 }}>
              ⚠️ Report this question
            </button>
          </>
        )}
      </div>
      {!answered && (
        <div style={{ position:'fixed', bottom:20, left:0, right:0, display:'flex', justifyContent:'center' }}>
          <button onClick={handlePracticeLater} style={{ background:'rgba(30,27,75,0.9)', color:'#fff', border:'none', borderRadius:99, padding:'12px 28px', fontFamily:'inherit', fontWeight:700, fontSize:14, cursor:'pointer' }}>
            Practice Later →
          </button>
        </div>
      )}
    </div>
  );
}

// ─── SESSION END ────────────────────────────────────────────────────────────
function SessionEndScreen({ setScreen, result, subj, startSubject, goHome }) {
  const { topicRecords, gift } = useStore();
  if (!result) { goHome(); return null; }
  const { subject, questionsAnswered } = result;
  const msg = sessionEndMessage(topicRecords, subject, questionsAnswered);
  const bc  = result.buddyChange;
  const br  = SUBJECT_REWARDS[subject];
  return (
    <div style={{ minHeight:'100dvh', background:'#f0effe', padding:'32px 16px 40px', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
      {bc && br && (
        <div className="info-card" style={{ maxWidth:420, width:'100%', textAlign:'center', marginBottom:16, background:'linear-gradient(135deg,#FFF7DD,#FFE9A8)', border:'2px solid #F2A93B' }}>
          <BuddyPic src={br.icon[bc.to - 1]} size={84} />
          <div style={{ fontFamily:"'Syne',system-ui", fontSize:17, fontWeight:800, color:'#92400E', margin:'8px 0 4px' }}>
            {bc.from === 0 ? `Your ${br.buddy[0]} has arrived! 🎉` : `Your ${br.buddy[bc.from - 1]} grew into a ${br.buddy[bc.to - 1]}! 🎉`}
          </div>
          <div style={{ fontSize:12.5, color:'#92400E', lineHeight:1.5 }}>
            {bc.from === 0 ? 'Practise through the week to help it grow.' : bc.to >= 3 ? 'Fully grown this week. Amazing work!' : 'Keep going to help it grow even more.'}
          </div>
          {bc.to >= 3 && gift?.paid && (
            <div style={{ fontSize:12.5, color:'#92400E', fontWeight:700, marginTop:6 }}>Top buddy! It is added to your gift count when the week ends. 🎁</div>
          )}
        </div>
      )}
      <div className="info-card" style={{ maxWidth:420, width:'100%', textAlign:'center', marginBottom:16 }}>
        <div style={{ fontSize:64, marginBottom:12 }}>🌟</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:22, fontWeight:800, color:'#111', marginBottom:10 }}>{msg.main}</div>
        <div style={{ background:subj?.light||'#EEF2FF', borderRadius:14, padding:'14px 16px', color:subj?.color||'#4338ca', fontSize:14, fontWeight:600, lineHeight:1.6, marginBottom:20 }}>{msg.hint}</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
          {[['q', questionsAnswered, 'questions answered'],['s', subj?.short, 'subject practised']].map(([k,v,l], i) => (
            <div key={k} style={{ background:'#f8f7ff', borderRadius:11, padding:'14px 8px' }}>
              <div style={{ fontFamily:"'Syne',system-ui", fontSize:i===0?24:20, fontWeight:800, color:subj?.color||'#4338ca' }}>{v}</div>
              <div style={{ fontSize:11, color:'#6b7280', marginTop:2 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:10, width:'100%', maxWidth:420 }}>
        <button className="primary-btn" style={{ background:subj?.color||'#4338ca' }} onClick={() => startSubject(subject)}>Keep Practising! 🚀</button>
        <button className="secondary-btn" onClick={goHome}>Choose Another Subject</button>
        <button className="secondary-btn" onClick={() => setScreen('report')}>📊 See My Progress</button>
      </div>
    </div>
  );
}

// ─── STUDENT REPORT ─────────────────────────────────────────────────────────
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WEEK_DAYS = ['1–7', '8–14', '15–21', '22–end'];
const stageFromStars = (stars) => (stars >= 5 ? 3 : stars >= 4 ? 2 : 1);

function StudentReport({ setScreen, goHome }) {
  const { topicRecords, sessionHistory, user, rewardState, sessionToken, gift } = useStore();
  const [hist, setHist]       = useState(null);   // buddy history from the server
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let live = true;
    if (user?.supabaseId && sessionToken) {
      fetchBuddyHistory(user.supabaseId, sessionToken).then(h => { if (live && h.ok) setHist(h); });
    }
    return () => { live = false; };
  }, [user?.supabaseId, sessionToken]);

  // group the weekly rows into one line per week
  const weekRows = [];
  (hist?.weeks || []).forEach(r => {
    const key = `${r.month}-${r.week}`;
    let row = weekRows.find(x => x.key === key);
    if (!row) {
      const [y, m] = r.month.split('-');
      row = { key, label: `${MONTHS[Number(m) - 1]} ${WEEK_DAYS[r.week - 1] || ''}, ${y}`, items: {} };
      weekRows.push(row);
    }
    row.items[r.subject] = r.stars;
  });
  return (
    <div style={{ minHeight:'100dvh' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'20px 18px 40px' }}>
        <button className="back-btn" onClick={goHome}>← Back</button>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', margin:'14px 0 4px' }}>⭐ My Strengths</div>
        <div style={{ color:'rgba(255,255,255,0.7)', fontSize:13 }}>{user?.name||'Learning Champion'} · {sessionHistory.length} sessions</div>
      </div>
      <div style={{ padding:'10px 16px 40px', marginTop:-12 }}>

        {gift && (
          <div className="info-card" style={{ marginTop:14, display:'flex', alignItems:'center', justifyContent:'space-between', gap:10 }}>
            <div>
              <div style={{ fontWeight:800, color:'#1B1440', fontSize:14 }}>🎁 Gift count: {gift.balance} buddies</div>
              <div style={{ fontSize:12, color:'#6b7280', marginTop:2 }}>{gift.paid ? 'Top buddies add up towards a real gift.' : 'Subscribe to start collecting.'}</div>
            </div>
            <button className="secondary-btn" style={{ width:'auto', padding:'8px 14px' }} onClick={() => setScreen('gift')}>View gifts</button>
          </div>
        )}
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:15, fontWeight:700, color:'#1B1440', margin:'14px 0 10px' }}>🏆 Buddies & Badges</div>
        {SUBJECTS.map(subj => {
          const rw = rewardState?.[subj.id];
          const rewards = SUBJECT_REWARDS[subj.id];
          const hasAny = rw?.hasAnyAnswer;
          const buddyStage = hasAny ? rw.buddyStage : 1;
          const weeklyPct = hasAny ? Math.round(((rw.metricStarSum - 6) / 9) * 100) : 0;
          const monthlyPct = hasAny ? Math.round(((rw.monthlyTotal - 12) / 8) * 100) : 0;
          const titleTier = hasAny ? rw.titleTier : 1;
          const nudge = buddyNudgeMessage(subj.id, rw);

          return (
            <div key={subj.id} className="info-card" style={{ marginBottom:14 }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
                <div style={{ width:38, height:38, borderRadius:10, background:subj.color, display:'flex', alignItems:'center', justifyContent:'center', fontSize:17, color:'#fff' }}>{subj.icon}</div>
                <div style={{ fontFamily:"'Syne',system-ui", fontWeight:700, fontSize:14, color:'#111', flex:1 }}>{subj.label}</div>
                {hist && (
                  <div style={{ fontSize:10.5, fontWeight:800, background:'#FEF3C7', color:'#92400E', padding:'5px 10px', borderRadius:20 }}
                       title="Weeks when this buddy was fully grown">
                    🏅 {hist.topBySubject?.[subj.id] || 0} fully grown
                  </div>
                )}
              </div>

              {/* Buddy evolution row — achieved stages shown in gold, locked stages greyed out */}
              <div style={{ display:'flex', justifyContent:'space-around', marginBottom:10 }}>
                {rewards.buddy.map((name, idx) => {
                  const stageNum = idx + 1;
                  const reached  = hasAny && stageNum <= buddyStage;
                  const current  = hasAny && stageNum === buddyStage;
                  return (
                    <div key={name} style={{ textAlign:'center', opacity: reached ? 1 : 0.4, transition:'opacity 0.6s ease' }}>
                      <div style={{
                        width:52, height:52, borderRadius:'50%', margin:'0 auto',
                        display:'flex', alignItems:'center', justifyContent:'center',
                        background: reached ? 'linear-gradient(135deg,#FFE9A8,#F2A93B)' : '#e5e7eb',
                        border: reached ? '2px solid #E8940F' : '2px solid #d1d5db',
                        boxShadow: reached ? '0 4px 12px rgba(242,169,59,0.45)' : 'none',
                        transition:'background 0.6s ease, box-shadow 0.6s ease, border 0.6s ease',
                      }}>
                        <div style={{ filter: reached ? 'none' : 'grayscale(100%)', transition:'filter 0.6s ease' }}><BuddyPic src={rewards.icon[idx]} size={42} /></div>
                      </div>
                      <div style={{ fontSize:10, fontWeight:700, color: reached ? '#B8760A' : '#9ca3af', marginTop:4 }}>{name}{reached && ' 🏅'}</div>
                    </div>
                  );
                })}
              </div>

              {/* This week's progress toward next buddy stage */}
              <div style={{ background:'#f3f4f6', borderRadius:99, height:6, marginBottom:6, overflow:'hidden' }}>
                <div style={{ background:subj.color, borderRadius:99, height:6, width:`${Math.max(4,weeklyPct)}%`, transition:'width 0.8s ease' }}/>
              </div>
              <div style={{ fontSize:11.5, color:'#6b7280', marginBottom:12, lineHeight:1.5 }}>{nudge}</div>

              {/* Monthly title */}
              <div style={{ borderTop:'1px solid #f0f0f0', paddingTop:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                  <div>
                    <div style={{ fontSize:10, color:'#9ca3af', marginBottom:1 }}>This month</div>
                    <div style={{ fontFamily:"'Syne',system-ui", fontWeight:800, color:subj.color, fontSize:15 }}>
                      {hasAny ? rewards.title[titleTier - 1] : rewards.title[0]}
                    </div>
                  </div>
                  {rw?.tournamentQualified && (
                    <div style={{ fontSize:10.5, fontWeight:800, background:'#FEF3C7', color:'#92400E', padding:'5px 10px', borderRadius:20 }}>🏆 Tournament!</div>
                  )}
                </div>
                <div style={{ display:'flex', gap:4 }}>
                  {rewards.title.map((t, idx) => (
                    <div key={t} style={{ flex:1, height:4, borderRadius:99, background: (hasAny && idx < titleTier) ? subj.color : '#e5e7eb' }}/>
                  ))}
                </div>
              </div>
            </div>
          );
        })}

        {/* Buddy history: the buddy earned in each past week */}
        {hist && weekRows.length > 0 && (
          <div className="info-card" style={{ marginBottom:14 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ fontFamily:"'Syne',system-ui", fontSize:14, fontWeight:700, color:'#111' }}>📅 Buddy history</div>
              <div style={{ fontSize:11, color:'#92400E', fontWeight:700 }}>🏅 {hist.topTotal} fully grown so far</div>
            </div>
            {(showAll ? weekRows : weekRows.slice(0, 6)).map(row => (
              <div key={row.key} style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 0', borderTop:'1px solid #f3f4f6' }}>
                <div style={{ fontSize:11, color:'#6b7280', width:78, flexShrink:0, lineHeight:1.3 }}>{row.label}</div>
                <div style={{ display:'flex', flex:1, justifyContent:'space-around' }}>
                  {SUBJECTS.map(s => {
                    const stars = row.items[s.id];
                    return (
                      <div key={s.id} style={{ width:44, textAlign:'center', opacity: stars ? 1 : 0.18 }}>
                        {stars
                          ? <BuddyPic src={SUBJECT_REWARDS[s.id].icon[stageFromStars(stars) - 1]} size={30} />
                          : <div style={{ height:30, lineHeight:'30px', color:'#9ca3af' }}>–</div>}
                        <div style={{ fontSize:9, color:'#9ca3af' }}>{s.short}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {weekRows.length > 6 && (
              <button className="secondary-btn" style={{ marginTop:8, padding:'8px 0', fontSize:12 }} onClick={() => setShowAll(v => !v)}>
                {showAll ? 'Show fewer' : 'Show all weeks'}
              </button>
            )}
          </div>
        )}

        <div style={{ fontFamily:"'Syne',system-ui", fontSize:15, fontWeight:700, color:'#1B1440', margin:'22px 0 10px' }}>Your Strengths</div>
        {SUBJECTS.map(subj => {
          const sum = strengthSummary(topicRecords, subj.id);
          const sc  = sessionHistory.filter(h => (h.subject||'').toLowerCase() === subj.id.toLowerCase()).length;
          return (
            <div key={subj.id} className="info-card" style={{ marginBottom:12 }}>
              <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:sum?12:0 }}>
                <div style={{ width:44, height:44, borderRadius:11, background:subj.light, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}>{subj.icon}</div>
                <div style={{ flex:1 }}>
                  <div style={{ fontFamily:"'Syne',system-ui", fontSize:14, fontWeight:700, color:'#111' }}>{subj.label}</div>
                  <div style={{ fontSize:11, color:'#9ca3af' }}>{sc} session{sc!==1?'s':''}</div>
                </div>
              </div>
              {sum
                ? <div style={{ background:subj.light, borderRadius:10, padding:'10px 14px', fontSize:13, color:subj.color, fontWeight:600, lineHeight:1.5 }}>{sum}</div>
                : <div style={{ fontSize:12, color:'#9ca3af', fontStyle:'italic' }}>Start practising to unlock your strengths! 💪</div>
              }
            </div>
          );
        })}
        <div className="info-card" style={{ textAlign:'center' }}>
          <div style={{ fontSize:32, marginBottom:8 }}>💪</div>
          <div style={{ fontFamily:"'Syne',system-ui", fontSize:15, fontWeight:700, color:'#111', marginBottom:6 }}>Keep Going!</div>
          <div style={{ fontSize:13, color:'#6b7280', lineHeight:1.5 }}>Every question makes you smarter. The more you practise, the better we understand your strengths!</div>
        </div>
      </div>
    </div>
  );
}

// ─── PARENT CHANGE PIN ──────────────────────────────────────────────────────
function ParentChangePin({ setScreen, goHome }) {
  const { user } = useStore();
  const [newPin,  setNewPin]  = useState('');
  const [confPin, setConfPin] = useState('');
  const [err,     setErr]     = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setErr('');
    if (newPin.length < 6)  { setErr('Please enter a full 6-digit PIN.'); return; }
    if (confPin.length < 6) { setErr('Please confirm your PIN.'); return; }
    if (newPin !== confPin) { setErr('PINs do not match.'); return; }
    const s = useStore.getState();
    const { changeParentPin } = await import('./lib/supabase_sync');
    const res = await changeParentPin(s.user?.supabaseId, s.sessionToken, newPin);
    if (!res.success) { setErr('Could not save the PIN. Check your internet and try again.'); return; }
    // The PIN is stored scrambled on the server; never keep it in the browser
    useStore.setState({ user: { ...s.user, parentPin: undefined, parentPinChanged: true } });
    showToast('PIN set successfully! 🔒', '#059669');
    setScreen('parent_dash');
  }

  return (
    <div style={{ minHeight:'100dvh', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'28px 20px 44px', textAlign:'center' }}>
        {user?.parentPinChanged && <div style={{ textAlign:'left' }}><button className="back-btn" onClick={() => setScreen('parent_dash')}>← Back</button></div>}
        <div style={{ fontSize:44, marginBottom:8 }}>🔑</div>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:22, fontWeight:800, color:'#fff', marginBottom:6 }}>Set Your Private PIN</div>
        <div style={{ color:'rgba(255,255,255,0.75)', fontSize:13, lineHeight:1.6 }}>Create a 6-digit PIN only you will know.</div>
      </div>
      <div style={{ flex:1, padding:'24px 20px', background:'#fff', borderTopLeftRadius:22, borderTopRightRadius:22, marginTop:-18 }}>
        <form onSubmit={handleSave} style={{ display:'flex', flexDirection:'column' }}>
          <label className="lbl">Choose your new PIN:</label>
          <input className="field" type="tel" maxLength={6} value={newPin}
            onChange={e=>setNewPin(e.target.value.replace(/\D/,'').slice(0,6))}
            placeholder="••••••" style={{ letterSpacing:8, fontSize:22, textAlign:'center' }}/>
          <label className="lbl">Confirm your new PIN:</label>
          <input className="field" type="tel" maxLength={6} value={confPin}
            onChange={e=>setConfPin(e.target.value.replace(/\D/,'').slice(0,6))}
            placeholder="••••••" style={{ letterSpacing:8, fontSize:22, textAlign:'center' }}/>
          {err && <div className="error-box">{err}</div>}
          <div style={{ background:'#EEF2FF', borderRadius:12, padding:'12px 14px', marginBottom:16, fontSize:12, color:'#4338ca', fontWeight:600, lineHeight:1.6 }}>
            ⚠ Once set, the student's original PIN will stop working.
          </div>
          <button type="submit" className="primary-btn">Set PIN & Enter Dashboard →</button>
        </form>
      </div>
    </div>
  );
}

// ─── PARENT DASHBOARD ───────────────────────────────────────────────────────
function ParentDashboard({ setScreen, goHome }) {
  const { progressTopics, sessionHistory, user } = useStore();
  return (
    <div style={{ minHeight:'100dvh' }}>
      <div style={{ background:'linear-gradient(135deg,#1e1b4b,#4338ca)', padding:'20px 18px 40px' }}>
        <button className="back-btn" onClick={goHome}>← Home</button>
        <div style={{ fontFamily:"'Syne',system-ui", fontSize:24, fontWeight:800, color:'#fff', margin:'14px 0 4px' }}>📊 Full Report Card</div>
        <div style={{ color:'rgba(255,255,255,0.7)', fontSize:13 }}>
          {user?.name||'Student'} · {user?.grade||'—'} · {sessionHistory.length} sessions
        </div>
        <button style={{ marginTop:12, background:'rgba(255,255,255,0.15)', border:'none', color:'rgba(255,255,255,0.85)', borderRadius:8, padding:'6px 14px', cursor:'pointer', fontFamily:'inherit', fontWeight:600, fontSize:12 }}
          onClick={() => setScreen('parent_pin')}>🔑 Change PIN</button>
      </div>
      <div style={{ padding:'10px 16px 40px', marginTop:-12 }}>
        {SUBJECTS.map(subj => {
          const breakdown = topicBreakdown(progressTopics, subj.id);
          const sessCount = sessionHistory.filter(s => (s.subject||'').toLowerCase() === subj.id.toLowerCase()).length;
          const scores    = breakdown.filter(t => t.score !== null).map(t => t.score);
          const oa        = scores.length ? Math.round(scores.reduce((a,b)=>a+b,0)/scores.length) : null;
          const oaColor   = oa===null?'#d1d5db':oa>=70?'#16a34a':oa>=50?'#d97706':'#dc2626';
          const byLevel   = {};
          for (const t of breakdown) {
            if (!byLevel[t.levelLabel]) byLevel[t.levelLabel] = [];
            byLevel[t.levelLabel].push(t);
          }
          return (
            <div key={subj.id} className="info-card" style={{ marginBottom:14 }}>
              <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:14 }}>
                <div style={{ width:44, height:44, borderRadius:11, background:subj.light, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}>{subj.icon}</div>
                <div style={{ flex:1 }}>
                  <div style={{ fontFamily:"'Syne',system-ui", fontSize:14, fontWeight:700, color:'#111' }}>{subj.label}</div>
                  <div style={{ fontSize:11, color:'#9ca3af' }}>{sessCount} sessions</div>
                </div>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontFamily:"'Syne',system-ui", fontSize:22, fontWeight:800, color:oaColor }}>{oa===null?'—':`${oa}%`}</div>
                  <div style={{ fontSize:10, color:'#9ca3af' }}>overall</div>
                </div>
              </div>
              {breakdown.length > 0 ? (
                <>
                  {Object.entries(byLevel).map(([lvlLabel, topics]) => (
                    <div key={lvlLabel} style={{ marginBottom:12 }}>
                      <div style={{ fontSize:11, fontWeight:700, color:'#6b7280', textTransform:'uppercase', letterSpacing:1, marginBottom:6, padding:'4px 8px', background:'#f3f4f6', borderRadius:6 }}>
                        {lvlLabel}
                      </div>
                      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                        {topics.map(t => (
                          <div key={t.topic} style={{ display:'flex', alignItems:'center', gap:8 }}>
                            <span style={{ fontSize:11, color:'#6b7280', width:110, flexShrink:0 }}>{t.label}</span>
                            <div style={{ flex:1, background:'#f3f4f6', borderRadius:99, height:7 }}>
                              <div style={{ background:t.needsWork?'#ef4444':subj.color, borderRadius:99, height:7, width:`${t.score||0}%` }}/>
                            </div>
                            <span style={{ fontSize:11, fontWeight:700, color:t.needsWork?'#dc2626':subj.color, width:34, textAlign:'right' }}>
                              {t.score===null?'—':`${t.score}%`}
                            </span>
                            <span style={{ fontSize:10, background:t.needsWork?'#fee2e2':subj.light, color:t.needsWork?'#dc2626':subj.color, borderRadius:99, padding:'2px 7px', fontWeight:700, minWidth:44, textAlign:'center' }}>
                              {t.mastered?'⭐ Done':t.needsWork?'⚠ Weak':['Easy','Med','Hard'][t.diffLevel]}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {breakdown.filter(t=>t.needsWork).length > 0
                    ? <div style={{ background:'#fef3c7', borderRadius:10, padding:'10px 14px', fontSize:13, color:'#92400e', fontWeight:600 }}>
                        ⚠ Needs attention: {breakdown.filter(t=>t.needsWork).map(t=>t.label).join(', ')}
                      </div>
                    : <div style={{ background:'#dcfce7', borderRadius:10, padding:'10px 14px', fontSize:13, color:'#15803d', fontWeight:600 }}>
                        ✅ All topics looking strong!
                      </div>
                  }
                </>
              ) : (
                <div style={{ fontSize:12, color:'#9ca3af', fontStyle:'italic' }}>No sessions yet for this subject.</div>
              )}
            </div>
          );
        })}
        {sessionHistory.length > 0 && (
          <div className="info-card">
            <div style={{ fontFamily:"'Syne',system-ui", fontSize:14, fontWeight:700, color:'#111', marginBottom:12 }}>Recent Sessions</div>
            {sessionHistory.slice(0, 10).map((s, i, arr) => {
              const sub = SUBJECTS.find(sub => sub.id === s.subject);
              return (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:10, paddingBottom:8, marginBottom:8, borderBottom:i<arr.length-1?'1px solid #f3f4f6':'none' }}>
                  <span style={{ fontSize:16 }}>{sub?.icon||'📚'}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:600, color:'#111' }}>{sub?.label||s.subject}</div>
                    <div style={{ fontSize:11, color:'#9ca3af' }}>{new Date(s.date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</div>
                  </div>
                  <div style={{ fontSize:13, fontWeight:700, color:'#4338ca' }}>{s.questionsAnswered} Qs</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
