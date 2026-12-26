import { useEffect, useMemo, useRef, useState } from "react";
import { check, isDue, placed, splitPlainly, type Mark, type Memory, type Palace, type Vec } from "./model";
import { allPlaces, isWorking, placeOf, SAMPLE, shrink, useMadePlaces, type MadePlace } from "./places";
import { Stage, type Pin, type StageHandle } from "./Stage";
import { standIn, STARTERS, type Starter } from "./starters";
import { useOpenPalace, usePalaces } from "./store";
import { afterSignIn, forgetPalaces, signOut, startSync, useSyncNote } from "./sync";
import { canListen, useListen } from "./voice";
import { checkPhrase, lessonFor } from "./languages";
import { useAuth } from "@/lib/hooks/useAuth";
import "@fontsource/libre-franklin/400.css";
import "@fontsource/libre-franklin/500.css";
import "@fontsource/libre-franklin/600.css";
import "@fontsource/libre-franklin/700.css";
import "./loci.css";

const DAY = 86_400_000;
/** "Come back tomorrow", "Come back in 3 days": plain words for when the next review falls. */
const comeBack = (due: number) => {
  const hours = (due - Date.now()) / 3_600_000;
  if (hours < 12) return "Come back later today";
  const days = Math.round(hours / 24);
  if (days <= 1) return "Come back tomorrow";
  if (days < 14) return `Come back in ${days} days`;
  const weeks = Math.round(days / 7);
  return weeks < 9 ? `Come back in ${weeks} weeks` : `Come back in ${Math.round(days / 30)} months`;
};
const when = (due: number) => {
  const days = Math.round((due - Date.now()) / DAY);
  return days <= 0 ? "now" : days === 1 ? "tomorrow" : `in ${days} days`;
};

export default function LociApp() {
  const screen = usePalaces((s) => s.screen);
  const palace = useOpenPalace();
  const stop = usePalaces((s) => s.stop);
  const session = usePalaces((s) => s.session);
  const made = useMadePlaces((s) => s.made);
  const place = placeOf(palace?.place ?? SAMPLE.id, made);
  const stage = useRef<StageHandle>(null);
  // Walked off the stop's view: pressing the current stop then brings you back to it.
  const [walked, setWalked] = useState(false);
  // A sheet of reading is open while this holds what was pressed to open it.
  const [science, setScience] = useState<HTMLElement | null>(null);
  const [privacy, setPrivacy] = useState<HTMLElement | null>(null);
  const [account, setAccount] = useState(false);
  useEffect(startSync, []);
  // Safari does not focus a button that is clicked, and the sheets give focus back to whatever had it when they opened.
  // So a clicked button takes focus first, as it already does in other browsers.
  useEffect(() => {
    const press = (e: MouseEvent) => {
      const button = e.target instanceof Element ? e.target.closest("button") : null;
      if (!button || document.activeElement === button) return;
      // Enter in a field also clicks its form's button, with no pointer: the cursor stays in the field.
      if (e.detail === 0 && button.form?.contains(document.activeElement)) return;
      button.focus({ preventScroll: true });
    };
    addEventListener("click", press, true);
    return () => removeEventListener("click", press, true);
  }, []);
  const userId = useAuth((s) => s.user?.id);
  // Your own rooms come with your account, so they are fetched again when it changes.
  useEffect(() => void useMadePlaces.getState().load(), [userId]);
  // While Atlas works on one of yours, ask now and then, sheet open or not; each ask moves it on.
  const waiting = made.some((m) => m.mine && isWorking(m));
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(async () => {
      for (const m of useMadePlaces.getState().made.filter((m) => m.mine && isWorking(m))) {
        await fetch(`/api/places/${m.id}`).catch(() => null);
      }
      await useMadePlaces.getState().load();
    }, 10_000);
    return () => clearInterval(t);
  }, [waiting]);
  const [places, setPlaces] = useState(false);
  // While a sheet is open, what is under it is hidden and cannot be reached.
  const [examples, setExamples] = useState(false);
  const sheetOpen = science || privacy || account || places || examples;

  const ready = palace ? placed(palace) : [];
  const asking = screen === "recall" && palace && session ? palace.memories.find((m) => m.id === session.queue[0]) ?? null : null;

  // Stand where the current stop is seen from.
  useEffect(() => {
    const target = screen === "walk" ? ready[stop] : screen === "recall" ? asking : null;
    if (target?.at && target.from) stage.current?.go(target.from, target.at, false, true);
    else if (screen === "home" || screen === "make") stage.current?.go(place.door.from, place.door.to, false, "panel");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, stop, asking?.id, palace?.id]);

  const pins: Pin[] = useMemo(() => {
    if (!palace || screen === "home" || screen === "make") return [];
    return ready.map((memory, i) => {
      const n = palace.memories.indexOf(memory) + 1;
      if (screen === "walk") {
        const here = i === stop;
        return {
          id: memory.id, at: memory.at!, className: here ? "is-here" : "is-shown",
          children: <span className="dot">{n}</span>,
        };
      }
      if (screen === "recall") {
        const recalled = !session?.queue.includes(memory.id);
        return {
          id: memory.id, at: memory.at!, className: memory.id === asking?.id ? "is-asking" : recalled ? "is-recalled" : "is-blank",
          children: <span className="dot">{memory.id === asking?.id ? "?" : n}</span>,
        };
      }
      return { id: memory.id, at: memory.at!, className: "is-shown", children: <><span className="dot">{n}</span><div className="tag">{memory.answer}</div></> };
    });
  }, [palace, screen, stop, session, asking?.id, ready]);

  return (
    <div className="loci">
      <Stage
        ref={stage} url={place.url} upright={place.upright} sharp={place.sharp} poster={place.poster} pins={pins} start={place.door}
        // You walk in Walk; in Place a tap pins, so only the keys walk. Elsewhere, and under a sheet, the room stays put.
        floor={place.floor} walk={sheetOpen ? false : screen === "walk" ? true : screen === "place" ? "keys" : false} onWalked={setWalked}
        onTap={screen === "place" ? (at) => placing.current?.(at) : undefined}
      />
      <div className={sheetOpen ? "under is-under" : "under"} {...(sheetOpen ? { inert: "" } : {})}>
      <Bar palace={palace} screen={screen} />
      {screen === "home" && <Home onScience={setScience} onPrivacy={setPrivacy} onAccount={() => setAccount(true)} onPlaces={() => setPlaces(true)} onExamples={() => setExamples(true)} />}
      {screen === "make" && <Make />}
      {screen === "place" && palace && <Place palace={palace} stage={stage} />}
      {screen === "walk" && palace && <Walk palace={palace} ready={ready} walkable={!!place.floor} onBack={walked ? () => { const m = ready[stop]; if (m?.at && m.from) stage.current?.go(m.from, m.at, false, true); } : undefined} />}
      {screen === "recall" && palace && asking && <Recall key={asking.id + session!.queue.length} palace={palace} memory={asking} />}
      {screen === "done" && palace && session && <Done palace={palace} got={session.got} missed={session.missed} />}
      </div>
      {science && <Science opener={science} onClose={() => setScience(null)} />}
      {privacy && <Privacy opener={privacy} onClose={() => setPrivacy(null)} />}
      {account && <Account onClose={() => setAccount(false)} />}
      {places && <Places onClose={() => setPlaces(false)} />}
      {examples && <Examples onClose={() => setExamples(false)} />}
      <div className="credit">{place.credit}</div>
    </div>
  );
}

/** Set by the Place screen: what happens when the room is tapped. */
const placing: { current: ((at: Vec) => void) | null } = { current: null };

function Bar({ palace, screen }: { palace: Palace | null; screen: string }) {
  const home = usePalaces((s) => s.home);
  const mode = { walk: "Walk", recall: "Recall", place: "Place", done: "Recall", make: "New palace", home: "" }[screen];
  return (
    <header className="bar">
      <button className="bar-title" onClick={home} aria-label="Memory Palace, home">
        <span className="mark" aria-hidden="true" />
        <span>{palace && screen !== "home" ? palace.name : "Memory Palace"}</span>
      </button>
      {palace && screen !== "home" && <div className="bar-place">{placeOf(palace.place).name} · {palace.memories.length} memories</div>}
      {mode && <div className="bar-mode">{mode}</div>}
    </header>
  );
}

function Home({ onScience, onPrivacy, onAccount, onPlaces, onExamples }: { onScience: (opener: HTMLElement) => void; onPrivacy: (opener: HTMLElement) => void; onAccount: () => void; onPlaces: () => void; onExamples: () => void }) {
  const role = useMadePlaces((s) => s.role);
  const mineMade = useMadePlaces((s) => s.made).filter((m) => m.mine);
  const madeToday = useMadePlaces((s) => s.limitWho) === "you";
  const { palaces, open, remove } = usePalaces();
  const user = useAuth((s) => s.user);
  const note = useSyncNote((s) => s.note);
  const [away, setAway] = useState("");
  const leave = async () => setAway((await signOut()) ?? "");
  const openAccount = (view: AccountView) => {
    accountStartsOn = view;
    onAccount();
  };
  const make = () => usePalaces.setState({ screen: "make", openId: null });
  // The photo button says where your room stands, so a visitor who closed the sheet knows to come back.
  const roomIs = role === "owner" ? "" : mineMade.some(isWorking) ? "building" : madeToday && mineMade.some((m) => m.state === "ready") ? "ready" : "";
  return (
    <section className="panel home">
      <h1 className="home-title">Put what you need to remember somewhere you can walk.</h1>
      <p className="home-lede">
        Pin each thing to a spot in a room, walk it once, then come back and say what is at each spot. What you miss comes back
        sooner. <button className="link" onClick={(e) => onScience(e.currentTarget)}>Why this works</button>
      </p>
      {palaces.length > 0 && (
        <ul className="list" aria-label="Your palaces">
          {palaces.map((palace) => {
            const ready = placed(palace);
            const due = ready.filter((m) => isDue(m)).length;
            const unplaced = palace.memories.length - ready.length;
            return (
              <li key={palace.id} className="row">
                <div className="row-main">
                  <div className="row-name">{palace.name}</div>
                  <div className="row-meta">
                    {unplaced ? `${unplaced} still to place` : due ? `${due} due now` : `Next ${when(Math.min(...ready.map((m) => m.review.due)))}`}
                  </div>
                </div>
                <button
                  className="btn is-icon"
                  aria-label={`Delete ${palace.name}`}
                  title="Delete"
                  onClick={() => confirm(`Delete "${palace.name}"? This can't be undone.`) && remove(palace.id)}
                >
                  ×
                </button>
                {unplaced ? (
                  <button className="btn is-quiet" onClick={() => open(palace.id, "place")}>Place</button>
                ) : (
                  <>
                    <button className="btn is-quiet" onClick={() => open(palace.id, "walk")}>Walk</button>
                    <button className="btn is-ask" onClick={() => { open(palace.id, "walk"); usePalaces.getState().startRecall(); }}>Recall</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="home-actions">
        <button className="btn is-go" onClick={make}>Make a palace</button>
        <button className="btn is-quiet" onClick={onExamples}>Try an example</button>
        {role && (
          <button className={roomIs === "ready" ? "btn is-ask" : "btn is-quiet"} onClick={onPlaces}>
            {role === "owner" ? "Your places" : roomIs === "building" ? "Your room is building" : roomIs === "ready" ? "Your room is ready" : "Make a room from your photo"}
          </button>
        )}
      </div>
      <p className="home-foot">
        {user?.username ? (
          <>Saved to <strong>{user.username}</strong>. <button className="link" onClick={() => openAccount("manage")}>Account</button><span aria-hidden="true"> · </span><button className="link" onClick={() => void leave()}>Sign out</button></>
        ) : palaces.length > 0 ? (
          <>{user ? "Saved here and on our server." : "Saved in this browser."} <button className="link" onClick={() => openAccount("join")}>Keep them on every device</button><span aria-hidden="true"> · </span><button className="link" onClick={() => openAccount("signin")}>Sign in</button></>
        ) : (
          <>Have an account? <button className="link" onClick={() => openAccount("signin")}>Sign in</button></>
        )}
      </p>
      {(away || note) && <p className="home-foot is-note" role="alert">{away || note}</p>}
      <p className="home-foot is-credit">Made by <a className="link" href="https://abdou-ghanim.pages.dev">Abdou Ghanim</a><span aria-hidden="true"> · </span><button className="link" onClick={(e) => onPrivacy(e.currentTarget)}>Privacy</button></p>
    </section>
  );
}

function Make() {
  const create = usePalaces((s) => s.create);
  const open = usePalaces((s) => s.open);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const made = useMadePlaces((s) => s.made);
  const choices = allPlaces(made);
  // "Make a palace in it" on a room chooses that room here.
  const [where, setWhere] = useState(() => {
    const wanted = useMadePlaces.getState().preferred;
    return choices.find((c) => c.id === wanted)?.id ?? choices[choices.length - 1].id;
  });
  // The room "Make a palace in it" chose, named in the subtitle so you can see it carried over.
  const [chosenRoom] = useState(() => choices.find((c) => c.id === useMadePlaces.getState().preferred)?.name ?? "");
  useEffect(() => useMadePlaces.getState().prefer(null), []);

  const go = async () => {
    setBusy(true);
    setNote("");
    let memories = splitPlainly(text);
    let title = name.trim();
    try {
      const reply = await fetch("/api/loci/split", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: text }) });
      const body = await reply.json();
      if (reply.ok && Array.isArray(body.memories) && body.memories.length) {
        memories = body.memories;
        title ||= body.name;
      } else if (body.error) setNote(body.error);
    } catch {
      setNote("The AI didn't answer, so each line is one memory.");
    }
    setBusy(false);
    if (!memories.length) return setNote("Nothing to remember there yet.");
    const id = create(title || "My palace", memories.slice(0, 40), by ? new Date(by).getTime() : null, where);
    open(id, "place");
  };

  return (
    <section className="panel make">
      <h1 className="panel-title">What do you need to remember?</h1>
      <p className="panel-help">{chosenRoom ? `In ${chosenRoom}. ` : ""}Paste notes, a list, or "term: meaning" pairs. Each becomes one memory, up to 40.</p>
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional: the AI names it from your notes" maxLength={80} />
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} maxLength={8000} placeholder={"Mitochondria: make ATP\nRibosome: builds proteins\n…"} />
      </label>
      {choices.length > 1 && (
        <label className="field">
          <span>Where</span>
          <select value={where} onChange={(e) => setWhere(e.target.value)}>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <label className="field is-short">
        <span>Need it by</span>
        <input type="date" value={by} onChange={(e) => setBy(e.target.value)} />
      </label>
      {note && <p className="note" role="status">{note}</p>}
      <div className="panel-actions">
        <button className="btn is-quiet" onClick={() => usePalaces.getState().home()}>Back</button>
        <button className="btn is-go" disabled={!text.trim() || busy} onClick={go}>{busy ? "Splitting…" : "Split into memories"}</button>
      </div>
    </section>
  );
}

function Place({ palace, stage }: { palace: Palace; stage: React.RefObject<StageHandle | null> }) {
  const update = usePalaces((s) => s.update);
  const open = usePalaces((s) => s.open);
  const next = palace.memories.find((m) => !m.at);
  const [naming, setNaming] = useState<{ id: string; spot: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const place = placeOf(palace.place);

  placing.current = (at) => {
    if (!next || naming) return;
    const view = stage.current?.view();
    const from = view ? ([view.from[0], place.door.from[1], view.from[2]] as Vec) : standIn(place, at);
    update(palace.id, (p) => ({ ...p, memories: p.memories.map((m) => (m.id === next.id ? { ...m, at, from } : m)) }));
    setNaming({ id: next.id, spot: "" });
  };
  useEffect(() => () => void (placing.current = null), []);

  const saveSpot = () => {
    if (!naming) return;
    update(palace.id, (p) => ({ ...p, memories: p.memories.map((m) => (m.id === naming.id ? { ...m, spot: naming.spot.trim() || "this spot" } : m)) }));
    setNaming(null);
  };
  const undo = (memory: Memory) => update(palace.id, (p) => ({ ...p, memories: p.memories.map((m) => (m.id === memory.id ? { ...m, at: null, from: null, spot: "" } : m)) }));

  const pictures = async () => {
    setBusy(true);
    setNote("");
    try {
      const reply = await fetch("/api/loci/pictures", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ memories: palace.memories.map(({ answer, fact, spot }) => ({ answer, fact, spot })) }),
      });
      const body = await reply.json();
      if (reply.ok && Array.isArray(body.images)) {
        update(palace.id, (p) => ({ ...p, memories: p.memories.map((m, i) => ({ ...m, image: body.images[i] || m.image })) }));
        open(palace.id, "walk");
      } else setNote(body.error ?? "The AI didn't answer. You can walk it without pictures, or write your own.");
    } catch {
      setNote("The AI didn't answer. You can walk it without pictures, or write your own.");
    }
    setBusy(false);
  };

  return (
    <section className="panel place">
      {next && !naming && (
        <div className="prompt">
          <div className="prompt-step">Memory {palace.memories.indexOf(next) + 1} of {palace.memories.length}</div>
          <h1 className="prompt-q">Tap the spot for <em>{next.answer}</em></h1>
          <p className="panel-help">Drag to look around. Go round the room in one direction, so the order stays easy.</p>
          {placeOf(palace.place).floor && <p className="key-hint">Up and down arrow keys walk you closer.</p>}
        </div>
      )}
      {naming && (
        <form className="prompt" onSubmit={(e) => { e.preventDefault(); saveSpot(); }}>
          <label className="field">
            <span>What is at this spot?</span>
            <input autoFocus value={naming.spot} onChange={(e) => setNaming({ ...naming, spot: e.target.value })} placeholder="the window, the lamp…" maxLength={60} />
          </label>
          <div className="panel-actions">
            <button type="button" className="btn is-quiet" onClick={() => { const m = palace.memories.find((x) => x.id === naming.id); if (m) undo(m); setNaming(null); }}>Move it</button>
            <button className="btn is-go">Keep</button>
          </div>
        </form>
      )}
      {!next && !naming && (
        <div className="prompt">
          <h1 className="prompt-q">All {palace.memories.length} are placed.</h1>
          <p className="panel-help">A strange picture at each spot is what makes it stick. The AI can write one for each, and you can change any of them.</p>
          {note && <p className="note" role="status">{note}</p>}
          <div className="panel-actions">
            <button className="btn is-quiet" onClick={() => open(palace.id, "walk")}>Walk without</button>
            <button className="btn is-go" disabled={busy} onClick={pictures}>{busy ? "Writing…" : "Write the pictures"}</button>
          </div>
        </div>
      )}
      <ol className="placed">
        {palace.memories.map((m, i) => (
          <li key={m.id} className={m.at ? "is-done" : m === next ? "is-next" : ""}>
            <span className="placed-n">{i + 1}</span>
            <span className="placed-a">{m.answer}</span>
            {m.spot && <span className="placed-s">{m.spot}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** `onBack`, once you have walked off the stop: brings you back to it. */
/** Speak only after a learner asks, using a matching browser voice when available. */
function HearPhrase({ phrase, locale }: { phrase: string; locale: string }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const hear = () => {
    const speech = window.speechSynthesis;
    speech.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = locale;
    utterance.rate = 0.85;
    const voices = speech.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase())
      ?? voices.find((v) => v.lang.split("-")[0] === locale.split("-")[0]);
    if (voice) utterance.voice = voice;
    speech.speak(utterance);
  };
  return <button type="button" className="btn is-quiet" onClick={hear} aria-label="Hear the phrase">Listen</button>;
}

function Walk({ palace, ready, walkable, onBack }: { palace: Palace; ready: Memory[]; walkable: boolean; onBack?: () => void }) {
  const stop = usePalaces((s) => s.stop);
  const setStop = usePalaces((s) => s.setStop);
  const startRecall = usePalaces((s) => s.startRecall);
  const update = usePalaces((s) => s.update);
  const [editing, setEditing] = useState(false);
  const memory = ready[stop];
  const lesson = lessonFor(palace.name);
  const last = stop === ready.length - 1;
  // The way back goes once used, so focus moves on to the card's main button.
  const main = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowRight") setStop(Math.min(ready.length - 1, stop + 1));
      if (event.key === "ArrowLeft") setStop(Math.max(0, stop - 1));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [stop, ready.length, setStop]);
  useEffect(() => setEditing(false), [stop]);

  if (!memory) return null;
  const change = (field: "answer" | "fact" | "image" | "spot", value: string) =>
    update(palace.id, (p) => ({ ...p, memories: p.memories.map((m) => (m.id === memory.id ? { ...m, [field]: value } : m)) }));
  return (
    <>
      <section className="panel card-panel" aria-live="polite">
        <div className="card-top">
          <div className="ask-where">Stop {stop + 1} of {ready.length} · {memory.spot}</div>
          <button className="link is-small" onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button>
        </div>
        {editing ? (
          <div className="edit">
            <label className="field"><span>At</span><input value={memory.spot} maxLength={60} onChange={(e) => change("spot", e.target.value)} /></label>
            <label className="field"><span>What to say</span><input value={memory.answer} maxLength={160} onChange={(e) => change("answer", e.target.value)} /></label>
            <label className="field"><span>What it means</span><textarea rows={2} value={memory.fact} maxLength={400} onChange={(e) => change("fact", e.target.value)} /></label>
            <label className="field"><span>The picture</span><textarea rows={3} value={memory.image} maxLength={300} placeholder="Something odd happening at this spot" onChange={(e) => change("image", e.target.value)} /></label>
          </div>
        ) : (
          <>
            <h1 className="walk-answer" dir="auto">{memory.answer}</h1>
            {lesson && <HearPhrase phrase={memory.answer} locale={lesson.locale} />}
            {memory.fact && <p className="walk-fact">{memory.fact}</p>}
            {memory.image && <p className="walk-image">{memory.image}</p>}
          </>
        )}
        <div className="panel-actions">
          <button className="btn is-quiet" disabled={stop === 0} onClick={() => setStop(stop - 1)} aria-label="Previous stop">←</button>
          {last ? (
            <button ref={main} className="btn is-ask" onClick={() => startRecall(true)}>Now recall it</button>
          ) : (
            <button ref={main} className="btn is-go" onClick={() => setStop(stop + 1)}>Next stop →</button>
          )}
        </div>
        {onBack ? (
          <p className="back-hint"><button className="link is-small" onClick={() => { onBack(); main.current?.focus(); }}>Back to the stop</button></p>
        ) : (
          <>
            <p className="key-hint">Left and right arrow keys move between stops.{walkable && <><br />Click a spot to walk there; then W A S D walk and Q E turn.</>}</p>
            {walkable && <p className="touch-hint">Tap a spot to walk there. Drag to look around.</p>}
          </>
        )}
      </section>
      <Steps palace={palace} ready={ready} current={stop} back={!!onBack} onPick={(i) => (i === stop ? onBack?.() : setStop(i))} />
    </>
  );
}

/** `back`: you have walked off the current stop, and pressing it takes you back. */
function Steps({ palace, ready, current, recalled, back, onPick }: { palace: Palace; ready: Memory[]; current: number; recalled?: Set<string>; back?: boolean; onPick?: (i: number) => void }) {
  return (
    <nav className="walk" aria-label="Stops">
      {ready.map((m, i) => {
        const className = `step ${i === current ? "is-here" : recalled?.has(m.id) ? "is-recalled" : ""}`;
        const n = palace.memories.indexOf(m) + 1;
        return onPick ? (
          <button key={m.id} className={className} title={m.spot} aria-label={`${back && i === current ? "Back to stop" : "Stop"} ${n}: ${m.spot}`} aria-current={i === current} onClick={() => onPick(i)}>{n}</button>
        ) : (
          <span key={m.id} className={className} title={m.spot}>{n}</span>
        );
      })}
    </nav>
  );
}

function Recall({ palace, memory }: { palace: Palace; memory: Memory }) {
  const mark = usePalaces((s) => s.mark);
  const session = usePalaces((s) => s.session)!;
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(false);
  const ready = placed(palace);
  // Where the note opens with the phrase in Arabic script (the Cairo example), listen for Arabic and
  // match what is said against that script too, because the spoken answer comes back written in it.
  const arabic = memory.fact.split(" · ")[0].match(/^[\u0600-\u06FF][\u0600-\u06FF\s]*$/)?.[0] ?? "";
  const lesson = lessonFor(palace.name);
  const lang = lesson?.locale ?? (arabic ? "ar-EG" : "");
  const voice = useListen(lang, setTyped);
  const verdict = shown ? (lesson ? checkPhrase(typed, memory.answer, lesson.locale) : arabic && check(typed, arabic) ? true : check(typed, memory.answer)) : null;
  const recalled = new Set(ready.filter((m) => !session.queue.includes(m.id)).map((m) => m.id));
  const choose = (m: Mark) => mark(memory.id, m);

  const input = useRef<HTMLInputElement>(null);
  const suggested = useRef<HTMLButtonElement>(null);
  // A new stop: type straight away. Shown: Enter takes the suggested mark, which has focus.
  useEffect(() => {
    const t = setTimeout(() => (shown ? suggested.current : input.current)?.focus(), 30);
    return () => clearTimeout(t);
  }, [shown]);
  useEffect(() => {
    if (shown) voice.stop();
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!shown) return;
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const mark = ({ "1": "again", "2": "hard", "3": "good", "4": "easy" } as const)[event.key as "1"];
      if (mark) choose(mark);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  return (
    <>
      <section className="panel ask">
        <div className="ask-where">{recalled.size} of {ready.length} recalled · {memory.spot}</div>
        <h1 className="ask-q">{lesson ? memory.fact : `What is at ${memory.spot}?`}</h1>
        {lesson && <p className="panel-help">Say it in {lesson.name.split(" · ")[0]}.</p>}
        <form onSubmit={(e) => { e.preventDefault(); voice.stop(); setShown(true); }}>
          <div className="ask-field">
            <input ref={input} className="ask-typed" value={typed} onChange={(e) => setTyped(e.target.value)} readOnly={shown} placeholder={canListen() ? "Say it, or type it" : "Type it, or say it aloud"} aria-label="Your answer" dir="auto" />
            {canListen() && !shown && (
              <button
                type="button"
                className={`mic ${voice.listening ? "is-on" : ""}`}
                aria-pressed={voice.listening}
                aria-label={voice.listening ? "Stop listening" : "Say your answer"}
                onClick={() => {
                  if (voice.listening) voice.stop();
                  else { setTyped(""); voice.start(); }
                }}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              </button>
            )}
          </div>
          <p className={`mic-note ${voice.problem ? "is-problem" : ""}`} role="status" aria-live="polite">{voice.listening ? "Listening…" : voice.problem}</p>
          {!shown && (
            <div className="panel-actions">
              <button className="btn is-go">Show me</button>
            </div>
          )}
        </form>
        {shown && (
          <div className="ask-reveal">
            {verdict !== null && <div className={`verdict ${verdict ? "is-yes" : "is-no"}`}>{verdict ? "That matches." : typed ? "That doesn't match." : ""}</div>}
            <div className="ask-answer" dir="auto">{memory.answer}</div>
            {lesson && <HearPhrase phrase={memory.answer} locale={lesson.locale} />}
            {memory.fact && <div className="ask-fact">{memory.fact}</div>}
            {memory.image && <div className="ask-image">{memory.image}</div>}
            <div className="marks" role="group" aria-label="How did it go? Keys 1 to 4">
              <button ref={verdict === false ? suggested : undefined} className="btn is-miss" onClick={() => choose("again")}>Missed<small>again now</small></button>
              <button className="btn is-quiet" onClick={() => choose("hard")}>Hard<small>{when(Date.now() + DAY)}</small></button>
              <button ref={verdict === false ? undefined : suggested} className={`btn ${verdict === false ? "is-quiet" : "is-got"}`} onClick={() => choose("good")}>Got it<small>later</small></button>
              <button className="btn is-quiet" onClick={() => choose("easy")}>Easy<small>much later</small></button>
            </div>
          </div>
        )}
        <p className="key-hint">{shown ? "Keys 1 to 4 mark it, Enter takes the lit one." : "Enter shows the answer."}</p>
      </section>
      <Steps palace={palace} ready={ready} current={ready.indexOf(memory)} recalled={recalled} />
    </>
  );
}

function Done({ palace, got, missed }: { palace: Palace; got: number; missed: number }) {
  const ready = placed(palace);
  const next = Math.min(...ready.map((m) => m.review.due));
  const { home, open } = usePalaces.getState();
  return (
    <section className="panel ask">
      <div className="ask-where">Done</div>
      <h1 className="ask-q">{got} recalled{missed ? `, ${missed} missed on the way` : ""}.</h1>
      <p className="panel-help">{comeBack(next)}. The gap is what makes it last.{palace.by ? ` Reviews are planned to finish before ${new Date(palace.by).toLocaleDateString()}.` : ""}</p>
      <div className="panel-actions">
        <button className="btn is-quiet" onClick={() => open(palace.id, "walk")}>Walk it again</button>
        <button className="btn is-go" onClick={home}>Done</button>
      </div>
    </section>
  );
}

const UNREADABLE = "This photo couldn't be opened. Try a JPEG or PNG.";
const OFFLINE = "Couldn't reach the site. Check your connection and try again.";
const SLOW = "The check is taking too long. Try again.";
const CANCELLED = "Cancelled. Your photo is still here.";
const FAILED = "That didn't go through. Try again.";
const CHECK_LIMIT_MS = 45_000;
const isPhoto = (file: File) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
const stageOf = (m: MadePlace) =>
  m.state === "ready" ? "Ready" : m.state === "posing" ? "Placing your photo…" : m.state === "imagining" ? "Imagining the rest of the room…" : "Building the room…";
const statusOf = (m: MadePlace) =>
  m.state === "failed" ? m.error ?? "Failed" : m.state === "building" ? (m.quality === "full" ? "Building the room, about 20 minutes…" : "Building the room, about a minute…") : stageOf(m);

function Places({ onClose }: { onClose: () => void }) {
  const { made, load, role, canMake, limit, limitWho, prefer } = useMadePlaces();
  const owner = role === "owner";
  const mine = made.filter((m) => m.mine);
  const [name, setName] = useState("");
  const [quality, setQuality] = useState<"draft" | "full">("draft");
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // Turned down, so the same photo can't go again: only a new one does.
  const [blocked, setBlocked] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [madeNow, setMadeNow] = useState(false);
  // Where focus goes after a decline or a failure: the slot, or the button that tries again.
  const [refocus, setRefocus] = useState<{ to: "slot" | "action"; n: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  const busyNow = useRef("");
  busyNow.current = busy;
  // The check that is under way, and why it was stopped, if it was.
  const check = useRef<AbortController | null>(null);
  const stopped = useRef<"" | "cancel" | "timeout">("");

  const sentRoom = sent ? mine.find((m) => m.id === sent) : undefined;
  const working = Boolean(sent) && (!sentRoom || isWorking(sentRoom));
  const finished = sentRoom?.state === "ready";
  const ownLimit = !owner && limitWho === "you" && mine.length > 0;
  const heroRoom = ownLimit && !sent && !files.length && !busy ? mine[0] : null;
  const locked = !canMake && !sent;
  // A limit is a fact, not a form: no slot, no name, one calm sentence and Done.
  const limited = locked && !heroRoom;
  const listed = mine.filter((m) => m !== heroRoom && m.id !== sent);

  // While the photo is being checked, Close, Escape and the backdrop cancel the check. Otherwise they close.
  const close = () => {
    if (busyNow.current) {
      stopped.current = "cancel";
      check.current?.abort();
    } else onClose();
  };
  const tabbable = () =>
    [...(body.current?.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]") ?? [])].filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) return close();
      // Tab stays inside the sheet.
      if (e.key !== "Tab") return;
      const items = tabbable();
      const at = document.activeElement;
      if (!items.length) return e.preventDefault();
      const outside = !at || !root.current?.contains(at) || at === body.current;
      if (outside || (e.shiftKey ? at === items[0] : at === items[items.length - 1])) {
        e.preventDefault();
        items[e.shiftKey ? items.length - 1 : 0].focus();
      }
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      stopped.current = "cancel";
      check.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Focus goes to the photo slot on open (or the one button when there is no slot), and back to the opener on close.
  useEffect(() => {
    const target = input.current && !input.current.disabled ? input.current : actions.current?.querySelector<HTMLElement>(".is-go") ?? body.current;
    target?.focus({ preventScroll: true });
    return () => {
      const was = opener.current;
      if (was instanceof HTMLElement && was.isConnected) was.focus({ preventScroll: true });
    };
  }, []);
  // After a decline or a failure, focus comes back to where you act on it.
  useEffect(() => {
    if (!refocus) return;
    const target = refocus.to === "slot" ? input.current : actions.current?.querySelector<HTMLElement>(".is-go");
    (target && !(target as HTMLInputElement).disabled ? target : input.current ?? actions.current?.querySelector<HTMLElement>(".is-go"))?.focus({ preventScroll: true });
  }, [refocus]);
  // The photo is shown from the file itself and kept until the sheet closes.
  useEffect(() => {
    if (!files[0]) return setPreview("");
    const url = URL.createObjectURL(files[0]);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [files]);
  // A room that failed keeps the photo, says why right under it, and puts focus back on the slot.
  useEffect(() => {
    if (sentRoom?.state !== "failed") return;
    setSent(null);
    setBlocked(false);
    setError(sentRoom.error ?? "The room couldn't be built. Try again.");
    setRefocus((r) => ({ to: "slot", n: (r?.n ?? 0) + 1 }));
  }, [sentRoom?.state]);
  // When the building is done, the button that matters gets the focus.
  useEffect(() => {
    if (sent) actions.current?.querySelector<HTMLElement>(".is-go")?.focus({ preventScroll: true });
  }, [sent, finished]);

  const accept = async (picked: File[]) => {
    const photos = picked.filter(isPhoto);
    if (!photos.length) return setError("That isn't a photo.");
    const chosen = owner ? photos.slice(0, 64) : photos.slice(0, 1);
    try {
      (await createImageBitmap(chosen[0])).close();
    } catch {
      return setError(UNREADABLE);
    }
    setFiles(chosen);
    setError("");
    setBlocked(false);
    setMadeNow(false);
  };

  const send = async () => {
    setError("");
    setBlocked(false);
    setMadeNow(false);
    const ctrl = new AbortController();
    check.current = ctrl;
    stopped.current = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    let step: "ready" | "photo" | "send" = "ready";
    let problem = "";
    let declined = false;
    const mustGo = () => {
      if (stopped.current === "cancel") throw new Error("cancelled");
    };
    try {
      if (!owner) {
        setBusy("Getting ready…");
        await useAuth.getState().ensureUser(); // your room belongs to you, as a guest until you pick a name
        mustGo();
      }
      step = "photo";
      setBusy(owner ? "Shrinking photos…" : "Checking the photo…");
      const shrunk = [];
      for (const file of files.slice(0, owner ? (quality === "draft" ? 32 : 64) : 1)) {
        shrunk.push(await shrink(file));
        mustGo();
      }
      step = "send";
      setBusy(owner ? "Sending to World Labs…" : "Checking the photo…");
      const portrait = shrunk.filter((s) => s.portrait).length > shrunk.length / 2;
      timer = setTimeout(() => {
        stopped.current = "timeout";
        ctrl.abort();
      }, CHECK_LIMIT_MS);
      const reply = await fetch("/api/places", {
        method: "POST", headers: { "content-type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({ name: name.trim() || "My room", quality: owner ? quality : "draft", portrait, images: shrunk.map((s) => s.data), poster: shrunk[0]?.poster }),
      });
      const body = await reply.json().catch(() => ({}));
      if (!reply.ok) {
        problem = body.error ?? FAILED;
        declined = reply.status >= 400 && reply.status < 500 && reply.status !== 401;
      } else if (owner) {
        setFiles([]);
        setName("");
        setMadeNow(true);
      } else setSent(body.id ?? null);
      await load();
    } catch (e) {
      const why: string = stopped.current;
      if (why === "cancel") problem = CANCELLED;
      else if (why === "timeout") problem = SLOW;
      else if (step === "photo") {
        problem = UNREADABLE;
        declined = true;
      } else problem = e instanceof TypeError ? OFFLINE : FAILED;
      // The server may have taken it before we stopped waiting.
      if (why) void load();
    }
    clearTimeout(timer);
    if (problem) {
      setError(problem);
      setBlocked(declined);
      setRefocus((r) => ({ to: declined ? "slot" : "action", n: (r?.n ?? 0) + 1 }));
    }
    setBusy("");
  };

  const makePalace = (id: string) => {
    prefer(`atlas:${id}`);
    usePalaces.setState({ screen: "make", openId: null });
    onClose();
  };

  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!slotOff) void accept([...e.dataTransfer.files]);
  };
  const slotOff = locked || Boolean(busy) || Boolean(sent);
  const chip = busy && busy !== "Getting ready…" ? busy : sent ? (sentRoom ? stageOf(sentRoom) : "Placing your photo…") : "";
  const extra = files.length - 1;
  const announce = error ? "" : finished ? "Your room is ready." : chip ? chip : madeNow ? "Making your room." : "";
  // The button says the short word, and the chip on the photo says the long one.
  const label = busy
    ? busy === "Getting ready…" ? busy : owner ? "Sending…" : "Checking…"
    : error && error !== CANCELLED && !blocked && files.length ? "Try again"
    : owner && files.length ? (files.length === 1 ? "Make it from 1 photo" : `Make it from ${files.length} photos`)
    : "Make the room";

  const row = (m: MadePlace) => (
    <li key={m.id} className="row">
      <div className="row-main"><div className="row-name">{m.name}</div><div className="row-meta">{statusOf(m)}{m.note ? ` · ${m.note}` : ""}</div></div>
      {!owner && m.state === "ready" && <button className="btn is-quiet" onClick={() => makePalace(m.id)}>Make a palace in it</button>}
    </li>
  );

  return (
    <div
      ref={root} className="sheet is-bottom" role="dialog" aria-modal="true" aria-labelledby="places-title" onClick={close}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}
    >
      <div
        ref={body} tabIndex={-1} className="sheet-body is-narrow is-room" onClick={(e) => e.stopPropagation()}
        onFocus={(e) => { const field = e.target; if (field instanceof HTMLInputElement && field.type === "text") setTimeout(() => field.scrollIntoView({ block: "nearest" }), 250); }}
      >
        <h1 id="places-title">{owner ? "Your places" : "A room from your photo"}</h1>
        {limited ? (
          <p className="panel-help is-lead">{limit ?? "Rooms can't be made right now."}</p>
        ) : (
          <p className="panel-help">{owner ? "Everyone who visits can walk the rooms you make." : "Only you can walk it. One room a day."}</p>
        )}
        <div className="sr-only" role="status" aria-live="polite">{announce}</div>

        {heroRoom ? (
          <div className="room-card">
            <div className="room-card-name">{heroRoom.name}</div>
            <div className="room-card-state">{statusOf(heroRoom)}</div>
            {heroRoom.state === "ready" && <button className="btn is-go" onClick={() => makePalace(heroRoom.id)}>Make a palace in it</button>}
          </div>
        ) : limited ? null : (
          <label
            className={`photo-slot${preview ? " is-filled" : ""}${over && !slotOff ? " is-over" : ""}${chip && !finished ? " is-working" : ""}`}
            onDragOver={(e) => { e.preventDefault(); if (!slotOff) setOver(true); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
            onDrop={drop}
          >
            <input
              ref={input} className="sr-only" type="file" accept="image/jpeg,image/png,image/heic,image/*" multiple={owner} disabled={slotOff}
              aria-label={files.length ? "Change the photo" : owner ? "Choose photos of a place" : "Choose a photo of a place you know"}
              onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ""; void accept(picked); }}
            />
            {preview ? (
              <>
                <img key={preview} src={preview} alt="Your photo" />
                {extra > 0 && <span className="chip is-count" aria-hidden="true">+{extra}</span>}
                {!slotOff && <span className="chip is-pill" aria-hidden="true">Change</span>}
              </>
            ) : (
              <span className="slot-empty">
                <svg width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 41h38" />
                  <path d="M14 41V9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v32" />
                  <circle cx="29.5" cy="25" r="1.4" />
                </svg>
                {over && !slotOff ? <strong>Drop it</strong> : (
                  <>
                    <strong>{owner ? "Choose photos of a place" : "Choose a photo of a place you know"}</strong>
                    <span className="slot-sub">{owner ? "Up to 32 photos for a draft, 64 for a full room" : "Your kitchen, a street, a grandparent's house."}</span>
                    {!slotOff && <span className="slot-sub slot-drop">Or drop it here.</span>}
                  </>
                )}
              </span>
            )}
            {preview && over && !slotOff && <span className="chip is-drop">Drop it</span>}
            {chip && <span className={`chip is-state${finished ? " is-ready" : " is-busy"}`} aria-hidden="true">{chip}</span>}
          </label>
        )}

        {error && <p className="note" role="alert">{error}</p>}
        {heroRoom && <p className="panel-help">You can make another tomorrow.</p>}
        {madeNow && !sent && <p className="panel-help is-lead">Making your room. It shows in the list below.</p>}
        {finished ? <p className="panel-help is-lead">Your room is ready.</p> : working && <p className="panel-help">This takes about a minute. You can close this. It keeps going.</p>}

        {!heroRoom && !sent && !limited && (
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="My room" maxLength={60} disabled={Boolean(busy)} /></label>
        )}
        {owner && !limited && (
          <fieldset className="choice" disabled={Boolean(busy)}>
            <legend>Quality</legend>
            <div className="choice-row">
              {(["draft", "full"] as const).map((q) => (
                <button key={q} type="button" aria-pressed={quality === q} className={quality === q ? "btn is-go" : "btn is-quiet"} onClick={() => setQuality(q)}>
                  <span>{q === "draft" ? "Draft" : "Full"}</span>
                  <small>{q === "draft" ? "About a minute, $0.50" : "About 20 minutes, $5"}</small>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="panel-actions" ref={actions}>
          {heroRoom ? (
            <button className={heroRoom.state === "ready" ? "btn is-quiet" : "btn is-go"} onClick={onClose}>Done</button>
          ) : limited ? (
            <button className="btn is-go" onClick={onClose}>Done</button>
          ) : sent ? (
            finished && sentRoom ? (
              <>
                <button className="btn is-quiet" onClick={onClose}>Done</button>
                <button className="btn is-go" onClick={() => makePalace(sentRoom.id)}>Make a palace in it</button>
              </>
            ) : (
              <button className="btn is-go" onClick={onClose}>Done</button>
            )
          ) : (
            <>
              <button className="btn is-quiet" onClick={close}>{busy ? "Cancel" : "Close"}</button>
              <button className={`btn is-go${busy ? " is-busy" : ""}`} disabled={files.length < 1 || Boolean(busy) || blocked || !canMake} onClick={send}>{label}</button>
            </>
          )}
        </div>

        {!heroRoom && !sent && !limited && (
          <p className="panel-help is-small">
            {owner ? "World Labs keeps your photos and charges your Atlas account." : "Claude checks the photo first and turns down people, nudity and violence, then World Labs builds the room and keeps a copy."}
          </p>
        )}
        {listed.length > 0 && <ul className="list" aria-label="Your rooms">{listed.map(row)}</ul>}
      </div>
    </div>
  );
}

type AccountView = "join" | "signin" | "manage" | "password" | "delete";
/** Which view the Account sheet opens on, set by the link that opens it. */
let accountStartsOn: AccountView = "join";

const nameWhy = (name: string) => (name.length < 3 ? "Names need at least 3 characters." : name.length > 50 ? "Names can be up to 50 characters." : "");
const passwordWhy = (password: string) => (password.length < 8 ? "Passwords need at least 8 characters." : password.length > 100 ? "Passwords can be up to 100 characters." : "");

/** Make an account or sign in as a guest; look after the account once signed in. */
function Account({ onClose }: { onClose: () => void }) {
  const user = useAuth((s) => s.user);
  const owner = useMadePlaces((s) => s.role === "owner");
  const [view, setView] = useState<AccountView>(() => (user?.username ? "manage" : accountStartsOn === "signin" ? "signin" : "join"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const body = useRef<HTMLFormElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  // Escape closes; focus goes into the sheet on open and back to where it was on close.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && !busy && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [busy, onClose]);
  useEffect(() => {
    const first = body.current?.querySelector<HTMLInputElement>("input");
    (first ?? body.current)?.focus({ preventScroll: true });
  }, [view]);
  useEffect(
    () => () => {
      const was = opener.current;
      const back = was instanceof HTMLElement && was.isConnected ? was : document.querySelector<HTMLElement>(".home-foot .link");
      back?.focus({ preventScroll: true });
    },
    [],
  );

  const show = (to: AccountView, message = "") => {
    setView(to);
    setError("");
    setDone(message);
    setPassword("");
    setNext("");
    setConfirm("");
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (view === "join" || view === "signin") {
      const name = username.trim();
      const why = view === "join" ? nameWhy(name) || passwordWhy(password) : name ? (password ? "" : "Enter your password.") : "Enter your name.";
      if (why) return setError(why);
      void run(async () => {
        await useAuth.getState()[view === "join" ? "register" : "login"](name, password);
        await afterSignIn();
        await useMadePlaces.getState().load();
        onClose();
      });
    } else if (view === "password") {
      if (!password) return setError("Enter your current password.");
      const why = passwordWhy(next);
      if (why) return setError(why);
      void run(async () => {
        await useAuth.getState().changePassword(password, next);
        show("manage", "Password changed. Your other devices are signed out.");
      });
    } else if (view === "delete") {
      if (confirm.trim() !== user?.username) return setError("Type your name exactly to confirm.");
      void run(async () => {
        await useAuth.getState().deleteAccount(confirm.trim());
        forgetPalaces();
        await useMadePlaces.getState().load();
        onClose();
      });
    }
  };

  const leave = () =>
    void run(async () => {
      const why = await signOut();
      if (why) throw new Error(why);
      await useMadePlaces.getState().load();
      onClose();
    });

  const title = { join: "Keep your palaces on every device", signin: "Sign in", manage: "Your account", password: "Change your password", delete: "Delete your account" }[view];
  const hint = (id: string, text: string) => <small className="hint" id={id}>{text}</small>;

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="account-title" onClick={() => !busy && onClose()}>
      <form ref={body} tabIndex={-1} className="sheet-body is-narrow" onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <h1 id="account-title">{title}</h1>

        {view === "join" && <p className="panel-help">Pick a name and a password. No email needed. The palaces and rooms you made here come with you.</p>}
        {view === "signin" && <p className="panel-help">The palaces and rooms you made here join the ones in your account.</p>}
        {view === "manage" && <p className="panel-help">Signed in as <strong>{user?.username}</strong>. Your palaces are saved to this account and appear on any device you sign in on.</p>}
        {view === "delete" && (
          <p className="panel-help">
            This deletes your account, your palaces and the rooms you made, here and in this browser. It can't be undone.
            Photos you sent to World Labs stay in the site's World Labs project.
          </p>
        )}
        {done && <p className="note" role="status">{done}</p>}

        {(view === "join" || view === "signin") && (
          <>
            <label className="field"><span>Name</span><input autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} maxLength={50} aria-describedby={view === "join" ? "account-name-rule" : undefined} />{view === "join" && hint("account-name-rule", "3 to 50 characters.")}</label>
            <label className="field"><span>Password</span><input type="password" autoComplete={view === "join" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} maxLength={100} aria-describedby={view === "join" ? "account-password-rule" : undefined} />{view === "join" && hint("account-password-rule", "At least 8 characters. Nothing else is required.")}</label>
          </>
        )}
        {view === "password" && (
          <>
            <label className="field"><span>Current password</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={100} /></label>
            <label className="field"><span>New password</span><input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} maxLength={100} aria-describedby="account-new-rule" />{hint("account-new-rule", "At least 8 characters. Your other devices are signed out.")}</label>
          </>
        )}
        {view === "delete" && (
          <label className="field"><span>Type <strong>{user?.username}</strong> to confirm</span><input autoComplete="off" autoCapitalize="none" spellCheck={false} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        )}

        {error && <p className="note" role="alert">{error}</p>}

        {view === "manage" ? (
          <div className="account-actions">
            <button type="button" className="btn is-quiet" disabled={busy} onClick={() => show("password")}>Change password</button>
            <button type="button" className="btn is-quiet" disabled={busy} onClick={leave}>Sign out</button>
            {!owner && <button type="button" className="btn is-quiet" disabled={busy} onClick={() => show("delete")}>Delete my account</button>}
            <button type="button" className="btn is-go" onClick={onClose}>Close</button>
            <p className="panel-help is-small">Signing out removes your palaces from this browser. They come back when you sign in.</p>
          </div>
        ) : (
          <div className="panel-actions">
            <button type="button" className="btn is-quiet" disabled={busy} onClick={view === "password" || view === "delete" ? () => show("manage") : onClose}>{view === "password" || view === "delete" ? "Back" : "Close"}</button>
            <button type="submit" className={`btn ${view === "delete" ? "is-ask" : "is-go"}`} disabled={busy || (view === "delete" && confirm.trim() !== user?.username)}>
              {{ join: busy ? "Making it" : "Make an account", signin: busy ? "Signing in" : "Sign in", password: busy ? "Changing" : "Change password", delete: busy ? "Deleting" : "Delete my account", manage: "" }[view]}
            </button>
          </div>
        )}

        {view === "join" && <p className="panel-help is-small">Already have an account? <button type="button" className="link" onClick={() => show("signin")}>Sign in</button></p>}
        {view === "signin" && <p className="panel-help is-small">New here? <button type="button" className="link" onClick={() => show("join")}>Make an account</button></p>}
      </form>
    </div>
  );
}

/** The ready-made palaces, each already pinned round the sample flat. */
function Examples({ onClose }: { onClose: () => void }) {
  const { palaces, open, addStarter } = usePalaces();
  const body = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  // Escape closes; focus goes into the sheet on open and back to the button that opened it on close.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    addEventListener("keydown", key);
    body.current?.focus({ preventScroll: true });
    return () => {
      removeEventListener("keydown", key);
      const was = opener.current;
      if (was instanceof HTMLElement && was.isConnected) was.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (which: Starter) => {
    const have = palaces.find((p) => p.name === which.name);
    open(have ? have.id : addStarter(which), "walk");
    onClose();
  };
  return (
    <div className="sheet is-bottom" role="dialog" aria-modal="true" aria-labelledby="examples-title" onClick={onClose}>
      <div ref={body} tabIndex={-1} className="sheet-body is-narrow" onClick={(e) => e.stopPropagation()}>
        <h1 id="examples-title">Try an example</h1>
        <p className="panel-help">Each one is already pinned round this flat. Walk it once, then see what you remember.</p>
        <ul className="list is-all" aria-label="Examples">
          {STARTERS.map((which) => {
            const have = palaces.some((p) => p.name === which.name);
            return (
              <li key={which.name} className="row">
                <div className="row-main"><div className="row-name">{which.name}</div><div className="row-meta">{which.about}</div></div>
                <button className="btn is-quiet" aria-label={`${have ? "Open" : "Try"}: ${which.name}`} onClick={() => go(which)}>{have ? "Open" : "Try"}</button>
              </li>
            );
          })}
        </ul>
        <div className="panel-actions"><button className="btn is-quiet" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

/**
 * A sheet of reading. Close, Escape and the backdrop shut it; focus goes in, and back to what opened it. The opener is
 * passed in from its click, because Safari does not focus a button that is clicked.
 */
function Reading({ id, title, opener, onClose, children }: { id: string; title: string; opener: HTMLElement; onClose: () => void; children: React.ReactNode }) {
  const body = useRef<HTMLElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    addEventListener("keydown", key);
    body.current?.focus({ preventScroll: true });
    return () => {
      removeEventListener("keydown", key);
      if (opener.isConnected) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} onClick={onClose}>
      <article ref={body} tabIndex={-1} className="sheet-body" onClick={(e) => e.stopPropagation()}>
        <h1 id={id}>{title}</h1>
        {children}
        <div className="sheet-foot">
          <button className="btn is-go" onClick={onClose}>Close</button>
        </div>
      </article>
    </div>
  );
}

function Science({ opener, onClose }: { opener: HTMLElement; onClose: () => void }) {
  return (
    <Reading id="science-title" title="Why this works, and where it doesn't" opener={opener} onClose={onClose}>
      <p>The method of loci pins things to places you walk in order. People trained in it recall more, and recall it in order.</p>
      <ul>
        <li>Across 13 trials the method helped, with a medium effect, though most trials had a high risk of bias. <a href="https://doi.org/10.1177/1747021821993457" target="_blank" rel="noreferrer">Twomey &amp; Kroneisen, 2021</a></li>
        <li>A virtual place studied briefly worked as well as a familiar real one. <a href="https://doi.org/10.1016/j.actpsy.2012.09.002" target="_blank" rel="noreferrer">Legge et al., 2012</a></li>
        <li>After six weeks of practice, beginners' brain connections shifted toward memory champions', and the closer they came, the better they remembered up to four months later. <a href="https://doi.org/10.1016/j.neuron.2017.02.003" target="_blank" rel="noreferrer">Dresler et al., 2017</a></li>
        <li>Recalling beats rereading after a delay; that is why the pins go blank. <a href="https://doi.org/10.1111/j.1467-9280.2006.01693.x" target="_blank" rel="noreferrer">Roediger &amp; Karpicke, 2006</a></li>
        <li>Spaced sessions beat one long one (<a href="https://doi.org/10.1037/0033-2909.132.3.354" target="_blank" rel="noreferrer">Cepeda et al., 2006</a>), and the best gap grows with how long you need to remember (<a href="https://doi.org/10.1111/j.1467-9280.2008.02209.x" target="_blank" rel="noreferrer">Cepeda et al., 2008</a>).</li>
      </ul>
      <p><strong>Where it doesn't:</strong> it helps you recall facts and their order. It does not replace understanding them. A review of study methods rated imagery for long texts low and self-testing and spacing high (<a href="https://doi.org/10.1177/1529100612453266" target="_blank" rel="noreferrer">Dunlosky et al., 2013</a>), so recall and spacing do the work here and the place holds it together. This app has not been tested in a study of its own.</p>
    </Reading>
  );
}

const MAIL = "orchard-reader-support@googlegroups.com";

/** What is kept, and where it goes. Every line is a claim about the server or the browser: change it with them. */
function Privacy({ opener, onClose }: { opener: HTMLElement; onClose: () => void }) {
  return (
    <Reading id="privacy-title" title="Privacy" opener={opener} onClose={onClose}>
      <p>No advertising and no tracking. Your notes go to Claude, and a photo you make a room from goes to World Labs, which keeps it.</p>
      <ul className="is-plain">
        <li><strong>In this browser.</strong> Your palaces and review dates are kept here. So is your account name, once you sign in.</li>
        <li><strong>Without an account.</strong> Your palaces are also copied to our server, with no name on them. A room you make is kept there too, with a small copy of its photo. We delete all of it about 30 days after your first palace or room reaches us, even if you keep visiting. Your palaces stay in this browser. If you add, change or recall one after that, it is copied to us again and the 30 days start over.</li>
        <li><strong>With an account.</strong> We keep the name you picked, your password in scrambled form, your palaces and review dates, and your rooms with a small copy of each photo.</li>
        <li><strong>Sent to Claude.</strong> Anthropic's Claude gets your notes to split them into memories, your memories to write pictures for them, and a room photo to check it.</li>
        <li><strong>Sent to World Labs.</strong> A photo that passes the check goes to World Labs, which builds the room. World Labs keeps it, even after it is deleted here.</li>
        <li><strong>Voice.</strong> The microphone and Listen use your browser's speech tools. Some browsers send the sound or the words to their maker. We never get a recording.</li>
        <li><strong>Cookie.</strong> One cookie remembers this browser for 30 days, whether or not you have an account.</li>
        <li><strong>Limits and logs.</strong> To stop abuse, we count what each network address does in a day (for an IPv6 address, by its first half), and delete the counts within two days. Cloudflare hosts the site. It keeps request logs with network addresses for about a week, and deleted data can be recovered there for up to 30 days. The person who runs Memory Palace can see how many requests came from each network address, with its city, internet provider and the kind of browser and device used, and keeps those counts for 90 days.</li>
        <li><strong>Deleting.</strong> Open Account, then Delete my account. That removes your account, palaces and rooms from our server and this browser. Without an account, deleting a palace removes our copy of it. A room can't be deleted on its own here, and one kept without an account goes within about 30 days. To have a room removed sooner, write to the address below.</li>
      </ul>
      <p>Memory Palace is made by Abdou Ghanim. Questions about your data go to the inbox he also uses for Orchard, his reading app: <a className="link" href={`mailto:${MAIL}`}>{MAIL.split("@")[0]}@<wbr />{MAIL.split("@")[1]}</a></p>
      <p className="panel-help is-small">Last updated 26 December 2026</p>
    </Reading>
  );
}
