import { beforeEach, describe, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { loadViewer } from "./permissions";
import { canServePhoto, checkPost, clubPosts, createPost, feed, postById, removePost, toggleLike } from "./posts";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const post = (over = {}) => ({ club: "sargam", body: "We won the group song.", photo_alt: "Five members on stage", allowed: "on", ...over });
const photo = (letter = "a") => ({ name: letter.repeat(32) + ".webp", width: 1600, height: 900 });
const add = (by = "Neha Gupta", over = {}, pic: ReturnType<typeof photo> | null = null) => {
  createPost(db, who(by), post(over), pic);
  return one<{ id: number }>(db, "select max(id) id from posts")!.id;
};
const outsiders = ["Dev Mishra", "Riya Sharma", "Arjun Verma", "Pooja Yadav", "Aditi Rao", "Mohit Saxena", "Platform Admin"];
beforeEach(() => { db = openDb(":memory:"); });

describe("posting", () => {
  it("only that club's coordinator can post, and is checked before a photo is stored", () => {
    for (const name of outsiders) {
      expect(() => checkPost(db, who(name), post(), true)).toThrow(/coordinators/);
      expect(() => add(name)).toThrow(/coordinators/);
    }
    const id = add("Neha Gupta", {}, photo());
    expect(postById(db, null, id)).toMatchObject({ body: "We won the group song.", photo: photo().name, photo_w: 1600, photo_h: 900, photo_alt: "Five members on stage", club: { slug: "sargam" } });
  });
  it("refuses a club that is not live, and a coordinator whose role has ended", () => {
    run(db, "update clubs set status = 'pending' where slug = 'sargam'");
    expect(() => add()).toThrow(/coordinators/);
    run(db, "update clubs set status = 'active'");
    run(db, "update roles set ends_at = '2025-06-30' where role = 'coordinator'");
    expect(() => add()).toThrow(/coordinators/);
  });
  it("needs 3 to 1000 letters, counting a new line once", () => {
    expect(() => add("Neha Gupta", { body: " a " })).toThrow(/Write your update/);
    expect(() => add("Neha Gupta", { body: "a".repeat(1001) })).toThrow(/1,000/);
    expect(postById(db, null, add("Neha Gupta", { body: "a".repeat(499) + "\r\n" + "b".repeat(500) }))!.body).toHaveLength(1000);
  });
  it("a photo needs a description and permission; a post without one does not", () => {
    expect(() => add("Neha Gupta", { photo_alt: " " }, photo())).toThrow(/what is in the photo/);
    expect(() => add("Neha Gupta", { allowed: undefined }, photo())).toThrow(/permission from the people/);
    expect(postById(db, null, add("Neha Gupta", { photo_alt: "", allowed: undefined }))!.photo).toBeNull();
  });
  it("stops at 10 a day for each club, and removing one does not make room", () => {
    run(db, "delete from posts");
    for (let i = 0; i < 10; i++) add();
    removePost(db, who("Neha Gupta"), 1);
    expect(() => add()).toThrow(/10 updates today/);
    add("Dev Mishra", { club: "robotics" });
    run(db, "update posts set created_at = datetime('now', '-1 day')");
    add();
  });
});

describe("removing", () => {
  it("its coordinator and the council can; students and other clubs cannot", () => {
    const id = add();
    for (const name of ["Dev Mishra", "Riya Sharma", "Arjun Verma", "Pooja Yadav"]) {
      expect(() => removePost(db, who(name), id)).toThrow(/cannot remove/);
      expect(postById(db, who(name), id)!.removable).toBe(false);
    }
    expect(postById(db, null, id)!.removable).toBe(false);
    expect(postById(db, who("Neha Gupta"), id)!.removable).toBe(true);
    removePost(db, who("Mohit Saxena"), id);
    expect(postById(db, who("Neha Gupta"), id)).toBeUndefined();
    expect(() => removePost(db, who("Neha Gupta"), id)).toThrow();
  });
  it("gives back the photo to delete, and the photo is no longer public", () => {
    const id = add("Neha Gupta", {}, photo());
    expect(canServePhoto(db, photo().name)).toBe(true);
    expect(removePost(db, who("Neha Gupta"), id)).toBe(photo().name);
    expect(canServePhoto(db, photo().name)).toBe(false);
  });
  it("a photo is not public when the council hides the post, the club closes, or the name is odd", () => {
    const id = add("Neha Gupta", {}, photo());
    run(db, "update posts set hidden = 1 where id = ?", id);
    expect(canServePhoto(db, photo().name)).toBe(false);
    run(db, "update posts set hidden = 0");
    run(db, "update clubs set status = 'rejected' where slug = 'sargam'");
    expect(canServePhoto(db, photo().name)).toBe(false);
    for (const name of [photo("b").name, "../student-connect.db", "", "%"]) expect(canServePhoto(db, name)).toBe(false);
  });
});

describe("likes", () => {
  it("count once for each confirmed person", () => {
    const id = add();
    toggleLike(db, who("Riya Sharma"), id, true); toggleLike(db, who("Riya Sharma"), id, true); toggleLike(db, who("Karan Singh"), id, true);
    expect(postById(db, who("Riya Sharma"), id)).toMatchObject({ likes: 2, liked: true });
    expect(postById(db, null, id)).toMatchObject({ likes: 2, liked: false });
    toggleLike(db, who("Riya Sharma"), id, false);
    expect(postById(db, who("Riya Sharma"), id)).toMatchObject({ likes: 1, liked: false });
  });
  it("refuses unconfirmed and suspended people, and updates nobody can see", () => {
    const id = add();
    expect(() => toggleLike(db, who("Pooja Yadav"), id, true)).toThrow(/confirm/);
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(() => toggleLike(db, who("Riya Sharma"), id, true)).toThrow(/confirm/);
    removePost(db, who("Neha Gupta"), id);
    expect(() => toggleLike(db, who("Arjun Verma"), id, true)).toThrow(/no longer/);
    expect(() => toggleLike(db, who("Arjun Verma"), 999, true)).toThrow(/no longer/);
  });
});

describe("reading", () => {
  const clubs = (name: string | null) => [...new Set(feed(db, name ? who(name) : null, { limit: 20 }).map(p => p.club.slug))].sort();
  it("shows clubs a person follows or belongs to, and every club when those have nothing", () => {
    expect(clubs("Arjun Verma")).toEqual(["robotics"]);
    expect(clubs("Neha Gupta")).toEqual(["sargam"]);
    expect(clubs("Karan Singh")).toEqual(["robotics", "sargam"]);
    expect(clubs(null)).toEqual(["robotics", "sargam"]);
    run(db, "update posts set hidden = 1 where club_id = (select id from clubs where slug = 'robotics')");
    expect(clubs("Arjun Verma")).toEqual(["sargam"]);
  });
  it("goes back page by page and never falls over to other clubs at the end", () => {
    const [b, c] = [add("Dev Mishra", { club: "robotics" }), add("Dev Mishra", { club: "robotics" })];
    const page = (before?: number) => feed(db, who("Arjun Verma"), { limit: 2, before }).map(p => p.id);
    expect(page()).toEqual([c, b]);
    expect(page(b)).toEqual([1]);
    expect(page(1)).toEqual([]);
  });
  it("names the writer only to confirmed people", () => {
    const club = one<{ id: number }>(db, "select id from clubs where slug = 'sargam'")!.id;
    for (const v of [null, who("Pooja Yadav")]) expect(JSON.stringify(clubPosts(db, v, club, 5))).not.toContain("Neha");
    expect(clubPosts(db, who("Karan Singh"), club, 5)[0].author).toEqual({ id: 5, name: "Neha Gupta" });
  });
});
