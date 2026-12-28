// Beurer-to-Garmin.js
//
// Version:  1.0.1
// Created:  2026-12-19
//
// For the iOS/iPadOS Scriptable app ONLY (not Node.js, not a browser). Reads
// a beurer HealthManager Pro CSV export and writes FIT files for Garmin
// Connect, but named ".tcx": Apple's file picker (used by Garmin Connect's
// Import Data page) will not let you select a plain ".fit" file, so this
// works around that by using an extension the picker accepts. The content is
// still a real FIT file; Garmin identifies it by content, not by name.
//
// Only the Weight and Blood pressure tables are converted. Other categories
// in the export, such as Temperature (e.g. from a Beurer FT 95 thermometer),
// are skipped: Garmin Connect has no use for them.
//
// This runs standalone inside Scriptable, but it is meant to be called from
// an Apple Shortcut, because a Scriptable script run directly from the share
// sheet cannot reliably open another app (Safari, here) itself, while an
// Apple Shortcut can. Suggested Shortcut ("Garmin Importer"):
//   Receive files (from Beurer's share sheet)
//   -> Run Script "Beurer-to-Garmin" with Shortcut Input (the file)
//   -> Open URLs (https://connect.garmin.com/app/import-data)
//   -> optionally: Quick Look, to show the result text
// Garmin Connect may occasionally ask for an SSO login in Safari; that is
// normal and not something this script or Shortcut can skip.
//
// No alerts here: Siri/Shortcuts cannot display them ("Siri cannot show
// alerts"). Errors go back as text via setShortcutOutput instead.
//
// Run with no input at all (e.g. the Shortcut started from the Home Screen or
// Siri, with nothing to process) does nothing and sets no output, on purpose
// -- so the Shortcut never needs an "If has input" check before this step. A
// real problem, such as a file that isn't a usable Beurer export, still
// produces an "Error: ..." result.
//
// Output goes to SAVE_FOLDER_BOOKMARK (a Scriptable file bookmark, set up once
// in Scriptable's own settings under File Bookmarks) as .tcx files. With
// AUTODELETE, old .tcx files this script made are also cleared out there, so
// daily use doesn't fill up the folder.
//
// The source CSV is renamed by appending PROCESSED_CSV_SUFFIX after a
// successful conversion (setting RENAME_PROCESSED_CSV), so it won't be offered next to the .tcx file in a
// file picker. This only does anything meaningful when the script is started
// MANUALLY on a real file in Scriptable's own file picker. When started via
// the share sheet / Shortcuts, iOS hands the script a temporary copy of the
// shared file, not the original in Beurer's app; renaming that copy has no
// visible effect, and iOS cleans it up on its own shortly afterwards, so it
// never clutters the device. Either way, the only file this leaves behind in
// Downloads is the generated .tcx file; the source CSV never ends up there.

// Setting: time zone of the measurement times, as an IANA name such as
// 'Europe/London' or 'America/Chicago'. null = this device's time zone.
const TIME_ZONE = null;

// Setting: name of the Scriptable file bookmark (Scriptable settings > File
// Bookmarks) for the folder the files are saved to, normally Downloads.
// Required: without it this script stops with an error (it cannot ask where
// to save, because it runs inside a Shortcut).
const SAVE_FOLDER_BOOKMARK = 'Downloads';

// Setting: extension of the saved files (without the dot). The files are FIT
// files in any case. 'tcx' (default) or 'gpx' let iOS select them in a web
// page's file picker (see the top of this file); use 'fit' for real .fit
// names. 'tcx' is the default because .gpx is commonly claimed by other GPS
// apps on iOS, which .tcx normally isn't.
const FILE_EXTENSION = 'tcx';
// The extension actually used: a leading dot, spaces and capitals are ignored.
const OUTPUT_EXTENSION = String(FILE_EXTENSION).trim().replace(/^\.+/, '').toLowerCase() || 'tcx';

// Setting: after a successful conversion, rename the source CSV by appending
// PROCESSED_CSV_SUFFIX (so it no longer ends in ".csv"). Garmin Connect's
// Import Data page also accepts plain .csv weight files, so without this a
// Downloads folder holding both the Beurer export and the generated .tcx
// lets you pick the wrong one there. A file already renamed, or a file whose
// source was shared text rather than a real file, is left alone. Renaming is
// best-effort: any failure (e.g. no write access to a shared file) is logged
// and does not stop the run.
const RENAME_PROCESSED_CSV = true;
const PROCESSED_CSV_SUFFIX = '.processed';

// Setting: base name of the saved files, one per category, e.g. "BeurerWeight.tcx".
// Short and fixed on purpose: the CSV's own name (a long HealthManager Pro
// export name) made for an unreadable file name on a phone screen. If the
// name is already taken in Downloads (a previous, not-yet-imported run),
// "-2", "-3", ... is added, so a repeat run never silently overwrites a file
// you haven't imported yet; see uniqueOutputName() below. Pairs well with
// AUTODELETE below: once nothing "BeurerWeight.tcx" is left, naming starts
// over from plain.
const OUTPUT_NAME_WEIGHT = 'BeurerWeight';
const OUTPUT_NAME_BLOOD_PRESSURE = 'BeurerBloodPressure';

// Setting: only convert measurements newer than the last successful run, per
// category (weight, blood pressure), instead of every measurement in the CSV
// every time. Uses SAVE_FOLDER_BOOKMARK to remember where it left off (in
// INCREMENTAL_STATE_FILE there). On by default, like in
// beurer-to-fit.scriptable.js: it avoids re-importing the same readings,
// which matters most for blood pressure (Garmin Connect does not de-duplicate
// it). The first run has no state file yet, so it converts everything; later
// runs only add what is new. To convert everything again, delete
// INCREMENTAL_STATE_FILE from the bookmark folder.
const INCREMENTAL = true;
const INCREMENTAL_STATE_FILE = 'beurer-to-garmin-state.json';

// Setting: delete this script's own old output files (e.g. "BeurerWeight.tcx",
// "BeurerBloodPressure-2.tcx") from SAVE_FOLDER_BOOKMARK before writing new
// ones, once they are older than AUTODELETE_AGE_HOURS. Off by default: some
// people want a full local history of what was imported. Never touches the
// source CSV (or its renamed .processed copy) or any other file.
const AUTODELETE = false;
const AUTODELETE_AGE_HOURS = 24 * 7; // 7 days

// ---------------------------------------------------------------------------
// FIT constants (from the Garmin FIT SDK profile)
// ---------------------------------------------------------------------------

// FIT timestamps count seconds since 1989-12-31 00:00:00 UTC, not 1970.
const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);

// Base type codes used in definition messages.
const BASE = Object.freeze({
  ENUM: 0x00,
  UINT8: 0x02,
  UINT16: 0x84,
  UINT32: 0x86,
  UINT32Z: 0x8c,
});

// Global message numbers.
const MESG = Object.freeze({
  FILE_ID: 0,
  WEIGHT_SCALE: 30,
  FILE_CREATOR: 49,
  BLOOD_PRESSURE: 51,
});

const FILE_TYPE = Object.freeze({ WEIGHT: 9, BLOOD_PRESSURE: 14 });
const MANUFACTURER_DEVELOPMENT = 255;
const HEART_RATE_TYPE = Object.freeze({ NORMAL: 0, IRREGULAR: 1 });
const BP_STATUS_NO_ERROR = 0;

// FIT's "no value" marker, by field size in bytes.
const INVALID = Object.freeze({ 1: 0xff, 2: 0xffff });

// Field layouts. Each message is defined once and reused for every row,
// so the file stays small no matter how many measurements it contains.
const FILE_ID_FIELDS = [
  { num: 0, size: 1, type: BASE.ENUM, key: 'type' },
  { num: 1, size: 2, type: BASE.UINT16, key: 'manufacturer' },
  { num: 2, size: 2, type: BASE.UINT16, key: 'product' },
  { num: 3, size: 4, type: BASE.UINT32Z, key: 'serialNumber' },
  { num: 4, size: 4, type: BASE.UINT32, key: 'timeCreated' },
];

const FILE_CREATOR_FIELDS = [
  { num: 0, size: 2, type: BASE.UINT16, key: 'softwareVersion' },
];

// scale = FIT stores value * scale as an integer (82.35 kg -> 8235).
const WEIGHT_SCALE_FIELDS = [
  { num: 253, size: 4, type: BASE.UINT32, key: 'timestamp', scale: 1 },
  { num: 0, size: 2, type: BASE.UINT16, key: 'weight', scale: 100 },        // kg
  { num: 1, size: 2, type: BASE.UINT16, key: 'fat', scale: 100 },           // %
  { num: 2, size: 2, type: BASE.UINT16, key: 'water', scale: 100 },         // %
  { num: 4, size: 2, type: BASE.UINT16, key: 'bone', scale: 100 },          // kg
  { num: 5, size: 2, type: BASE.UINT16, key: 'muscleKg', scale: 100 },      // kg
  { num: 10, size: 1, type: BASE.UINT8, key: 'metabolicAge', scale: 1 },    // years
  { num: 13, size: 2, type: BASE.UINT16, key: 'bmi', scale: 10 },           // kg/m²
];

const BLOOD_PRESSURE_FIELDS = [
  { num: 253, size: 4, type: BASE.UINT32, key: 'timestamp', scale: 1 },
  { num: 0, size: 2, type: BASE.UINT16, key: 'sys', scale: 1 },            // mmHg
  { num: 1, size: 2, type: BASE.UINT16, key: 'dia', scale: 1 },            // mmHg
  { num: 2, size: 2, type: BASE.UINT16, key: 'map', scale: 1 },            // mmHg
  { num: 6, size: 1, type: BASE.UINT8, key: 'pulse', scale: 1 },           // bpm
  { num: 7, size: 1, type: BASE.ENUM, key: 'heartRateType', scale: 1 },    // 0 normal, 1 irregular
  { num: 8, size: 1, type: BASE.ENUM, key: 'status', scale: 1 },           // 0 no error
];

// ---------------------------------------------------------------------------
// CRC (FIT uses a CRC-16 computed 4 bits at a time with this table)
// ---------------------------------------------------------------------------

const CRC_TABLE = Uint16Array.of(
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401,
  0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
);

function fitCrc(buffer, crc = 0) {
  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc;
}

// ---------------------------------------------------------------------------
// Minimal FIT writer
// ---------------------------------------------------------------------------

// Bytes are kept in plain arrays of numbers 0..255. That is what Scriptable's
// Data.fromBytes() expects, and it avoids Node's Buffer, which Scriptable lacks.

/** Appends `value` as a little-endian unsigned integer of `size` bytes. */
function pushLE(bytes, value, size) {
  for (let i = 0; i < size; i++) bytes.push((value >>> (8 * i)) & 0xff);
}

class FitWriter {
  constructor() {
    this.records = []; // bytes of all definition and data messages
    this.definitions = new Map(); // local message number -> field list
  }

  /** Definition message: tells the reader which fields follow. */
  define(localNum, globalNum, fields) {
    const r = this.records;
    r.push(0x40 | localNum); // 0x40 = "this is a definition"
    r.push(0); // reserved
    r.push(0); // architecture: 0 = little endian
    pushLE(r, globalNum, 2);
    r.push(fields.length);
    for (const f of fields) r.push(f.num, f.size, f.type);
    this.definitions.set(localNum, fields);
  }

  /** Data message: raw integer values, in the same order as the definition. */
  write(localNum, values) {
    const fields = this.definitions.get(localNum);
    if (!fields) throw new Error(`Local message ${localNum} was never defined`);

    this.records.push(localNum);
    for (const f of fields) {
      const value = values[f.key];
      if (value === undefined) throw new Error(`Missing value for "${f.key}"`);
      pushLE(this.records, value, f.size);
    }
  }

  /** Builds header + records + file CRC as an array of bytes. */
  toBytes() {
    const data = this.records;

    const header = [14, 0x10]; // header size, protocol version 1.0
    pushLE(header, 2100, 2); // profile version 21.00
    pushLE(header, data.length, 4);
    header.push(0x2e, 0x46, 0x49, 0x54); // ".FIT"
    pushLE(header, fitCrc(header), 2); // CRC of the 12 bytes so far

    const out = header.concat(data);
    pushLE(out, fitCrc(data, fitCrc(header)), 2);
    return out;
  }
}

// ---------------------------------------------------------------------------
// Time zone handling (local wall-clock time -> UTC) without libraries
// ---------------------------------------------------------------------------

function createZoneOffsetFn(timeZone) {
  // Creating Intl formatters is slow, so build it once and reuse it.
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  });

  // Returns the zone's UTC offset in ms at the given UTC instant.
  return (utcMs) => {
    const p = {};
    for (const { type, value } of fmt.formatToParts(new Date(utcMs))) p[type] = value;
    const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return wallAsUtc - Math.floor(utcMs / 1000) * 1000;
  };
}

/**
 * Local wall-clock time -> UTC ms. Same rules as Java's java.time:
 *  - normal times: exact
 *  - repeated autumn hour (02:30 happens twice): the EARLIER one (summer time)
 *  - skipped spring hour (02:30 doesn't exist): moved forward (03:30 summer time)
 */
function localToUtcMs(parts, offsetAt) {
  const wall = Date.UTC(parts.y, parts.mo - 1, parts.d, parts.h, parts.mi, parts.s);
  const HALF_DAY = 12 * 3600 * 1000;
  // Offsets in force before and after any DST switch near this time.
  const offsetBefore = offsetAt(wall - HALF_DAY);
  const offsetAfter = offsetAt(wall + HALF_DAY);

  const candidates = [wall - offsetBefore, wall - offsetAfter]
    .filter((utc) => wall - offsetAt(utc) === utc) // gives back the same wall time?
    .sort((a, b) => a - b);

  // No candidate = skipped hour: use the offset from before the switch.
  return candidates.length > 0 ? candidates[0] : wall - offsetBefore;
}

// ---------------------------------------------------------------------------
// Beurer CSV parsing
// ---------------------------------------------------------------------------

const DATE_RE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/; // 16.09.2026
const TIME_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/; // 07:43 or 07:43:00
const HEIGHT_RE = /^height\s+(\d+(?:[.,]\d+)?)\s*cm\b/i; // "Height  180 cm"
const YES_RE = /^(yes|ja|oui|si|1|true)$/i;

// Header name (lower case) -> our key, per table.
const WEIGHT_COLUMNS = Object.freeze({
  date: 'date', time: 'time', kg: 'weight', bmi: 'bmi', 'body fat': 'fat',
  water: 'water', muscles: 'musclePercent', bone: 'bone', 'metabolic age': 'metabolicAge',
});
const BP_COLUMNS = Object.freeze({
  date: 'date', time: 'time', sys: 'sys', dia: 'dia', pulse: 'pulse',
  map: 'map', ihb: 'ihb', hsd: 'hsd',
});

/** Date.UTC silently turns 31.02. into 03.03., so check round-trip. */
function isValidWall(p) {
  if (p.h > 23 || p.mi > 59 || p.s > 59) return false;
  const d = new Date(Date.UTC(p.y, p.mo - 1, p.d));
  return d.getUTCFullYear() === p.y && d.getUTCMonth() === p.mo - 1 && d.getUTCDate() === p.d;
}

/** Returns the number, or null for empty / 0 / invalid ("not measured"). */
function parseNumber(text) {
  if (text === undefined || text === '') return null;
  const n = Number(text.replace(',', '.')); // accept 82,4 as well as 82.4
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Splits one CSV line into cells. Cells may or may not be quoted, so a
 * comment like "a;b" in quotes stays one cell. "" = a literal quote.
 * Returns null if a quote is never closed.
 */
function splitCsvLine(line, delimiter) {
  const cells = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; } // escaped quote
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      inQuotes = true;
      cell = ''; // drop spaces before an opening quote
    } else if (ch === delimiter) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (inQuotes) return null;
  cells.push(cell.trim());
  return cells;
}

/** Index of the header row: first cell "Date" and all `mustHave` names present. */
function findHeader(lines, mustHave) {
  return lines.findIndex((l) => {
    const cells = l.split(';').map((c) => c.trim().toLowerCase());
    return cells[0] === 'date' && mustHave.every((name) => cells.includes(name));
  });
}

/**
 * Reads the data rows of one table. Returns [{ lineNo, get(key), local }].
 * The table ends at the first line whose first cell is not a date.
 */
function readTable(lines, headerIndex, columnMap, required) {
  const header = splitCsvLine(lines[headerIndex], ';');
  const idx = {};
  header.forEach((name, i) => {
    const key = columnMap[name.toLowerCase()];
    if (key && idx[key] === undefined) idx[key] = i;
  });
  for (const key of required) {
    if (idx[key] === undefined) throw new Error(`Line ${headerIndex + 1}: column for "${key}" not found`);
  }

  const rows = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    const firstCell = line.split(';')[0].replace(/"/g, '').trim();
    if (!DATE_RE.test(firstCell)) break; // end of table
    const lineNo = i + 1;

    const cells = splitCsvLine(line, ';');
    if (!cells) throw new Error(`Line ${lineNo}: unclosed quote`);
    const get = (key) => (idx[key] === undefined ? '' : cells[idx[key]] ?? '');

    const d = DATE_RE.exec(get('date'));
    const t = TIME_RE.exec(get('time'));
    const local = d && t
      ? { y: +d[3], mo: +d[2], d: +d[1], h: +t[1], mi: +t[2], s: t[3] ? +t[3] : 0 }
      : null;
    if (!local || !isValidWall(local)) {
      throw new Error(`Line ${lineNo}: invalid date/time "${get('date')} ${get('time')}"`);
    }
    rows.push({ lineNo, get, local });
  }
  return rows;
}

function parseWeightRows(tableRows, heightM) {
  return tableRows.map(({ lineNo, get, local }) => {
    const weight = parseNumber(get('weight'));
    if (weight === null) throw new Error(`Line ${lineNo}: invalid weight "${get('weight')}"`);

    let bmi = parseNumber(get('bmi'));
    if (bmi === null && heightM) bmi = Math.round((weight / (heightM * heightM)) * 10) / 10;
    const musclePercent = parseNumber(get('musclePercent'));

    return {
      lineNo,
      local,
      weight,
      bmi,
      fat: parseNumber(get('fat')),
      water: parseNumber(get('water')),
      musclePercent,
      // FIT wants muscle mass in kg; Beurer gives % of body weight.
      muscleKg: musclePercent === null ? null : Math.round(weight * musclePercent) / 100,
      bone: parseNumber(get('bone')),
      metabolicAge: parseNumber(get('metabolicAge')),
    };
  });
}

function parseBloodPressureRows(tableRows) {
  return tableRows.map(({ lineNo, get, local }) => {
    const sys = parseNumber(get('sys'));
    const dia = parseNumber(get('dia'));
    if (sys === null) throw new Error(`Line ${lineNo}: invalid systolic value "${get('sys')}"`);
    if (dia === null) throw new Error(`Line ${lineNo}: invalid diastolic value "${get('dia')}"`);

    const ihb = get('ihb');
    const hsd = get('hsd');
    let heartRateType = null; // unknown if neither column has a value
    if (YES_RE.test(ihb) || YES_RE.test(hsd)) heartRateType = HEART_RATE_TYPE.IRREGULAR;
    else if (ihb !== '' || hsd !== '') heartRateType = HEART_RATE_TYPE.NORMAL;

    return {
      lineNo,
      local,
      sys,
      dia,
      // FIT stores MAP in whole mmHg; Beurer gives e.g. 90.3.
      map: parseNumber(get('map')) ?? Math.round(((sys + 2 * dia) / 3) * 10) / 10,
      pulse: parseNumber(get('pulse')),
      heartRateType,
      status: BP_STATUS_NO_ERROR,
    };
  });
}

/** Finds and parses both tables. A missing table gives null. */
function parseBeurerCsv(content) {
  // Remove a UTF-8 "byte order mark". Read as latin1 it shows up as the
  // 3 characters "ï»¿", not as \uFEFF.
  const lines = content.replace(/^(\uFEFF|\u00EF\u00BB\u00BF)/, '').split(/\r?\n/);

  // Height from the "User details" block (used for BMI if BMI is empty).
  let heightM = null;
  for (const line of lines) {
    const m = HEIGHT_RE.exec(line.trim());
    if (m) { heightM = Number(m[1].replace(',', '.')) / 100; break; }
  }

  const weightHeader = findHeader(lines, ['kg']);
  const bpHeader = findHeader(lines, ['sys', 'dia']);
  if (weightHeader === -1 && bpHeader === -1) {
    throw new Error('No weight or blood pressure table found in the export');
  }

  return {
    weight: weightHeader === -1 ? null
      : parseWeightRows(readTable(lines, weightHeader, WEIGHT_COLUMNS, ['date', 'time', 'weight']), heightM),
    bloodPressure: bpHeader === -1 ? null
      : parseBloodPressureRows(readTable(lines, bpHeader, BP_COLUMNS, ['date', 'time', 'sys', 'dia'])),
  };
}

// ---------------------------------------------------------------------------
// Conversion helpers
// ---------------------------------------------------------------------------

function toFitTimestamp(utcMs) {
  return Math.round((utcMs - FIT_EPOCH_MS) / 1000);
}

/** value * scale as an integer, or FIT's "invalid" marker when missing/too big. */
function encode(value, field) {
  const invalid = INVALID[field.size];
  if (value === null || value === undefined) return invalid;
  const raw = Math.round(value * field.scale);
  return raw >= 0 && raw < invalid ? raw : invalid;
}

const show = (value, unit = '') => (value === null ? '-' : `${value}${unit}`);
const utcText = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

/**
 * Converts local times to UTC, sorts, drops exact duplicates (same time and
 * values) and prints what is skipped.
 */
function prepare(rows, toUtcMs, valueKeys) {
  const sorted = rows
    .map((r) => ({ ...r, utcMs: toUtcMs(r.local) }))
    .sort((a, b) => a.utcMs - b.utcMs || a.lineNo - b.lineNo);

  const seen = new Map(); // fingerprint -> first line number
  return sorted.filter((r) => {
    const fingerprint = [r.utcMs, ...valueKeys.map((k) => r[k])].join('|');
    if (seen.has(fingerprint)) {
      console.log(`  line ${r.lineNo}: duplicate of line ${seen.get(fingerprint)}, skipped`);
      return false;
    }
    seen.set(fingerprint, r.lineNo);
    return true;
  });
}

/** Builds a complete FIT file: file_id, file_creator, one message per row. */
function buildFit(fileType, globalMesg, fields, rows) {
  const fit = new FitWriter();

  fit.define(0, MESG.FILE_ID, FILE_ID_FIELDS);
  fit.write(0, {
    type: fileType,
    manufacturer: MANUFACTURER_DEVELOPMENT,
    product: 1,
    serialNumber: 1,
    timeCreated: toFitTimestamp(Date.now()),
  });

  fit.define(1, MESG.FILE_CREATOR, FILE_CREATOR_FIELDS);
  fit.write(1, { softwareVersion: 100 });

  fit.define(2, globalMesg, fields);
  for (const r of rows) {
    const values = {};
    for (const f of fields) {
      values[f.key] = f.key === 'timestamp' ? toFitTimestamp(r.utcMs) : encode(r[f.key], f);
    }
    fit.write(2, values);
  }
  return fit.toBytes();
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Shortcut input, saving, run
// ---------------------------------------------------------------------------

const CSV_TEXT_RE = /(^|\n)\s*Date;Time;/i;

function fileUrlToPath(value) {
  if (!/^file:\/\//i.test(value)) return value;
  try {
    return decodeURIComponent(value.replace(/^file:\/\//i, ''));
  } catch (err) {
    return value.replace(/^file:\/\//i, '');
  }
}

function fileBaseName(filePath) {
  const name = filePath.split('/').pop();
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

function bytesToLatin1(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
  return text;
}

function saveFolder() {
  const fm = FileManager.local();
  if (!fm.bookmarkExists(SAVE_FOLDER_BOOKMARK)) throw new Error(`No "${SAVE_FOLDER_BOOKMARK}" file bookmark (Scriptable settings > File Bookmarks)`);
  return fm.bookmarkedPath(SAVE_FOLDER_BOOKMARK);
}

/**
 * "BeurerWeight.tcx", or "BeurerWeight-2.tcx", "-3", ... if that exact name
 * is already taken in folder, so a repeat conversion never silently
 * overwrites an earlier file you haven't imported yet.
 */
function uniqueOutputName(folder, baseName, extension) {
  const fm = FileManager.local();
  let name = `${baseName}.${extension}`;
  for (let n = 2; fm.fileExists(fm.joinPath(folder, name)); n++) {
    name = `${baseName}-${n}.${extension}`;
  }
  return name;
}

// ---------------------------------------------------------------------------
// Incremental mode: remember the newest timestamp written per category, so a
// later run can skip everything at or before it. Best-effort throughout: any
// failure to read or write the state file just falls back to a full run.
// ---------------------------------------------------------------------------

/** JS string -> byte array (ASCII/Latin-1; the state file is plain JSON). */
function asciiBytes(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0xff);
  return bytes;
}

/** { weight?: <utcMs>, bloodPressure?: <utcMs> }, or {} if there is none yet. */
function loadIncrementalState(folder) {
  const fm = FileManager.local();
  const path = fm.joinPath(folder, INCREMENTAL_STATE_FILE);
  try {
    if (!fm.fileExists(path)) return {};
    const parsed = JSON.parse(bytesToLatin1(Data.fromFile(path).getBytes()));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.log(`Could not read "${INCREMENTAL_STATE_FILE}" (${err && err.message}); running a full conversion for this part`);
    return {};
  }
}

function saveIncrementalState(folder, state) {
  try {
    const fm = FileManager.local();
    fm.write(fm.joinPath(folder, INCREMENTAL_STATE_FILE), Data.fromBytes(asciiBytes(JSON.stringify(state))));
  } catch (err) {
    console.log(`Could not save "${INCREMENTAL_STATE_FILE}" (${err && err.message}); the next run may repeat these rows`);
  }
}

/** Keeps the newest utcMs seen for a category ('weight' or 'bloodPressure'). */
function updateIncrementalState(state, category, utcMs) {
  if (typeof state[category] !== 'number' || utcMs > state[category]) state[category] = utcMs;
}

// Matches only this script's own output, e.g. "BeurerWeight.tcx" or
// "BeurerBloodPressure-2.tcx" (see uniqueOutputName) - never the source CSV,
// its renamed copy, the incremental state file, or any unrelated file.
function isOwnOutput(name) {
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = [OUTPUT_NAME_WEIGHT, OUTPUT_NAME_BLOOD_PRESSURE].map(escapeRegExp).join('|');
  const re = new RegExp(`^(${names})(-\\d+)?\\.${OUTPUT_EXTENSION}$`, 'i');
  return re.test(name);
}

/** Deletes this script's own .tcx files older than AUTODELETE_AGE_HOURS from folder. */
function cleanupOldOutputs(folder) {
  if (!AUTODELETE) return;
  const fm = FileManager.local();
  const cutoff = Date.now() - AUTODELETE_AGE_HOURS * 3600 * 1000;
  let names;
  try {
    names = fm.listContents(folder);
  } catch (err) {
    console.log(`Cleanup skipped, could not list "${SAVE_FOLDER_BOOKMARK}": ${err && err.message}`);
    return;
  }
  for (const name of names) {
    if (!isOwnOutput(name)) continue;
    const filePath = fm.joinPath(folder, name);
    let modified;
    try {
      modified = fm.modificationDate(filePath);
    } catch (err) {
      continue;
    }
    if (!modified || modified.getTime() >= cutoff) continue;
    try {
      fm.remove(filePath);
      console.log(`Deleted old output: ${name}`);
    } catch (err) {
      console.log(`Could not delete ${name}: ${err && err.message}`);
    }
  }
}

// No input at all (Shortcut run without a file, e.g. from the Home Screen or
// Siri) — as opposed to input that turns out to be an unusable CSV, which is
// a real error and still gets reported.
function isEmptyInput(value) {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  return false;
}

async function run() {
  const input = args.shortcutParameter;
  if (isEmptyInput(input)) return null; // nothing to do; not an error

  let content;
  let csvPath = null;

  const text = typeof input === 'string' ? input : String(input);
  if (CSV_TEXT_RE.test(text)) {
    content = text;
  } else {
    csvPath = fileUrlToPath(text);
    content = bytesToLatin1(Data.fromFile(csvPath).getBytes());
  }

  const offsetAt = createZoneOffsetFn(TIME_ZONE ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
  const toUtcMs = (local) => localToUtcMs(local, offsetAt);
  const tables = parseBeurerCsv(content);
  const folder = saveFolder();
  cleanupOldOutputs(folder); // before writing, so today's new files are never at risk
  const fm = FileManager.local();
  const written = [];
  const incrementalState = INCREMENTAL ? loadIncrementalState(folder) : {};
  let anyParsedRows = false;

  if (tables.weight) {
    let rows = prepare(tables.weight, toUtcMs, ['weight', 'bmi', 'fat', 'water', 'musclePercent', 'bone', 'metabolicAge']);
    anyParsedRows = anyParsedRows || rows.length > 0;
    if (INCREMENTAL && typeof incrementalState.weight === 'number') {
      rows = rows.filter((m) => m.utcMs > incrementalState.weight);
    }
    if (rows.length > 0) {
      const bytes = buildFit(FILE_TYPE.WEIGHT, MESG.WEIGHT_SCALE, WEIGHT_SCALE_FIELDS, rows);
      const name = uniqueOutputName(folder, OUTPUT_NAME_WEIGHT, OUTPUT_EXTENSION);
      fm.write(fm.joinPath(folder, name), Data.fromBytes(bytes));
      written.push(name);
      if (INCREMENTAL) updateIncrementalState(incrementalState, 'weight', rows[rows.length - 1].utcMs);
    }
  }

  if (tables.bloodPressure) {
    let rows = prepare(tables.bloodPressure, toUtcMs, ['sys', 'dia', 'map', 'pulse', 'heartRateType']);
    anyParsedRows = anyParsedRows || rows.length > 0;
    if (INCREMENTAL && typeof incrementalState.bloodPressure === 'number') {
      rows = rows.filter((m) => m.utcMs > incrementalState.bloodPressure);
    }
    if (rows.length > 0) {
      const bytes = buildFit(FILE_TYPE.BLOOD_PRESSURE, MESG.BLOOD_PRESSURE, BLOOD_PRESSURE_FIELDS, rows);
      const name = uniqueOutputName(folder, OUTPUT_NAME_BLOOD_PRESSURE, OUTPUT_EXTENSION);
      fm.write(fm.joinPath(folder, name), Data.fromBytes(bytes));
      written.push(name);
      if (INCREMENTAL) updateIncrementalState(incrementalState, 'bloodPressure', rows[rows.length - 1].utcMs);
    }
  }

  if (written.length === 0) {
    if (INCREMENTAL && anyParsedRows) return 'Up to date: no new measurements since the last run';
    throw new Error('No measurements found, nothing saved');
  }

  if (INCREMENTAL) saveIncrementalState(folder, incrementalState);

  // Renames a real, persistent CSV; on a share-sheet/Shortcuts run this is a
  // temporary copy iOS discards on its own, so this has no visible effect.
  if (RENAME_PROCESSED_CSV && csvPath && PROCESSED_CSV_SUFFIX && !csvPath.toLowerCase().endsWith(PROCESSED_CSV_SUFFIX.toLowerCase())) {
    try {
      fm.move(csvPath, csvPath + PROCESSED_CSV_SUFFIX);
    } catch (err) {
      console.log(`Could not rename the source CSV: ${err && err.message}`);
    }
  }

  return `Saved: ${written.join(', ')}`;
}

// null (no input) -> no output at all, so a "Quick Look" step downstream has
// nothing to show and the run stays silent. Any other failure still sets a
// visible "Error: ..." result, so a genuine problem is never hidden.
run()
  .then((out) => { if (out !== null) Script.setShortcutOutput(out); })
  .catch((err) => Script.setShortcutOutput(`Error: ${err && err.message ? err.message : String(err)}`))
  .then(() => Script.complete());
