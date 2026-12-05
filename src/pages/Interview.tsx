import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MemoryBox, TalaFace, type MemoryTokenKind } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { answerProblem, clean, FIELD_ORDER, FIELDS, length, PHOTO_LIMITS, RELATIONSHIPS, type AnswerField, type Answers } from "../../shared/interview.ts";
import { isUnkind, KIND_MESSAGE } from "../../shared/content-check.ts";
import * as api from "../lib/api.ts";
import { PhotoError, resizePhoto } from "../lib/resize.ts";
import { holdMusic, play } from "../lib/sound.ts";
import { LINES, MEMORY_COUNT, OTHER_RELATIONSHIP, PHOTO_QUESTION, QUESTIONS, shownAnswer, type Question } from "../lib/talk.ts";
import { GIFT_ID } from "../lib/routes.ts";
import { Link, useNav } from "../router.tsx";

type Msg = { id: number; from: "tala" | "me"; text: string; skip?: boolean; photo?: string };
type Stage =
  | { kind: "loading" }
  | { kind: "notice" }
  | { kind: "asking"; index: number; other: boolean }
  | { kind: "saving"; error: string | null }
  | { kind: "photos" }
  | { kind: "review" };

const RETENTION_WORDS = "Jan 31, 2027";
/** Start refusals that waiting fixes (netlify/lib/start.mts): the review step offers the samples beside them. */
const WAIT_CODES: ReadonlySet<string> = new Set(["resting", "line_full", "day_cap", "gift_cap", "not_ready"]);
const sendIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

/** The privacy notice, before Tala asks anything (docs/look-and-feel.md, Interview). */
function Notice({ onStart, wrappedId }: { onStart: () => void; wrappedId: string | null }) {
  return (
    <section className="notice-card" aria-labelledby="notice-title">
      {wrappedId && (
        <p className="notice-last">Your last gift is wrapped. <Link href={`/workshop/${wrappedId}`}>See it, and any note back</Link>. This one is a new gift.</p>
      )}
      <b id="notice-title">What happens to your answers</b>
      <ul>
        <li>Your answers and up to three photos are saved in Unwrap's storage on Netlify, under a random gift ID. No account, no email.</li>
        <li>An AI agent (Claude, by Anthropic, run by Netlify) reads your answers to build this one gift. It never sees your photos: the gift loads them from Unwrap.</li>
        <li>Only someone with the gift's private link can open it, and it's hidden from search engines.</li>
        <li>The person you give it to can take it down in one tap, which deletes the photos and answers. You can delete your draft here too. Everything is deleted by {RETENTION_WORDS} at the latest.</li>
        <li>Two cookies, no tracking: one lets this browser keep editing the gift, one counts gifts a day so the workshop stays fair.</li>
      </ul>
      <button type="button" className="big-btn pink" onClick={onStart}>Sounds good, let's start</button>
    </section>
  );
}

/** A text or long-text answer box with its cap shown as the giver types. */
function TextAnswer(props: {
  label: string; max: number; multiline: boolean; optional: boolean; initial?: string; busy: boolean;
  onSend: (value: string) => void; onSkip?: () => void; error: string | null;
}) {
  const [value, setValue] = useState(props.initial ?? "");
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!props.busy) props.onSend(value);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  const used = length(value.trim());
  const common = {
    ref, value, maxLength: props.max * 2, "aria-label": props.label, "aria-describedby": "answer-count",
    onChange: (e: { target: { value: string } }) => setValue(e.target.value), onKeyDown: onKey,
  };
  return (
    <form className="composer-form" onSubmit={send}>
      {props.error && <p className="oops" role="alert">{props.error}</p>}
      <div className="row">
        {props.multiline ? <textarea {...common} rows={3} /> : <input {...common} type="text" autoComplete="off" />}
        <button type="submit" className="send" aria-label="Send to Tala" disabled={props.busy}>{sendIcon}</button>
      </div>
      <div className="meta-row">
        <span>{props.multiline ? "Enter to send, Shift+Enter for a new line" : "Enter to send"}</span>
        {props.onSkip && <button type="button" className="link-btn" onClick={props.onSkip} disabled={props.busy}>Skip</button>}
        <span id="answer-count" className={used > props.max ? "over" : undefined}>{used} / {props.max}</span>
      </div>
    </form>
  );
}

function Chips(props: { options: NonNullable<Question["options"]>; chosen?: string; busy: boolean; onPick: (value: string) => void }) {
  return (
    <div className="chips" role="group" aria-label="Tap one">
      {props.options.map((o) => (
        <button key={o.value} type="button" className={`chip${props.chosen === o.value ? " on" : ""}`} aria-pressed={props.chosen === o.value} disabled={props.busy} onClick={() => props.onPick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const RELATIONSHIP_VALUES: readonly string[] = RELATIONSHIPS;

/** Tell Tala: the privacy notice, then the questions one at a time, the photos, and the review step. */
export function Interview() {
  // The same Christmas loop as the plaza plays while the giver talks to Tala.
  useEffect(() => holdMusic(), []);
  const still = useReducedMotion();
  const { navigate } = useNav();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [giftId, setGiftId] = useState<string | null>(null);
  /** The last gift this browser wrapped, linked from the notice. */
  const [wrappedId, setWrappedId] = useState<string | null>(() => {
    const id = api.rememberedWrapped();
    return id && GIFT_ID.test(id) ? id : null;
  });
  const [photos, setPhotos] = useState<api.DraftPhoto[]>([]);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [tokens, setTokens] = useState<MemoryTokenKind[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  /** The start was refused for a reason that waiting fixes (resting, a full line, today's caps): offer the samples. */
  const [buildWait, setBuildWait] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const nextId = useRef(1);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const u of objectUrls.current) URL.revokeObjectURL(u);
    };
  }, []);

  useEffect(() => {
    const el = chatRef.current;
    if (el) el.scrollTop = stage.kind === "notice" ? 0 : el.scrollHeight;
  }, [msgs, typing, stage.kind]);

  const push = (m: Omit<Msg, "id">) => setMsgs((list) => [...list, { ...m, id: nextId.current++ }]);
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  /** Tala types for a moment, then says each line. */
  async function say(...lines: string[]) {
    for (const text of lines) {
      setTyping(true);
      await wait(still ? 120 : 600);
      if (!alive.current) return;
      setTyping(false);
      push({ from: "tala", text });
      play("blip");
    }
  }

  function dropToken(kind: MemoryTokenKind) {
    setTokens((t) => (t.length >= MEMORY_COUNT ? t : [...t, kind]));
    play("pop");
  }

  function tokensFor(a: Partial<Answers>, photoCount: number): MemoryTokenKind[] {
    const out: MemoryTokenKind[] = QUESTIONS.filter((q) => a[q.field]).map((q) => q.token);
    if (photoCount > 0) out.push("pola");
    return out;
  }

  // On arrival: a draft this browser made earlier opens at the review step; otherwise the notice.
  useEffect(() => {
    let cancelled = false;
    const remembered = api.rememberedDraft();
    if (!remembered || !GIFT_ID.test(remembered)) {
      setStage({ kind: "notice" });
      return;
    }
    api.readDraft(remembered).then(
      async (draft) => {
        if (cancelled) return;
        if (draft.state !== "draft" && draft.state !== "resting") {
          // A gift that's wrapped or taken down is finished: "Make a gift" starts a new one, and the
          // wrapped one stays a link on the notice. Any other gift Tala has started, the workshop follows.
          const finished = draft.state === "taken_down" || (draft.state === "ready" && (await api.giftStatus(draft.giftId).then((s) => s.wrapped, () => false)));
          if (cancelled) return;
          if (!finished) {
            navigate(`/workshop/${draft.giftId}`);
            return;
          }
          api.rememberDraft(null);
          if (draft.state === "ready") {
            api.rememberWrapped(draft.giftId);
            setWrappedId(draft.giftId);
          }
          setStage({ kind: "notice" });
          return;
        }
        setGiftId(draft.giftId);
        setAnswers(draft.answers);
        setPhotos(draft.photos);
        setTokens(tokensFor(draft.answers, draft.photos.length));
        setStage({ kind: "review" });
        await say(LINES.welcomeBack);
      },
      (err) => {
        if (cancelled) return;
        // A draft that's gone or not this browser's is forgotten; trouble reaching Unwrap is not.
        if (err instanceof api.ApiError && (err.status === 403 || err.status === 404)) api.rememberDraft(null);
        setStage({ kind: "notice" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  /** "Build it, Tala!": start the run, then follow it in the workshop. A refusal is shown in Tala's words. */
  async function build() {
    if (!giftId || busy) return;
    setBusy(true);
    setBuildError(null);
    setBuildWait(false);
    try {
      await api.startGift(giftId);
      navigate(`/workshop/${giftId}`);
    } catch (err) {
      if (!alive.current) return;
      setBuildError(err instanceof api.ApiError ? err.message : "That didn't work. Try again.");
      setBuildWait(err instanceof api.ApiError && WAIT_CODES.has(err.code));
      if (err instanceof api.ApiError && err.status === 409 && err.code === "already_started") navigate(`/workshop/${giftId}`);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function start() {
    setBusy(true);
    await say(QUESTIONS[0]!.ask({}));
    setStage({ kind: "asking", index: 0, other: false });
    setBusy(false);
  }

  async function answer(index: number, raw: string, other = false) {
    const q = QUESTIONS[index]!;
    if (q.field === "relationship" && raw === "other" && !other) {
      setBusy(true);
      push({ from: "me", text: "Other" });
      await say(OTHER_RELATIONSHIP.ask);
      setStage({ kind: "asking", index, other: true });
      setBusy(false);
      return;
    }
    const value = clean(q.field, raw);
    const problem = answerProblem(q.field, value);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    if (value && isUnkind(value)) {
      await say(LINES.unkind);
      setBusy(false);
      return;
    }
    const next = { ...answers, [q.field]: value };
    setAnswers(next);
    if (value) {
      push({ from: "me", text: q.kind === "chips" ? shownAnswer(q.field, value) : value });
      dropToken(q.token);
    } else {
      push({ from: "me", text: "Skipped", skip: true });
    }
    setStage({ kind: "loading" });
    await say(q.react(value, next));
    if (index + 1 < QUESTIONS.length) {
      await say(QUESTIONS[index + 1]!.ask(next));
      setStage({ kind: "asking", index: index + 1, other: false });
      setBusy(false);
    } else {
      await save(next as Answers);
    }
  }

  async function save(all: Answers) {
    setBusy(true);
    setStage({ kind: "saving", error: null });
    await say(LINES.saving);
    try {
      const { giftId: id } = await api.createDraft(all);
      if (!alive.current) return;
      setGiftId(id);
      api.rememberDraft(id);
      await say(LINES.saved, PHOTO_QUESTION(all));
      setStage({ kind: "photos" });
    } catch (err) {
      const e = err instanceof api.ApiError ? err : new api.ApiError(0, "error", "Something went wrong. Try again.");
      if (e.field) {
        const index = QUESTIONS.findIndex((q) => q.field === e.field);
        await say(e.message, QUESTIONS[index]!.ask(all));
        setStage({ kind: "asking", index, other: false });
      } else {
        await say(e.message);
        setStage({ kind: "saving", error: e.message });
      }
    } finally {
      setBusy(false);
    }
  }

  async function addPhoto(file: File | undefined) {
    if (!file || !giftId) return;
    setBusy(true);
    setError(null);
    try {
      const jpeg = await resizePhoto(file);
      const n = photos.length + 1;
      const saved = await api.uploadPhoto(giftId, n, jpeg);
      const nextPhotos = [...photos, saved];
      setPhotos(nextPhotos);
      setPhotoVersion((v) => v + 1);
      if (stage.kind === "photos") {
        const url = URL.createObjectURL(jpeg);
        objectUrls.current.push(url);
        push({ from: "me", text: `Photo ${n}`, photo: url });
        if (n === 1) dropToken("pola");
        await say(LINES.photoAdded(nextPhotos.length));
        if (nextPhotos.length >= PHOTO_LIMITS.count) await toReview();
      } else if (photos.length === 0) {
        dropToken("pola");
      }
    } catch (err) {
      const message = err instanceof PhotoError || err instanceof api.ApiError ? err.message : "That photo didn't make it. Try another one.";
      if (stage.kind === "photos") await say(message);
      else setError(message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
      setBusy(false);
    }
  }

  async function toReview() {
    if (!giftId) return;
    setBusy(true);
    try {
      const draft = await api.readDraft(giftId);
      setAnswers(draft.answers);
      setPhotos(draft.photos);
      await say(LINES.photosDone);
      setStage({ kind: "review" });
    } catch (err) {
      await say(err instanceof api.ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function forget() {
    setBusy(true);
    setError(null);
    try {
      if (giftId) await api.deleteDraft(giftId);
    } catch (err) {
      if (!(err instanceof api.ApiError && (err.status === 404 || err.status === 403))) {
        setError(err instanceof api.ApiError ? err.message : "That didn't work. Try again.");
        setBusy(false);
        return;
      }
    }
    api.rememberDraft(null);
    setGiftId(null);
    setAnswers({});
    setPhotos([]);
    setTokens([]);
    setMsgs([]);
    setConfirmDelete(false);
    setBusy(false);
    setStage({ kind: "notice" });
  }

  const asking = stage.kind === "asking" ? QUESTIONS[stage.index]! : null;

  return (
    <div className="scene iv-scene">
      <h1 className="sr-only">Tell Tala about the person you're making a gift for</h1>
      <div className="iv-grid gut">
        <section className="chatcard" aria-labelledby="iv-title">
          <div className="chat-head">
            <div className="av"><TalaFace /></div>
            <div>
              <b id="iv-title">Tala</b>
              <small>Head elf</small>
            </div>
            <div className="spacer" />
            {(msgs.length > 0 || giftId) && !confirmDelete && (
              <button type="button" className="link-btn" onClick={() => (giftId ? setConfirmDelete(true) : forget())} disabled={busy}>Start over</button>
            )}
          </div>
          <div className="chat" ref={chatRef} aria-live="polite" aria-busy={typing}>
            {stage.kind === "notice" && <Notice onStart={start} wrappedId={wrappedId} />}
            {msgs.map((m) => (
              <div key={m.id} className={`msg ${m.from}${m.skip ? " skip" : ""}`}>
                {m.photo ? <span className="pola"><img src={m.photo} alt={m.text} /></span> : m.text}
              </div>
            ))}
            {typing && <div className="msg tala typing" aria-label="Tala is typing"><i /><i /><i /></div>}
            {stage.kind === "review" && giftId && (
              <Review
                giftId={giftId} answers={answers as Answers} photos={photos} photoVersion={photoVersion} busy={busy} error={error}
                onSaved={(a) => { setAnswers(a); setTokens(tokensFor(a, photos.length)); }}
                onAddPhoto={() => fileRef.current?.click()}
                onRemovePhoto={async (n) => {
                  setBusy(true);
                  setError(null);
                  try {
                    const res = await api.removePhoto(giftId, n);
                    setPhotos(res.photos);
                    setPhotoVersion((v) => v + 1);
                    setTokens(tokensFor(answers, res.photos.length));
                  } catch (err) {
                    setError(err instanceof api.ApiError ? err.message : "That didn't work. Try again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            )}
            {stage.kind === "review" && giftId && (
              <div className="pledge-card">
                <b>Before Tala starts</b>
                <ul>
                  <li>An AI agent reads your answers to build this one gift. Your photos never leave Unwrap.</li>
                  <li>Only someone with the link can open it. They can take it down in one tap.</li>
                  <li>Everything is deleted by {RETENTION_WORDS} at the latest.</li>
                </ul>
              </div>
            )}
          </div>
          <div className="composer">
            <input ref={fileRef} className="file-pick" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={(e) => addPhoto(e.target.files?.[0])} />
            {confirmDelete ? (
              <div className="build-row" role="alert">
                <p className="hint">Delete this draft? Its answers and photos are deleted from Unwrap for good.</p>
                <div className="chips">
                  <button type="button" className="chip" onClick={forget} disabled={busy}>Yes, delete it</button>
                  <button type="button" className="chip on" onClick={() => setConfirmDelete(false)} disabled={busy}>Keep it</button>
                </div>
                {error && <p className="oops">{error}</p>}
              </div>
            ) : asking && stage.kind === "asking" ? (
              asking.kind === "chips" && !stage.other ? (
                <>
                  <Chips options={asking.options!} chosen={answers[asking.field]} busy={busy} onPick={(v) => answer(stage.index, v)} />
                  <div className="meta-row"><span>Tap one</span><span /></div>
                </>
              ) : (
                <TextAnswer
                  key={`${stage.index}-${stage.other}`}
                  label={stage.other ? OTHER_RELATIONSHIP.ask : asking.ask(answers)}
                  max={stage.other ? OTHER_RELATIONSHIP.max : FIELDS[asking.field].max}
                  multiline={asking.kind === "area"}
                  optional={!FIELDS[asking.field].required}
                  initial={stage.other && answers.relationship && !RELATIONSHIP_VALUES.includes(answers.relationship) ? answers.relationship : (answers[asking.field] ?? "")}
                  busy={busy}
                  error={error}
                  onSend={(v) => answer(stage.index, v, stage.other)}
                  onSkip={FIELDS[asking.field].required ? undefined : () => answer(stage.index, "")}
                />
              )
            ) : stage.kind === "saving" && stage.error ? (
              <div className="build-row">
                <button type="button" className="big-btn" onClick={() => save(answers as Answers)} disabled={busy}>Try again</button>
              </div>
            ) : stage.kind === "photos" ? (
              <>
                <div className="chips">
                  <button type="button" className="big-btn" onClick={() => fileRef.current?.click()} disabled={busy || photos.length >= PHOTO_LIMITS.count}>
                    {photos.length ? "Add another photo" : "Add a photo"}
                  </button>
                  <button type="button" className="chip" onClick={toReview} disabled={busy}>{photos.length ? "That's all" : "Skip"}</button>
                </div>
                <div className="meta-row"><span>Photos stay with Unwrap</span><span>{photos.length} / {PHOTO_LIMITS.count}</span></div>
              </>
            ) : stage.kind === "review" ? (
              <div className="build-row">
                {buildError && <p className="oops" role="alert" id="build-note">{buildError}</p>}
                {buildWait && <Link href="/#tiangge" className="chip">Unwrap a sample gift meanwhile</Link>}
                <button type="button" className="big-btn pink" onClick={build} disabled={busy} aria-describedby={buildError ? "build-note" : undefined}>
                  Build it, Tala!
                </button>
                <div className="meta-row"><span>A gift usually takes a few minutes, and you can watch Tala work.</span><span /></div>
              </div>
            ) : (
              <div className="meta-row"><span>{stage.kind === "notice" ? "Nothing is saved until you answer" : "Tala is listening"}</span><span /></div>
            )}
          </div>
        </section>
        <div className="boxcol">
          <div className="memorybox">
            <MemoryBox tokens={tokens} />
          </div>
          <div>
            <div className="boxcount" role="status">{tokens.length} of {MEMORY_COUNT} memories</div>
            <p className="lead box-lead">Every answer goes in the box. Tala builds from what's inside.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The review step: every answer and photo as Unwrap saved it, each one changeable. */
function Review(props: {
  giftId: string; answers: Answers; photos: api.DraftPhoto[]; photoVersion: number; busy: boolean; error: string | null;
  onSaved: (a: Answers) => void; onAddPhoto: () => void; onRemovePhoto: (n: number) => void;
}) {
  const [editing, setEditing] = useState<AnswerField | null>(null);
  return (
    <section className="review" aria-labelledby="review-title">
      <h3 id="review-title">Here's what's in the box</h3>
      <dl>
        {FIELD_ORDER.map((field) => {
          const value = props.answers[field] ?? "";
          const unkind = value !== "" && isUnkind(value);
          return (
            <div className="item" key={field}>
              <dt>{FIELDS[field].label}</dt>
              <dd className={value ? undefined : "skipped"}>{shownAnswer(field, value)}</dd>
              {unkind && <dd className="flag">{KIND_MESSAGE} Change this one before Tala starts.</dd>}
              {editing === field ? (
                <EditAnswer giftId={props.giftId} field={field} answers={props.answers} onDone={(a) => { if (a) props.onSaved(a); setEditing(null); }} />
              ) : (
                <button type="button" className="link-btn change" onClick={() => setEditing(field)} disabled={props.busy || editing !== null} aria-label={`Change: ${FIELDS[field].label}`}>Change</button>
              )}
            </div>
          );
        })}
        <div className="item">
          <dt>Photos</dt>
          <dd>
            {props.photos.length === 0 ? <span className="skipped">No photos</span> : (
              <div className="photo-row">
                {props.photos.map((p) => (
                  <figure key={`${p.n}-${props.photoVersion}`}>
                    <img src={api.draftPhotoUrl(props.giftId, p.n, props.photoVersion)} alt={`Photo ${p.n}`} width={96} height={96} />
                    <button type="button" className="link-btn" onClick={() => props.onRemovePhoto(p.n)} disabled={props.busy}>Remove</button>
                  </figure>
                ))}
              </div>
            )}
          </dd>
          {props.photos.length < PHOTO_LIMITS.count && (
            <button type="button" className="link-btn change" onClick={props.onAddPhoto} disabled={props.busy}>Add</button>
          )}
        </div>
      </dl>
      {props.error && <p className="oops" role="alert">{props.error}</p>}
    </section>
  );
}

function EditAnswer(props: { giftId: string; field: AnswerField; answers: Answers; onDone: (a: Answers | null) => void }) {
  const q = QUESTIONS.find((x) => x.field === props.field)!;
  const current = props.answers[props.field] ?? "";
  const listed = q.options?.some((o) => o.value === current);
  const [choice, setChoice] = useState<string>(q.kind === "chips" ? (listed ? current : current ? "other" : "") : current);
  const [text, setText] = useState<string>(q.kind === "chips" ? (listed ? "" : current) : current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showText = q.kind !== "chips" || choice === "other";
  const max = q.kind === "chips" ? OTHER_RELATIONSHIP.max : FIELDS[props.field].max;

  async function save() {
    const value = clean(props.field, q.kind === "chips" && choice !== "other" ? choice : text);
    const problem = answerProblem(props.field, value);
    if (problem) return setError(problem);
    if (value && isUnkind(value)) return setError(LINES.unkind);
    setBusy(true);
    setError(null);
    try {
      const res = await api.updateDraft(props.giftId, { ...props.answers, [props.field]: value });
      props.onDone(res.answers);
    } catch (err) {
      setError(err instanceof api.ApiError ? err.message : "That didn't save. Try again.");
      setBusy(false);
    }
  }

  const inputProps = {
    value: text, onChange: (e: { target: { value: string } }) => setText(e.target.value), "aria-label": FIELDS[props.field].label, maxLength: max * 2,
  };
  return (
    <div className="edit">
      {q.kind === "chips" && (
        <div className="chips">
          {q.options!.map((o) => (
            <button key={o.value} type="button" className={`chip${choice === o.value ? " on" : ""}`} aria-pressed={choice === o.value} onClick={() => setChoice(o.value)}>{o.label}</button>
          ))}
        </div>
      )}
      {showText && (q.kind === "area" ? <textarea {...inputProps} rows={4} /> : <input {...inputProps} type="text" autoComplete="off" />)}
      {showText && <div className="meta-row edit-count"><span>{length(text.trim())} / {max}</span></div>}
      {error && <p className="oops" role="alert">{error}</p>}
      <div className="row-btns">
        <button type="button" className="small-btn" onClick={save} disabled={busy}>Save</button>
        <button type="button" className="small-btn ghost" onClick={() => props.onDone(null)} disabled={busy}>Cancel</button>
      </div>
    </div>
  );
}
