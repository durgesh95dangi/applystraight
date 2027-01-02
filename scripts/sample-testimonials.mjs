/**
 * Made-up testimonials, only to judge the homepage design with `npm run dev`
 * (Durga, 26 Dec 2026). Nobody wrote these, so they must never go live:
 *
 * - they are here and not in src/, and the live server never runs this file;
 * - each one has `sample: true`, which puts "Sample preview" on the section
 *   and which the live homepage leaves out;
 * - `npm run test:runtime` fails when one is in src/shared/reviews.ts or on
 *   the homepage.
 *
 * The avatars are drawn below for this project, so no license is needed.
 */

const FACES = [
  { back: "#ffd35c", skin: "#8d5a3b", hair: "#1f1410", top: "#0b7540" },
  { back: "#a8e6bf", skin: "#f0c6a4", hair: "#6b3e1f", top: "#05291c" },
  { back: "#cddcdd", skin: "#c98f63", hair: "#2a1a12", top: "#1d4ed8" },
  { back: "#dddacd", skin: "#f3d2b8", hair: "#c9772e", top: "#2a5142" },
  { back: "#cdebc0", skin: "#6f4429", hair: "#120c09", top: "#ffd35c" },
];
// Hair behind the face, then hair over the forehead.
const HAIR = {
  long: [
    '<path d="M14 26a18 18 0 0 1 36 0v20H14z"/>',
    '<path d="M18 27c0-11 6-15 14-15s14 4 14 15c-6-1-12-3-16-8-3 5-7 7-12 8z"/>',
  ],
  short: [
    "",
    '<path d="M19 26c-2-10 4-16 13-16s15 6 13 16c-2-5-5-7-8-7-6 1-13 0-15 1-2 1-3 3-3 6z"/>',
  ],
  bun: [
    '<circle cx="32" cy="9" r="6"/>',
    '<path d="M18 27c-1-11 6-16 14-16s15 5 14 16c-3-6-8-9-14-9s-11 3-14 9z"/>',
  ],
};

const avatar = ({ back, skin, hair, top }, style) => {
  const [behind, front] = HAIR[style];
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${back}" d="M0 0h64v64H0z"/><g fill="${hair}">${behind}</g><path fill="${skin}" d="M27 36h10v12H27z"/><path fill="${top}" d="M10 64c0-12 9-18 17-18 2 4 8 4 10 0 8 0 17 6 17 18z"/><ellipse cx="32" cy="28" rx="13" ry="15" fill="${skin}"/><g fill="${hair}">${front}</g><g fill="#05291c"><circle cx="27" cy="29" r="1.500"/><circle cx="37" cy="29" r="1.500"/></g><path d="M28 35c2 2.500 6 2.500 8 0" fill="none" stroke="#05291c" stroke-width="1.500" stroke-linecap="round"/></svg>`,
  )}`;
};

const people = [
  {
    title: "One tab instead of twenty",
    text: "I used to keep a list of careers pages and open them one by one. Now I look here with my coffee and I’m done.",
    name: "Priya S.",
    role: "Product designer",
    field: "Design",
    photo: avatar(FACES[2], "long"),
  },
  {
    title: "I know where I’m applying",
    text: "The button takes me to the company’s own page. No extra account, no form in the middle, no guessing who gets my details.",
    name: "Daniel K.",
    role: "Frontend developer",
    field: "Engineering",
    photo: avatar(FACES[3], "short"),
  },
  {
    title: "The date is the best part",
    text: "I can see when a job was found, so I start with the new ones and leave the old ones for later.",
    name: "Amara O.",
    role: "UX researcher",
    field: "Research",
    photo: avatar(FACES[0], "bun"),
  },
  {
    title: "Remote means remote",
    text: "I live outside the US, and most remote jobs aren’t open to me. Here I can see the countries before I read the whole post.",
    name: "Mateo R.",
    role: "Backend engineer",
    field: "Engineering",
    photo: avatar(FACES[2], "short"),
  },
  {
    title: "Short enough to read",
    text: "Pay, place and level are at the top. If they don’t fit, I move on. If they do, I read the full text.",
    name: "Hannah W.",
    role: "Product manager",
    field: "Product",
    photo: avatar(FACES[1], "long"),
  },
  {
    title: "It asks very little",
    text: "Three questions and I had a list. I changed my role later and that was easy too.",
    name: "Yusuf A.",
    role: "Data analyst",
    field: "Data",
    // No picture on purpose: shows the plain outline.
  },
  {
    title: "Good for a calm search",
    text: "I have a job and I’m only looking around. I open it once in a while, check what’s new for my role, and close it again.",
    name: "Lena M.",
    role: "UI designer",
    field: "Design",
    photo: avatar(FACES[3], "bun"),
  },
  {
    title: "Small companies too",
    text: "I found teams I had never heard of. I would not have thought of opening their careers pages myself.",
    name: "Kwame B.",
    role: "Mobile developer",
    field: "Engineering",
    photo: avatar(FACES[4], "short"),
  },
  {
    title: "No noise",
    text: "No feed, no messages, no badges to collect. It’s a list of jobs, and that’s all I wanted.",
    name: "Sofia L.",
    role: "Security engineer",
    field: "Security",
    photo: avatar(FACES[1], "bun"),
  },
];

export const SAMPLE_TESTIMONIALS = people.map((person) => ({
  ...person,
  sample: true,
}));
