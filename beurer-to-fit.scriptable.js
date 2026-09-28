'use strict';

/**
 * beurer-to-fit.scriptable.js
 *
 * Version:  1.0
 * Created:  2026-09-28
 *
 * Scriptable (iPhone / iPad) version of beurer-to-fit.js. Converts a "beurer
 * HealthManager Pro" export (CSV) with measurements from Beurer devices
 * (body composition scale, blood pressure monitor) into FIT files for Garmin
 * Connect (Garmin Connect web > Import Data), keeping the exact measurement
 * date and time. One FIT file per category in the export:
 *
 *   Weight          -> <export name>_Weight.fit            (scale)
 *                      weight, BMI, body fat, body water, muscle, bone,
 *                      metabolic age
 *   Blood pressure  -> <export name>_Blood_Pressure.fit    (BP monitor)
 *                      systolic, diastolic, MAP, pulse, irregular heartbeat
 *
 * The export may contain either category or both. Only the individual
 * measurements are converted; Beurer's summary tables (Whole day, Morning,
 * Evening, ...) are ignored.
 *
 * Import: Garmin Connect web > Import Data accepts both files. Tested
 * successfully for weight and blood pressure (2026-09-27); readings appear
 * with their exact time, systolic/diastolic, heart rate and Garmin's BP
 * category. Tip: on a managed work PC the upload hung in Google Chrome but
 * worked in Firefox within 1-2 seconds.
 *
 * Setup (once):
 *   1. Install the free app "Scriptable" from the App Store.
 *   2. In Scriptable tap "+", paste this whole file, name it "Beurer to FIT".
 *   3. Only for step A below: open the script settings (slider icon), turn on
 *      "Run in App" and, under Share Sheet Inputs, turn on "File URLs".
 *
 * Usage:
 *   A) From the Beurer app: export the CSV (see below), and in the share
 *      sheet choose Scriptable ("Run Script") and then this script.
 *   B) Or run the script in Scriptable and pick the CSV in the Files picker.
 *   The script shows how many measurements it found, then asks where to save
 *   each FIT file (once per file: <export name>_Weight.fit and/or
 *   <export name>_Blood_Pressure.fit). Per-line details are in the
 *   Scriptable log. Upload the files with Garmin Connect web > Import Data.
 *
 * How to export in the app:
 *   HealthManager Pro > Export > choose period > categories "Weight" and/or
 *   "Blood pressure" > CSV
 *
 * ---------------------------------------------------------------------------
 * Input: the Beurer export exactly as the app writes it (not edited), e.g.
 *
 *   User details
 *
 *   Gender  Male
 *   Height  180 cm
 *
 *   Weight
 *   Date;Time;kg;BMI;Body fat;Water;Muscles;Bone;Metabolic age;Pulse;Comment;Medication
 *   16.09.2026;07:15;78.4;24.2;18.2;55.4;39.8;3.2;;;;
 *   17.09.2026;06:50;79.1;24.4;18.6;55.1;39.6;3.2;;;;
 *
 *   Blood pressure
 *   Date;Time;Sys;Dia;Pulse;MAP;IHB;HSD;Comment;Medication
 *   28.06.2026;07:30;118;78;64;91.3;No;;;
 *   15.07.2026;19:10;124;82;58;96;No;;;
 *   MAP = mean arterial pressure
 *
 *   Whole day 00:00 - 23:59
 *   ;Min;Max;Ø
 *   Sys;118;124;121
 *
 * A table starts at its header row ("Date;Time;kg;..." or "Date;Time;Sys;
 * Dia;...") and ends at the first line that does not start with a date
 * (empty line, the "MAP = ..." note, the next section). The "User details"
 * block is only used for the height (see BMI below).
 * ---------------------------------------------------------------------------
 *
 * Weight table (columns found by header name, case-insensitive):
 *
 *   Beurer column   Unit   FIT field (weight_scale)   Notes
 *   Date            -      timestamp                  dd.mm.yyyy
 *   Time            -      timestamp                  hh:mm, local time (see --tz)
 *   kg              kg     weight                     required
 *   BMI             kg/m²  bmi                        if empty: weight / height²
 *   Body fat        %      percent_fat
 *   Water           %      percent_hydration          shown as "body water"
 *   Muscles         %      muscle_mass (kg)           converted: kg * % / 100
 *   Bone            kg     bone_mass
 *   Metabolic age   years  metabolic_age
 *   Pulse           bpm    -                          no FIT weight field: ignored
 *   Comment         -      -                          no FIT field: ignored
 *   Medication      -      -                          no FIT field: ignored
 *
 * Blood pressure table:
 *
 *   Beurer column   Unit   FIT field (blood_pressure) Notes
 *   Date, Time      -      timestamp                  as above
 *   Sys             mmHg   systolic_pressure          required
 *   Dia             mmHg   diastolic_pressure         required
 *   Pulse           bpm    heart_rate
 *   MAP             mmHg   mean_arterial_pressure     whole mmHg (91.3 -> 91);
 *                                                     if empty: (sys + 2*dia) / 3
 *   IHB             Yes/No heart_rate_type            Yes = irregular
 *   HSD             Yes/No heart_rate_type            Yes = irregular
 *   Comment         -      -                          no FIT field: ignored
 *   Medication      -      -                          no FIT field: ignored
 *
 * Empty or 0 = not measured (left out of the FIT file). Decimals may use
 * "." or ",". Exact duplicate rows (same time and values, e.g. from a double
 * sync) are written only once. Encoding: UTF-8 (with/without BOM) or "ANSI".
 *
 * Time zone: Beurer exports local times without a time zone. They are read
 * as local time of this device; set TIME_ZONE below if the measurements were
 * taken in another zone (e.g. 'Europe/London').
 *
 * Regional formats: the export format above was seen with the English app
 * language in western Europe: ";" as separator, dates as dd.mm.yyyy,
 * 24-hour times, metric units (kg, cm) and English column names. It is not
 * documented by Beurer, and exports in other app languages or regions
 * (e.g. the USA, which might use mm/dd/yyyy dates, 12-hour times, "," as
 * separator or pounds) have not been seen. Such differences are not
 * silently misread: the tool stops with an error naming the line, or saying
 * that no table was found. In that case please report the export format.
 *
 * Output per file: file_id (type 9 = weight or 14 = blood pressure,
 * manufacturer 255 = development), file_creator, one record per measurement.
 *
 * No dependencies: only Scriptable's own APIs and standard JavaScript.
 */

const VERSION = '1.0';

// Setting: time zone of the measurement times, as an IANA name such as
// 'Europe/London' or 'America/Chicago'. null = this device's time zone.
const TIME_ZONE = null;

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
// Scriptable: pick the CSV, convert, save the FIT files
// ---------------------------------------------------------------------------

/** Shows a message and waits for "OK". */
async function showMessage(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addAction('OK');
  await alert.present();
}

/** The CSV path: from the share sheet / Shortcuts, else from the Files picker. */
async function pickInputFile() {
  if (typeof args !== 'undefined' && args.fileURLs && args.fileURLs.length > 0) {
    return args.fileURLs[0];
  }
  const picked = await DocumentPicker.openFile();
  return Array.isArray(picked) ? picked[0] : picked;
}

/** Bytes -> string, one character per byte (same as reading the file as latin1). */
function bytesToLatin1(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
  }
  return text;
}

/** "/a/b/Export 1.csv" -> "Export 1" */
function fileBaseName(filePath) {
  const name = filePath.split('/').pop();
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Returns { name, toUtcMs(localParts) } for TIME_ZONE (or this device's zone). */
function makeTimeZoneConverter() {
  let hasIntl = false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: 'UTC' }).formatToParts(new Date(0));
    hasIntl = true;
  } catch (err) {
    hasIntl = false;
  }

  if (hasIntl) {
    const name = TIME_ZONE ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    const offsetAt = createZoneOffsetFn(name); // also validates the zone name
    return { name, toUtcMs: (local) => localToUtcMs(local, offsetAt) };
  }

  // Fallback without Intl: let the JavaScript engine convert in the device's
  // own time zone (only possible when TIME_ZONE is not set).
  if (TIME_ZONE !== null) throw new Error('TIME_ZONE is not supported here; set it to null');
  return {
    name: "this device's time zone",
    toUtcMs: (p) => new Date(p.y, p.mo - 1, p.d, p.h, p.mi, p.s).getTime(),
  };
}

async function main() {
  const inputPath = await pickInputFile();
  if (!inputPath) throw new Error('No file selected');
  const baseName = fileBaseName(inputPath);

  const zone = makeTimeZoneConverter();
  console.log(`Time zone: ${zone.name}`);

  // Raw bytes -> one character per byte; the values we need are plain ASCII.
  const content = bytesToLatin1(Data.fromFile(inputPath).getBytes());
  const tables = parseBeurerCsv(content);

  const summary = [];
  const outputs = []; // { name, bytes }

  if (tables.weight) {
    console.log('Weight:');
    const rows = prepare(tables.weight, zone.toUtcMs,
      ['weight', 'bmi', 'fat', 'water', 'musclePercent', 'bone', 'metabolicAge']);
    for (const m of rows) {
      const muscle = m.muscleKg === null ? '-' : `${m.muscleKg} kg (${m.musclePercent} %)`;
      console.log(
        `  line ${m.lineNo}: ${m.weight} kg, bmi ${show(m.bmi)}, fat ${show(m.fat, ' %')}, ` +
          `water ${show(m.water, ' %')}, muscle ${muscle}, bone ${show(m.bone, ' kg')}, ` +
          `met.age ${show(m.metabolicAge)}, ${utcText(m.utcMs)} (UTC)`,
      );
    }
    if (rows.length > 0) {
      outputs.push({
        name: `${baseName}_Weight.fit`,
        bytes: buildFit(FILE_TYPE.WEIGHT, MESG.WEIGHT_SCALE, WEIGHT_SCALE_FIELDS, rows),
      });
      summary.push(`Weight: ${rows.length} measurement(s)`);
    } else {
      summary.push('Weight: table has no measurements');
    }
  }

  if (tables.bloodPressure) {
    console.log('Blood pressure:');
    const rows = prepare(tables.bloodPressure, zone.toUtcMs, ['sys', 'dia', 'map', 'pulse', 'heartRateType']);
    for (const m of rows) {
      const rhythm = m.heartRateType === null ? '-'
        : m.heartRateType === HEART_RATE_TYPE.IRREGULAR ? 'irregular' : 'regular';
      console.log(
        `  line ${m.lineNo}: ${m.sys}/${m.dia} mmHg, MAP ${Math.round(m.map)}, ` +
          `pulse ${show(m.pulse)}, rhythm ${rhythm}, ${utcText(m.utcMs)} (UTC)`,
      );
    }
    if (rows.length > 0) {
      outputs.push({
        name: `${baseName}_Blood_Pressure.fit`,
        bytes: buildFit(FILE_TYPE.BLOOD_PRESSURE, MESG.BLOOD_PRESSURE, BLOOD_PRESSURE_FIELDS, rows),
      });
      summary.push(`Blood pressure: ${rows.length} measurement(s)`);
    } else {
      summary.push('Blood pressure: table has no measurements');
    }
  }

  if (outputs.length === 0) throw new Error('No measurements found, no FIT file written');

  await showMessage(
    `Beurer to FIT ${VERSION}`,
    `${summary.join('\n')}\nTime zone: ${zone.name}\n\n` +
      `Next you are asked where to save ${outputs.length === 1 ? 'the file' : 'each file'}.`,
  );
  for (const out of outputs) {
    await DocumentPicker.exportData(Data.fromBytes(out.bytes), out.name);
  }
}

main()
  .catch(async (err) => {
    const message = err && err.message ? err.message : String(err);
    console.log(`Error: ${message}`);
    await showMessage('Beurer to FIT: error', message);
  })
  .then(() => Script.complete());
