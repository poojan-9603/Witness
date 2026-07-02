// src/engine/costCalc.js
// Converts meeting attendee data into a dollar cost.
// Pure functions — no Slack, no database, no external APIs.
// Pure = same input always gives same output. Easy to test, easy to reason about.

// SALARY BANDS — base annual salary by seniority level (US market, BLS data 2024-25)
// These are the midpoints of each band, used for estimation.
// Object keys are our internal seniority labels.
// Values are annual base salary in USD.
const SALARY_BANDS = {
  junior:    80000,   // new grad → 2yrs experience
  mid:       105000,  // 2–5 years experience
  senior:    140000,  // 5–8 years, core individual contributor
  staff:     175000,  // senior IC / tech lead
  principal: 210000,  // senior staff / principal
  director:  220000,  // engineering manager / director
  vp:        300000,  // VP / C-suite adjacent
  default:   120000   // fallback for unrecognised titles
};

// BENEFITS MULTIPLIER
// Accounts for employer-paid costs beyond base salary:
// payroll taxes (7.65%) + health insurance + PTO + equipment + office space
// Industry standard range: 1.25–1.4. We use 1.4 (conservative / higher impact).
const BENEFITS_MULTIPLIER = 1.4;

// WORKING HOURS PER YEAR
// 52 weeks × 40 hours = 2080 hours
// Used to convert annual salary to hourly rate
const ANNUAL_HOURS = 2080;

// ── INFER SENIORITY FROM TITLE ───────────────────────────────────────
// Given a job title string, returns one of our seniority level keys.
// This is a heuristic (educated rule-based guess) — not perfect, but consistent.
//
// Why toLowerCase()? "VP of Engineering" and "vp of engineering" should match
// the same keywords. Case-insensitive comparison prevents false negatives.
//
// Why check for 'vp' BEFORE 'director' BEFORE 'senior'?
// Some titles contain multiple keywords: "Senior VP" contains both 'senior' and 'vp'.
// We check from most-senior to least-senior so 'vp' wins over 'senior'.
// Order of checks matters.
function inferSeniority(title) {
  if (!title) return 'default'; // guard: no title provided → use default band

  const t = title.toLowerCase(); // normalise once, check many times

  // Check from highest seniority to lowest.
  // .includes(keyword) returns true if the string contains that substring anywhere.
  // "Vice President of Engineering".toLowerCase().includes('vp') → false!
  // That's why we also check 'vice president'
  if (t.includes('vp') || t.includes('vice president') || t.includes('c-suite') ||
      t.includes('cto') || t.includes('ceo') || t.includes('coo')) return 'vp';

  if (t.includes('director') || t.includes('head of')) return 'director';

  if (t.includes('principal')) return 'principal';

  if (t.includes('staff') || t.includes('lead')) return 'staff';

  if (t.includes('senior') || t.includes('sr.') || t.includes('sr ')) return 'senior';

  if (t.includes('junior') || t.includes('jr.') || t.includes('associate') ||
      t.includes('intern')) return 'junior';

  return 'mid'; // default for unrecognised titles (e.g. "Engineer", "Manager")
}

// ── CALCULATE LOADED HOURLY RATE ─────────────────────────────────────
// Given a job title, returns the loaded hourly cost for that person.
// "Loaded" = base salary rate × benefits multiplier
//
// Formula: (annual_salary × benefits_multiplier) / annual_hours
// Example for a Senior Engineer:
//   ($140,000 × 1.4) / 2080 = $196,000 / 2080 = $94.23/hour
function getLoadedHourlyRate(title) {
  const seniority = inferSeniority(title);
  const annualSalary = SALARY_BANDS[seniority];
  return (annualSalary * BENEFITS_MULTIPLIER) / ANNUAL_HOURS;
}

// ── CALCULATE MEETING COST ───────────────────────────────────────────
// Main function — takes the event details object from calendar.js
// and returns a complete cost breakdown.
//
// attendees: array of Google Calendar attendee objects
//   Each has: { email, displayName, responseStatus }
// durationMinutes: number (how long the meeting ran)
//
// Returns an object with total cost, per-person breakdown, and stats.
function calculateMeetingCost(attendees, durationMinutes) {
  const durationHours = durationMinutes / 60; // convert to hours for the hourly rate formula

  // Map each attendee to their individual cost.
  // Array.map() transforms each item in an array into something new.
  // For each attendee, we calculate their cost and return an enriched object.
  // The spread operator {...attendee} copies all existing attendee properties,
  // then we add our new properties (seniority, hourlyRate, cost) on top.
  const breakdown = attendees.map(attendee => {
    const title = attendee.displayName || attendee.email; // use email if no display name
    const hourlyRate = getLoadedHourlyRate(title);
    const cost = hourlyRate * durationHours;

    return {
      ...attendee,           // spread: keep email, displayName, responseStatus
      seniority: inferSeniority(title),
      hourlyRate: Math.round(hourlyRate),    // round to whole dollars for display
      cost: Math.round(cost * 100) / 100    // round to 2 decimal places
    };
  });

  // Array.reduce() collapses an array into a single value.
  // Here: sum all individual costs into one total.
  // (total, person) => total + person.cost
  //   total = the running sum (starts at 0, the second argument)
  //   person = current attendee object
  //   Returns: total + this person's cost (new running sum)
  // After all attendees: total = sum of everyone's cost
  const totalCost = breakdown.reduce((total, person) => total + person.cost, 0);

  return {
    totalCost: Math.round(totalCost),      // round to nearest dollar
    attendeeCount: attendees.length,
    durationMinutes,
    breakdown,                               // per-person cost details
    costPerDecision: null                   // calculated later once Claude extracts decisions
  };
}

module.exports = { calculateMeetingCost, inferSeniority, getLoadedHourlyRate };