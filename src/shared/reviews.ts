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

/** Longer quotes. Leave the stars out when the person gave no rating. */
export type Testimonial = Omit<Review, "stars"> & { stars?: Review["stars"] };

/** Short reviews in a row under the first screen. Three fit side by side. */
export const REVIEWS: Review[] = [];

/** "What people say", above the questions. Three look best: the first is large. */
export const TESTIMONIALS: Testimonial[] = [];
