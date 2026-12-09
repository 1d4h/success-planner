import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, UserCheck, LogOut, Award, Globe, Bell, BellOff } from 'lucide-react';
import MorningRoutine from './components/MorningRoutine';
import GoalTracking from './components/GoalTracking';
import RewardStore from './components/RewardStore';
import SubscriptionPricing from './components/SubscriptionPricing';
import AuthModal from './components/AuthModal';
import FooterMeta from './components/FooterMeta';
import RewardedAdModal from './components/RewardedAdModal';
import CheckInAdBonus from './components/CheckInAdBonus';
import AdMissionCard from './components/AdMissionCard';
import TouchAdCard from './components/TouchAdCard';
import TouchAdModal from './components/TouchAdModal';
import WeeklyAttendanceCard from './components/WeeklyAttendanceCard';
import { normalizeAdState, getMissionStatus, getCheckInBonusStatus } from './lib/adMissions';
import {
  normalizeWeeklyState,
  getWeekBoard,
  claimWeeklyBonus,
  WEEKLY_DENY_MESSAGES,
} from './lib/weeklyAttendance';
import { showRewardedAd, isNativePlatform, getAdConfig, initAdMob } from './lib/admob';
import { getDeviceUserId } from './lib/deviceId';
import { requestRewardGrant } from './lib/rewardServer';
import { runRewardFlow, runAdGatedClaim } from './lib/rewardFlow';
import StepMissionCard from './components/StepMissionCard';
import { normalizeLedger } from './lib/rewardLedger';
import { getPedometerMode, connectNativePedometer, readNativeTodaySteps, normalizeStepLog, getStepsForDay, addSimulatedSteps, setStepsForDay } from './lib/pedometer';
import { getStepMissionStatus, checkStepClaim, claimStepMilestone, STEP_DENY_MESSAGES } from './lib/stepMissions';
import StreakRescue from './components/StreakRescue';
import LuckyBoxCard from './components/LuckyBoxCard';
import InviteCard from './components/InviteCard';
import TabNav from './components/TabNav';
import MembershipStatus from './components/MembershipStatus';
import DataResetPanel from './components/DataResetPanel';
import { parseTabHash, tabToHash, TABS } from './lib/tabs';
// 1차 출시(Play 심사) 범위 플래그 — 만보기·리워드·멤버십(광고/결제) UI 는 이 값이 false 면 렌더하지 않는다.
import { ENABLE_PHASE2_COMMERCE } from './lib/featureFlags';
import { getStreakFreezeStatus, restoreStreak, STREAK_FREEZE_MESSAGES } from './lib/streakFreeze';
import { getLuckyBoxStatus, openLuckyBox, LUCKY_DENY_MESSAGES } from './lib/luckyBox';
import { normalizeInviteState, registerFriendCode, INVITE_DENY_MESSAGES } from './lib/invite';
import { readPaymentRedirect, verifyPaymentRedirect, PAYMENT_REASON_MESSAGES } from './lib/paymentServer';
import { SUBSCRIPTION_PLANS, IN_APP_BENEFITS, INITIAL_GOALS_TREE, INITIAL_ROUTINE_DATA } from './constants';
import { translations } from './i18n';
import confetti from 'canvas-confetti';
import { toLocalDateKey, getCheckInHistory, addCheckIn, computeCurrentStreak } from './lib/habitHistory';
import { getMorningWindow, claimDailyCheckIn, claimMorningCheckIn, isDailyCheckedIn, isMorningCheckedIn } from './lib/checkIn';

// 이 기기에만 저장되는 앱 데이터 키. '내 데이터 초기화'는 이 목록을 지운다.
const APP_STORAGE_KEYS = [
  'sp_user',
  'sp_routine_data',
  'sp_daily_records',
  'sp_goals_tree',
  'sp_push_enabled',
  'sp_lang',
  'sp_ad_missions',
  'sp_weekly_bonus',
  'sp_reward_ledger',
  'sp_step_log',
  'sp_invite',
];

// 초기화 후 되돌릴 신규 사용자 상태(첫 실행과 같다).
const FRESH_USER = { name: '성공 러너', email: 'guest@success.com', points: 0, plan: 'free', isLoggedIn: true };

export default function App() {
  const phase2 = ENABLE_PHASE2_COMMERCE;

  // 기능별 탭: routine | goals (1차) — URL 해시(#routine 등)로 복원
  const [activeTab, setActiveTabState] = useState(() => parseTabHash(window.location.hash).tab);
  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    if (window.location.hash !== tabToHash(tab)) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${tabToHash(tab)}`);
    }
  };
  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(parseTabHash(window.location.hash).tab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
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
    // 신규 사용자: 보유 포인트 0에서 시작한다(데모 적립금 없음).
    return saved ? JSON.parse(saved) : { name: '성공 러너', email: 'guest@success.com', points: 0, plan: 'free', isLoggedIn: true };
  });

  const [routineData, setRoutineData] = useState(() => {
    const saved = localStorage.getItem('sp_routine_data');
    return saved ? JSON.parse(saved) : INITIAL_ROUTINE_DATA;
  });

  const [goalsTree, setGoalsTree] = useState(() => {
    const saved = localStorage.getItem('sp_goals_tree');
    return saved ? JSON.parse(saved) : INITIAL_GOALS_TREE;
  });

  // AdMob SDK 초기화(네이티브 전용, 1회) — 첫 광고 요청이 느려지지 않게 앱 시작 시 준비한다.
  useEffect(() => {
    if (!isNativePlatform()) return;
    initAdMob().catch(() => {});
  }, []);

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
    setPaymentNotice({ tone: 'pending', message: '결제 확인 중입니다… 승인 서버 확인이 끝나야 플랜이 적용됩니다. (승인 서버 연동 준비 중)' });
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
  const [touchModalOpen, setTouchModalOpen] = useState(false);
  const webSimResolverRef = useRef(null);

  // ───────── 주간 출석 7일 완주 보너스 (주 1회, 보상형 광고 시청 완료 시) ─────────
  const [weeklyState, setWeeklyState] = useState(() => {
    try {
      return normalizeWeeklyState(JSON.parse(localStorage.getItem('sp_weekly_bonus') || 'null'));
    } catch {
      return normalizeWeeklyState(null);
    }
  });
  const weeklyStateRef = useRef(weeklyState);
  useEffect(() => {
    weeklyStateRef.current = weeklyState;
    localStorage.setItem('sp_weekly_bonus', JSON.stringify(weeklyState));
  }, [weeklyState]);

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

  // 미라클모닝 인증 시간대: 얼리버드 05:00~06:00(+10P) / 일반 모닝 06:00~08:00(+7P)
  const morningWindow = getMorningWindow(now);
  const isEarlyBirdWindow = morningWindow.phase === 'earlyBird';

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

  const formatCheckInTime = (date) => date.toLocaleTimeString(
    lang === 'ko' ? 'ko-KR' : lang === 'ja' ? 'ja-JP' : 'en-US',
    { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }
  );

  // 🌅 미라클모닝 인증 — 모닝 시간대(05:00~08:00)에 하루 1회 독립 적립
  const handleCheckInMorning = () => {
    const todayStr = toLocalDateKey();
    const claim = claimMorningCheckIn(routineData, {
      dayKey: todayStr,
      timeLabel: formatCheckInTime(now),
      window: morningWindow,
    });
    if (!claim.ok) {
      if (claim.reason === 'OUTSIDE_MORNING_WINDOW') showToast(t.morningCheckInDisabledMsg);
      return;
    }
    setRoutineData(prev => ({ ...prev, ...claim.patch }));
    addPoints(claim.points, isEarlyBirdWindow ? '미라클모닝 인증 (얼리버드)' : '미라클모닝 인증 (일반 모닝)');
    confetti({ particleCount: 90, spread: 80, origin: { y: 0.5 } });
    showToast(`${t.morningMiracleDoneToast} +${claim.points}P`);
  };

  // 📌 오늘의 출석체크 — 하루 중 언제든 하루 1회 독립 적립(+5P)
  //    출석체크는 루틴 탭 한 곳에서만 한다. 연속 기록(streak)·성취 달력도 이 체크인 하나로만 쌓아
  //    목표·달력 탭에서 같은 이름으로 한 번 더 적립되지 않게 했다(기존 기록 데이터는 그대로 보존).
  const handleCheckInDaily = () => {
    const todayStr = toLocalDateKey();
    const claim = claimDailyCheckIn(routineData, {
      dayKey: todayStr,
      timeLabel: formatCheckInTime(now),
    });
    if (!claim.ok) return;
    setRoutineData(prev => {
      // 실제 체크인 날짜를 기록하고, 연속 일수는 기록에서 다시 계산한다(하루라도 빠지면 1부터 재시작).
      const nextHistory = addCheckIn(getCheckInHistory(prev), todayStr);
      return {
        ...prev,
        ...claim.patch,
        checkInHistory: nextHistory,
        streak: computeCurrentStreak(nextHistory, todayStr),
        lastCompletedDate: todayStr
      };
    });
    addPoints(claim.points, '오늘의 출석체크');
    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
    showToast(`${t.dailyCheckInDoneToast} +${claim.points}P`);
  };

  // 광고 시청 → 검증 → 적립. 보상은 플랜 배수와 무관하다(터치 3번은 1~50P 가중치 랜덤).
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
        // SSV: customData=보상 종류, userId=이 기기의 앱 식별자(서버 검증·중복 방지용)
        customData: kind,
        userId: getDeviceUserId(),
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
      showAd: () => showRewardedAd({ presentWebSimulation, customData: kind, userId: getDeviceUserId() }),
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

  // 오늘의 행운 상자 (무료 1회 + 광고 1회) — 미라클 모닝 인증 또는 오늘의 출석체크로 열린다
  const luckyCheckedIn = () => {
    const today = toLocalDateKey();
    return isMorningCheckedIn(routineData, today) || isDailyCheckedIn(routineData, today);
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

  // 7일 완주 보너스 — 완주한 주에만, 보상형 광고 시청 완료 + 검증 통과 시 +100P
  const handleClaimWeeklyBonus = () => {
    const today = toLocalDateKey();
    startAdGatedClaim({
      kind: 'weekly-bonus',
      precheck: () => {
        const board = getWeekBoard(getCheckInHistory(routineData), today, weeklyStateRef.current);
        if (board.claimableWeek) return null;
        return board.bonusClaimed ? WEEKLY_DENY_MESSAGES.ALREADY_CLAIMED : WEEKLY_DENY_MESSAGES.NOT_COMPLETE;
      },
      claim: (ad) => {
        const board = getWeekBoard(getCheckInHistory(routineData), today, weeklyStateRef.current);
        const r = claimWeeklyBonus(weeklyStateRef.current, {
          weekStart: board.claimableWeek || board.weekStart,
          complete: board.complete,
          now: Date.now(),
          transactionId: ad.transactionId,
          verification: ad.verification,
        });
        if (!r.ok) return { ok: false, points: 0, message: WEEKLY_DENY_MESSAGES[r.reason] };
        weeklyStateRef.current = r.state;
        setWeeklyState(r.state);
        addRewardPoints(r.points);
        return {
          ok: true,
          points: r.points,
          title: `7일 완주 보너스 +${r.points}P!`,
          message: '월~일 7일을 모두 채웠어요. 다음 주에도 이어가 보세요.',
        };
      },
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

  // 🗂️ 내 데이터 초기화 — 이 기기에 저장된 기록을 모두 지우고 첫 실행 상태로 되돌린다.
  //    (서버에 사본이 없으므로 되돌리기/복구 경로도 없다. 확인 모달을 거쳐야 한다.)
  const handleResetData = () => {
    APP_STORAGE_KEYS.forEach((key) => {
      try { localStorage.removeItem(key); } catch { /* 저장소를 막아 둔 브라우저는 무시 */ }
    });
    setUser({ ...FRESH_USER });
    setRoutineData({ ...INITIAL_ROUTINE_DATA });
    setGoalsTree([...INITIAL_GOALS_TREE]);
    setAdState(normalizeAdState(null));
    adStateRef.current = normalizeAdState(null);
    setWeeklyState(normalizeWeeklyState(null));
    weeklyStateRef.current = normalizeWeeklyState(null);
    setTouchModalOpen(false);
    setLedger(normalizeLedger(null));
    ledgerRef.current = normalizeLedger(null);
    setStepLog({});
    setInvite(normalizeInviteState(null));
    setPaymentNotice(null);
    setPushEnabled(false);
    setLang('ko');
    setActiveTab('routine');
    showToast('이 기기의 모든 기록을 초기화했어요.');
  };

  const todayStr = toLocalDateKey();
  const checkInHistory = getCheckInHistory(routineData);
  const currentStreak = computeCurrentStreak(checkInHistory, todayStr);
  const isMorningCheckedInToday = isMorningCheckedIn(routineData, todayStr);
  const isDailyCheckedInToday = isDailyCheckedIn(routineData, todayStr);
  const morningDone = isMorningCheckedInToday;
  const missionStatus = getMissionStatus(adState, todayStr, now.getTime() - timeOffset);
  const weeklyBoard = getWeekBoard(checkInHistory, todayStr, weeklyState);
  const adBusy = !!adModal;
  const isDemoAdMode = !isNativePlatform() && !import.meta.env.VITE_REWARD_SERVER_URL;
  const stepStatus = getStepMissionStatus(getStepsForDay(stepLog, todayStr), ledger, todayStr);
  const streakFreezeStatus = getStreakFreezeStatus(checkInHistory, todayStr, ledger);
  const luckyStatus = getLuckyBoxStatus(ledger, todayStr, morningDone || isDailyCheckedInToday);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      
      {/* 상단 고정 영역: 헤더 + (데스크톱) 탭바 — 둘이 겹치지 않도록 하나의 sticky 컨테이너로 묶는다 */}
      <div className="app-top" style={{ position: 'sticky', top: 0, zIndex: 100 }}>
      {/* Header Bar */}
      <header className="app-header" style={{
        background: 'rgba(255, 255, 255, 0.94)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-color)',
        padding: '10px 14px'
      }}>
        <div className="app-header-inner" style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          
          {/* Top Header Row: Left Title & Right User Action Controls */}
          <div className="app-brand-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '8px' }}>
            
            {/* Left: Logo Title */}
            <div className="app-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'linear-gradient(135deg, #6366F1, #EC4899)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)'
              }}>
                <Sparkles size={18} color="#FFFFFF" />
              </div>
              <h1 className="app-title" style={{ fontSize: '1.35rem', fontWeight: 800, background: 'linear-gradient(90deg, #1E293B, #4F46E5)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '-0.5px', whiteSpace: 'nowrap' }}>
                <span className="app-title-full">{t.appTitle}</span>
                <span className="app-title-short">성공플래너</span>
              </h1>
              {phase2 && (
                <span className="app-plan" style={{
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: '6px',
                  background: user.plan === 'master' ? 'linear-gradient(135deg, #8B5CF6, #EC4899)' : user.plan === 'pro' ? '#2563EB' : '#EEF2FF',
                  color: user.plan === 'master' || user.plan === 'pro' ? '#FFF' : '#4338CA'
                }}>
                  {user.plan.toUpperCase()}
                </span>
              )}
            </div>

            {/* Right: Push Bell, Language Select, Points, Login Profile (Moved to Top Right) */}
            <div className="app-controls" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              
              {/* Push Notification Bell */}
              <button
                className="app-push"
                onClick={togglePushNotification}
                title={pushEnabled ? t.pushNoticeActive : t.pushNoticeEnable}
                aria-label={pushEnabled ? t.pushNoticeActive : t.pushNoticeEnable}
                style={{
                  background: pushEnabled ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-subtle)',
                  border: pushEnabled ? '1px solid #10B981' : '1px solid var(--border-color)',
                  borderRadius: '10px',
                  padding: '4px 8px',
                  color: pushEnabled ? '#047857' : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {pushEnabled ? <Bell size={16} color="#10B981" /> : <BellOff size={16} color="var(--text-muted)" />}
                <span className="app-push-label">{pushEnabled ? 'ON' : 'OFF'}</span>
              </button>

              {/* Language Select */}
              <div className="app-lang" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Globe size={16} color="var(--text-muted)" />
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  aria-label="언어 선택"
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    color: 'var(--text-primary)',
                    fontSize: '0.9375rem',
                    padding: '5px 8px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ko" style={{ background: '#FFFFFF' }}>한국어</option>
                  <option value="en" style={{ background: '#FFFFFF' }}>English</option>
                  <option value="ja" style={{ background: '#FFFFFF' }}>日本語</option>
                </select>
              </div>

              {/* User Points Badge — 1차 출시에는 포인트 상점이 없으므로 상태 표시만 한다 */}
              {phase2 ? (
                <button
                  type="button"
                  className="app-points"
                  onClick={() => setActiveTab('rewards')}
                  aria-label={`보유 포인트 ${user.points.toLocaleString()}P, 리워드 탭으로 이동`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'rgba(236, 72, 153, 0.09)',
                    border: '1px solid rgba(236, 72, 153, 0.28)',
                    padding: '3px 10px',
                    borderRadius: '14px',
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit'
                  }}
                >
                  <Award size={16} color="#DB2777" />
                  <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--accent-pink-text)' }}>
                    {user.points.toLocaleString()} P
                  </span>
                </button>
              ) : (
                <span
                  className="app-points"
                  aria-label={`보유 포인트 ${user.points.toLocaleString()}P`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'rgba(236, 72, 153, 0.08)',
                    border: '1px solid rgba(236, 72, 153, 0.24)',
                    padding: '3px 10px',
                    borderRadius: '14px',
                  }}
                >
                  <Award size={16} color="#DB2777" aria-hidden="true" />
                  <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--accent-pink-text)' }}>
                    {user.points.toLocaleString()} P
                  </span>
                </span>
              )}

              {/* Login/Profile Logout Status */}
              {user.isLoggedIn ? (
                <div className="app-user" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="app-user-name" style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                    👤 <span className="app-user-name-text">{user.name}</span>
                  </span>
                  <button
                    className="app-logout"
                    onClick={handleLogout}
                    title={t.logout}
                    aria-label={t.logout}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                  >
                    <LogOut size={17} />
                  </button>
                </div>
              ) : (
                <button
                  className="glass-button"
                  onClick={() => setIsAuthOpen(true)}
                  style={{ padding: '6px 10px', fontSize: '0.9375rem' }}
                >
                  <UserCheck size={15} /> {t.login}
                </button>
              )}

            </div>
          </div>


        </div>
      </header>

      {/* 기능별 탭 (모바일: 하단 고정 / 데스크톱: 상단) */}
      <TabNav activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* 결제 서버 검증 상태 배너 (2차 오픈 전에는 결제 진입점이 없다) */}
      {phase2 && paymentNotice && (
        <div
          role={paymentNotice.tone === 'warning' ? 'alert' : 'status'}
          style={{
            maxWidth: '1000px', width: 'calc(100% - 24px)', margin: '12px auto 0', padding: '12px 16px',
            borderRadius: 'var(--radius-md)', fontSize: '0.9375rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
            background: paymentNotice.tone === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${paymentNotice.tone === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`,
            color: paymentNotice.tone === 'success' ? 'var(--accent-green-text)' : 'var(--accent-amber-text)'
          }}
        >
          <span>{paymentNotice.tone === 'success' ? '✅' : '⚠️'} {paymentNotice.message}</span>
          {paymentNotice.tone !== 'pending' && (
            <button type="button" onClick={() => setPaymentNotice(null)} aria-label="결제 안내 닫기" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1rem' }}>×</button>
          )}
        </div>
      )}

      {/* Main Workspace Layout (Centered) */}
      <div className="app-content" style={{ maxWidth: '1000px', margin: '0 auto', width: '100%', padding: '14px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Main Category Content Area */}
        <main style={{ width: '100%' }}>
          <section
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            tabIndex={0}
            className="app-tabpanel"
            style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
          >
            <h2 className="sr-only">{TABS.find(tb => tb.id === activeTab)?.label}</h2>

            {/* ☀️ 루틴: 미라클 모닝 인증 + 오늘의 출석체크 + 광고 보고 포인트 적립 (1차 출시 핵심) */}
            {activeTab === 'routine' && (
              <>
                <MorningRoutine
                  routineData={routineData}
                  setRoutineData={setRoutineData}
                  onCheckInMorning={handleCheckInMorning}
                  onCheckInDaily={handleCheckInDaily}
                  adBonus={phase2 ? <CheckInAdBonus status={getCheckInBonusStatus(adState, todayStr, 'morning', morningDone)} onWatch={() => startAdReward('morning', morningDone)} busy={adBusy} /> : null}
                  isMorningCheckedIn={morningDone}
                  isDailyCheckedIn={isDailyCheckedInToday}
                  morningPhase={morningWindow.phase}
                  currentTime={now}
                  lang={lang}
                  t={t}
                />

                {/* 🗓️ 주간 출석(월~일 + 8번째 보너스 칸) — 스탬프는 위 출석체크 기록을 그대로 비춘다 */}
                <WeeklyAttendanceCard
                  board={weeklyBoard}
                  onClaimBonus={handleClaimWeeklyBonus}
                  busy={adBusy}
                  demoMode={isDemoAdMode}
                />

                {/* ⭐ 오늘의 터치 3번 — 추천 카드 → 보상형 광고 시청 완료 시에만 1~50P 랜덤 적립
                    (클릭·랜딩 이동 보상 없음: AdMob·쿠팡 파트너스 정책 준수)
                    2차(5탭)에서는 같은 오늘 횟수를 리워드 탭 카드로 보여 주므로 여기서는 띄우지 않는다. */}
                {!phase2 && (
                  <TouchAdCard
                    status={missionStatus}
                    onTouch={() => setTouchModalOpen(true)}
                    busy={adBusy}
                    demoMode={isDemoAdMode}
                  />
                )}

                {/* 연속 기록 복구는 광고 보상 경로라 2차 오픈에서만 보인다 */}
                {phase2 && (
                  <StreakRescue status={streakFreezeStatus} onRestore={handleRestoreStreak} busy={adBusy} />
                )}
              </>
            )}

            {/* 👟 만보기 (2차 — 걸음 센서 연동 후) */}
            {phase2 && activeTab === 'steps' && (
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
            )}

            {/* 🎯 목표·달력: 목표 트리 + 체크인 캘린더 + 최장 스트릭 (출석체크는 루틴 탭 한 곳) */}
            {activeTab === 'goals' && (
              <GoalTracking
                goalsTree={goalsTree}
                setGoalsTree={setGoalsTree}
                streak={currentStreak}
                checkInHistory={checkInHistory}
                todayKey={todayStr}
                t={t}
              />
            )}

            {/* 🎁 리워드: 광고 미션 + 행운 상자 + 초대 + 앱 내 전용 혜택 (2차 — 포인트 사용처는 비금전 리워드만) */}
            {phase2 && activeTab === 'rewards' && (
              <RewardStore
                userPoints={user.points}
                setUserPoints={(updater) => setUser(prev => ({ ...prev, points: typeof updater === 'function' ? updater(prev.points) : updater }))}
                benefits={IN_APP_BENEFITS}
                missions={
                  <>
                    <AdMissionCard status={missionStatus} onWatch={() => startAdReward('mission')} busy={adBusy} demoMode={isDemoAdMode} />
                    <LuckyBoxCard status={luckyStatus} onOpenFree={handleOpenLuckyFree} onOpenWithAd={handleOpenLuckyAd} busy={adBusy} />
                    <InviteCard invite={invite} onRegister={handleRegisterInvite} onCopied={() => showToast('초대 코드를 복사했어요.')} />
                  </>
                }
                t={t}
              />
            )}

            {/* 💎 멤버십: 보유 포인트·서버 검증 상태 + 구독 요금제 (2차 — Play 결제·승인 서버 후) */}
            {phase2 && activeTab === 'membership' && (
              <>
                <MembershipStatus
                  points={user.points}
                  plan={user.plan}
                  paymentServerConfigured={!!import.meta.env.VITE_PAYMENT_SERVER_URL}
                  rewardServerConfigured={!!import.meta.env.VITE_REWARD_SERVER_URL}
                  adConfig={getAdConfig()}
                  paymentNotice={paymentNotice}
                  onGoRewards={() => setActiveTab('rewards')}
                />
                <SubscriptionPricing
                  plans={SUBSCRIPTION_PLANS}
                  currentPlan={user.plan}
                  onSelectPlan={handleSelectPlan}
                  t={t}
                  paymentServerConfigured={!!import.meta.env.VITE_PAYMENT_SERVER_URL}
                />
              </>
            )}
          </section>
        </main>

        {/* Footer Info — 1차 출시에도 모든 탭에서 닿는 '내 기록 관리(초기화)' */}
        <footer style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
          <DataResetPanel onReset={handleResetData} />
          <FooterMeta t={t} />
        </footer>
      </div>

      {/* ⭐ 터치 → 추천 카드 모달 (카드 클릭은 포인트와 무관, 보상은 보상형 광고 시청 완료 시) */}
      <TouchAdModal
        open={touchModalOpen}
        status={missionStatus}
        onWatch={() => {
          setTouchModalOpen(false);
          startAdReward('mission');
        }}
        onClose={() => setTouchModalOpen(false)}
        onGoWeekly={() => {
          setTouchModalOpen(false);
          setTimeout(() => document.getElementById('weekly-attendance-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
        }}
        busy={adBusy}
      />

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
          <div style={{ background: '#FFFFFF', border: '1px solid rgba(16, 185, 129, 0.45)', color: 'var(--text-primary)', padding: '12px 18px', borderRadius: '12px', fontSize: '1rem', fontWeight: 700, boxShadow: '0 10px 26px -12px rgba(16, 24, 40, 0.35)' }}>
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
