import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * 홈에서 여는 바텀시트 공통 틀 (포인트 내역·앱 내 혜택).
 *  - 열렸을 때만 DOM 에 붙는다(닫힌 시트의 문구가 화면·검사에 남지 않게).
 *  - ESC 로 닫히고, 바깥(어두운 배경)을 눌러도 닫힌다.
 *  - 열릴 때 닫기 버튼으로 포커스를 옮긴다(스크린리더·키보드 사용자).
 */
export default function BottomSheet({ open, onClose, titleId, title, children }) {
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current?.(); };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="pm-sheet-wrap"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="pm-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="pm-sheet-head">
          <h2 id={titleId} className="pm-sheet-title">{title}</h2>
          <button ref={closeRef} type="button" className="pm-sheet-close" onClick={onClose} aria-label="닫기">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div className="pm-sheet-body">{children}</div>
      </div>
    </div>
  );
}
