"use client";
import { useState, type ReactNode } from "react";
import { ThingSwatch } from "@/components/hub";
import { Icon } from "@/components/icons";
import type { ThingName } from "@/components/club";

const PAPERS = [["Sample Subject A", "CT1", "2025"], ["Sample Subject A", "CT2", "2025"], ["Sample Subject B", "CT2", "2025"], ["Sample Subject B", "End semester", "2024"]];

/** Runs only in the browser. It has no way to reach the real campus: no request, no account and a pass that is not a pass. */
export function Try() {
  const [exam, setExam] = useState(""), [found, setFound] = useState(false), [going, setGoing] = useState(false), [pass, setPass] = useState<"" | "shown" | "used">("");
  const done = [found, going, pass === "used"].filter(Boolean).length;
  return (
    <div className="grid gap-4">
      <p role="status" className="hint px-1">{done === 3 ? "All three done. That is how the real app works too." : `${done} of 3 done`}</p>
      <Task thing="papers" title="Find a paper for your CT2" done={found}>
        <div className="segments mb-3">{["CT1", "CT2", "End semester"].map(e => <button key={e} type="button" aria-pressed={exam === e} aria-current={exam === e || undefined} onClick={() => { setExam(e); setFound(e === "CT2"); }}>{e === "End semester" ? "End sem" : e}</button>)}</div>
        <ul className="rows bg-canvas!">{PAPERS.filter(p => !exam || p[1] === exam).map(p => <li key={p.join()}><b className="font-semibold">{p[0]}</b><span className="hint block">{p[1]}, {p[2]}</span></li>)}</ul>
      </Task>
      <Task thing="calendar" title="Say that you are coming" done={going}>
        <p><b>Sample workshop</b><span className="hint block">Friday, 5:30 pm, Sample Hall</span></p>
        <button type="button" className={`btn mt-4 w-full ${going ? "btn-line" : ""}`} onClick={() => { setGoing(!going); setPass(""); }}>{going ? "I can't go" : "I'm going"}</button>
      </Task>
      <Task thing="pass" title="See how a pass works" done={pass === "used"}>
        {!going ? <p className="text-soft">Say that you are coming first. Then your pass is here.</p>
          : pass === "" ? <button type="button" className="btn w-full" onClick={() => setPass("shown")}>Show my pass</button>
          : <div className="text-center">
            <p className={`display py-4 text-3xl font-bold tracking-[.12em] ${pass === "used" ? "line-through opacity-50" : ""}`}>SAMPLE</p>
            <p className="hint mb-4">{pass === "used" ? "Used. A second try turns red, so nobody can share a pass." : "At the door, the team scans it or types the code. This one is only a sample and opens nothing."}</p>
            {pass === "shown" ? <button type="button" className="btn w-full" onClick={() => setPass("used")}>Be the team: let in</button> : <button type="button" className="btn btn-line w-full" onClick={() => setPass("shown")}>Do it again</button>}
          </div>}
      </Task>
    </div>
  );
}
const Task = ({ thing, title, done, children }: { thing: ThingName; title: string; done: boolean; children: ReactNode }) => (
  <section className="card p-5">
    <div className="mb-4 flex items-center gap-3.5"><ThingSwatch thing={thing} /><h2 className="min-w-0 flex-1 text-xl/6!">{title}</h2>{done && <span className="grid size-8 place-items-center rounded-full bg-good/15 text-good"><Icon name="check" size={20} /><span className="sr-only">Done</span></span>}</div>
    {children}
  </section>
);
