import { useEffect, useState } from 'react';

type ZhihuProfile = { name: string; avatarUrl: string; url: string };

type ZhihuStatus = {
  configured: boolean;
  loggedIn: boolean;
  profile: ZhihuProfile | null;
};

const INITIAL: ZhihuStatus = { configured: false, loggedIn: false, profile: null };

export function ZhihuLogin() {
  const [status, setStatus] = useState<ZhihuStatus>(INITIAL);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/auth/zhihu/status', { headers: { Accept: 'application/json' } })
      .then(response => (response.ok ? response.json() : null))
      .then(payload => {
        if (!alive || !payload) return;
        setStatus({
          configured: payload.configured === true,
          loggedIn: payload.login?.loggedIn === true,
          profile: payload.login?.profile ?? null
        });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!status.configured) return null;

  async function logout() {
    setBusy(true);
    try {
      await fetch('/api/auth/zhihu/logout', { method: 'POST' });
    } catch {}
    setStatus(previous => ({ ...previous, loggedIn: false, profile: null }));
    setBusy(false);
  }

  if (!status.loggedIn) {
    return (
      <button
        type="button"
        aria-label="知乎登录"
        className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900"
        onClick={() => { window.location.href = '/api/auth/zhihu/start'; }}
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0084ff] text-[11px] font-bold text-white">知</span>
        <span className="hidden sm:inline">知乎登录</span>
      </button>
    );
  }

  const name = status.profile?.name || '已登录';
  return (
    <button
      type="button"
      aria-label={`知乎账号 ${name}`}
      title="点击退出知乎登录"
      disabled={busy}
      className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 disabled:opacity-60"
      onClick={logout}
    >
      {status.profile?.avatarUrl ? (
        <img src={status.profile.avatarUrl} alt="" className="h-6 w-6 rounded-full object-cover" />
      ) : (
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0084ff] text-[11px] font-bold text-white">知</span>
      )}
      <span className="hidden max-w-24 truncate sm:inline">{name}</span>
    </button>
  );
}
