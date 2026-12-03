import { makeEngine } from "./glitter-engine.js";
let engine = null;
const now = () => performance.timeOrigin + performance.now();
const raf = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(f, 16);
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === "init") { engine = makeEngine(m.canvas, raf, now); engine.resize(m.w, m.h, m.dpr); self.postMessage({ type: "ready" }); }
  else if (m.type === "resize" && engine) engine.resize(m.w, m.h, m.dpr);
  else if (m.type === "run" && engine) engine.run(m.run);
  else if (m.type === "fx" && engine) engine.fx(m.fx);
};
