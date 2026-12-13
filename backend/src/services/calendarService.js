// Reads a person's calendar from its private iCal link and lists the meetings around today.
// No calendar library: the iCal format is plain text, and only the parts needed here are read.

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 3 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10000;
const MAX_EVENTS = 60;
export const DAYS_BACK = 14;
export const DAYS_AHEAD = 7;

// The server fetches whatever address is saved here, so only the well-known calendar hosts are accepted
const ALLOWED_HOSTS = [
  /^calendar\.google\.com$/,
  /^outlook\.live\.com$/,
  /^outlook\.office\.com$/,
  /^outlook\.office365\.com$/,
  /^([a-z0-9-]+\.)*icloud\.com$/,
];

export class CalendarError extends Error {}

/** Checks a pasted calendar link and returns it in the form that gets saved. Throws CalendarError with a message for the user. */
export const cleanCalendarUrl = (input) => {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) throw new CalendarError('Paste your calendar link first');
  if (raw.length > 2000) throw new CalendarError('That link is too long to be a calendar link');
  let url;
  try {
    url = new URL(raw.replace(/^webcals?:\/\//i, 'https://'));
  } catch {
    throw new CalendarError('That does not look like a link. Copy the whole address, starting with https://');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new CalendarError('The calendar link must start with https://');
  }
  if (!ALLOWED_HOSTS.some((pattern) => pattern.test(url.hostname.toLowerCase()))) {
    throw new CalendarError('Only Google Calendar, Outlook and iCloud calendar links work here');
  }
  return url.toString();
};

const download = async (address) => {
  let current = address;
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: 'text/calendar, text/plain;q=0.8' },
    });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location');
      if (!next) break;
      // A redirect has to stay on an allowed calendar host too
      current = cleanCalendarUrl(new URL(next, current).toString());
      continue;
    }
    if (!response.ok) {
      throw new CalendarError(response.status === 404 || response.status === 403
        ? 'The calendar did not open with that link. Copy the private iCal address again.'
        : 'The calendar could not be read just now. Please try again.');
    }
    if (Number(response.headers.get('content-length') || 0) > MAX_BYTES) throw new CalendarError('That calendar is too large to read');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) throw new CalendarError('That calendar is too large to read');
    return bytes.toString('utf8');
  }
  throw new CalendarError('The calendar link redirected too many times');
};

/* ---------- time zones ---------- */

// Outlook writes Windows zone names; these are the common ones
const WINDOWS_ZONES = {
  'India Standard Time': 'Asia/Kolkata',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'Romance Standard Time': 'Europe/Paris',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'FLE Standard Time': 'Europe/Kiev',
  'Turkey Standard Time': 'Europe/Istanbul',
  'Russian Standard Time': 'Europe/Moscow',
  'Arabian Standard Time': 'Asia/Dubai',
  'Arab Standard Time': 'Asia/Riyadh',
  'Pakistan Standard Time': 'Asia/Karachi',
  'Bangladesh Standard Time': 'Asia/Dhaka',
  'Sri Lanka Standard Time': 'Asia/Colombo',
  'Nepal Standard Time': 'Asia/Kathmandu',
  'SE Asia Standard Time': 'Asia/Bangkok',
  'Singapore Standard Time': 'Asia/Singapore',
  'China Standard Time': 'Asia/Shanghai',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'New Zealand Standard Time': 'Pacific/Auckland',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
  'South Africa Standard Time': 'Africa/Johannesburg',
  'E. South America Standard Time': 'America/Sao_Paulo',
  UTC: 'UTC',
};

const formatters = new Map();
const zoneFormatter = (zone) => {
  if (!formatters.has(zone)) {
    let formatter = null;
    try {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
    } catch { /* unknown zone name */ }
    formatters.set(zone, formatter);
  }
  return formatters.get(zone);
};

const resolveZone = (name, fallback) => {
  const cleaned = String(name || '').replace(/^"|"$/g, '');
  const zone = WINDOWS_ZONES[cleaned] || cleaned;
  if (zone && zoneFormatter(zone)) return zone;
  // Older Outlook names a zone by its distance from UTC: "(UTC+05:30) Chennai, Kolkata, Mumbai, New Delhi"
  const distance = /^\((?:UTC|GMT)\s*([+-])(\d{2}):?(\d{2})\)/i.exec(cleaned);
  if (distance && zoneFormatter(`${distance[1]}${distance[2]}:${distance[3]}`)) return `${distance[1]}${distance[2]}:${distance[3]}`;
  return fallback && zoneFormatter(fallback) ? fallback : 'UTC';
};

// How far the zone is ahead of UTC at this moment, in milliseconds
const zoneOffset = (utcMs, zone) => {
  const parts = Object.fromEntries(zoneFormatter(zone).formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - Math.floor(utcMs / 1000) * 1000;
};

// `wallMs` holds a clock reading (as if it were UTC); returns the real moment for that reading in `zone`
const wallToUtc = (wallMs, zone) => {
  if (zone === 'UTC') return wallMs;
  const first = wallMs - zoneOffset(wallMs, zone);
  return wallMs - zoneOffset(first, zone);
};

/* ---------- reading the file ---------- */

const unescapeText = (value) => value
  .replace(/\\n/gi, ' ')
  .replace(/\\([,;\\])/g, '$1')
  .replace(/\s+/g, ' ')
  .trim();

// "20261209T093000Z", "20261209T093000" or "20261209"
const readStamp = (value) => {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value || '').trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, s, z] = match;
  return {
    wall: Date.UTC(+y, +mo - 1, +d, +(h || 0), +(mi || 0), +(s || 0)),
    allDay: h === undefined,
    utc: !!z,
  };
};

// Where a meeting is held online. Only an https link to a known meeting service is passed on, so a
// calendar entry cannot plant any other link on the page.
const MEETING_HOSTS = /(^|\.)(meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com)$/i;
const joinLink = (value) => {
  for (const found of String(value || '').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').match(/https:\/\/[^\s<>"')\]]+/gi) || []) {
    try {
      const url = new URL(found.replace(/[.,;]+$/, ''));
      if (url.protocol === 'https:' && !url.username && MEETING_HOSTS.test(url.hostname)) return url.toString().slice(0, 500);
    } catch { /* not a link after all */ }
  }
  return '';
};

const readEvents = (text) => {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let calendarZone = '';
  let event = null;
  let depth = 0; // inside an alarm or other block nested in the event

  for (const line of lines) {
    // A quoted setting may hold a colon, as in TZID="(UTC+05:30) Chennai, Kolkata"
    const match = /^([A-Za-z0-9-]+)((?:;(?:"[^"]*"|[^":])*)?):(.*)$/.exec(line);
    if (!match) continue;
    const name = match[1].toUpperCase();
    const params = match[2];
    const value = match[3];

    if (name === 'X-WR-TIMEZONE' && !event) { calendarZone = value.trim(); continue; }
    if (name === 'BEGIN') {
      if (value.trim().toUpperCase() === 'VEVENT' && !event) { event = { exdates: [] }; depth = 0; } else if (event) depth += 1;
      continue;
    }
    if (name === 'END') {
      if (!event) continue;
      if (depth > 0) { depth -= 1; continue; }
      if (value.trim().toUpperCase() === 'VEVENT') { events.push(event); event = null; }
      continue;
    }
    if (!event || depth > 0) continue;

    const zoneParam = /;TZID=("[^"]*"|[^;:]*)/i.exec(params)?.[1] || '';
    if (name === 'SUMMARY') event.title = unescapeText(value);
    else if (name === 'UID') event.uid = value.trim();
    // Google writes the Meet link in its own field; other calendars put it in the place or the description
    else if (name === 'X-GOOGLE-CONFERENCE' || name === 'URL') event.join = joinLink(value) || event.join;
    else if (name === 'LOCATION' || name === 'DESCRIPTION') event.join = event.join || joinLink(value);
    else if (name === 'STATUS') event.status = value.trim().toUpperCase();
    else if (name === 'RRULE') event.rrule = value.trim();
    else if (name === 'DTSTART') { event.start = readStamp(value); event.zone = zoneParam; }
    else if (name === 'DTEND') event.end = readStamp(value);
    else if (name === 'RECURRENCE-ID') event.recurrenceId = readStamp(value);
    else if (name === 'EXDATE') value.split(',').forEach((part) => { const stamp = readStamp(part); if (stamp) event.exdates.push(stamp); });
  }
  return { events, calendarZone };
};

/* ---------- repeating events ---------- */

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const MAX_STEPS = 4000;

const readRule = (rrule) => {
  const rule = Object.fromEntries(rrule.split(';').map((part) => part.split('=')).filter((pair) => pair.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  return {
    freq: (rule.FREQ || '').toUpperCase(),
    interval: Math.max(1, parseInt(rule.INTERVAL, 10) || 1),
    count: rule.COUNT ? parseInt(rule.COUNT, 10) : null,
    until: rule.UNTIL ? readStamp(rule.UNTIL) : null,
    byDay: rule.BYDAY ? rule.BYDAY.toUpperCase().split(',').map((d) => d.trim()).filter(Boolean) : [],
  };
};

// The nth (or, when negative, nth from the end) given weekday of a month, as a day number
const nthWeekday = (year, month, weekday, nth) => {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    if (new Date(Date.UTC(year, month, day)).getUTCDay() === weekday) days.push(day);
  }
  return nth > 0 ? days[nth - 1] : days[days.length + nth];
};

// Clock readings (as UTC numbers) of each time the event happens, up to `lastWall`
const occurrences = (startWall, rule, lastWall) => {
  const out = [];
  const start = new Date(startWall);
  const timeOfDay = startWall - Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  let made = 0;
  const add = (wall) => {
    if (wall < startWall) return true;
    if (rule.count !== null && made >= rule.count) return false;
    if (wall > lastWall) return false;
    made += 1;
    out.push(wall);
    return true;
  };

  if (rule.freq === 'DAILY') {
    for (let step = 0, wall = startWall; step < MAX_STEPS; step += 1, wall += rule.interval * DAY_MS) {
      if (!add(wall)) break;
    }
  } else if (rule.freq === 'WEEKLY') {
    const days = rule.byDay.length
      ? rule.byDay.map((d) => WEEKDAYS.indexOf(d.slice(-2))).filter((d) => d >= 0).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      : [start.getUTCDay()];
    // Weeks run Monday to Sunday
    const weekStart = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()) - ((start.getUTCDay() + 6) % 7) * DAY_MS;
    let going = true;
    for (let week = 0; going && week < MAX_STEPS; week += 1) {
      const base = weekStart + week * rule.interval * 7 * DAY_MS;
      if (base > lastWall) break;
      for (const day of days) {
        if (!add(base + ((day + 6) % 7) * DAY_MS + timeOfDay)) { going = false; break; }
      }
    }
  } else if (rule.freq === 'MONTHLY') {
    const nth = /^(-?\d)(SU|MO|TU|WE|TH|FR|SA)$/.exec(rule.byDay[0] || '');
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const monthIndex = start.getUTCMonth() + step * rule.interval;
      const year = start.getUTCFullYear() + Math.floor(monthIndex / 12);
      const month = ((monthIndex % 12) + 12) % 12;
      const day = nth ? nthWeekday(year, month, WEEKDAYS.indexOf(nth[2]), parseInt(nth[1], 10)) : start.getUTCDate();
      if (Date.UTC(year, month, 1) > lastWall) break;
      // A month without that day (the 31st, a fifth Friday) is skipped
      if (!day || new Date(Date.UTC(year, month, day)).getUTCMonth() !== month) continue;
      if (!add(Date.UTC(year, month, day) + timeOfDay)) break;
    }
  } else if (rule.freq === 'YEARLY') {
    for (let step = 0; step < 200; step += 1) {
      const year = start.getUTCFullYear() + step * rule.interval;
      const wall = Date.UTC(year, start.getUTCMonth(), start.getUTCDate()) + timeOfDay;
      if (new Date(wall).getUTCMonth() !== start.getUTCMonth()) continue;
      if (!add(wall)) break;
    }
  } else {
    add(startWall);
  }
  return out;
};

/** Meetings from `DAYS_BACK` days ago to `DAYS_AHEAD` days ahead, oldest first. All-day entries are left out. */
export const eventsFromIcs = (text, now = Date.now()) => {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new CalendarError('That link did not return a calendar. Copy the private iCal address, not the page address.');
  const { events, calendarZone } = readEvents(text);
  const from = now - DAYS_BACK * DAY_MS;
  const to = now + DAYS_AHEAD * DAY_MS;

  // A single changed meeting inside a repeating one arrives as its own entry
  const moved = events.filter((e) => e.recurrenceId && e.uid);
  // An exception can be written in UTC while the meeting itself is in a named zone: compare both as clock time there
  const clockIn = (stamp, zone) => (stamp.utc && zone !== 'UTC' ? stamp.wall + zoneOffset(stamp.wall, zone) : stamp.wall);

  const found = [];
  for (const event of events) {
    if (!event.start || event.start.allDay || event.status === 'CANCELLED') continue;
    const zone = event.start.utc ? 'UTC' : resolveZone(event.zone, calendarZone);
    const length = event.end && event.end.wall > event.start.wall ? event.end.wall - event.start.wall : 30 * 60 * 1000;
    const title = (event.title || 'Untitled meeting').slice(0, 120);
    const push = (wall, recurring) => {
      const startMs = wallToUtc(wall, zone);
      if (startMs < from || startMs > to) return;
      found.push({ id: `${event.uid || title}|${startMs}`, title, start: new Date(startMs).toISOString(), end: new Date(startMs + length).toISOString(), recurring, ...(event.join ? { join: event.join } : {}) });
    };

    if (event.rrule && !event.recurrenceId) {
      const rule = readRule(event.rrule);
      // A day of slack covers the difference between clock time and UTC
      let lastWall = to + DAY_MS;
      if (rule.until) lastWall = Math.min(lastWall, rule.until.utc ? rule.until.wall + zoneOffset(rule.until.wall, zone) : rule.until.wall + (rule.until.allDay ? DAY_MS - 1 : 0));
      const skipped = new Set([
        ...event.exdates.map((stamp) => clockIn(stamp, zone)),
        ...moved.filter((e) => e.uid === event.uid).map((e) => clockIn(e.recurrenceId, zone)),
      ]);
      for (const wall of occurrences(event.start.wall, rule, lastWall)) {
        if (skipped.has(wall)) continue;
        push(wall, true);
      }
    } else {
      push(event.start.wall, !!event.recurrenceId);
    }
  }

  const seen = new Set();
  return found
    .filter((e) => (seen.has(e.id) ? false : seen.add(e.id)))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-MAX_EVENTS);
};

export const loadCalendarEvents = async (url) => {
  let text;
  try {
    text = await download(url);
  } catch (error) {
    if (error instanceof CalendarError) throw error;
    throw new CalendarError('The calendar could not be reached just now. Please try again.');
  }
  return eventsFromIcs(text);
};
