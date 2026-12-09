export const FAMOUS_QUOTES = [
  { quote: "위대한 일을 하는 유일한 방법은 당신이 하는 일을 사랑하는 것입니다.", author: "스티브 잡스" },
  { quote: "당신이 할 수 있다고 믿든 할 수 없다고 믿든, 당신이 옳다.", author: "헨리 포드" },
  { quote: "미래를 예측하는 가장 좋은 방법은 미래를 창조하는 것이다.", author: "피터 드러커" },
  { quote: "성공은 매일 반복되는 작은 노력들의 합이다.", author: "로버트 콜리어" },
  { quote: "오늘의 작은 변화가 내일의 거대한 성공을 만든다.", author: "아놀드 슈워제네거" },
  { quote: "시작하는 방법은 말하기를 그만두고 행동하는 것이다.", author: "월트 디즈니" },
  { quote: "당신이 걸어온 길이 당신의 역사가 되고, 걸어갈 길이 당신의 비전이 된다.", author: "무명" }
];

export function getDailyQuote() {
  const today = new Date();
  const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24));
  return FAMOUS_QUOTES[dayOfYear % FAMOUS_QUOTES.length];
}

export const MOOD_EMOJIS = [
  { emoji: "🔥", label: "최고예요!", score: 5, color: "#EF4444" },
  { emoji: "😊", label: "좋았어요", score: 4, color: "#F59E0B" },
  { emoji: "😐", label: "무난해요", score: 3, color: "#10B981" },
  { emoji: "😮‍💨", label: "지쳤어요", score: 2, color: "#3B82F6" },
  { emoji: "🌧️", label: "힘들었어요", score: 1, color: "#8B5CF6" }
];

export const SUBSCRIPTION_PLANS = [
  {
    id: "free",
    name: "Starter (무료)",
    price: "₩0 / 월",
    badge: "기본",
    features: [
      "미라클 모닝 인증 & 오늘의 출석체크",
      "오늘의 터치 3번 · 보상형 광고 보고 포인트 적립 (하루 3회 · 회당 최대 +50P, 1~50P 랜덤)",
      "포인트 1x 기본 적립 (체크인 +5P ~ +10P)"
    ],
    highlight: false,
    cta: "현재 이용 중"
  },
  {
    id: "pro",
    name: "Pro (프로)",
    price: "₩29,000 / 월",
    badge: "인기 선택",
    features: [
      "미라클 모닝 · 출석체크 · 광고 포인트 적립 전체 이용",
      "포인트 1.2x 부스터 적립 (체크인 +6P)",
      "성장 대시보드 트리 구조 연간 5개 지원"
    ],
    highlight: false,
    cta: "Pro 업그레이드"
  },
  {
    id: "master",
    name: "Master (마스터)",
    price: "₩59,000 / 월",
    badge: "최고 프리미엄",
    features: [
      "모든 루틴 · 만보기 · 목표 트리 전체 이용",
      "포인트 1.5x 부스터 적립 (체크인 +8P)",
      "앱 내 전용 혜택(테마·뱃지·목표 부스터) 전체 이용 — 현금·기프티콘 교환 없음"
    ],
    highlight: true,
    cta: "Master 시작하기"
  }
];

// 2차 리워드 탭의 포인트 사용처 — 앱 내 비금전 혜택 전용.
// 2026-12-09 결정: 포인트를 현금·상품권·기프티콘 등 금전적 항목으로 교환하는 기능은 제공하지 않는다.
// (AdMob 보상형 광고의 직접 금전 항목 보상 금지 + 선불전자지급수단 규제 회피)
export const IN_APP_BENEFITS = [
  // 테마
  { id: 'theme-dawn', category: 'theme', name: '새벽 미라클 테마', desc: '루틴 화면 배경을 새벽 그라데이션으로 바꿉니다.', cost: 5000, imgBg: 'linear-gradient(135deg, #312E81, #8B5CF6)' },
  { id: 'theme-forest', category: 'theme', name: '숲의 아침 테마', desc: '기록 화면을 차분한 초록 톤으로 바꿉니다.', cost: 5000, imgBg: 'linear-gradient(135deg, #065F46, #10B981)' },
  { id: 'theme-neon', category: 'theme', name: '네온 플래너 테마', desc: '달력·스트릭 카드를 네온 색으로 강조합니다.', cost: 6000, imgBg: 'linear-gradient(135deg, #7C3AED, #EC4899)' },
  // 뱃지
  { id: 'badge-morning-30', category: 'badge', name: '30일 미라클 모닝 뱃지', desc: '미라클 모닝 인증 30일을 채우면 프로필에 표시됩니다.', cost: 3000, imgBg: 'linear-gradient(135deg, #F59E0B, #F97316)' },
  { id: 'badge-streak-100', category: 'badge', name: '100일 연속 뱃지', desc: '연속 달성 100일 기록을 프로필에 표시합니다.', cost: 7000, imgBg: 'linear-gradient(135deg, #DC2626, #F59E0B)' },
  { id: 'badge-earlybird', category: 'badge', name: '얼리버드 뱃지', desc: '05~06시 인증을 10번 채우면 받을 수 있는 뱃지입니다.', cost: 2500, imgBg: 'linear-gradient(135deg, #0EA5E9, #6366F1)' },
  // 목표 부스터
  { id: 'booster-goal', category: 'booster', name: '목표 부스터', desc: '목표 카드의 달성률을 별도로 강조해 보여줍니다.', cost: 2000, imgBg: 'linear-gradient(135deg, #6366F1, #A78BFA)' },
  // 기록 도구
  { id: 'tool-record-note', category: 'tool', name: '기록 노트 확장', desc: '하루 기록에 사진 메모 칸을 더합니다.', cost: 4000, imgBg: 'linear-gradient(135deg, #0F766E, #14B8A6)' }
];

// 신규 사용자의 목표 트리는 비어 있다. (데모 목표·진행률 없음)
// 목표는 목표·달력 탭에서 사용자가 직접 추가한다.
export const INITIAL_GOALS_TREE = [];

// 신규 사용자의 빈 초기 상태.
// 연속 기록·체크인 기록·투두·감사 일기 등에 데모 값을 넣지 않는다.
// (데모 값이 남아 있으면 처음 앱을 연 사용자가 남의 기록을 자기 것으로 본다.)
export const INITIAL_ROUTINE_DATA = {
  wakeTime: "06:30",
  affirmation: "",
  personalNote: "",
  todos: [],
  gratitudeEntries: [],
  selfPraise: "",
  feedbackDone: "",
  feedbackBetter: "",
  moodEmoji: "",
  energyScore: 0,
  streak: 0,
  lastCompletedDate: null,
  checkInHistory: []
};
