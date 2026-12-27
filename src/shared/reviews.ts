/**
 * What customers say, on the homepage. Only real ones: the person's own words
 * and rating, used with their permission. While a list is empty, its part of
 * the page is not there at all.
 *
 *   { stars: 5, text: "What they wrote.", name: "Their name", role: "Product designer" },
 */
export type Review = {
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  name: string;
  /** Their job, "Product designer". Leave out when they didn't say. */
  role?: string;
};

/** A card in "What people say". Leave out what the person didn't give. */
export type Testimonial = Omit<Review, "stars"> & {
  /** A few words from their own text. */
  title?: string;
  /** Their field, as a small tag: "Design". */
  field?: string;
  /** Their own picture, "/home/people/name.jpg". Without one: a plain outline. */
  photo?: string;
  /** Made up, for the design on `npm run dev` only. Never in the list below. */
  sample?: true;
};

/** Short reviews in a row under the first screen. Three fit side by side. */
export const REVIEWS: Review[] = [];

/**
 * "What people say", above the questions: three columns of cards. From 6 on
 * the columns move slowly; fewer stand still.
 */
export const TESTIMONIALS: Testimonial[] = [];
