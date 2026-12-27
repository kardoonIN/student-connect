import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "../format";
import type { Insert } from "./insert";

const MENU: Record<string, string>[] = [
  { breakfast: "Aloo paratha, Curd, Tea", lunch: "Rajma, Rice, Roti, Salad", snacks: "Samosa, Tea", dinner: "Aloo gobhi, Dal, Roti, Rice" },
  { breakfast: "Poha, Banana, Milk", lunch: "Chole, Rice, Roti, Raita", snacks: "Biscuits, Tea", dinner: "Mixed vegetables, Dal, Roti, Rice" },
  { breakfast: "Idli, Sambar, Tea", lunch: "Kadhi, Rice, Roti, Papad", snacks: "Bread pakora, Tea", dinner: "Paneer, Dal, Roti, Kheer" },
  { breakfast: "Puri sabzi, Tea", lunch: "Dal makhani, Rice, Roti, Salad", snacks: "Namkeen, Tea", dinner: "Bhindi, Dal, Roti, Rice" },
  { breakfast: "Bread, Butter, Boiled egg or sprouts, Milk", lunch: "Sambar, Rice, Roti, Curd", snacks: "Maggi, Tea", dinner: "Matar paneer, Dal, Roti, Rice" },
  { breakfast: "Upma, Banana, Tea", lunch: "Aloo matar, Rice, Roti, Raita", snacks: "Samosa, Tea", dinner: "Lauki, Dal, Roti, Rice" },
  { breakfast: "Chole bhature, Lassi", lunch: "Veg pulao, Raita, Salad", snacks: "Fruit, Tea", dinner: "Special dinner, Sweet" },
];
const TIMES = { breakfast: ["07:30", "09:30"], lunch: ["12:30", "14:30"], snacks: ["17:00", "18:00"], dinner: ["19:30", "21:30"] };

// Made-up data only: hostel members, mess menus, ratings and issues. Runs once, on an empty database.
export function sampleHostels(ins: Insert, db: DatabaseSync) {
  const id = (table: string, by: string, value: string) => (db.prepare(`select id from ${table} where ${by} = ?`).get(value) as { id: number }).id;
  const who = (name: string) => id("users", "name", name), until = addDays(todayIST(), 180), yesterday = addDays(todayIST(), -1);
  const girls = id("hostels", "slug", "narmada"), boys = id("hostels", "slug", "ganga");
  const post = (name: string, role: string, hostel: number, title: string) => ins("insert into roles (user_id, role, hostel_id, title) values (?,?,?,?)", who(name), role, hostel, title);
  post("Meera Joshi", "mess_secretary", girls, "Mess secretary");
  post("Rohan Das", "mess_secretary", boys, "Mess secretary");
  post("Farhan Khan", "mess_member", boys, "Mess member");
  for (const [name, hostel] of [["Meera Joshi", girls], ["Neha Gupta", girls], ["Rohan Das", boys], ["Farhan Khan", boys], ["Dev Mishra", boys], ["Arjun Verma", boys]] as const)
    ins("insert into hostel_members (user_id, hostel_id, status, until) values (?, ?, 'in', ?)", who(name), hostel, until);
  ins("insert into hostel_members (user_id, hostel_id, status) values (?, ?, 'asked'), (?, ?, 'asked')", who("Kavya Nair"), girls, who("Harsh Pandey"), boys);

  for (const h of [girls, boys]) {
    ins("update hostels set mess_note = '[Sample] This menu and these times are made up.', mess_times = ? where id = ?", JSON.stringify(TIMES), h);
    MENU.forEach((day, i) => { for (const [meal, items] of Object.entries(day)) ins("insert into mess_menu (hostel_id, day, meal, items) values (?,?,?,?)", h, i, meal, items); });
  }
  const rate = (name: string, day: string, meal: string, stars: number, note = "") => ins("insert into mess_ratings (hostel_id, user_id, day, meal, stars, note) values (?,?,?,?,?,?)", boys, who(name), day, meal, stars, note);
  rate("Dev Mishra", yesterday, "dinner", 4, "[Sample] Dal was good."); rate("Arjun Verma", yesterday, "dinner", 3); rate("Rohan Das", yesterday, "lunch", 2, "[Sample] Rotis were cold by 2 pm.");
  rate("Dev Mishra", todayIST(), "breakfast", 5); rate("Rohan Das", todayIST(), "breakfast", 4);

  const issue = (name: string, hostel: number, kind: string, place: string, text: string, status = "open", reply = "") =>
    Number(ins("insert into hostel_issues (hostel_id, user_id, kind, place, text, status, reply) values (?,?,?,?,?,?,?)", hostel, who(name), kind, place, text, status, reply).lastInsertRowid);
  const tap = issue("Arjun Verma", boys, "Water", "Second floor washroom", "[Sample] One tap does not stop running.", "working", "The plumber comes tomorrow morning.");
  issue("Dev Mishra", boys, "Internet", "Common room", "[Sample] Wi-Fi drops every evening after 9 pm.");
  issue("Neha Gupta", girls, "Electricity", "Ground floor corridor", "[Sample] Two tube lights are not working.");
  ins("insert into issue_votes (issue_id, user_id) values (?, ?)", tap, who("Dev Mishra"));
  ins("insert into notices (title, body, audience, created_by) values ('[Sample] Water supply off for an hour', 'The tank is cleaned on Sunday morning. Please fill a bucket the night before.', ?, ?)", `hostel:${boys}`, who("Rohan Das"));
}
