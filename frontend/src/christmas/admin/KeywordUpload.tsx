import { useState } from 'react';
import { ApiError } from '../../api/client';
import type { KeywordReport } from './wishAdminApi';
import { asOfLabel, previewKeywords, uploadKeywords } from './wishAdminApi';

function problem(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 413) {
      return '파일이 너무 커요.';
    }
    const field = typeof e.details.field === 'string' ? ` (틀린 곳: ${e.details.field})` : '';
    return `${e.message || '확인하지 못했어요.'}${field}`;
  }
  return '확인하지 못했어요.';
}

// FileReader rather than File.text(): the same in every browser and in the jsdom tests.
function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, 'utf-8');
  });
}

// Choose the result file → the server checks it (nothing saved) → upload (W-10, API.md §4).
export default function KeywordUpload() {
  const [fileText, setFileText] = useState<string | null>(null);
  const [report, setReport] = useState<KeywordReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const choose = async (file: File | undefined) => {
    setReport(null);
    setError(null);
    setDone(false);
    setFileText(null);
    if (!file) {
      return;
    }
    setBusy(true);
    try {
      const text = await readText(file);
      setFileText(text);
      setReport(await previewKeywords(text));
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    if (fileText === null) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setReport(await uploadKeywords(fileText));
      setDone(true);
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="wish-admin-keywords" aria-label="키워드 결과 올리기">
      <h2>키워드 결과 올리기</h2>
      <label className="wish-admin-file">
        키워드 결과 파일
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {report && (
        <section aria-label="미리보기" className="wish-admin-preview">
          <p>
            <strong>{asOfLabel(report.asOf)}</strong> <span>· 소원 {report.total}개</span>
          </p>
          <ul>
            {report.keywords.map((k) => (
              <li key={k.keyword}>
                <span>{k.keyword}</span> <strong>{k.count}</strong>
              </li>
            ))}
          </ul>
          {!done && (
            <button type="button" disabled={busy} onClick={() => void upload()}>
              올리기
            </button>
          )}
        </section>
      )}
      {done && <p role="status">올렸어요. 이제 트리에 보여요.</p>}
    </section>
  );
}
