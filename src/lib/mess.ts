// Kept apart from hostel.ts so the menu form in the browser does not pull in the database.
export const MEALS = { breakfast: "Breakfast", lunch: "Lunch", snacks: "Snacks", dinner: "Dinner" } as const;
export type Meal = keyof typeof MEALS;
export const MEAL_IDS = Object.keys(MEALS) as Meal[];
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type Times = Partial<Record<Meal, [from: string, to: string]>>;
