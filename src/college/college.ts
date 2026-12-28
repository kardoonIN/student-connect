// START HERE. The basics of your college. Everything in this folder is a made-up sample until you change it.
// This file is also sent to the browser, so never put a secret in it.
export const COLLEGE = {
  name: "Sample College",
  /** First month of the academic year, 1 (January) to 12 (December). Each semester lasts six months. */
  academicStartMonth: 7,
  /** Journeys start and end here. */
  city: "Nagpur",
  /** The part after @ in the college's own addresses. Only students with such an address can sign up. */
  mail: "college.example",
  /** The college's own online forms. */
  complaints: "https://college.example/complaints",
  hostelFeedback: "https://college.example/hostel-feedback",
};

/** Shown on the help page. Check every number yourself before students use the app. */
export const HELPLINES = [
  { tel: "112", show: "112", name: "Emergency", line: "Police, fire or ambulance" },
  { tel: "181", show: "181", name: "Women helpline", line: "National helpline" },
  { tel: "18001805522", show: "1800-180-5522", name: "Anti-ragging helpline", line: "National helpline" },
];

/**
 * Official club logos: the club's slug and its name. Add one only with the club's permission.
 * Each needs three pictures in public/3d: logo-<slug>.webp, logo-<slug>-s.webp and logo-<slug>-spin.webp.
 */
export const LOGOS: Record<string, string> = {};
