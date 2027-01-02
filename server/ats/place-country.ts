// Which country a career site's job is in, from the place text on its page or
// the city at the start of its link. Used by the SAP Career Site connector,
// which keeps India only. Unsure means null: the caller reads the job page
// instead of guessing.
import { country } from "../normalization/locations.ts";

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const list = (text: string) => text.split(",").map(fold).filter(Boolean);

// Names shared with a well-known place elsewhere (Salem, Hyderabad in Pakistan
// aside) are left out: those jobs are decided from their page.
const indianCities = new Set(
  list(`Agartala, Agra, Ahmedabad, Aizawl, Ajmer, Aligarh, Allahabad, Amritsar,
  Asansol, Aurangabad, Bangalore, Bareilly, Belagavi, Belgaum, Bengaluru, Bhopal,
  Bhubaneshwar, Bhubaneswar, Bikaner, Bombay, Calcutta, Calicut, Chandigarh,
  Chennai, Cochin, Coimbatore, Cuttack, Dehradun, Delhi, Dhanbad, Dharwad,
  Durgapur, Ernakulam, Erode, Faridabad, Gandhinagar, Gangtok, Ghaziabad, Goa,
  Gorakhpur, Greater Noida, Guntur, Gurgaon, Gurugram, Guwahati, Gwalior, Haldwani,
  Haridwar, Hosur, Howrah, Hubli, Hyderabad, Imphal, Indore, Itanagar, Jabalpur,
  Jaipur, Jalandhar, Jammu, Jamnagar, Jamshedpur, Jhansi, Jodhpur, Kakinada,
  Kanchipuram, Kannur, Kanpur, Kochi, Kohima, Kolhapur, Kolkata, Kollam, Kota,
  Kottayam, Kozhikode, Lucknow, Ludhiana, Madras, Madurai, Malappuram, Mangalore,
  Mangaluru, Meerut, Mohali, Moradabad, Mumbai, Mysore, Mysuru, Nagpur, Nashik,
  Navi Mumbai, Nellore, New Delhi, Noida, Panaji, Panchkula, Panipat, Patiala,
  Patna, Pondicherry, Puducherry, Pune, Raipur, Rajahmundry, Rajkot, Ranchi,
  Roorkee, Rourkela, Secunderabad, Shillong, Shimla, Siliguri, Srinagar, Surat,
  Thane, Thiruvananthapuram, Thoothukudi, Thrissur, Tiruchirappalli, Tirunelveli,
  Tirupati, Tiruppur, Trichy, Trivandrum, Udaipur, Udupi, Vadodara, Varanasi,
  Vellore, Vijayawada, Visakhapatnam, Vizag, Warangal`),
);
const indianStates = new Set(
  list(`Andhra Pradesh, Arunachal Pradesh, Assam, Bihar, Chhattisgarh, Goa,
  Gujarat, Haryana, Himachal Pradesh, Jammu and Kashmir, Jharkhand, Karnataka,
  Kerala, Madhya Pradesh, Maharashtra, Manipur, Meghalaya, Mizoram, Nagaland,
  Odisha, Orissa, Rajasthan, Sikkim, Tamil Nadu, Tamilnadu, Telangana, Tripura,
  Uttar Pradesh, Uttarakhand, West Bengal`),
);
// Big cities that only mean one country. A link that starts with one is
// skipped without reading its page. Words that also start job titles or name
// several places (Central, Reading, Mobile, San Jose, Birmingham) stay out.
const otherCities = new Map<string, string>();
for (const [code, names] of Object.entries({
  AE: "Abu Dhabi, Dubai",
  AR: "Buenos Aires, CABA",
  AT: "Vienna, Wien",
  AU: "Adelaide, Brisbane, Canberra, Melbourne, Sydney",
  BD: "Dhaka",
  BE: "Brussels, Diegem, Zaventem",
  BG: "Sofia",
  BH: "Manama",
  BR: "Curitiba, Rio de Janeiro, Sao Paulo",
  BW: "Gaborone",
  CA: "Calgary, Mississauga, Montreal, Ottawa, Toronto, Vancouver",
  CH: "Basel, Geneva, Zurich",
  CL: "Santiago",
  CN: "Beijing, Chengdu, Dalian, Guangzhou, Hangzhou, Nanjing, Qingdao, Shanghai, Shenzhen, Suzhou, Tianjin, Wuhan, Xiamen",
  CO: "Bogota, Medellin",
  CZ: "Brno, Praha, Prague",
  DE: "Berlin, Dusseldorf, Eschborn, Frankfurt, Hamburg, Koln, Munchen, Munich, Stuttgart, Walldorf",
  DK: "Copenhagen",
  EG: "Cairo",
  ES: "Barcelona, Madrid, Malaga",
  FI: "Helsinki",
  FR: "Bezons, Courbevoie, Lyon, Paris, Toulouse",
  GB: "Edinburgh, Glasgow, London, Manchester",
  GH: "Accra",
  GR: "Athens",
  GT: "Guatemala City",
  HK: "Hong Kong, Kowloon, Kwun Tong, Quarry Bay",
  HU: "Budapest",
  ID: "Jakarta",
  IE: "Dublin",
  IL: "Tel Aviv",
  IT: "Milan, Milano, Roma, Rome",
  JP: "Osaka, Tokyo",
  KE: "Nairobi",
  KR: "Seoul",
  KW: "Kuwait City",
  LK: "Colombo",
  LU: "Luxembourg",
  MX: "Guadalajara, Mexico City, Monterrey",
  MY: "Bukit Jalil, Cyberjaya, Kuala Lumpur, Penang, Petaling Jaya",
  NG: "Lagos",
  NL: "Amsterdam, Eindhoven, Rotterdam",
  NO: "Oslo",
  NP: "Kathmandu",
  NZ: "Auckland, Wellington",
  PE: "Lima",
  PH: "Cebu, Makati, Manila, Quezon City, Taguig",
  PK: "Islamabad, Karachi, Lahore",
  PL: "Bydgoszcz, Gdansk, Katowice, Krakow, Warsaw, Warszawa, Wroclaw",
  PT: "Lisboa, Lisbon, Porto",
  QA: "Doha",
  RO: "Bucharest, Bucuresti, Iasi, Timisoara",
  SA: "Jeddah, Riyadh",
  SE: "Goteborg, Stockholm",
  SG: "Singapore",
  TH: "Bangkok",
  TR: "Istanbul",
  TW: "Banqiao, Hsinchu, Kaohsiung, Taichung, Taipei",
  US: "Atlanta, Austin, Boston, Chicago, Dallas, Denver, Hoboken, Houston, Los Angeles, McLean, Minneapolis, New York, Philadelphia, Phoenix, San Antonio, San Diego, San Francisco, Seattle",
  VN: "Hanoi, Ho Chi Minh",
  ZA: "Cape Town, Johannesburg",
}))
  for (const name of list(names)) otherCities.set(name, code);

/** "IN" after one of these is the state of Indiana. */
const indiana = new Set(
  list("Indianapolis, Fort Wayne, Bloomington, South Bend, Carmel, Evansville"),
);

/**
 * ISO country code of a place: "Bengaluru, KA, IN, 560001", "Chennai, IND",
 * "Greater London, England", "Noida, Uttar Pradesh", "United Kingdom".
 * SAP writes city, region, country, postal code, so the last part that is not
 * a postal code decides.
 */
export function placeCountry(text: string): string | null {
  const parts = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  while (parts.length > 1 && /\d/.test(parts.at(-1)!)) parts.pop();
  if (!parts.length || parts.length > 8 || text.length > 200) return null;
  const last = parts.at(-1)!,
    key = fold(last),
    first = fold(parts[0]);
  // Two letters alone ("IT", "HR") are a department as often as a country.
  if (parts.length === 1 && last.length <= 3)
    return key === "ind" ? "IN" : null;
  if (/^IN$/i.test(last)) return indiana.has(first) ? "US" : "IN";
  if (indianStates.has(key) || indianCities.has(key)) return "IN";
  return country(last)?.code ?? otherCities.get(key) ?? null;
}

export type SlugPlace = {
  country: string | null;
  /** The city as written in the link, if it starts with a known one. */
  city: string | null;
  /** The link's words without the city and the postal tail: a rough title. */
  title: string;
};

/**
 * Reads "Bengaluru-Associate-Consultant-KA-560001" from a job link. The city is
 * looked up in the first three words; "-IND-411005" or "-INDI" at the end
 * (Wipro, Birlasoft) also means India.
 */
export function slugPlace(slug: string): SlugPlace {
  let text = slug;
  try {
    text = decodeURIComponent(slug);
  } catch {
    // A broken escape: read the link as written.
  }
  const marker = /-IND(?:I|IA)?(?:-\d{6})?$/.test(text);
  const words = text
    .replace(/-IND(?:I|IA)?(?:-\d{6})?$/, "")
    .split("-")
    .map((word) => word.trim())
    .filter(Boolean);
  let city: string | null = null,
    code: string | null = null,
    used = 0;
  for (let size = Math.min(3, words.length - 1); size > 0 && !code; size--) {
    const name = fold(words.slice(0, size).join(" "));
    code = indianCities.has(name) ? "IN" : (otherCities.get(name) ?? null);
    if (code) {
      city = words.slice(0, size).join(" ");
      used = size;
    }
  }
  if (marker) code = "IN";
  let title = words.slice(used).join(" ");
  if (code === "IN") title = title.replace(/(?:\s[A-Z]{2})?\s\d{6}$/, "");
  return { country: code, city, title: title.trim() || words.join(" ") };
}
