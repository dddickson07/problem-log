// Live transcription with Chrome's speech recognition (Google's servers, no hints; see
// the speech test results in docs/DESIGN.md). Restarts itself when the browser stops it,
// and keeps any phrase that was still being processed instead of dropping it.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = !!SR;

/**
 * onPhrase({ text, t }) for each finished phrase, t = seconds on the attempt clock.
 * onGap({ start, end }) when recognition stopped and came back.
 * onState("on" | "off" | "reconnecting" | "blocked", detail)
 */
export function createTranscriber({ clock, onPhrase, onGap, onState }) {
  let running = false, rec = null, pending = new Map(), stoppedAt = null, endWaiters = [];

  const commitPending = () => {
    for (const [, p] of pending) if (p.text.trim()) onPhrase({ text: p.text.trim(), t: p.t, unconfirmed: true });
    pending.clear();
  };

  function build() {
    const r = new SR();
    r.lang = "en-US"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onstart = () => {
      if (stoppedAt != null) { onGap({ start: stoppedAt, end: clock() }); stoppedAt = null; }
      onState("on");
    };
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          const started = pending.get(i)?.t;
          pending.delete(i);
          const text = res[0].transcript.trim();
          if (text) onPhrase({ text, t: started ?? clock() });
        } else if (!pending.has(i)) pending.set(i, { t: clock(), text: res[0].transcript });
        else pending.get(i).text = res[0].transcript;
      }
    };
    r.onerror = (e) => {
      if (["not-allowed", "service-not-allowed", "language-not-supported", "audio-capture"].includes(e.error)) { running = false; onState("blocked", e.error); }
    };
    r.onend = () => {
      commitPending();
      if (!running) { onState("off"); endWaiters.splice(0).forEach((f) => f()); return; }
      stoppedAt = clock();
      onState("reconnecting");
      setTimeout(() => { if (!running) return; try { rec = build(); rec.start(); } catch { /* next onend retries */ } }, 150);
    };
    return r;
  }

  return {
    start() {
      if (!SR) { onState("blocked", "unsupported"); return; }
      running = true; rec = build();
      try { rec.start(); } catch (e) { onState("blocked", e.message); }
    },
    stop() {
      return new Promise((resolve) => {
        if (!running && !rec) return resolve();
        running = false;
        const done = () => { clearTimeout(timer); commitPending(); resolve(); };
        const timer = setTimeout(done, 3000);
        endWaiters.push(done);
        try { rec && rec.stop(); } catch { done(); }
      });
    },
  };
}
