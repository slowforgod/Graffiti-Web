import { useState } from 'react';

interface Props {
  onAgree: () => Promise<void>;
  onCancel: () => void;
}

// Only what is collected, why, and for how long (SEC-13, D-63). The rest, such as the checking services doodles go
// to, is in the privacy policy page (D-65).
const PRIVACY_URL = '/privacy.html';
export default function ConsentScreen({ onAgree, onCancel }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const agree = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onAgree();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="consent-screen" role="dialog" aria-modal="true" aria-labelledby="consent-title">
      <h2 id="consent-title">개인정보 수집·이용 동의</h2>
      <dl>
        <dt>수집 항목</dt>
        <dd>구글 계정 이메일과 식별 번호, 작성한 낙서, 좋아요 기록</dd>
        <dt>이용 목적</dt>
        <dd>부적절한 낙서 검사와 삭제</dd>
        <dt>보관 기간</dt>
        <dd>탈퇴할 때까지 (탈퇴하면 바로 삭제. 차단된 계정은 다시 가입하지 못하게 식별 번호의 해시값만 남겨요)</dd>
      </dl>
      <p className="consent-policy">
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          개인정보 처리방침
        </a>
      </p>
      {failed && <p role="alert">동의를 저장하지 못했어요. 다시 시도해 주세요.</p>}
      <button type="button" onClick={agree} disabled={busy}>
        동의하고 시작하기
      </button>{' '}
      <button type="button" onClick={onCancel} disabled={busy}>
        동의하지 않고 로그아웃
      </button>
    </section>
  );
}
