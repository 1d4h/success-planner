import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, UserRound, Award, Globe, Bell, BellOff } from 'lucide-react';
import MorningRoutine from './components/MorningRoutine';
import FirstSuccessCard from './components/FirstSuccessCard';
import GoalTracking from './components/GoalTracking';
import RewardStore from './components/RewardStore';
import SubscriptionPricing from './components/SubscriptionPricing';
import AuthHome from './components/AuthHome';
import AccountSheet from './components/AccountSheet';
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
import HomeOverview from './components/home/HomeOverview';
import PointsHistorySheet from './components/home/PointsHistorySheet';
import InAppBenefitsSheet from './components/home/InAppBenefitsSheet';
import TabNav from './components/TabNav';
import MembershipStatus from './components/MembershipStatus';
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
import { fetchServerTime, confirmServerTimeForCheckIn } from './lib/serverTime';
import {
  readSession,
  writeSession,
  ensureFreshSessionDetailed,
  refreshSessionDetailed,
  signOut as signOutSupabase,
  pullRemoteState,
  pushRemoteState,
  completeOAuthSignIn,
  hasOAuthCallback,
} from './lib/supabaseAuth';
import { isNativeApp, closeExternalAuth } from './lib/platform';
import { buildRemoteBundle, localSnapshot, mergeBundles, piecesFromRemote } from './lib/syncState';
import { readSyncMeta, writeSyncMeta, resolveLocalScope, pickLocalSnapshot, removeAccountStash } from './lib/accountScope';
import { deleteAccount } from './lib/accountDelete';
import { trackGuestStart, trackCheckin, trackRewardGranted } from './lib/analytics';
import { isStartGuest, withoutStartGuest } from './lib/startGuest';

// 게스트 안내 한 줄(가입 없이 시작했어요 · 기록은 이 기기에 저장됩니다)을 닫았는지 기억하는 키.
const GUEST_BANNER_KEY = 'sp_guest_banner_dismissed';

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
  // ───────── 계정(로그인) 상태 ─────────
  //  비로그인 첫 화면은 로그인·회원가입 홈(AuthHome)이다. '로그인 없이 체험'을 고른 기기는 sp_guest_mode 로 기억한다.
  const [authSession, setAuthSession] = useState(null); // { accessToken, refreshToken, expiresAt, userId, email, name }
  const [authReady, setAuthReady] = useState(false); // 저장된 세션 복원 시도 완료 여부
  const [guestMode, setGuestMode] = useState(() => {
    // 랜딩의 「로그인 없이 1분 체험 →」 링크(/app?start=guest) — 저장된 로그인 세션이 없으면
    // 로그인 폼을 건너뛰고 곧바로 게스트 모드로 연다. 세션이 있으면 파라미터와 무관하게 계정으로 들어간다.
    if (isStartGuest(window.location.search) && !readSession()) return true;
    try { return localStorage.getItem('sp_guest_mode') === 'true'; } catch { return false; }
  });
  // 게스트 안내 한 줄을 사용자가 X 로 닫았는지(이 기기에만 기억)
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(() => {
    try { return localStorage.getItem(GUEST_BANNER_KEY) === 'true'; } catch { return false; }
  });
  const startGuestHandledRef = useRef(false);
  const [hydrated, setHydrated] = useState(false); // 계정 기록 병합 완료(자동 저장 시작 조건)
  const [syncStatus, setSyncStatus] = useState('off'); // off | syncing | synced | error
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  // 홈 시트(포인트 내역 · 앱 내 혜택)와 포인트 새로고침 상태
  const [homeSheet, setHomeSheet] = useState(null); // 'history' | 'benefits' | null
  const [pointsRefreshing, setPointsRefreshing] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  // SNS 간편로그인(딥링크)이 실패했을 때 로그인 홈에 그대로 보여 줄 문장
  const [oauthError, setOauthError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // 최신 로컬 상태를 이벤트·비동기 함수에서 읽기 위한 참조
  const localStateRef = useRef(null);

  const [pushEnabled, setPushEnabled] = useState(() => {
    return localStorage.getItem('sp_push_enabled') === 'true';
  });

  // i18n Language State
  //  2026-12-13: 영어·일본어 사전은 아직 일부 화면만 번역돼 있어(헤더만 영어, 나머지 한글) 혼합 표기로 보였다.
  //  번역을 마칠 때까지 화면 언어는 한국어만 쓴다 — 예전에 English·日本語를 골라 둔 기기는 한국어로 되돌린다.
  const [lang, setLang] = useState(() => {
    const savedLang = localStorage.getItem('sp_lang');
    return savedLang === 'en' || savedLang === 'ja' ? 'ko' : (savedLang || 'ko');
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

  // 서버 기준 시각 보정 — 외부 시간 API 대신 같은 출처의 /api/time(서버 시계)만 부른다.
  // 실패하면 조용히 기기 시각을 그대로 쓴다(오차 0). 콘솔 오류를 남기지 않는다.
  const [timeOffset, setTimeOffset] = useState(0);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    let isMounted = true;
    fetchServerTime().then((sync) => {
      if (isMounted && sync.source === 'server') setTimeOffset(sync.offsetMs);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date(Date.now() + timeOffset));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeOffset]);

  // 미라클모닝 인증 시간대: 얼리버드 05:00~06:00(+10P) / 일반 모닝 06:00~08:00(+7P)
  // (화면 표시용 — 실제 적립 판정은 인증 버튼을 누를 때 서버 시각을 새로 확인해 내린다)
  const morningWindow = getMorningWindow(now);
  // 서버 시각을 다시 확인하는 동안 버튼을 잠가 두는 상태
  const [morningTimeChecking, setMorningTimeChecking] = useState(false);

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
  //  · 인증 시점마다 `/api/time` 으로 서버 시각을 다시 확인한다(가이드 §2·§4 와 같은 동작).
  //  · 서버 시각을 확인하지 못하면(오프라인·타임아웃) 기기 시계로 판정하지 않고 인증을 보류한다.
  //    기기 시계를 05~06시로 돌려 적립 창을 여는 것을 막기 위해서다.
  const handleCheckInMorning = async () => {
    if (morningTimeChecking) return;
    setMorningTimeChecking(true);
    let gate;
    try {
      gate = await confirmServerTimeForCheckIn();
    } catch {
      gate = null; // 예외도 '확인 실패'로 본다 — 기기 시각으로 적립하지 않는다
    } finally {
      setMorningTimeChecking(false);
    }
    if (!gate || !gate.ok) {
      showToast(t.morningTimeUnverifiedMsg);
      return;
    }
    // 방금 확인한 서버 오차로 판정한다 — 화면의 now(1초 단위 갱신)를 기다리지 않는다.
    const serverNow = new Date(Date.now() + gate.offsetMs);
    const window = getMorningWindow(serverNow);
    const todayStr = toLocalDateKey(serverNow);
    const claim = claimMorningCheckIn(routineData, {
      dayKey: todayStr,
      timeLabel: formatCheckInTime(serverNow),
      window,
    });
    if (!claim.ok) {
      if (claim.reason === 'OUTSIDE_MORNING_WINDOW') showToast(t.morningCheckInDisabledMsg);
      return;
    }
    // 오늘 받은 포인트를 기록에 함께 남긴다 — 「포인트 내역」 시트가 그대로 비춘다.
    setRoutineData(prev => ({ ...prev, ...claim.patch, morningCheckInPoints: claim.points }));
    addPoints(claim.points, window.phase === 'earlyBird' ? '미라클모닝 인증 (얼리버드)' : '미라클모닝 인증 (일반 모닝)');
    // GA4: 인증 적립(checkin · morning)
    trackCheckin('morning');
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
        dailyCheckInPoints: claim.points,
        checkInHistory: nextHistory,
        streak: computeCurrentStreak(nextHistory, todayStr),
        lastCompletedDate: todayStr
      };
    });
    addPoints(claim.points, '오늘의 출석체크');
    // GA4: 출석체크 적립(checkin · daily)
    trackCheckin('daily');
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
      // GA4: 보상 지급(reward_granted · 터치)
      trackRewardGranted(kind, result.points);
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
    if (result.ok) {
      // GA4: 보상 지급(reward_granted · 7일 완주 보너스·행운 상자·만보기 등)
      // 스트릭 복구처럼 포인트가 0인 보상은 보내지 않는다.
      if (Number(result.points) > 0) trackRewardGranted(kind, result.points);
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.5 } });
    }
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

  // 🗂️ 내 데이터 초기화 — 기기에 저장된 기록을 모두 지우고 첫 실행 상태로 되돌린다.
  //    계정 로그인 상태라면 계정의 동기화 사본도 같은 초기 상태로 맞춘다
  //    (기기만 지우고 계정을 그대로 두면 다음 로그인에 지운 기록이 되살아나서 더 혼란스럽다).
  const clearLocalData = () => {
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
    setHomeSheet(null);
    setLedger(normalizeLedger(null));
    ledgerRef.current = normalizeLedger(null);
    setStepLog({});
    setInvite(normalizeInviteState(null));
    setPaymentNotice(null);
    setPushEnabled(false);
    setLang('ko');
    setActiveTab('routine');
  };

  const handleResetData = () => {
    clearLocalData();
    if (authSession) {
      const freshSnapshot = localSnapshot({
        user: { name: FRESH_USER.name, points: 0 },
        email: authSession.email,
        lang: 'ko',
        pushEnabled: false,
        routineData: INITIAL_ROUTINE_DATA,
        goalsTree: INITIAL_GOALS_TREE,
        adState: normalizeAdState(null),
        weeklyState: normalizeWeeklyState(null),
        ledger: normalizeLedger(null),
        stepLog: {},
        invite: normalizeInviteState(null),
      }, authSession.email);
      lastSavedRef.current = '';
      writeSyncMeta({ ownerId: authSession.userId, points: 0 });
      pushWithFreshSession(authSession, { state: buildRemoteBundle(freshSnapshot), points: 0 }).then((res) => {
        if (res.ok) {
          lastSavedRef.current = snapshotSignature(freshSnapshot);
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        }
      });
    }
    showToast('기록을 초기화했어요.');
  };

  // ───────── 계정 기록 동기화(로그인 시 서버 사본과 병합) ─────────
  // 렌더마다 최신 로컬 상태를 참조에 담아 둔다(비동기 복원·저장에서 사용).
  localStateRef.current = { user, lang, pushEnabled, routineData, goalsTree, adState, weeklyState, ledger, stepLog, invite };
  const saveTimerRef = useRef(null);
  const lastSavedRef = useRef('');
  const hydrateRetryRef = useRef(null); // pull 실패 후 재시도 대기
  const hydrateAttemptRef = useRef(0);
  const hydratingRef = useRef(false);
  const sessionRef = useRef(null);
  sessionRef.current = authSession;

  /** 화면에 보이는 로컬 기록을 병합·저장 입력(LocalBundle)으로 만든다. */
  const localSnapshotOf = (email) => localSnapshot(localStateRef.current, email);

  /** 같은 내용을 반복 저장하지 않도록 쓰는 지문(저장 시각은 뺐다). */
  const snapshotSignature = (snap) => JSON.stringify(snap);

  /** 갱신된 세션을 화면·저장소에 반영한다. */
  const adoptSession = (session) => {
    writeSession(session);
    sessionRef.current = session;
    setAuthSession(session);
  };

  /** LocalBundle 을 화면 상태로 적용한다(계정 전환·보관 기록 복원 등에 사용). */
  const applyLocalState = (snap) => {
    setRoutineData({ ...INITIAL_ROUTINE_DATA, ...(snap.routineData || {}) });
    setGoalsTree(Array.isArray(snap.goalsTree) && snap.goalsTree.length > 0 ? snap.goalsTree : [...INITIAL_GOALS_TREE]);
    const nextAd = normalizeAdState(snap.adState);
    setAdState(nextAd);
    adStateRef.current = nextAd;
    const nextWeekly = normalizeWeeklyState(snap.weeklyState);
    setWeeklyState(nextWeekly);
    weeklyStateRef.current = nextWeekly;
    const nextLedger = normalizeLedger(snap.ledger);
    setLedger(nextLedger);
    ledgerRef.current = nextLedger;
    setStepLog(normalizeStepLog(snap.stepLog));
    setInvite(normalizeInviteState(snap.invite));
    if (snap.lang) setLang(snap.lang);
    setPushEnabled(Boolean(snap.pushEnabled));
    setUser(prev => ({
      ...prev,
      name: snap.name || prev.name,
      points: Math.max(0, Number(snap.points) || 0),
      email: snap.email || prev.email,
    }));
  };

  const applyRemotePieces = (pieces) => {
    if (pieces.routineData && typeof pieces.routineData === 'object') setRoutineData(pieces.routineData);
    if (Array.isArray(pieces.goalsTree)) setGoalsTree(pieces.goalsTree);
    if (pieces.adState) setAdState(normalizeAdState(pieces.adState));
    if (pieces.weeklyState) setWeeklyState(normalizeWeeklyState(pieces.weeklyState));
    if (pieces.ledger) setLedger(normalizeLedger(pieces.ledger));
    if (pieces.stepLog) setStepLog(normalizeStepLog(pieces.stepLog));
    if (pieces.invite) setInvite(normalizeInviteState(pieces.invite));
    if (pieces.lang) setLang(pieces.lang);
    if (typeof pieces.pushEnabled === 'boolean') setPushEnabled(pieces.pushEnabled);
    if (pieces.name) setUser(prev => ({ ...prev, name: pieces.name }));
  };

  /** 정말 다시 로그인해야 할 때만 부른다(refresh token 무효). 네트워크 오류로는 부르지 않는다. */
  const handleSessionExpired = () => {
    if (hydrateRetryRef.current) { clearTimeout(hydrateRetryRef.current); hydrateRetryRef.current = null; }
    writeSession(null);
    sessionRef.current = null;
    setAuthSession(null);
    setSyncStatus('off');
    setHydrated(false);
    setAuthNotice('로그인이 만료되었어요. 다시 로그인해 주세요.');
  };

  /**
   * 저장(upsert) — 만료가 임박한 토큰은 먼저 갱신하고, 서버가 401 을 주면 한 번만 더 갱신해 재시도한다.
   * 실패는 '세션이 무효(SESSION_EXPIRED)' / '지금 연결 안 됨(network·기타)' 으로 구분해 돌려준다.
   */
  const pushWithFreshSession = async (session, payload) => {
    const check = await ensureFreshSessionDetailed(session);
    if (check.status === 'expired') return { ok: false, code: 'SESSION_EXPIRED' };
    if (check.status === 'offline') return { ok: false, code: 'network' };
    const current = check.session;
    if (current !== session) adoptSession(current);
    let res = await pushRemoteState(current, payload);
    if (!res.ok && res.code === 'SESSION_EXPIRED') {
      const retry = await refreshSessionDetailed(current);
      if (retry.ok) {
        adoptSession(retry.session);
        res = await pushRemoteState(retry.session, payload);
      } else if (retry.reason === 'network') {
        return { ok: false, code: 'network' };
      }
    }
    return res;
  };

  /** 서버 기록 읽기(pull) — 401 이면 한 번 갱신해 재시도한다. */
  const pullWithFreshSession = async (session) => {
    try {
      return await pullRemoteState(session);
    } catch (err) {
      if (!err || err.message !== 'SESSION_EXPIRED') throw err;
      const retry = await refreshSessionDetailed(session);
      if (!retry.ok) throw new Error(retry.reason === 'network' ? 'NETWORK' : 'SESSION_EXPIRED');
      adoptSession(retry.session);
      return await pullRemoteState(retry.session);
    }
  };

  /** 연결 문제로 병합·저장을 못 했을 때: 세션은 그대로 두고 점점 간격을 늘려 다시 시도한다. */
  const scheduleHydrateRetry = () => {
    setSyncStatus('offline');
    if (hydrateRetryRef.current) clearTimeout(hydrateRetryRef.current);
    const attempt = Math.min(hydrateAttemptRef.current + 1, 6);
    hydrateAttemptRef.current = attempt;
    const delay = Math.min(5000 * 2 ** (attempt - 1), 60000);
    hydrateRetryRef.current = setTimeout(() => {
      hydrateRetryRef.current = null;
      const current = sessionRef.current;
      if (current) hydrateFromRemote(current);
    }, delay);
  };

  /** 로컬 기록을 서버에 올린다(자동 저장·앱 가려질 때 flush). */
  const saveToServer = async (session) => {
    const snap = localSnapshotOf(session.email);
    const signature = snapshotSignature(snap);
    if (signature === lastSavedRef.current) return;
    setSyncStatus('syncing');
    const res = await pushWithFreshSession(session, { state: buildRemoteBundle(snap), points: snap.points });
    if (res.ok) {
      lastSavedRef.current = signature;
      writeSyncMeta({ ownerId: session.userId, points: snap.points });
      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
    } else if (res.code === 'SESSION_EXPIRED') {
      handleSessionExpired();
    } else {
      // 네트워크·서버 일시 오류: 세션과 로컬 기록은 그대로 두고 연결되면 다시 올린다.
      scheduleHydrateRetry();
    }
  };

  /**
   * 로그인 직후 병합.
   *  - pull 이 성공해야만 자동 저장을 켠다(실패한 채 저장하면 다른 기기 기록을 통째로 덮어쓴다 — 리뷰 #4).
   *  - 같은 기기의 다른 계정 기록은 섞지 않고 그 계정 앞으로 보관한다(리뷰 #7).
   */
  const hydrateFromRemote = async (session) => {
    if (hydratingRef.current) return;
    hydratingRef.current = true;
    setSyncStatus('syncing');
    let next = session;
    try {
      const check = await ensureFreshSessionDetailed(session);
      if (check.status === 'expired') { handleSessionExpired(); return; }
      if (check.status === 'offline') { scheduleHydrateRetry(); return; }
      if (check.session !== session) {
        next = check.session;
        adoptSession(next);
      }

      const meta = readSyncMeta();
      const scope = resolveLocalScope(meta.ownerId, next.userId);
      // 같은 계정을 쓰던 기기라면 기기 포인트가 최신(쓴 포인트 반영) — 처음 올리는 기기만 큰 값
      const pointsBase = meta.ownerId === next.userId ? meta.points : null;
      const picked = pickLocalSnapshot({
        scope,
        ownerId: meta.ownerId,
        current: localSnapshotOf(next.email),
        userId: next.userId,
      });
      if (picked.stashedPrevious || picked.inheritedStash) applyLocalState(picked.snapshot);
      // 계정 전환 직후 연결이 끊겨도 다시 '빈 기록'으로 덮어쓰지 않도록 주인을 먼저 이 계정으로 바꾼다.
      if (scope !== 'same') writeSyncMeta({ ownerId: next.userId, points: pointsBase });
      const snapshot = { ...picked.snapshot, email: next.email };

      const remote = await pullWithFreshSession(next);
      const merged = mergeBundles(
        snapshot,
        remote ? { ...(remote.state || {}), points: remote.points } : null,
        { todayKey: toLocalDateKey(), pointsBase },
      );
      applyRemotePieces(piecesFromRemote(merged.state));
      // 회원가입 때 입력한 이름이 계정의 표시 이름이다(기기 기본값 '성공 러너'를 덮어쓴다).
      const accountName = (next.name || '').trim();
      if (accountName) merged.state.name = accountName;
      setUser(prev => ({
        ...prev,
        name: accountName || merged.state.name || prev.name,
        email: next.email || prev.email,
        points: merged.points,
      }));

      // 병합이 끝났으니 이 기기 기록의 주인을 이 계정으로 확정한다(이후 자동 저장 대상).
      writeSyncMeta({ ownerId: next.userId, points: merged.points });
      if (picked.inheritedStash) removeAccountStash(next.userId);
      lastSavedRef.current = snapshotSignature(localSnapshot({
        user: { name: accountName || merged.state.name || '', points: merged.points },
        email: next.email,
        lang: merged.state.lang,
        pushEnabled: merged.state.pushEnabled,
        routineData: merged.state.routine,
        goalsTree: merged.state.goals,
        adState: merged.state.adMissions,
        weeklyState: merged.state.weekly,
        ledger: merged.state.ledger,
        stepLog: merged.state.stepLog,
        invite: merged.state.invite,
      }, next.email));
      setHydrated(true);
      hydrateAttemptRef.current = 0;

      const res = await pushWithFreshSession(next, { state: merged.state, points: merged.points });
      if (res.ok) {
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      } else if (res.code === 'SESSION_EXPIRED') {
        handleSessionExpired();
        return;
      } else {
        setSyncStatus('offline');
      }
      if (merged.migrated) setAuthNotice('이 기기에 있던 기록을 계정으로 옮겼어요.');
      else if (merged.addedCheckIns > 0) setAuthNotice(`이 기기 기록 ${merged.addedCheckIns}일을 계정 기록과 합쳤어요.`);
    } catch (err) {
      if (err && err.message === 'SESSION_EXPIRED') handleSessionExpired();
      // pull 실패: hydrated 를 켜지 않아 자동 저장(전체 덮어쓰기)을 막고, 연결되면 다시 병합한다.
      else scheduleHydrateRetry();
    } finally {
      hydratingRef.current = false;
    }
  };

  // 앱 시작: 저장된 세션 복원 → (무효면 로그인 홈) → 로컬 기록으로 먼저 화면을 열고 → 계정 기록과 병합
  useEffect(() => {
    const saved = readSession();
    if (!saved) {
      setAuthReady(true);
      setHydrated(true);
      return undefined;
    }
    setAuthSession(saved);
    sessionRef.current = saved;
    setAuthReady(true);
    setSyncStatus('syncing');
    hydrateFromRemote(saved);
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // `/app?start=guest` — 랜딩 체험 링크로 들어온 경우 한 번만 처리한다.
  //  · 파라미터는 주소창에서 지운다(게스트 선택은 sp_guest_mode 가 기억 → 새로고침에도 게스트 유지, 뒤로가기는 랜딩으로).
  //  · 저장된 로그인 세션이 있으면 파라미터와 무관하게 계정으로 들어간다(기존 사용자 흐름 유지).
  useEffect(() => {
    if (startGuestHandledRef.current) return;
    if (!isStartGuest(window.location.search)) return;
    startGuestHandledRef.current = true;
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${withoutStartGuest(window.location.search)}${window.location.hash}`);
    } catch { /* 주소를 못 바꾸는 환경은 무시 */ }
    if (readSession()) return;
    try { localStorage.setItem('sp_guest_mode', 'true'); } catch { /* 무시 */ }
    setGuestMode(true);
    setAuthNotice('');
    // GA4: 게스트 사용 시작(랜딩의 「로그인 없이 1분 체험」)
    trackGuestStart();
  }, []);

  // 로그인 상태: 로컬 기록이 바뀌면 1.5초 쉬는 동안 모았다가 서버에 저장한다.
  // (pull 이 성공해 hydrated 가 켜진 뒤에만 저장한다 — 병합 전 덮어쓰기 방지)
  useEffect(() => {
    if (!authSession || !hydrated) return undefined;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      saveToServer(authSession);
    }, 1500);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [authSession, hydrated, user, lang, pushEnabled, routineData, goalsTree, adState, weeklyState, ledger, stepLog, invite]); // eslint-disable-line react-hooks/exhaustive-deps

  // 화면이 가려지거나 앱이 닫힐 때: 1.5초 대기 중인 변경을 바로 보낸다(마지막 입력 유실 방지).
  useEffect(() => {
    if (!authSession || !hydrated) return undefined;
    const flush = () => {
      if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
      const current = sessionRef.current;
      if (current) saveToServer(current);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authSession, hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // 다시 연결됐거나 앱으로 돌아왔을 때: 병합이 안 끝났거나 저장이 밀렸으면 다시 시도한다.
  useEffect(() => {
    const retry = () => {
      const current = sessionRef.current;
      if (!current) return;
      if (!hydrated || syncStatus === 'offline') hydrateFromRemote(current);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hydrated, syncStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAuthenticated = async (session) => {
    adoptSession(session);
    setGuestMode(false);
    try { localStorage.setItem('sp_guest_mode', 'false'); } catch { /* 무시 */ }
    setAuthNotice('');
    setOauthError('');
    setHydrated(false);
    await hydrateFromRemote(session);
    showToast(`${session.name || session.email} 계정으로 로그인했어요.`);
  };

  // Android: 외부 브라우저(카카오·Google 로그인)에서 딥링크로 돌아오면 세션을 마무리한다.
  //  - 인앱 WebView 는 Google 이 disallowed_useragent 로 막기 때문에 로그인은 항상 외부 브라우저에서 한다.
  //  - 돌아온 주소 형식: com.d4h.successplanner://auth/callback?code=…&state=…
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    let disposed = false;
    let handle = null;
    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const listener = await CapApp.addListener('appUrlOpen', async (event) => {
          const url = event?.url || '';
          if (!url || !hasOAuthCallback(url)) return;
          const result = await completeOAuthSignIn(url);
          closeExternalAuth();
          if (result.ok) {
            await handleAuthenticated(result.session);
          } else if (!result.cancelled) {
            setOauthError(result.message);
            showToast(result.message);
          }
        });
        if (disposed) listener.remove();
        else handle = listener;
      } catch {
        /* 플러그인이 없는 웹 환경 */
      }
    })();
    return () => {
      disposed = true;
      try { handle?.remove(); } catch { /* 무시 */ }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGuestStart = () => {
    try { localStorage.setItem('sp_guest_mode', 'true'); } catch { /* 무시 */ }
    setGuestMode(true);
    setAuthNotice('');
    // GA4: 게스트 사용 시작(로그인 없이 체험하기)
    trackGuestStart();
  };

  const handleOpenLogin = () => {
    try { localStorage.setItem('sp_guest_mode', 'false'); } catch { /* 무시 */ }
    setAccountOpen(false);
    setGuestMode(false);
  };

  // 게스트 안내 한 줄 닫기 — 닫으면 이 기기에서 다시 보여 주지 않는다.
  const dismissGuestBanner = () => {
    setGuestBannerDismissed(true);
    try { localStorage.setItem(GUEST_BANNER_KEY, 'true'); } catch { /* 무시 */ }
  };

  const handleLogout = async () => {
    const current = authSession;
    setAccountOpen(false);
    // 로그아웃 직전에 밀린 변경을 먼저 올린다(1.5초 대기 중인 저장 유실 방지).
    if (current && hydrated) {
      try { await saveToServer(current); } catch { /* 오프라인이면 아래 로컬 로그아웃은 진행 */ }
    }
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    await signOutSupabase(current);
    writeSession(null);
    sessionRef.current = null;
    setAuthSession(null);
    setSyncStatus('off');
    setLastSyncedAt(null);
    setHydrated(true);
    try { localStorage.setItem('sp_guest_mode', 'true'); } catch { /* 무시 */ }
    setGuestMode(true);
    setAuthNotice('');
    setOauthError('');
    showToast('로그아웃했어요. 이 기기 기록은 그대로 남아 있어요.');
  };

  const handleDeleteAccount = async () => {
    if (!authSession) return;
    setDeleting(true);
    setDeleteError('');
    const res = await deleteAccount(authSession);
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(res.message || '계정을 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      return;
    }
    // 서버 계정과 기록이 지워졌으니 이 기기에 남은 같은 기록도 지운다.
    clearLocalData();
    removeAccountStash(authSession.userId);
    writeSyncMeta({ ownerId: null, points: null });
    if (hydrateRetryRef.current) { clearTimeout(hydrateRetryRef.current); hydrateRetryRef.current = null; }
    writeSession(null);
    sessionRef.current = null;
    setAuthSession(null);
    setSyncStatus('off');
    setLastSyncedAt(null);
    setHydrated(true);
    setAccountOpen(false);
    try { localStorage.setItem('sp_guest_mode', 'false'); } catch { /* 무시 */ }
    setGuestMode(false);
    setAuthNotice('계정과 기록을 삭제했어요. 이용해 주셔서 감사합니다.');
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

  // ───────── 홈 3단(내 포인트 · 오늘 성공 · 오늘 할 일) ─────────
  // 1차(2탭)에는 실제로 있는 기능만 올린다. 만보기 타일은 2차(5탭)에서만 추가된다.
  const todayStepDone = stepStatus.claimedCount > 0;
  const weeklyDone = weeklyBoard.complete || weeklyBoard.bonusClaimed;
  const homeTasks = [
    {
      id: 'morning',
      label: '미라클모닝',
      sub: morningDone ? '완료' : morningWindow.phase === 'closed' ? '5~8시' : '인증하기',
      done: morningDone,
      badge: morningDone ? 0 : 1,
    },
    {
      id: 'checkin',
      label: '출석체크',
      sub: isDailyCheckedInToday ? '완료' : '+5P',
      done: isDailyCheckedInToday,
      badge: isDailyCheckedInToday ? 0 : 1,
    },
    ...(phase2 ? [{
      id: 'steps',
      label: '만보기',
      sub: `${Number(stepStatus.steps || 0).toLocaleString()}걸음`,
      done: todayStepDone,
      badge: 0,
    }] : []),
    {
      id: 'touch',
      label: '오늘의 터치',
      sub: `${missionStatus.used}/${missionStatus.limit}회`,
      done: missionStatus.used > 0,
      badge: missionStatus.used > 0 ? 0 : missionStatus.limit,
    },
    {
      id: 'weekly',
      label: '주간 완주',
      sub: `${weeklyBoard.checkedCount}/7일`,
      done: weeklyDone,
      badge: weeklyDone ? 0 : Math.max(0, 7 - weeklyBoard.checkedCount),
    },
  ];
  const homeDoneCount = homeTasks.filter((task) => task.done).length;

  // 오늘 적립 내역 — 포인트 내역 시트에 그대로 보여 준다(없는 항목은 비운다).
  const todayAdViews = adState?.days?.[todayStr]?.missionViews || [];
  const weekStartKey = weeklyBoard.weekStart;
  const weekClaim = weeklyState?.claims?.[weekStartKey] || null;
  const todayPointItems = [];
  if (morningDone) {
    todayPointItems.push({ id: 'morning', kind: 'morning', title: '미라클모닝 인증', time: routineData.morningCheckInTime, points: Number(routineData.morningCheckInPoints) || 0 });
  }
  if (isDailyCheckedInToday) {
    todayPointItems.push({ id: 'checkin', kind: 'checkin', title: '오늘의 출석체크', time: routineData.dailyCheckInTime, points: Number(routineData.dailyCheckInPoints) || 0 });
  }
  if (todayAdViews.length > 0) {
    todayPointItems.push({
      id: 'touch',
      kind: 'touch',
      title: `오늘의 터치 ${todayAdViews.length}회`,
      time: '보상형 광고 시청',
      points: todayAdViews.reduce((sum, view) => sum + (Number(view.points) || 0), 0),
    });
  }
  if (weekClaim && weekClaim.at >= new Date(`${todayStr}T00:00:00`).getTime()) {
    todayPointItems.push({ id: 'weekly', kind: 'weekly', title: '주간 완주 보너스', time: '7일 완주', points: Number(weekClaim.points) || 0 });
  }
  const todayPointTotal = todayPointItems.reduce((sum, item) => sum + (Number(item.points) || 0), 0);

  /** 홈 타일에서 「오늘 할 일」 카드 위치로 부드럽게 이동한다(고정 헤더에 가리지 않게 84px 여유). */
  const focusHomeTask = (id) => {
    const ids = { morning: 'miracle-morning-title', checkin: 'daily-check-title', touch: 'touch-ad-title', weekly: 'weekly-attendance-title' };
    const el = document.getElementById(ids[id]);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  // 타일을 누르면 바로 할 수 있는 일은 즉시 실행하고, 아니면 해당 카드로 데려간다.
  const handleHomeTask = (id) => {
    if (id === 'morning') {
      if (morningDone) { showToast('오늘 미라클모닝 인증을 마쳤어요.'); focusHomeTask(id); return; }
      if (morningWindow.phase === 'closed') { showToast(t.morningWindowClosedNotice); focusHomeTask(id); return; }
      handleCheckInMorning();
      return;
    }
    if (id === 'checkin') {
      if (isDailyCheckedInToday) { showToast('오늘 출석체크를 마쳤어요.'); focusHomeTask(id); return; }
      handleCheckInDaily();
      return;
    }
    if (id === 'steps') { setActiveTab('steps'); return; }
    if (id === 'touch') {
      if (!adBusy && missionStatus.canWatch) { setTouchModalOpen(true); return; }
      showToast(missionStatus.reason === 'DAILY_LIMIT' ? '오늘 터치를 모두 마쳤어요. 내일 다시 만나요.' : '잠시 후에 다시 터치할 수 있어요.');
      focusHomeTask(id);
      return;
    }
    focusHomeTask(id);
  };

  const handleGaugeClick = () => {
    const next = homeTasks.find((task) => !task.done);
    if (!next) { showToast('오늘 할 일을 모두 마쳤어요!'); return; }
    showToast(`다음 할 일 · ${next.label}`);
    focusHomeTask(next.id);
  };

  /** 포인트 새로고침 — 로그인 상태면 계정 기록과 다시 맞추고, 게스트면 이 기기 기록만 알린다. */
  const handleRefreshPoints = async () => {
    if (pointsRefreshing) return;
    if (!authSession) { showToast('게스트는 이 기기에만 저장돼요. 로그인하면 다른 기기와도 맞춰져요.'); return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('오프라인이에요. 연결되면 다시 맞춰요.');
      return;
    }
    setPointsRefreshing(true);
    try {
      await hydrateFromRemote(authSession);
      showToast('포인트를 새로고침했어요.');
    } finally {
      setPointsRefreshing(false);
    }
  };

  // 첫 화면: 세션 복원 전에는 짧은 로딩 화면, 로그인도 게스트도 아니면 로그인·회원가입 홈
  if (!authReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F6F8FC', color: 'var(--text-secondary)', fontSize: '1.0625rem', fontWeight: 700 }}>
        불러오는 중…
      </div>
    );
  }
  if (!authSession && !guestMode) {
    return (
      <AuthHome
        onAuthenticated={handleAuthenticated}
        onGuest={handleGuestStart}
        initialNotice={authNotice}
        initialError={oauthError}
      />
    );
  }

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
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #2DD4BF, #0D9488)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(13, 148, 136, 0.32)'
              }}>
                <Sparkles size={18} color="#FFFFFF" />
              </div>
              <h1 className="app-title" style={{ fontSize: '1.35rem', fontWeight: 900, color: '#111827', letterSpacing: '-0.6px', whiteSpace: 'nowrap' }}>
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
                  {/* 번역이 끝나기 전까지는 고를 수 없다 — 고르면 일부만 번역된 혼합 화면이 나온다. */}
                  <option value="en" disabled style={{ background: '#FFFFFF' }}>English (준비 중)</option>
                  <option value="ja" disabled style={{ background: '#FFFFFF' }}>日本語 (준비 중)</option>
                </select>
              </div>

              {/* User Points Badge — 1차 출시에는 홈 「내 포인트」 카드가 대신 보여 주므로 헤더에는 두지 않는다.
                  2차(5탭)에서는 리워드 탭으로 가는 지름길로 남긴다. */}
              {phase2 && (
                <button
                  type="button"
                  className="app-points"
                  onClick={() => setActiveTab('rewards')}
                  aria-label={`보유 포인트 ${user.points.toLocaleString()}P, 리워드 탭으로 이동`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'rgba(20, 184, 166, 0.1)',
                    border: '1px solid rgba(20, 184, 166, 0.32)',
                    padding: '3px 10px',
                    borderRadius: '14px',
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit'
                  }}
                >
                  <Award size={16} color="#0F766E" />
                  <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--mint-700)' }}>
                    {user.points.toLocaleString()} P
                  </span>
                </button>
              )}

              {/* 계정 메뉴 (프로필·동기화 상태·로그아웃·기록 초기화·계정 삭제) */}
              <button
                type="button"
                className="app-user app-account"
                onClick={() => setAccountOpen(true)}
                aria-label={authSession ? `계정 메뉴 열기 — ${user.name}` : '계정 메뉴 열기 — 게스트'}
                title="내 계정"
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
                  background: authSession ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-subtle)',
                  border: `1px solid ${authSession ? 'rgba(99, 102, 241, 0.28)' : 'var(--border-color)'}`,
                  borderRadius: '12px', padding: '5px 9px', color: 'var(--text-primary)',
                }}
              >
                <UserRound size={17} color={authSession ? '#4338CA' : 'var(--text-muted)'} aria-hidden="true" />
                <span className="app-user-name" style={{ fontSize: '0.9375rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {authSession
                    ? <span className="app-user-name-text">{user.name || '내 계정'}</span>
                    : <span>로그인</span>}
                </span>
                {authSession && (syncStatus === 'error' || syncStatus === 'offline') && (
                  <span aria-label="동기화 대기 중" style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#F59E0B' }} />
                )}
              </button>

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

        {/* 게스트 안내 한 줄 — 가입 없이 시작했음을 알리고 기록이 이 기기에만 남는다는 점을 짧게 알린다 (X 로 닫기) */}
        {!authSession && guestMode && !guestBannerDismissed && (
          <div
            className="guest-banner"
            data-testid="guest-banner"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
              padding: '4px 4px 4px 12px', borderRadius: '12px',
              background: '#EEF2FF', border: '1px solid #C7D2FE',
              color: '#1E1B4B', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.4,
            }}
          >
            <span style={{ minWidth: 0 }}>가입 없이 시작했어요 · 기록은 이 기기에 저장됩니다</span>
            <button
              type="button"
              onClick={dismissGuestBanner}
              aria-label="게스트 안내 닫기"
              style={{
                flexShrink: 0, minWidth: '44px', minHeight: '44px',
                background: 'none', border: 'none', color: '#3730A3',
                fontSize: '1.25rem', fontWeight: 800, cursor: 'pointer', lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>
        )}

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
                {/* 🏠 홈 3단 — 내 포인트 · 오늘 성공 · 오늘 할 일 (2026-12-11 참고 화면 반영) */}
                <HomeOverview
                  points={user.points}
                  tasks={homeTasks}
                  doneCount={homeDoneCount}
                  syncing={pointsRefreshing}
                  onRefresh={handleRefreshPoints}
                  onOpenHistory={() => setHomeSheet('history')}
                  onOpenBenefits={() => setHomeSheet('benefits')}
                  onTask={handleHomeTask}
                  onGauge={handleGaugeClick}
                  firstSuccess={(
                    <FirstSuccessCard
                      routineData={routineData}
                      isDailyCheckedIn={isDailyCheckedInToday}
                      onCheckInDaily={handleCheckInDaily}
                      t={t}
                    />
                  )}
                />

                <MorningRoutine
                  routineData={routineData}
                  setRoutineData={setRoutineData}
                  onCheckInMorning={handleCheckInMorning}
                  adBonus={phase2 ? <CheckInAdBonus status={getCheckInBonusStatus(adState, todayStr, 'morning', morningDone)} onWatch={() => startAdReward('morning', morningDone)} busy={adBusy} /> : null}
                  isMorningCheckedIn={morningDone}
                  morningPhase={morningWindow.phase}
                  isMorningChecking={morningTimeChecking}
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

            {/* 🎯 목표·달력: 연간·월간·일간 목표 + 체크인 캘린더 + 최장 스트릭 (출석체크는 루틴 탭 한 곳) */}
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

        {/* Footer Info — 기록 초기화·계정 관리는 상단 계정 메뉴로 옮겼다(실수 방지). */}
        <footer style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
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

      {/* 홈 시트 — 포인트 내역(오늘 적립) / 앱 내 혜택(포인트 사용처 안내) */}
      <PointsHistorySheet
        open={homeSheet === 'history'}
        onClose={() => setHomeSheet(null)}
        items={todayPointItems}
        todayTotal={todayPointTotal}
        points={user.points}
      />
      <InAppBenefitsSheet
        open={homeSheet === 'benefits'}
        onClose={() => setHomeSheet(null)}
        benefits={IN_APP_BENEFITS}
        rewardsReady={phase2}
        onGoRewards={() => { setHomeSheet(null); setActiveTab('rewards'); }}
      />

      {/* 계정 메뉴(프로필·동기화·로그아웃·기록 초기화·계정 삭제) — 푸터의 초기화 카드를 이 안으로 옮겼다 */}
      <AccountSheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={user}
        isSignedIn={!!authSession}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        onLogin={handleOpenLogin}
        onLogout={handleLogout}
        onReset={handleResetData}
        onDeleteAccount={handleDeleteAccount}
        deleting={deleting}
        deleteError={deleteError}
      />

    </div>
  );
}
