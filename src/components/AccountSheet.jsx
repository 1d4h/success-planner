import React, { useEffect, useRef, useState } from 'react';
import { X, UserRound, CloudCheck, CloudOff, RefreshCw, Trash2, LogOut, LogIn, ChevronRight, ShieldCheck, AlertTriangle } from 'lucide-react';

/**
 * 계정 메뉴(계정 시트).
 *
 *  - 예전에는 모든 탭의 푸터에 '내 기록 관리(로컬 기록 초기화)' 카드가 크게 붙어 있었다.
 *    일반 사용자가 실수로 누르면 되돌릴 수 없고, 화면에서도 불안한 요소라
 *    이 시트 안쪽으로 옮기고 2단계 확인을 거치게 했다.
 *  - 로그인 상태에서는 계정(이메일)·동기화 상태·로그아웃·계정 삭제를,
 *    게스트 상태에서는 로그인 안내만 보여 준다.
 */

const sheetWrap = {
  position: 'fixed', inset: 0, zIndex: 1200,
  background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)',
  display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
};
const panelStyle = {
  width: '100%', maxWidth: '520px', maxHeight: 'calc(100vh - 40px)', overflowY: 'auto',
  background: '#FFFFFF', borderTopLeftRadius: '22px', borderTopRightRadius: '22px',
  padding: '18px 18px 26px', display: 'flex', flexDirection: 'column', gap: '14px',
  boxShadow: '0 -18px 44px -24px rgba(15, 23, 42, 0.5)',
};
const rowStyle = {
  display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
  minHeight: '52px', padding: '12px 14px', borderRadius: '14px', cursor: 'pointer',
  background: 'var(--bg-subtle)', border: '1px solid var(--border-color)',
  color: 'var(--text-primary)', fontSize: '1.0625rem', fontWeight: 700, textAlign: 'left',
};
const sectionTitle = { fontSize: '0.9375rem', fontWeight: 800, color: 'var(--text-muted)', margin: 0 };

function formatAgo(ts) {
  if (!ts) return '아직 없음';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60_000) return '방금 전';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}분 전`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}시간 전`;
  return `${Math.floor(diff / 86_400_000)}일 전`;
}

export default function AccountSheet({
  open,
  onClose,
  user,
  isSignedIn,
  syncStatus = 'off',
  lastSyncedAt = null,
  onLogin,
  onLogout,
  onReset,
  onDeleteAccount,
  deleting = false,
  deleteError = '',
}) {
  const [step, setStep] = useState('main'); // main | reset1 | reset2 | delete1 | delete2
  const [confirmed, setConfirmed] = useState(false);
  const closeRef = useRef(null);  // onClose 는 부모가 매 렌더마다 새로 만든다. 그대로 의존성에 넣으면 배경 동기화 상태가 바뀔 때마다
  // 효과가 다시 돌아 단계가 main 으로 되돌아간다(초기화 확인 도중 튕기는 원인).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    setStep('main');
    setConfirmed(false);
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current?.(); };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const syncLabel = !isSignedIn
    ? '이 기기에만 저장 중'
    : syncStatus === 'syncing'
      ? '동기화 중…'
      : syncStatus === 'error'
        ? '동기화 대기 중 (연결을 확인해 주세요)'
        : syncStatus === 'offline'
          ? '오프라인 · 연결되면 이어서 동기화해요'
          : syncStatus === 'synced'
            ? `동기화됨 · ${formatAgo(lastSyncedAt)}`
            : '동기화 준비 중';

  const SyncIcon = !isSignedIn || syncStatus === 'error' || syncStatus === 'offline' ? CloudOff : CloudCheck;

  return (
    <div style={sheetWrap} onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="account-sheet-title" style={panelStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <h2 id="account-sheet-title" style={{ fontSize: '1.25rem', fontWeight: 900, margin: 0, color: 'var(--text-primary)' }}>내 계정</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="계정 메뉴 닫기" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '6px' }}>
            <X size={22} />
          </button>
        </div>

        {step === 'main' && (
          <>
            {/* 계정 정보 */}
            <section style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px', borderRadius: '16px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
              <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: 'linear-gradient(135deg, #6366F1, #EC4899)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <UserRound size={24} color="#FFFFFF" aria-hidden="true" />
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: '1.0625rem', fontWeight: 800, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user?.name || '성공 러너'}
                </p>
                <p style={{ margin: '2px 0 0', fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {isSignedIn ? (user?.email || '이메일 없음') : '게스트로 사용 중 (로그인 안 함)'}
                </p>
              </div>
            </section>

            {/* 동기화 상태 */}
            <section aria-label="기록 동기화 상태" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 4px', color: syncStatus === 'error' ? '#B45309' : 'var(--text-secondary)', fontSize: '0.9375rem', fontWeight: 700 }}>
              <SyncIcon size={18} aria-hidden="true" />
              <span>{syncLabel}</span>
              {isSignedIn && (
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>· 보유 {Number(user?.points || 0).toLocaleString()}P</span>
              )}
            </section>

            {!isSignedIn && (
              <button type="button" style={{ ...rowStyle, background: 'rgba(99, 102, 241, 0.08)', borderColor: 'rgba(99, 102, 241, 0.3)', color: '#3730A3' }} onClick={onLogin}>
                <LogIn size={19} aria-hidden="true" />
                <span style={{ flex: 1 }}>로그인해서 기록 이어가기</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
            {!isSignedIn && (
              <p style={{ margin: 0, padding: '0 4px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                지금 쌓은 기록은 이 기기에만 있어요. 로그인하면 기기를 바꿔도 그대로 이어지고, 지금 기록도 계정으로 옮겨집니다.
              </p>
            )}

            {/* 기록 관리 */}
            <div style={{ height: '1px', background: 'var(--border-color)', margin: '2px 0' }} />
            <p style={sectionTitle}>기록 관리</p>
            <button type="button" style={rowStyle} onClick={() => setStep('reset1')}>
              <RefreshCw size={19} aria-hidden="true" />
              <span style={{ flex: 1 }}>내 기록 초기화</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>

            {/* 계정 관리 */}
            <p style={sectionTitle}>계정 관리</p>
            {isSignedIn ? (
              <>
                <button type="button" style={rowStyle} onClick={onLogout}>
                  <LogOut size={19} aria-hidden="true" />
                  <span style={{ flex: 1 }}>로그아웃</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  style={{ ...rowStyle, background: 'rgba(239, 68, 68, 0.06)', borderColor: 'rgba(239, 68, 68, 0.28)', color: '#B91C1C' }}
                  onClick={() => setStep('delete1')}
                >
                  <Trash2 size={19} aria-hidden="true" />
                  <span style={{ flex: 1 }}>계정 삭제</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </>
            ) : (
              <p style={{ margin: 0, padding: '0 4px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                계정을 만들지 않았어요. 앱을 지우면 이 기기의 기록도 함께 사라집니다.
              </p>
            )}

            <div style={{ height: '1px', background: 'var(--border-color)', margin: '2px 0' }} />
            <nav aria-label="정책 안내" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '0.9375rem', fontWeight: 700 }}>
              <a href="/privacy.html" style={{ color: 'var(--text-secondary)' }}>개인정보 처리방침</a>
              <a href="/terms.html" style={{ color: 'var(--text-secondary)' }}>이용약관</a>
              <a href="/account-deletion.html" style={{ color: 'var(--text-secondary)' }}>계정·데이터 삭제 안내</a>
            </nav>
          </>
        )}

        {step === 'reset1' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '1.1875rem', fontWeight: 900, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={20} color="#B91C1C" aria-hidden="true" /> {isSignedIn ? '기록을 초기화할까요?' : '이 기기 기록을 초기화할까요?'}
            </h3>
            <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              이 기기에 저장된 아래 기록이 처음 설치한 상태로 돌아갑니다.
              {isSignedIn
                ? ' 로그인 중이라 계정에 동기화된 기록도 같은 초기 상태로 함께 맞춥니다. 계정(이메일·비밀번호)은 그대로 남고, 계정 자체를 지우려면 아래 [계정 삭제]를 써 주세요.'
                : ' 서버 사본이 없어 되돌릴 수 없습니다.'}
            </p>
            <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <li>미라클 모닝·출석 기록과 연속 기록</li>
              <li>목표(연간·월간·일간)와 실행 항목</li>
              <li>보유 포인트</li>
              <li>언어·알림·목표 기상 시간 설정</li>
            </ul>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800 }} onClick={() => setStep('main')}>취소</button>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#B91C1C' }} onClick={() => { setConfirmed(false); setStep('reset2'); }}>
                계속
              </button>
            </div>
          </div>
        )}

        {step === 'reset2' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '1.1875rem', fontWeight: 900, color: '#B91C1C' }}>마지막 확인</h3>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '14px', borderRadius: '14px', border: '1px solid var(--border-color)', background: 'var(--bg-subtle)', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                style={{ width: '22px', height: '22px', flexShrink: 0, marginTop: '2px', accentColor: '#EF4444' }}
              />
              <span>{isSignedIn ? '초기화하면 이 기기와 계정의 기록이 함께 처음 상태가 되는 것을 확인했어요.' : '초기화하면 이 기기의 기록이 지워지는 것을 확인했어요.'}</span>
            </label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800 }} onClick={() => { setConfirmed(false); setStep('main'); }}>취소</button>
              <button
                type="button"
                className="glass-button"
                disabled={!confirmed}
                onClick={() => { setStep('main'); setConfirmed(false); onReset?.(); }}
                style={{
                  flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 900,
                  background: confirmed ? 'linear-gradient(135deg, #EF4444, #B91C1C)' : 'rgba(239, 68, 68, 0.15)',
                  border: 'none', color: confirmed ? '#FFFFFF' : '#B91C1C', cursor: confirmed ? 'pointer' : 'not-allowed',
                }}
              >
                초기화
              </button>
            </div>
          </div>
        )}

        {step === 'delete1' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '1.1875rem', fontWeight: 900, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={20} aria-hidden="true" /> 계정을 삭제할까요?
            </h3>
            <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              계정과 계정에 저장된 모든 기록(목표·출석·포인트)이 <strong>서버와 이 기기에서 함께 삭제</strong>됩니다.
              삭제한 계정은 되돌릴 수 없고, 같은 이메일로 다시 가입해도 이전 기록은 돌아오지 않습니다.
            </p>
            <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <li>로그인 계정(이메일)과 비밀번호</li>
              <li>서버에 동기화된 목표·미라클 모닝·출석·포인트 기록</li>
              <li>이 기기에 저장된 같은 기록</li>
            </ul>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800 }} onClick={() => setStep('main')}>취소</button>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#B91C1C' }} onClick={() => { setConfirmed(false); setStep('delete2'); }}>
                계속
              </button>
            </div>
          </div>
        )}

        {step === 'delete2' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '1.1875rem', fontWeight: 900, color: '#B91C1C' }}>계정 삭제 — 마지막 확인</h3>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '14px', borderRadius: '14px', border: '1px solid rgba(239, 68, 68, 0.4)', background: 'rgba(239, 68, 68, 0.05)', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                style={{ width: '22px', height: '22px', flexShrink: 0, marginTop: '2px', accentColor: '#EF4444' }}
              />
              <span>계정과 기록이 영구 삭제되며 되돌릴 수 없음을 확인했어요.</span>
            </label>
            {deleteError && (
              <p role="alert" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(239, 68, 68, 0.09)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#B91C1C', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
                {deleteError}
              </p>
            )}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="glass-button" style={{ flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 800 }} onClick={() => { setConfirmed(false); setStep('main'); }}>취소</button>
              <button
                type="button"
                className="glass-button"
                disabled={!confirmed || deleting}
                onClick={() => onDeleteAccount?.()}
                style={{
                  flex: 1, minHeight: '52px', fontSize: '1.0625rem', fontWeight: 900,
                  background: confirmed && !deleting ? 'linear-gradient(135deg, #EF4444, #B91C1C)' : 'rgba(239, 68, 68, 0.15)',
                  border: 'none', color: confirmed && !deleting ? '#FFFFFF' : '#B91C1C',
                  cursor: confirmed && !deleting ? 'pointer' : 'not-allowed',
                }}
              >
                {deleting ? '삭제 중…' : '계정 삭제'}
              </button>
            </div>
          </div>
        )}

        <p style={{ margin: '4px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.875rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          <ShieldCheck size={15} aria-hidden="true" /> 기록은 본인 계정만 볼 수 있습니다 (RLS)
        </p>
      </div>
    </div>
  );
}
