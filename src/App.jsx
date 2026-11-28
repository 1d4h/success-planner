import React, { useState, useEffect, useRef } from 'react';
import { Sun, Moon, TrendingUp, Sparkles, UserCheck, Gift, Crown, LogOut, Award, Globe, Bell, BellOff } from 'lucide-react';
import MorningRoutine from './components/MorningRoutine';
import EveningRoutine from './components/EveningRoutine';
import GoalTracking from './components/GoalTracking';
import RewardStore from './components/RewardStore';
import SubscriptionPricing from './components/SubscriptionPricing';
import AuthModal from './components/AuthModal';
import { SidebarAd } from './components/AdComponents';
import FooterMeta from './components/FooterMeta';
import RewardedAdModal from './components/RewardedAdModal';
import CheckInAdBonus from './components/CheckInAdBonus';
import AdMissionCard from './components/AdMissionCard';
import { normalizeAdState, getMissionStatus, getCheckInBonusStatus } from './lib/adMissions';
import { showRewardedAd, isNativePlatform } from './lib/admob';
import { requestRewardGrant } from './lib/rewardServer';
import { runRewardFlow, runAdGatedClaim } from './lib/rewardFlow';
import StepMissionCard from './components/StepMissionCard';
import { normalizeLedger } from './lib/rewardLedger';
import { getPedometerMode, connectNativePedometer, readNativeTodaySteps, normalizeStepLog, getStepsForDay, addSimulatedSteps, setStepsForDay } from './lib/pedometer';
import { getStepMissionStatus, checkStepClaim, claimStepMilestone, STEP_DENY_MESSAGES } from './lib/stepMissions';
import StreakRescue from './components/StreakRescue';
import LuckyBoxCard from './components/LuckyBoxCard';
import RoutineMissionCard from './components/RoutineMissionCard';
import InviteCard from './components/InviteCard';
import { getStreakFreezeStatus, restoreStreak, STREAK_FREEZE_MESSAGES } from './lib/streakFreeze';
import { getLuckyBoxStatus, openLuckyBox, LUCKY_DENY_MESSAGES } from './lib/luckyBox';
import { getRoutineStatus, checkRoutineClaim, claimRoutineMission, ROUTINE_DENY_MESSAGES, ROUTINE_MISSIONS } from './lib/routineMissions';
import { normalizeInviteState, registerFriendCode, INVITE_DENY_MESSAGES } from './lib/invite';
import { readPaymentRedirect, verifyPaymentRedirect, PAYMENT_REASON_MESSAGES } from './lib/paymentServer';
import { getDailyQuote, MOOD_EMOJIS, SUBSCRIPTION_PLANS, GIFTICONS, INITIAL_GOALS_TREE, INITIAL_ROUTINE_DATA } from './constants';
import { translations } from './i18n';
import confetti from 'canvas-confetti';
import { toLocalDateKey, getCheckInHistory, addCheckIn, computeCurrentStreak } from './lib/habitHistory';

export default function App() {
  const [activeTab, setActiveTab] = useState('morning'); // 'morning', 'evening', 'goals', 'store', 'pricing'
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(() => {
    return localStorage.getItem('sp_push_enabled') === 'true';
  });

  // i18n Language State
  const [lang, setLang] = useState(() => {
    const savedLang = localStorage.getItem('sp_lang');
    return savedLang || 'ko';
  });

  const t = translations[lang] || translations.ko;

  // User State
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('sp_user');
    return saved ? JSON.parse(saved) : { name: '성공 러너', email: 'guest@success.com', points: 180, plan: 'free', isLoggedIn: true };
  });

  const [routineData, setRoutineData] = useState(() => {
    const saved = localStorage.getItem('sp_routine_data');
    return saved ? JSON.parse(saved) : INITIAL_ROUTINE_DATA;
  });

  const [goalsTree, setGoalsTree] = useState(() => {
    const saved = localStorage.getItem('sp_goals_tree');
    return saved ? JSON.parse(saved) : INITIAL_GOALS_TREE;
  });

  const dailyQuote = getDailyQuote();

  useEffect(() => {
    localStorage.setItem('sp_lang', lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('sp_user', JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    localStorage.setItem('sp_routine_data', JSON.stringify(routineData));
  }, [routineData]);

  useEffect(() => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(goalsTree));
  }, [goalsTree]);

  useEffect(() => {
    localStorage.setItem('sp_push_enabled', pushEnabled ? 'true' : 'false');
  }, [pushEnabled]);

  // Toss Payments Redirect Result Listener
  // ⛔ URL 파라미터(?payment=success&plan=...)만으로는 유료 플랜을 열지 않는다(누구나 입력 가능).
  //    서버(VITE_PAYMENT_SERVER_URL)가 Toss 승인 API 로 확정한 경우에만 적용 — src/lib/paymentServer.ts
  const [paymentNotice, setPaymentNotice] = useState(null); // { tone: 'pending'|'warning'|'success', message }
  useEffect(() => {
    const redirect = readPaymentRedirect(window.location.search);
    if (redirect.status === null) return undefined;
    window.history.replaceState({}, document.title, window.location.pathname);
    if (redirect.status === 'fail') {
      setPaymentNotice({ tone: 'warning', message: PAYMENT_REASON_MESSAGES.PAYMENT_FAILED });
      return undefined;
    }
    let cancelled = false;
    setPaymentNotice({ tone: 'pending', message: '결제 확인 중입니다… 서버 검증이 끝나야 플랜이 적용됩니다. (서버 검증 대기중)' });
    verifyPaymentRedirect(redirect, { serverUrl: import.meta.env.VITE_PAYMENT_SERVER_URL }).then((result) => {
      if (cancelled) return;
      if (result.verified) {
        setUser(prev => ({ ...prev, plan: result.plan }));
        confetti({ particleCount: 100, spread: 80, origin: { y: 0.5 } });
        setPaymentNotice({ tone: 'success', message: `${result.plan.toUpperCase()} 멤버십 결제가 서버에서 승인되어 적용되었습니다.` });
      } else {
        setPaymentNotice({ tone: 'warning', message: PAYMENT_REASON_MESSAGES[result.reason] || '결제를 확인하지 못해 플랜이 적용되지 않았습니다.' });
      }
    });
    return () => { cancelled = true; };
  }, []);

  // ───────── 보상형 광고(앱테크) 상태 ─────────
  const [adState, setAdState] = useState(() => {
    try {
      return normalizeAdState(JSON.parse(localStorage.getItem('sp_ad_missions') || 'null'));
    } catch {
      return normalizeAdState(null);
    }
  });
  const adStateRef = useRef(adState);
  useEffect(() => {
    adStateRef.current = adState;
    localStorage.setItem('sp_ad_missions', JSON.stringify(adState));
  }, [adState]);
  const [adModal, setAdModal] = useState(null); // { id, phase: 'watching'|'verifying'|'result', result }
  const webSimResolverRef = useRef(null);

  // ───────── 범용 보상 원장(멱등키) — 만보기·행운 상자·루틴·스트릭 부활 공용 ─────────
  const [ledger, setLedger] = useState(() => {
    try {
      return normalizeLedger(JSON.parse(localStorage.getItem('sp_reward_ledger') || 'null'));
    } catch {
      return normalizeLedger(null);
    }
  });
  const ledgerRef = useRef(ledger);
  useEffect(() => {
    ledgerRef.current = ledger;
    localStorage.setItem('sp_reward_ledger', JSON.stringify(ledger));
  }, [ledger]);
  const commitLedger = (next) => {
    ledgerRef.current = next;
    setLedger(next);
  };

  // ───────── 만보기: 날짜별 걸음수 (웹 시뮬레이터 / 네이티브 건강 앱) ─────────
  const pedometerMode = getPedometerMode();
  const [stepLog, setStepLog] = useState(() => {
    try {
      return normalizeStepLog(JSON.parse(localStorage.getItem('sp_step_log') || 'null'));
    } catch {
      return {};
    }
  });
  const [nativeStepStatus, setNativeStepStatus] = useState('unavailable');
  useEffect(() => {
    localStorage.setItem('sp_step_log', JSON.stringify(stepLog));
  }, [stepLog]);
  const refreshNativeSteps = async () => {
    const steps = await readNativeTodaySteps();
    if (steps !== null) setStepLog(prev => setStepsForDay(prev, toLocalDateKey(), steps));
  };
  const connectPedometer = async () => {
    const res = await connectNativePedometer();
    setNativeStepStatus(res.status);
    showToast(res.message);
    if (res.status === 'connected') refreshNativeSteps();
  };
  useEffect(() => {
    if (pedometerMode !== 'native') return undefined;
    connectNativePedometer().then((res) => {
      setNativeStepStatus(res.status);
      if (res.status === 'connected') refreshNativeSteps();
    });
    const timer = setInterval(refreshNativeSteps, 60_000);
    return () => clearInterval(timer);
  }, [pedometerMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ───────── 초대 코드 (로컬 스텁, 서버 검증 필요) ─────────
  const [invite, setInvite] = useState(() => {
    try {
      return normalizeInviteState(JSON.parse(localStorage.getItem('sp_invite') || 'null'));
    } catch {
      return normalizeInviteState(null);
    }
  });
  useEffect(() => {
    localStorage.setItem('sp_invite', JSON.stringify(invite));
  }, [invite]);
  const handleRegisterInvite = (code) => {
    const r = registerFriendCode(invite, code, Date.now());
    if (!r.ok) return { ok: false, message: INVITE_DENY_MESSAGES[r.reason] };
    setInvite(r.state);
    showToast('친구 초대 코드가 등록되었어요. 서버 확인 후 보상이 지급될 예정이에요.');
    return { ok: true };
  };

  // ───────── 짧은 적립 알림(스크린리더 aria-live) ─────────
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  };
  const addRewardPoints = (points) => {
    if (points > 0) setUser(prev => ({ ...prev, points: prev.points + points }));
  };

  const addPoints = (baseAmount, reason) => {
    let multiplier = 1.0;
    if (user.plan === 'pro') multiplier = 1.2;
    if (user.plan === 'master') multiplier = 1.5;

    const earned = Math.round(baseAmount * multiplier);
    setUser(prev => ({
      ...prev,
      points: prev.points + earned
    }));
  };

  // Real-time Live Clock API Sync State
  const [timeOffset, setTimeOffset] = useState(0);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    let isMounted = true;
    const syncTimeApi = async () => {
      try {
        const res = await fetch('https://worldtimeapi.org/api/timezone/Asia/Seoul');
        if (res.ok) {
          const data = await res.json();
          const apiTime = new Date(data.datetime).getTime();
          const offset = apiTime - Date.now();
          if (isMounted) setTimeOffset(offset);
          return;
        }
      } catch (e) {
        try {
          const res2 = await fetch('https://timeapi.io/api/v1/time/current/zone?timeZone=Asia/Seoul');
          if (res2.ok) {
            const data2 = await res2.json();
            const apiTime2 = new Date(data2.dateTime).getTime();
            const offset2 = apiTime2 - Date.now();
            if (isMounted) setTimeOffset(offset2);
          }
        } catch (err) {
          // Fallback to local device time
        }
      }
    };
    syncTimeApi();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date(Date.now() + timeOffset));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeOffset]);

  const isTimeBetween = (startHH, startMM, endHH, endMM) => {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = startHH * 60 + startMM;
    const endMinutes = endHH * 60 + endMM;
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  };

  const isEarlyBirdWindow = isTimeBetween(5, 0, 6, 0);
  const isStandardMorningWindow = isTimeBetween(6, 0, 8, 0);

  const isNightOwlWindow = isTimeBetween(21, 30, 22, 30);
  const isEveningTimeWindow = isTimeBetween(20, 0, 23, 59);

  const togglePushNotification = () => {
    if (!pushEnabled) {
      if ('Notification' in window) {
        Notification.requestPermission().then((permission) => {
          if (permission === 'granted') {
            setPushEnabled(true);
            new Notification("SUCCESS PLANNER 🔔", {
              body: "습관 알림이 설정되었습니다!"
            });
          } else {
            alert("알림 권한이 거부되었습니다.");
          }
        });
      } else {
        alert("현재 브라우저는 Web Notification을 지원하지 않습니다.");
      }
    } else {
      setPushEnabled(false);
    }
  };

  const handleCheckInMorning = () => {
    const todayStr = toLocalDateKey(new Date(Date.now() + timeOffset));
    if (routineData.lastMorningCheckIn !== todayStr || !routineData.morningCheckInTime) {
      let rewardPoints = 5;
      let label = "상시 출석체크";
      if (isEarlyBirdWindow) {
        rewardPoints = 10;
        label = "얼리버드 출석체크";
      } else if (isStandardMorningWindow) {
        rewardPoints = 7;
        label = "일반 모닝 출석체크";
      }

      const checkInTimeFormatted = now.toLocaleTimeString(
        lang === 'ko' ? 'ko-KR' : lang === 'ja' ? 'ja-JP' : 'en-US',
        { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }
      );
      setRoutineData(prev => ({
        ...prev,
        lastMorningCheckIn: todayStr,
        morningCheckInTime: checkInTimeFormatted
      }));
      addPoints(rewardPoints, `Morning check-in (${label})`);
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.5 } });
    }
  };

  const handleResetMorningCheckIn = () => {
    setRoutineData(prev => ({
      ...prev,
      lastMorningCheckIn: null,
      morningCheckInTime: null
    }));
  };

  const handleCheckInEvening = () => {
    if (!isEveningTimeWindow) {
      alert(t.eveningCheckInDisabledMsg);
      return;
    }
    const todayStr = toLocalDateKey();
    if (routineData.lastEveningCheckIn !== todayStr) {
      const rewardPoints = isNightOwlWindow ? 15 : 10;
      setRoutineData(prev => ({
        ...prev,
        lastEveningCheckIn: todayStr
      }));
      addPoints(rewardPoints, 'Evening check-in');
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.5 } });
    }
  };

  const handleCheckInToday = () => {
    const todayStr = toLocalDateKey();
    const history = getCheckInHistory(routineData);
    if (!history.includes(todayStr)) {
      // 실제 체크인 날짜를 기록하고, 연속 일수는 기록에서 다시 계산한다(하루라도 빠지면 1부터 재시작).
      const nextHistory = addCheckIn(history, todayStr);
      setRoutineData(prev => ({
        ...prev,
        checkInHistory: nextHistory,
        streak: computeCurrentStreak(nextHistory, todayStr),
        lastCompletedDate: todayStr
      }));
      addPoints(10, 'Dashboard check-in');
      confetti({ particleCount: 100, spread: 80, origin: { y: 0.5 } });
    }
  };

  // 광고 시청 → 검증 → 적립. 보상은 플랜 배수와 무관한 고정 포인트.
  const startAdReward = async (kind, checkedIn = false) => {
    if (adModal) return;
    const result = await runRewardFlow({
      kind,
      checkedIn,
      dayKey: toLocalDateKey(),
      now: () => Date.now(),
      getState: () => adStateRef.current,
      showAd: () => showRewardedAd({
        presentWebSimulation: () => new Promise((resolve) => {
          webSimResolverRef.current = resolve;
          setAdModal({ id: Date.now(), phase: 'watching' });
        }),
        customData: kind,
      }),
      requestGrant: (ad) => requestRewardGrant(ad, { kind }),
      onVerifying: () => setAdModal(prev => ({ id: prev?.id ?? Date.now(), phase: 'verifying' })),
    });
    if (result.ok) {
      adStateRef.current = result.state;
      setAdState(result.state);
      setUser(prev => ({ ...prev, points: prev.points + result.points }));
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.5 } });
    }
    setAdModal({ id: Date.now(), phase: 'result', result });
  };

  // 범용 "광고 보고 받기" — 모든 신규 앱테크 보상이 같은 광고 어댑터·검증·모달을 사용
  const presentWebSimulation = () => new Promise((resolve) => {
    webSimResolverRef.current = resolve;
    setAdModal({ id: Date.now(), phase: 'watching' });
  });
  const startAdGatedClaim = async ({ kind, precheck, claim }) => {
    if (adModal) return;
    const result = await runAdGatedClaim({
      precheck,
      showAd: () => showRewardedAd({ presentWebSimulation, customData: kind }),
      requestGrant: (ad) => requestRewardGrant(ad, { kind }),
      claim,
      onVerifying: () => setAdModal(prev => ({ id: prev?.id ?? Date.now(), phase: 'verifying' })),
    });
    if (result.ok) confetti({ particleCount: 80, spread: 70, origin: { y: 0.5 } });
    setAdModal({ id: Date.now(), phase: 'result', result });
  };

  // 만보기 마일스톤 수령 (기본 / 광고 2배)
  const handleClaimStep = (milestone, withAd) => {
    const day = toLocalDateKey();
    const steps = getStepsForDay(stepLog, day);
    const attempt = (ad) => {
      const r = claimStepMilestone(ledgerRef.current, { day, milestone, steps, now: Date.now(), ad });
      if (!r.ok) return { ok: false, points: 0, message: STEP_DENY_MESSAGES[r.reason] };
      commitLedger(r.ledger);
      addRewardPoints(r.points);
      return { ok: true, points: r.points, message: `${milestone.toLocaleString()}걸음 달성 보상이 적립되었어요.` };
    };
    if (!withAd) {
      const out = attempt(undefined);
      showToast(out.ok ? `👟 +${out.points}P 적립! ${out.message}` : out.message);
      return;
    }
    startAdGatedClaim({
      kind: 'step',
      precheck: () => {
        const reason = checkStepClaim(ledgerRef.current, day, milestone, steps);
        return reason ? STEP_DENY_MESSAGES[reason] : null;
      },
      claim: (ad) => attempt(ad),
    });
  };

  // 스트릭 부활: 광고 시청 성공 시 어제 날짜 복구 (주 1회)
  const handleRestoreStreak = () => {
    const today = toLocalDateKey();
    startAdGatedClaim({
      kind: 'streak-freeze',
      precheck: () => {
        const st = getStreakFreezeStatus(getCheckInHistory(routineData), today, ledgerRef.current);
        return st.reason ? STREAK_FREEZE_MESSAGES[st.reason] : null;
      },
      claim: (ad) => {
        const r = restoreStreak(getCheckInHistory(routineData), ledgerRef.current, { today, now: Date.now(), ad });
        if (!r.ok) return { ok: false, points: 0, message: STREAK_FREEZE_MESSAGES[r.reason] };
        commitLedger(r.ledger);
        setRoutineData(prev => ({ ...prev, checkInHistory: r.history, streak: r.streak, lastCompletedDate: r.restoredDay }));
        return { ok: true, points: 0, title: `🔥 ${r.streak}일 연속 기록 복구 완료!`, message: '어제 기록이 복구되었어요. 오늘 체크인하면 연속 기록이 이어집니다.' };
      },
    });
  };

  // 오늘의 행운 상자 (무료 1회 + 광고 1회)
  const luckyCheckedIn = () => {
    const today = toLocalDateKey();
    return (routineData.lastMorningCheckIn === today && !!routineData.morningCheckInTime) || routineData.lastEveningCheckIn === today;
  };
  const openBox = (mode, ad) => {
    const r = openLuckyBox(ledgerRef.current, { day: toLocalDateKey(), now: Date.now(), checkedIn: luckyCheckedIn(), mode, ad });
    if (!r.ok) return { ok: false, points: 0, message: LUCKY_DENY_MESSAGES[r.reason] };
    commitLedger(r.ledger);
    addRewardPoints(r.points);
    return { ok: true, points: r.points, title: `🎁 행운 상자에서 +${r.points}P!`, message: r.points >= 40 ? '대박! 엄청난 행운이에요.' : '오늘의 행운 포인트가 적립되었어요.' };
  };
  const handleOpenLuckyFree = () => {
    if (adModal) return;
    const result = openBox('free');
    if (result.ok) confetti({ particleCount: 90, spread: 80, origin: { y: 0.5 } });
    setAdModal({ id: Date.now(), phase: 'result', result });
  };
  const handleOpenLuckyAd = () => startAdGatedClaim({
    kind: 'lucky-box',
    precheck: () => {
      const st = getLuckyBoxStatus(ledgerRef.current, toLocalDateKey(), luckyCheckedIn());
      return st.adReason ? LUCKY_DENY_MESSAGES[st.adReason] : null;
    },
    claim: (ad) => openBox('ad', ad),
  });

  // 데일리 초간단 루틴 미션 (+5P / 광고 +15P)
  const handleClaimRoutine = (id, withAd) => {
    const day = toLocalDateKey();
    const label = ROUTINE_MISSIONS.find(m => m.id === id)?.label || '루틴';
    const attempt = (ad) => {
      const r = claimRoutineMission(ledgerRef.current, { day, id, now: Date.now(), ad });
      if (!r.ok) return { ok: false, points: 0, message: ROUTINE_DENY_MESSAGES[r.reason] };
      commitLedger(r.ledger);
      addRewardPoints(r.points);
      return { ok: true, points: r.points, message: `'${label}' 미션 보상이 적립되었어요.` };
    };
    if (!withAd) {
      const out = attempt(undefined);
      showToast(out.ok ? `✅ +${out.points}P 적립! ${out.message}` : out.message);
      return;
    }
    startAdGatedClaim({
      kind: 'routine',
      precheck: () => {
        const reason = checkRoutineClaim(ledgerRef.current, day, id);
        return reason ? ROUTINE_DENY_MESSAGES[reason] : null;
      },
      claim: attempt,
    });
  };

  const finishWebSimulation = (watched) => {
    const resolve = webSimResolverRef.current;
    webSimResolverRef.current = null;
    if (!watched) setAdModal(null);
    resolve?.(watched);
  };

  const handleSelectPlan = (planId) => {
    setUser(prev => ({
      ...prev,
      plan: planId
    }));
  };

  const handleLogout = () => {
    setUser({ name: 'Guest', email: '', points: 0, plan: 'free', isLoggedIn: false });
  };

  const todayStr = toLocalDateKey();
  const checkInHistory = getCheckInHistory(routineData);
  const currentStreak = computeCurrentStreak(checkInHistory, todayStr);
  const isMorningCheckedIn = routineData.lastMorningCheckIn === todayStr;
  const isEveningCheckedIn = routineData.lastEveningCheckIn === todayStr;
  const morningDone = isMorningCheckedIn && !!routineData.morningCheckInTime;
  const missionStatus = getMissionStatus(adState, todayStr, now.getTime() - timeOffset);
  const adBusy = !!adModal;
  const isDemoAdMode = !isNativePlatform() && !import.meta.env.VITE_REWARD_SERVER_URL;
  const stepStatus = getStepMissionStatus(getStepsForDay(stepLog, todayStr), ledger, todayStr);
  const streakFreezeStatus = getStreakFreezeStatus(checkInHistory, todayStr, ledger);
  const luckyStatus = getLuckyBoxStatus(ledger, todayStr, morningDone || isEveningCheckedIn);
  const routineStatus = getRoutineStatus(ledger, todayStr);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      
      {/* Header Bar */}
      <header style={{
        background: 'rgba(11, 14, 20, 0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        padding: '10px 14px'
      }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          
          {/* Top Header Row: Left Title & Right User Action Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '8px' }}>
            
            {/* Left: Logo Title */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'linear-gradient(135deg, #6366F1, #EC4899)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.4)'
              }}>
                <Sparkles size={18} color="#FFFFFF" />
              </div>
              <h1 style={{ fontSize: '1.15rem', fontWeight: 800, background: 'linear-gradient(90deg, #FFFFFF, #9CA3AF)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '-0.5px' }}>
                {t.appTitle}
              </h1>
              <span style={{
                fontSize: '0.62rem',
                fontWeight: 800,
                padding: '2px 6px',
                borderRadius: '6px',
                background: user.plan === 'master' ? 'linear-gradient(135deg, #8B5CF6, #EC4899)' : user.plan === 'pro' ? '#3B82F6' : 'rgba(255,255,255,0.1)',
                color: '#FFF'
              }}>
                {user.plan.toUpperCase()}
              </span>
            </div>

            {/* Right: Push Bell, Language Select, Points, Login Profile (Moved to Top Right) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              
              {/* Push Notification Bell */}
              <button
                onClick={togglePushNotification}
                title={pushEnabled ? t.pushNoticeActive : t.pushNoticeEnable}
                style={{
                  background: pushEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.06)',
                  border: pushEnabled ? '1px solid #10B981' : '1px solid var(--border-color)',
                  borderRadius: '10px',
                  padding: '4px 8px',
                  color: pushEnabled ? '#10B981' : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {pushEnabled ? <Bell size={13} color="#10B981" /> : <BellOff size={13} color="var(--text-muted)" />}
                <span>{pushEnabled ? 'ON' : 'OFF'}</span>
              </button>

              {/* Language Select */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Globe size={13} color="var(--text-muted)" />
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    color: 'var(--text-primary)',
                    fontSize: '0.75rem',
                    padding: '4px 8px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ko" style={{ background: '#111' }}>🇰🇷 한국어</option>
                  <option value="en" style={{ background: '#111' }}>🇺🇸 English</option>
                  <option value="ja" style={{ background: '#111' }}>🇯🇵 日本語</option>
                </select>
              </div>

              {/* User Points Badge */}
              <div 
                onClick={() => setActiveTab('store')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'rgba(236, 72, 153, 0.15)',
                  border: '1px solid rgba(236, 72, 153, 0.3)',
                  padding: '3px 10px',
                  borderRadius: '14px',
                  cursor: 'pointer'
                }}
              >
                <Award size={14} color="#EC4899" />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#F472B6' }}>
                  {user.points.toLocaleString()} P
                </span>
              </div>

              {/* Login/Profile Logout Status */}
              {user.isLoggedIn ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    👤 {user.name}
                  </span>
                  <button
                    onClick={handleLogout}
                    title={t.logout}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                  >
                    <LogOut size={15} />
                  </button>
                </div>
              ) : (
                <button
                  className="glass-button"
                  onClick={() => setIsAuthOpen(true)}
                  style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                >
                  <UserCheck size={13} /> {t.login}
                </button>
              )}

            </div>
          </div>

          {/* Row 2: 5 Main Categories Grid */}
          <nav style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '4px',
            background: 'rgba(255, 255, 255, 0.03)',
            padding: '4px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)'
          }}>
            <button
              onClick={() => setActiveTab('morning')}
              style={{
                background: activeTab === 'morning' ? 'var(--grad-morning)' : 'transparent',
                color: activeTab === 'morning' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                padding: '6px 2px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px'
              }}
            >
              <Sun size={15} />
              <span>{t.morningTab}</span>
            </button>

            <button
              onClick={() => setActiveTab('evening')}
              style={{
                background: activeTab === 'evening' ? 'var(--grad-evening)' : 'transparent',
                color: activeTab === 'evening' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                padding: '6px 2px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px'
              }}
            >
              <Moon size={15} />
              <span>{t.eveningTab}</span>
            </button>

            <button
              onClick={() => setActiveTab('goals')}
              style={{
                background: activeTab === 'goals' ? 'var(--grad-fire)' : 'transparent',
                color: activeTab === 'goals' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                padding: '6px 2px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px'
              }}
            >
              <TrendingUp size={15} />
              <span>{t.goalsTab}</span>
            </button>

            <button
              onClick={() => setActiveTab('store')}
              style={{
                background: activeTab === 'store' ? 'linear-gradient(135deg, #EC4899, #8B5CF6)' : 'transparent',
                color: activeTab === 'store' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                padding: '6px 2px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px'
              }}
            >
              <Gift size={15} />
              <span>{t.storeTab}</span>
            </button>

            <button
              onClick={() => setActiveTab('pricing')}
              style={{
                background: activeTab === 'pricing' ? 'linear-gradient(135deg, #F59E0B, #6366F1)' : 'transparent',
                color: activeTab === 'pricing' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                padding: '6px 2px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px'
              }}
            >
              <Crown size={15} />
              <span style={{ whiteSpace: 'nowrap' }}>{t.pricingTab}</span>
            </button>
          </nav>

        </div>
      </header>

      {/* 결제 서버 검증 상태 배너 */}
      {paymentNotice && (
        <div
          role={paymentNotice.tone === 'warning' ? 'alert' : 'status'}
          style={{
            maxWidth: '1000px', width: 'calc(100% - 24px)', margin: '12px auto 0', padding: '10px 14px',
            borderRadius: 'var(--radius-md)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
            background: paymentNotice.tone === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${paymentNotice.tone === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`,
            color: paymentNotice.tone === 'success' ? '#10B981' : '#FBBF24'
          }}
        >
          <span>{paymentNotice.tone === 'success' ? '✅' : '⚠️'} {paymentNotice.message}</span>
          {paymentNotice.tone !== 'pending' && (
            <button type="button" onClick={() => setPaymentNotice(null)} aria-label="결제 안내 닫기" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1rem' }}>×</button>
          )}
        </div>
      )}

      {/* Main Workspace Layout (Centered) */}
      <div style={{ maxWidth: '1000px', margin: '0 auto', width: '100%', padding: '14px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Main Category Content Area */}
        <main style={{ width: '100%' }}>
          {activeTab === 'morning' && (
            <MorningRoutine
              routineData={routineData}
              setRoutineData={setRoutineData}
              dailyQuote={dailyQuote}
              userPlan={user.plan}
              onAddPoints={addPoints}
              onCheckInMorning={handleCheckInMorning}
              onResetMorningCheckIn={handleResetMorningCheckIn}
              adBonus={<CheckInAdBonus status={getCheckInBonusStatus(adState, todayStr, 'morning', morningDone)} onWatch={() => startAdReward('morning', morningDone)} busy={adBusy} />}
              isMorningCheckedIn={isMorningCheckedIn && !!routineData.morningCheckInTime}
              isEarlyBirdWindow={isEarlyBirdWindow}
              isStandardMorningWindow={isStandardMorningWindow}
              currentTime={now}
              lang={lang}
              t={t}
            />
          )}

          {activeTab === 'evening' && (
            <EveningRoutine
              routineData={routineData}
              setRoutineData={setRoutineData}
              moodEmojis={MOOD_EMOJIS}
              onCheckInEvening={handleCheckInEvening}
              isEveningCheckedIn={isEveningCheckedIn}
              adBonus={<CheckInAdBonus status={getCheckInBonusStatus(adState, todayStr, 'evening', isEveningCheckedIn)} onWatch={() => startAdReward('evening', isEveningCheckedIn)} busy={adBusy} />}
              isEveningTimeWindow={isEveningTimeWindow}
              isNightOwlWindow={isNightOwlWindow}
              userPlan={user.plan}
              currentTime={now}
              lang={lang}
              t={t}
            />
          )}

          {activeTab === 'goals' && (
            <GoalTracking
              goalsTree={goalsTree}
              setGoalsTree={setGoalsTree}
              streak={currentStreak}
              checkInHistory={checkInHistory}
              todayKey={todayStr}
              streakRescue={<StreakRescue status={streakFreezeStatus} onRestore={handleRestoreStreak} busy={adBusy} />}
              onCheckInToday={handleCheckInToday}
              t={t}
            />
          )}

          {activeTab === 'store' && (
            <RewardStore
              userPoints={user.points}
              setUserPoints={(updater) => setUser(prev => ({ ...prev, points: typeof updater === 'function' ? updater(prev.points) : updater }))}
              gifticons={GIFTICONS}
              adMission={<AdMissionCard status={missionStatus} onWatch={() => startAdReward('mission')} busy={adBusy} demoMode={isDemoAdMode} />}
              appTechCards={
                <>
                <LuckyBoxCard status={luckyStatus} onOpenFree={handleOpenLuckyFree} onOpenWithAd={handleOpenLuckyAd} busy={adBusy} />
                <RoutineMissionCard missions={routineStatus} onClaim={handleClaimRoutine} busy={adBusy} />
                <StepMissionCard
                  status={stepStatus}
                  mode={pedometerMode}
                  nativeStatus={nativeStepStatus}
                  onAddSteps={(delta) => setStepLog(prev => addSimulatedSteps(prev, toLocalDateKey(), delta))}
                  onClaim={handleClaimStep}
                  onConnect={connectPedometer}
                  onRefresh={refreshNativeSteps}
                  busy={adBusy}
                />
                <InviteCard invite={invite} onRegister={handleRegisterInvite} onCopied={() => showToast('초대 코드를 복사했어요.')} />
                </>
              }
              t={t}
            />
          )}

          {activeTab === 'pricing' && (
            <SubscriptionPricing
              plans={SUBSCRIPTION_PLANS}
              currentPlan={user.plan}
              onSelectPlan={handleSelectPlan}
              t={t}
            />
          )}
        </main>

        {/* Sponsored AD Component & Footer Info */}
        <footer style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
          {user.plan === 'free' && (
            <>
              <SidebarAd userPlan={user.plan} />
              <div className="glass-card" style={{ padding: '12px 16px', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                💡 <strong>Pro Upgrade:</strong> Remove all ads and get 1.2x point boosters.
              </div>
            </>
          )}
          <FooterMeta t={t} />
        </footer>
      </div>

      {/* 보상형 광고 모달 (AdMob 웹 폴백 시뮬레이션 + 적립 결과) */}
      <RewardedAdModal
        modal={adModal}
        onComplete={() => finishWebSimulation(true)}
        onCancel={() => finishWebSimulation(false)}
        onClose={() => setAdModal(null)}
      />

      {/* 적립 알림 토스트 */}
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed', left: '50%', bottom: '20px', transform: 'translateX(-50%)', zIndex: 900,
          maxWidth: 'calc(100% - 32px)', pointerEvents: 'none',
        }}
      >
        {toast && (
          <div style={{ background: 'rgba(17, 24, 39, 0.95)', border: '1px solid rgba(16, 185, 129, 0.5)', color: '#E5E7EB', padding: '10px 16px', borderRadius: '12px', fontSize: '0.82rem', fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
            {toast}
          </div>
        )}
      </div>

      {/* Auth Login Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onLoginSuccess={(userData) => {
          setUser(userData);
          setIsAuthOpen(false);
        }}
        t={t}
      />

    </div>
  );
}
