import { ArrowRight, ChevronLeft, ChevronRight, Flame, Keyboard, RotateCcw, Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { prefetch, useAtlas, useEntry } from "../atlas/context";
import { go, openWord } from "../lib/router";
import { cue } from "../lib/sound";
import { hashSeed } from "../lib/text";
import { activateJourney, activateModule, buildSession, masteredCount, moduleBatch, todayPlan, yesterdayStudyIds } from "../store/session";
import { isMastered } from "../store/srs";
import { dayKey, store, useStore } from "../store/store";
import { Highlight, Pronounce } from "../ui/EntryView";
import { Illustration } from "../ui/Illustration";
import { Ring } from "../ui/Ring";

const PlacementModal = lazy(() => import("../ui/PlacementModal").then((m) => ({ default: m.PlacementModal })));

const BRAND = `${import.meta.env.BASE_URL}brand`;

function greeting(h: number) {
  if (h < 5) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export function streakOf(days: Record<string, { r: number }>) {
  let n = 0;
  const d = new Date();
  if (!(days[dayKey(d)]?.r > 0)) d.setDate(d.getDate() - 1);
  while (days[dayKey(d)]?.r > 0) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function Today({ paused: _paused = false }: { paused?: boolean }) {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const settings = useStore((s) => s.settings);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setTick(Date.now());
    const id = window.setInterval(refresh, 60_000);
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  const plan = useMemo(() => todayPlan(atlas, progress, settings, tick), [atlas, progress, settings, tick]);
  // Warm the first cards of today's journey so the session opens instantly.
  const firstIds = [...plan.due.slice(0, 4), ...plan.fresh.slice(0, 6)].join(",");
  useEffect(() => {
    const ids = firstIds.split(",").filter(Boolean);
    const t = window.setTimeout(() => void prefetch(atlas, ids), 800);
    return () => window.clearTimeout(t);
  }, [atlas, firstIds]);
  const now = new Date(tick);
  const today = progress.days[dayKey(now)];
  const streak = streakOf(progress.days);
  const active = progress.session && !progress.session.finished ? progress.session : null;
  const journeyActive = active && !active.scope ? active : progress.journeySession && !progress.journeySession.finished ? progress.journeySession : null;
  const total = plan.due.length + plan.fresh.length;
  const goal = settings.dailyNew + Math.min(plan.due.length, 60);
  const doneToday = today?.r ?? 0;
  const [placementOpen, setPlacementOpen] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  const mistakeIds = useMemo(() => progress.mistakes.filter((id) => atlas.byId.has(id)), [atlas, progress.mistakes]);

  const start = (opts?: { reviewOnly?: boolean; newOnly?: boolean; extra?: number }) => {
    let next = journeyActive;
    if (!next) {
      next = buildSession(
        atlas,
        progress,
        opts?.extra ? { ...settings, dailyNew: (today?.n ?? 0) + opts.extra } : settings,
        { reviewOnly: opts?.reviewOnly, newOnly: opts?.newOnly },
      );
      if (!next.steps.length) return;
    }
    const session = next;
    store.progress((p) => activateJourney(p, session));
    if (settings.sfx) void cue("start");
    go({ page: "learn" });
  };

  const startMistakes = () => {
    if (active || !mistakeIds.length) return;
    const s = buildSession(atlas, progress, settings, { ids: mistakeIds.slice(0, 20) });
    if (!s.steps.length) return;
    store.progress((p) => ({ ...p, session: s }));
    if (settings.sfx) void cue("start");
    go({ page: "learn" });
  };

  const startModule = (scope: { topic?: number; level?: number }, label: string) => {
    if (active?.scope === label) {
      go({ page: "learn" });
      return;
    }
    let session = progress.moduleSessions?.[label];
    if (!session || session.finished) {
      const ids = moduleBatch(atlas, progress, scope);
      if (!ids.length) return;
      session = { ...buildSession(atlas, progress, settings, { ids }), scope: label };
    }
    store.progress((p) => activateModule(p, session));
    if (settings.sfx) void cue("start");
    go({ page: "learn" });
  };

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { k, label: "日一二三四五六"[d.getDay()], v: progress.days[k]?.r ?? 0, today: i === 6 };
  });

  const learned = Object.keys(progress.cards).length;
  const mastered = masteredCount(progress);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayIds = yesterdayStudyIds(atlas, progress, now);

  return (
    <div className="page today">
      <header className="greet">
        <p className="eyebrow">
          {now.getMonth() + 1}月{now.getDate()}日 · 星期{"日一二三四五六"[now.getDay()]}
        </p>
        <h1 className="display">{greeting(now.getHours())}，探索者。</h1>
      </header>

      <div className="today-top-panels">
        <section className="panel yesterday-review-panel" aria-label="昨日复习表">
          <YesterdayReview dateKey={dayKey(yesterday)} ids={yesterdayIds} />
        </section>
      <DailyPlan target={settings.dailyNew} todayCount={today?.n ?? 0} due={plan.due.length} onTargetChange={(dailyNew) => store.settings({ dailyNew })}>
          <div className="daily-plan-actions">
            {journeyActive || total > 0 ? (
              <button className="btn btn-primary btn-xl" onClick={() => start()}>
                {journeyActive ? "继续旅程" : "开始今天的旅程"} <ArrowRight size={20} />
              </button>
            ) : (
              <button className="btn btn-primary btn-xl" onClick={() => start({ extra: 5 })}>
                再认识 5 个新词 <Sparkles size={18} />
              </button>
            )}
            {!active && plan.due.length > 0 && plan.fresh.length > 0 && (
              <>
                <button className="btn btn-glass" onClick={() => start({ reviewOnly: true })}>
                  只复习
                </button>
                <button className="btn btn-glass" onClick={() => start({ newOnly: true })}>
                  只学新词
                </button>
              </>
            )}
            {!active && mistakeIds.length > 0 && (
              <button className="btn btn-glass" onClick={startMistakes}>
                <RotateCcw size={16} /> 复习错词 ({mistakeIds.length})
              </button>
            )}
            {!active && total === 0 && (
              <button className="btn btn-glass" onClick={() => go({ page: "practice" })}>
                <Keyboard size={18} /> 打字练习
              </button>
            )}
          </div>
          <LevelPath open={pathOpen} onToggle={() => setPathOpen((v) => !v)} onOpenPlacement={() => setPlacementOpen(true)} onPractice={(level, name) => startModule({ level }, name)} />
      </DailyPlan>
      </div>

      <div className="today-grid">
        <WordOfDay />

        <section className="panel streak-panel">
          <div className="panel-head">
            <h3 className="eyebrow">这一周</h3>
            <span className={`streak ${streak ? "is-on" : ""}`}>
              <Flame size={16} /> 连续 {streak} 天
            </span>
          </div>
          <div className="streak-body">
            <Ring value={goal ? doneToday / goal : 0} size={112} stroke={8} tone="terra">
              <b>{doneToday}</b>
              <small>今日答题</small>
            </Ring>
            <ol className="week">
              {week.map((d) => (
                <li key={d.k} className={`${d.v ? "is-on" : ""} ${d.today ? "is-today" : ""}`} title={`${d.k}：${d.v} 题`}>
                  <span style={{ "--h": Math.min(1, d.v / 40) } as React.CSSProperties} />
                  <small>{d.label}</small>
                </li>
              ))}
            </ol>
          </div>
          <dl className="mini-stats">
            <div>
              <dt>已点亮</dt>
              <dd>{learned.toLocaleString()}</dd>
            </div>
            <div>
              <dt>已掌握</dt>
              <dd>{mastered.toLocaleString()}</dd>
            </div>
            <div>
              <dt>全部词汇</dt>
              <dd>{atlas.count.toLocaleString()}</dd>
            </div>
          </dl>
        </section>

        <Topics onPractice={(topic, name) => startModule({ topic }, name)} />
      </div>
      {placementOpen && (
        <Suspense fallback={null}>
          <PlacementModal open={placementOpen} onClose={() => setPlacementOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

function DailyPlan({ target, todayCount, due, onTargetChange, children }: { target: number; todayCount: number; due: number; onTargetChange: (n: number) => void; children: React.ReactNode }) {
  const turn = useRef<{ lastAngle: number; lastX: number; start: number; degrees: number; current: number; mode: "ring" | "center" } | null>(null);
  const [dialValue, setDialValue] = useState(target);
  useEffect(() => { if (!turn.current) setDialValue(target); }, [target]);
  const clamp = (n: number) => Math.max(1, Math.min(100, Math.round(n)));
  const angleOf = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180 / Math.PI;
  };
  const rotate = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = turn.current;
    if (!state) return;
    if (state.mode === "center") {
      state.degrees += (e.clientX - state.lastX) * 1.5;
    } else {
      let delta = angleOf(e) - state.lastAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      state.degrees += delta;
    }
    state.lastAngle = angleOf(e);
    state.lastX = e.clientX;
    state.current = clamp(state.start + state.degrees / 3);
    setDialValue(state.current);
  };
  const finishTurn = () => {
    if (!turn.current) return;
    onTargetChange(turn.current.current);
    turn.current = null;
  };
  return (
    <section className="panel daily-plan">
      <div className="panel-head">
        <div>
          <p className="eyebrow">每日单词计划</p>
          <h3>每天认识一点新词</h3>
        </div>
        <div className="daily-plan-due"><span>今日待复习</span><strong>{due}</strong><small>词</small></div>
      </div>
      <div className="daily-plan-dashboard">
        <div className="daily-plan-center">
          <p>今日新词 <strong>{todayCount} <small>/ {target}</small></strong></p>
          <div className="daily-plan-track" role="progressbar" aria-label="今日新词进度" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(todayCount, target)}><span style={{ width: `${Math.min(100, todayCount / target * 100)}%` }} /></div>
          <small>{todayCount >= target ? "今日新词目标已完成" : `还差 ${target - todayCount} 个新词`}</small>
        </div>
        <div className="daily-plan-knob-group">
          <span>每日新词目标</span>
          <div className="daily-plan-knob" role="slider" tabIndex={0} aria-label="每日新词目标，旋转调整" aria-valuemin={1} aria-valuemax={100} aria-valuenow={dialValue}
            onPointerDown={(e) => { const box = e.currentTarget.getBoundingClientRect(); const radius = Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2); turn.current = { lastAngle: angleOf(e), lastX: e.clientX, start: target, degrees: 0, current: target, mode: radius < box.width * 0.28 ? "center" : "ring" }; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={rotate} onPointerUp={finishTurn} onPointerCancel={() => { setDialValue(target); turn.current = null; }}
            onWheel={(e) => { onTargetChange(clamp(target + (e.deltaY < 0 ? 1 : -1))); }}
            onKeyDown={(e) => { if (["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "Home", "End"].includes(e.key)) { e.preventDefault(); onTargetChange(e.key === "Home" ? 1 : e.key === "End" ? 100 : clamp(target + (["ArrowUp", "ArrowRight"].includes(e.key) ? 1 : -1))); } }}>
            <div className="daily-plan-knob-face" style={{ transform: `rotate(${(dialValue - 1) / 99 * 280 - 140}deg)` }}><i /></div>
            <strong>{dialValue}</strong>
          </div>
          <small>拖动调整 · 滚轮或方向键微调</small>
        </div>
      </div>
      {children}
    </section>
  );
}

function YesterdayReview({ dateKey, ids }: { dateKey: string; ids: string[] }) {
  const atlas = useAtlas();
  const [examples, setExamples] = useState<Record<string, { en: string; zh: string }>>({});
  const [checked, setChecked] = useState<string[]>([]);
  const idsKey = ids.join("|");
  const storageKey = `word-atlas:recap:${atlas.id}:${dateKey}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      setChecked(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : []);
    } catch { setChecked([]); }
  }, [storageKey]);
  useEffect(() => {
    let live = true;
    void Promise.all(ids.map(async (id) => {
      try {
        const entry = await atlas.entry(id);
        return [id, { en: entry.ex[0]?.en ?? "", zh: entry.ex[0]?.zh ?? "" }] as const;
      } catch { return [id, { en: "", zh: "" }] as const; }
    })).then((items) => { if (live) setExamples(Object.fromEntries(items)); });
    return () => { live = false; };
  }, [atlas, idsKey]);
  const toggle = (id: string) => {
    setChecked((previous) => {
      const next = previous.includes(id) ? previous.filter((x) => x !== id) : [...previous, id];
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep the checkmark for this visit. */ }
      return next;
    });
  };
  const done = ids.filter((id) => checked.includes(id)).length;
  return <div className="yesterday-review">
    <div className="yesterday-review-head">
      <div><p className="eyebrow">昨日复习表</p><h4>昨天背过的单词与例句</h4></div>
      <span>{done} / {ids.length} 已复盘</span>
    </div>
    {ids.length ? <ol className="yesterday-review-list">
      {ids.map((id, i) => {
        const word = atlas.byId.get(id);
        if (!word) return null;
        const example = examples[id];
        return <li key={id} className={checked.includes(id) ? "is-checked" : ""}>
          <label><input type="checkbox" checked={checked.includes(id)} onChange={() => toggle(id)} aria-label={`已复盘 ${word.word}`} /><span className="yesterday-review-index">{String(i + 1).padStart(2, "0")}</span></label>
          <div><button type="button" className="yesterday-review-word" onClick={() => openWord(id)} lang="en">{word.word}</button><p>{word.zh}</p>
            {example?.en && <blockquote><span lang="en">{example.en}</span>{example.zh && <small>{example.zh}</small>}</blockquote>}
            {example && !example.en && <small className="yesterday-review-empty">这张词卡暂无例句</small>}
          </div>
        </li>;
      })}
    </ol> : <p className="yesterday-review-empty">昨天没有词光学习记录。今天学过的单词，明天会出现在这里。</p>}
  </div>;
}

function WordOfDay() {
  const atlas = useAtlas();
  const pick = useMemo(() => {
    const pool = atlas.words.filter((w) => w.cefr >= 2 && w.media & 1);
    const list = pool.length ? pool : atlas.words;
    return list[hashSeed(dayKey()) % list.length];
  }, [atlas]);
  const { entry } = useEntry(pick?.id);
  if (!pick) return null;
  return (
    <section className="panel wotd" onClick={() => openWord(pick.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openWord(pick.id)} aria-label={`今日一词：${pick.word}`}>
      <Illustration src={atlas.img(pick)} word={pick.word} topic={pick.topic} className="wotd-art" />
      <div className="wotd-body">
        <h3 className="eyebrow">今日一词</h3>
        <p className="wotd-word" lang="en">
          {pick.word}
        </p>
        {entry && (
          <div onClick={(e) => e.stopPropagation()}>
            <Pronounce entry={entry} refw={pick} />
          </div>
        )}
        <p className="wotd-zh">{pick.zh}</p>
        {entry?.ex[0] && (
          <p className="wotd-ex" lang="en">
            <Highlight text={entry.ex[0].en} word={entry.w} />
          </p>
        )}
      </div>
    </section>
  );
}

function LevelPath({ open, onToggle, onOpenPlacement, onPractice }: { open: boolean; onToggle: () => void; onOpenPlacement: () => void; onPractice: (level: number, name: string) => void }) {
  const atlas = useAtlas();
  const cards = useStore((s) => s.progress.cards);
  const selected = useStore((s) => s.settings.startLevel);
  const level = Math.max(0, Math.min(atlas.cefr.length - 1, selected));
  const counts = useMemo(() => {
    const out = { total: 0, seen: 0, mastered: 0 };
    for (const w of atlas.words) {
      if (w.cefr !== level) continue;
      out.total++;
      const c = cards[w.id];
      if (c) {
        out.seen++;
        if (isMastered(c)) out.mastered++;
      }
    }
    return out;
  }, [atlas, cards, level]);
  const NAMES = ["入门", "基础", "进阶", "中高", "高级", "精通"];
  const name = atlas.cefr[level];
  const percent = Math.round(counts.seen / Math.max(1, counts.total) * 100);
  const mastered = Math.round(counts.mastered / Math.max(1, counts.total) * 100);
  return (
    <aside className={`panel path-panel path-sidebar ${open ? "is-open" : "is-collapsed"}`} aria-label={`${name} ${NAMES[level]}阶段进度`}>
      <button className="path-toggle" type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? "收起阶段侧栏" : `展开${name}阶段侧栏`}>
        {open ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>
      <div className="path-compact" aria-hidden={open}>
        <b>{name}</b>
        <div className="path-line" style={{ "--seen": `${percent}%`, "--mastered": `${mastered}%` } as React.CSSProperties}><i /><em /></div>
        <small>{percent}%</small>
      </div>
      {open && <div className="path-detail">
        <p className="eyebrow">当前阶段</p>
        <h3>{name} <span>{NAMES[level]}</span></h3>
        <div className="path-progress"><i style={{ height: `${percent}%` }} /><em style={{ height: `${mastered}%` }} /></div>
        <div className="path-detail-stats"><strong>{counts.seen}<small> / {counts.total}</small></strong><span>已学单词 · {percent}%</span><span>已掌握 {counts.mastered} · {mastered}%</span></div>
        <button className="btn btn-primary" onClick={() => onPractice(level, `${name} ${NAMES[level]}`)}>练习当前阶段 <ArrowRight size={16} /></button>
        <button className="link" onClick={() => go({ page: "me" })}>更换阶段</button>
        <button className="link" onClick={onOpenPlacement}><Sparkles size={14} /> 测词汇量</button>
      </div>}
    </aside>
  );
}

function Topics({ onPractice }: { onPractice: (topic: number, name: string) => void }) {
  const atlas = useAtlas();
  const counts = useMemo(() => {
    const c = new Array(atlas.topics.length).fill(0);
    atlas.words.forEach((w) => c[w.topic]++);
    return c;
  }, [atlas]);
  return (
    <section className="topics-panel">
      <div className="panel-head">
        <h3 className="eyebrow">按雅思话题探索</h3>
        <button className="link" onClick={() => go({ page: "atlas" })}>
          打开图鉴
        </button>
      </div>
      <ul className="topic-tiles">
        {atlas.topics.map(([key, name], i) => (
          <li key={key}>
            <button onClick={() => onPractice(i, name)} aria-label={`练习${name}词汇`}>
              <img src={`${BRAND}/topic-${key}.webp`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
              <span>
                <b>{name}</b>
                <small>{counts[i]} 个词</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
