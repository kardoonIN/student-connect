import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "../format";
import type { Insert } from "./insert";

// Made-up data only: cities, birthdays, close circles and moments. Runs once, on an empty database.
const MEERA = 14, ROHAN = 15, FARHAN = 16, KAVYA = 17, HARSH = 13;

export function samplePeople(ins: Insert, db: DatabaseSync) {
  void db;
  // Everyone but one sample person has accepted the rules, so that the question can be tried.
  ins("update users set terms_at = datetime('now') where id != 18");

  const about = (id: number, city: string, inDays: number, privacy: Record<string, string>) =>
    ins("update users set city = ?, birthday = ?, privacy = ? where id = ?", city, addDays(todayIST(), inDays).slice(5), JSON.stringify(privacy), id);
  about(FARHAN, "Kanpur", 0, { birthday: "everyone", city: "everyone" });
  about(5, "Varanasi", 3, { birthday: "everyone" });
  about(MEERA, "Kanpur", 6, { birthday: "connections", city: "connections" });
  about(4, "Kanpur", 11, { birthday: "everyone", city: "everyone" });
  about(HARSH, "Gorakhpur", 19, { birthday: "everyone", city: "everyone" });
  about(KAVYA, "Kanpur", 45, { city: "everyone" });
  about(6, "Kanpur", 80, { city: "everyone" });

  const connect = (a: number, b: number) => {
    const { lastInsertRowid: c } = ins("insert into channels (slug, name, kind) values (?, 'Private talk', 'talk')", `talk-sample-${a}-${b}`);
    ins("insert into talks (channel_id, from_id, to_id, status) values (?, ?, ?, 'accepted')", Number(c), a, b);
  };
  connect(KAVYA, MEERA); connect(HARSH, KAVYA); connect(KAVYA, FARHAN); connect(ROHAN, FARHAN);
  ins("insert into circle (owner_id, member_id) values (?1, ?2), (?1, ?3), (?2, ?1), (?3, ?1)", KAVYA, MEERA, HARSH);

  const moment = (id: number, body: string, audience: string) => ins("insert into moments (user_id, body, audience, expires_at) values (?, ?, ?, datetime('now', '+1 day'))", id, body, audience);
  moment(MEERA, "[Sample] Finished my lab file at 2 am. Who else is awake?", "circle");
  moment(MEERA, "[Sample] Tea at the canteen before class tomorrow?", "circle");
  moment(HARSH, "[Sample] First goal of the season today.", "connections");
  moment(ROHAN, "[Sample] The sunset from the lawn was something else today.", "everyone");
}
