import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "../format";
import type { Insert } from "./insert";

// Made-up data only: journeys, outings, and things to pass on. Runs once, on an empty database.
export function samplePlans(ins: Insert, db: DatabaseSync) {
  const today = todayIST();
  type P = { by: string; kind: "journey" | "outing"; type: string; title: string; from?: string; to: string; days: number; time?: string; transport?: string; number?: string; about?: string; meet?: string; cost?: string; places?: number; audience?: string; ask?: boolean; in?: string[]; asked?: [string, string][] };
  const id = (name: string) => (db.prepare("select id from users where name = ?").get(name) as { id: number }).id;
  const plan = (p: P) => {
    const day = addDays(today, p.days), by = id(p.by);
    const { lastInsertRowid: c } = ins("insert into channels (slug, name, about, kind) values (?, ?, 'Only for people in this plan.', 'plan')", `plan-sample-${p.kind}-${by}-${p.days}`, p.title);
    const { lastInsertRowid: n } = ins(`insert into plans (kind, type, title, about, from_place, to_place, on_date, at_time, transport, number, places, audience, join_by, meet, cost, created_by, channel_id)
      values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, p.kind, p.type, p.title, p.about ?? "", p.from ?? "", p.to, day, p.time ?? "", p.transport ?? "", p.number ?? "", p.places ?? null, p.audience ?? "everyone", p.ask ? "ask" : "open", p.meet ?? "", p.cost ?? "", by, Number(c));
    for (const name of [p.by, ...(p.in ?? [])]) ins("insert into plan_members (plan_id, user_id, status) values (?, ?, 'in')", Number(n), id(name));
    for (const [name, note] of p.asked ?? []) ins("insert into plan_members (plan_id, user_id, status, note) values (?, ?, 'asked', ?)", Number(n), id(name), note);
  };
  plan({ by: "Riya Sharma", kind: "journey", type: "home", title: "[Sample] Nagpur to Kanpur", from: "Nagpur", to: "Kanpur", days: 3, time: "17:30", transport: "train", number: "[Train to confirm]", about: "Going home for a week. I have one big bag.", meet: "[Meeting point to confirm]", places: 4, in: ["Harsh Pandey"] });
  plan({ by: "Farhan Khan", kind: "journey", type: "home", title: "[Sample] Nagpur to Kanpur", from: "Nagpur", to: "Kanpur", days: 4, time: "07:00", transport: "bus", about: "Morning bus, if we are more than three we can share a cab to the stand.", in: ["Rohan Das"] });
  plan({ by: "Meera Joshi", kind: "journey", type: "home", title: "[Sample] Nagpur to Prayagraj", from: "Nagpur", to: "Prayagraj", days: 4, time: "15:00", transport: "train", number: "[Train to confirm]", ask: true, places: 3, asked: [["Kavya Nair", "I am going the same evening."]] });
  plan({ by: "Harsh Pandey", kind: "journey", type: "back", title: "[Sample] Varanasi to Nagpur", from: "Varanasi", to: "Nagpur", days: 11, time: "06:15", transport: "train", number: "[Train to confirm]", about: "Coming back a day before classes." });
  plan({ by: "Kavya Nair", kind: "outing", type: "movie", title: "[Sample] Movie on the weekend", to: "[Cinema to confirm]", days: 2, time: "18:00", cost: "About ₹200", about: "Any film with good reviews. We choose together in the chat.", places: 5, in: ["Meera Joshi", "Farhan Khan"] });
  plan({ by: "Dev Mishra", kind: "outing", type: "food", title: "[Sample] Dinner after the last exam", to: "[Place to confirm]", days: 5, time: "19:30", cost: "Everyone pays their own", in: ["Riya Sharma"] });
  plan({ by: "Rohan Das", kind: "outing", type: "walk", title: "[Sample] Early morning walk and tea", to: "[Park to confirm]", days: 1, time: "06:30", cost: "Free", ask: true });
  const post = (by: string, kind: string, title: string, about: string, place = "", price: number | null = null) =>
    ins("insert into listings (user_id, kind, title, about, place, price) values (?,?,?,?,?,?)", id(by), kind, title, about, place, price);
  ins("update teams set skills = ? where title = '[Sample] Two people for a hackathon'", JSON.stringify(["Design", "Databases"]));
  ins("update teams set skills = ? where title = '[Sample] Morning cricket, need a bowler'", JSON.stringify(["Bowling"]));
  post("Arjun Verma", "lost", "[Sample] Black water bottle", "Left it after the evening class. It has a sticker on it.", "[Room to confirm]");
  post("Meera Joshi", "found", "[Sample] A calculator", "Tell me the model and what is written on the back.", "Near the library");
  post("Karan Singh", "give", "[Sample] First year drawing board", "In good condition. Take it if you need it.");
  post("Rohan Das", "sell", "[Sample] Cycle with lock", "Two years old, new tyres.", "Hostel side", 1500);
  post("Nikhil Bansal", "want", "[Sample] Lab coat for a week", "Medium size, for my practical exam.");
}
