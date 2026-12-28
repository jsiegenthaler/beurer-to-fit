'use strict';

/**
 * beurer-to-fit.scriptable.js
 *
 * Version:  1.0.1
 * Created:  2026-12-19
 *
 * Scriptable (iPhone / iPad) version of beurer-to-fit.js. Converts a "beurer
 * HealthManager Pro" export (CSV) with measurements from Beurer devices
 * (body composition scale, blood pressure monitor) into FIT files for Garmin
 * Connect (Garmin Connect web > Import Data), keeping the exact measurement
 * date and time. One FIT file per category in the export:
 *
 *   Weight          -> BeurerWeight.tcx                    (scale)
 *                      weight, BMI, body fat, body water, muscle, bone,
 *                      metabolic age
 *   Blood pressure  -> BeurerBloodPressure.tcx             (BP monitor)
 *                      systolic, diastolic, MAP, pulse, irregular heartbeat
 *
 * The names are set by OUTPUT_NAME_WEIGHT / OUTPUT_NAME_BLOOD_PRESSURE; if a
 * name is already taken in the save folder, "-2", "-3", ... is added.
 *
 * The files are FIT files, but get the extension .tcx by default (setting
 * FILE_EXTENSION below). Reason: on iPhone / iPad the file picker of web pages
 * such as Garmin Connect's Import Data page greys out ".fit" files, so they
 * cannot be selected. Garmin reads the file by its content, not by its name,
 * so a FIT file named ".tcx" or ".gpx" is imported normally (both tested on
 * an iPhone). ".tcx" is the default rather than ".gpx" because .gpx is
 * commonly associated with other GPS apps on an iOS device (e.g. hiking or
 * mapping apps), so a .tcx file is less likely to confuse the user or get
 * opened by the wrong app; .tcx has no such association. Set FILE_EXTENSION
 * to 'gpx' for the alternative, or to 'fit' if you want real .fit names.
 *
 * The export may contain either category or both. Only the individual
 * measurements are converted; Beurer's summary tables (Whole day, Morning,
 * Evening, ...) are ignored. Other categories in the export, such as
 * Temperature (e.g. from a Beurer FT 95 thermometer), are skipped too:
 * Garmin Connect has no use for them.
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
 *   3. Only for step A below: open the script settings (slider icon) and
 *      select "File URLs" under Share Sheet > Share Sheet Inputs. Leave "Always Run in App" OFF:
 *      in testing, with it on, sharing a file to the script showed nothing at
 *      all, with it off the script ran normally.
 *   4. Optional, for runs you start by hand in Scriptable (step B below): in
 *      Scriptable's settings (gear icon) open "File Bookmarks", add a
 *      bookmark named "Downloads" and choose the Downloads folder. The script
 *      then saves the files there without asking. A bookmark made in the
 *      settings only works when the script runs inside the Scriptable app, so
 *      from the share sheet you are asked where to save each file. Shortcuts'
 *      own "Create File Bookmark" action cannot help here: it bookmarks one
 *      file, not a folder (confirmed by testing).
 *
 * Usage:
 *   A) From the Beurer app: export the CSV (see below), and in the share
 *      sheet choose Scriptable ("Run Script") and then this script.
 *   B) Or run the script in Scriptable and pick the CSV in the Files picker.
 *   Started by hand with the bookmark, the script lists the newest
 *   HealthManager*.csv files of the bookmark folder (newest first, other files
 *   hidden; RECENT_FILES_FROM_BOOKMARK); otherwise the Files picker shows CSV
 *   files only (PICK_CSV_ONLY).
 *   The script creates BeurerWeight.tcx and/or BeurerBloodPressure.tcx. Started by hand with the Downloads
 *   bookmark it saves them there and tells you what it saved; from the share
 *   sheet, or without the bookmark, it asks where to save each file (the
 *   Files picker usually opens where you saved last). Per-line details are in
 *   the Scriptable log. The last popup has a button "Open Garmin Connect"
 *   (setting OPEN_GARMIN_IMPORT) that opens the Import Data page, where you
 *   select the files (Browse, or drag and drop).
 *
 * Silent flow (SHOW_DIAGNOSTICS = false, AUTO_OPEN_GARMIN = true): a manual
 * run with the Downloads bookmark saves without asking and opens Garmin
 * Connect with no popup at all. From the share sheet, saving without asking
 * is not currently possible (see step 4), and opening Garmin Connect needs
 * one tap on the final popup's button either way, so nothing is fully silent
 * there. For a fully silent flow from the share sheet, use Beurer-to-Garmin.js
 * inside an Apple Shortcut instead (see the README: Shortcuts + Scriptable).
 *
 * Progress popups (setting SHOW_DIAGNOSTICS): when a file arrives from the
 * share sheet you see "file received" first, then "converted" (what was
 * found, and where the script runs), then the result. If a popup says that no
 * CSV was received, it lists what was received (file URLs, URLs, texts,
 * images): select the matching inputs under Share Sheet > Share Sheet Inputs
 * in the script settings
 * ("File URLs", and "Text" if the Beurer app shares the export as text), make
 * sure "Always Run in App" is OFF, and share the file again. The last popup
 * you see shows how far the script got: no popup at all = it was not started
 * (first check that "Always Run in App" is OFF); only "file received" = it
 * stopped while reading or converting; "converted" but no result = it
 * stopped while saving.
 *
 * How to export in the app:
 *   HealthManager Pro > Menu (top left) > Export data (in the Services
 *   section) > choose period > categories "Weight" and/or "Blood pressure" >
 *   Format CSV > Share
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
 *   Time            -      timestamp                  hh:mm, local time (see TIME_ZONE)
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

const VERSION = '1.0.1';

// Setting: time zone of the measurement times, as an IANA name such as
// 'Europe/London' or 'America/Chicago'. null = this device's time zone.
const TIME_ZONE = null;

// Setting: extension of the saved files (without the dot). The files are FIT
// files in any case. 'tcx' (default) or 'gpx' let iOS select them in a web
// page's file picker (see the top of this file); use 'fit' for real .fit
// names. 'tcx' is the default because .gpx is commonly claimed by other GPS
// apps on iOS, which .tcx normally isn't.
const FILE_EXTENSION = 'tcx';
// The extension actually used: a leading dot, spaces and capitals are ignored.
const OUTPUT_EXTENSION = String(FILE_EXTENSION).trim().replace(/^\.+/, '').toLowerCase() || 'tcx';

// Setting: base name of the saved files, one per category, e.g. "BeurerWeight.tcx".
// Short and fixed on purpose: the CSV's own name (a long HealthManager Pro
// export name) made for an unreadable file name on a phone screen. If the
// name is already taken in the save folder (a previous, not-yet-imported
// run), "-2", "-3", ... is added, so a repeat run never silently overwrites
// a file you haven't imported yet; see uniqueOutputName() below. Pairs well
// with AUTODELETE (the Shortcuts version) or manually deleting old files:
// once nothing "BeurerWeight.tcx" is left, naming starts over from plain.
const OUTPUT_NAME_WEIGHT = 'BeurerWeight';
const OUTPUT_NAME_BLOOD_PRESSURE = 'BeurerBloodPressure';

// Setting: name of the Scriptable file bookmark (Scriptable settings > File
// Bookmarks) for the folder the files are saved to, normally Downloads.
// If it does not exist, or cannot be used, you are asked where to save.
const SAVE_FOLDER_BOOKMARK = 'Downloads';

// Setting: show a short popup when a file arrives from the share sheet or
// Shortcuts ("file received ..., tap OK to convert"). It confirms that the
// script was started and what it got. Set to false once everything works.
const SHOW_DIAGNOSTICS = true;

// Setting: when you start the script by hand, show only CSV files in the Files
// picker. The picker can filter by file type but not by file name. Set to
// false to see all files.
const PICK_CSV_ONLY = true;

// Setting: the last popup, shown after the files are saved, gets a button that
// opens Garmin Connect's Import Data page. 'safari' = in the Safari app,
// 'inapp' = in a browser view inside Scriptable, 'off' = no button.
// Caution: if the Garmin Connect app is installed, iOS may open the link in
// that app instead of Safari; then try the URL
// 'x-safari-https://connect.garmin.com/app/import-data' (forces Safari).
const OPEN_GARMIN_IMPORT = 'safari';
const GARMIN_IMPORT_URL = 'https://connect.garmin.com/app/import-data';

// Setting: silent flow. true = once the files are saved, open the Garmin page
// at once, without the final popup and its button (OPEN_GARMIN_IMPORT must not
// be 'off'). For a run without any popup also set SHOW_DIAGNOSTICS = false.
const AUTO_OPEN_GARMIN = false;

// Settings: when you start the script by hand and the SAVE_FOLDER_BOOKMARK
// folder is available, list its newest CSV files, newest first and with all
// other files hidden, instead of showing the Files picker (which greys out
// other files but cannot hide them or sort them). CSV_NAME_PREFIX: only files
// whose name starts with this text ('' = any CSV). "Other file..." in the list
// opens the Files picker.
const RECENT_FILES_FROM_BOOKMARK = true;
const CSV_NAME_PREFIX = 'HealthManager';
const RECENT_FILES_SHOWN = 6;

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

// Setting: only convert measurements newer than the last successful run, per
// category (weight, blood pressure), instead of every measurement in the CSV
// every time. Needs a usable SAVE_FOLDER_BOOKMARK to remember where it left
// off (in INCREMENTAL_STATE_FILE there); without one it just runs a full
// conversion, as if this were false, so a first-time user without the
// bookmark still gets a normal run. On by default: it avoids re-importing the
// same readings, which matters most for blood pressure (Garmin Connect does
// not de-duplicate it). The first run with the bookmark converts everything;
// later runs only add what is new. To convert everything again, delete
// INCREMENTAL_STATE_FILE from the bookmark folder.
const INCREMENTAL = true;
const INCREMENTAL_STATE_FILE = 'beurer-to-fit-state.json';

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
function sleep(ms) {
  return new Promise((resolve) => Timer.schedule(ms, false, () => resolve()));
}

async function showMessage(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addAction('OK');
  await alert.present();
}

/** "28.09 14:05" (local time) */
function shortDate(date) {
  if (!date) return '??.?? ??:??';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(date.getDate())}.${p(date.getMonth() + 1)} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

/** The newest CSV files in a folder: [{ name, path, modified, placeholder }], newest first. */
function listRecentCsv(folder) {
  const fm = FileManager.local();
  const prefix = String(CSV_NAME_PREFIX).toLowerCase();
  const found = [];
  for (const raw of fm.listContents(folder)) {
    let name = raw;
    let placeholder = false;
    const cloud = /^\.(.+)\.icloud$/i.exec(raw); // iCloud file that is not downloaded yet
    if (cloud) {
      name = cloud[1];
      placeholder = true;
    } else if (raw.startsWith('.')) {
      continue;
    }
    if (!/\.csv$/i.test(name)) continue;
    if (prefix && !name.toLowerCase().startsWith(prefix)) continue;
    let modified = null;
    try {
      modified = fm.modificationDate(fm.joinPath(folder, raw));
    } catch (err) {
      modified = null;
    }
    found.push({ name, path: fm.joinPath(folder, name), modified, placeholder });
  }
  found.sort((a, b) => (b.modified ? b.modified.getTime() : 0) - (a.modified ? a.modified.getTime() : 0));
  return found.slice(0, Math.max(1, RECENT_FILES_SHOWN));
}

/**
 * Shows the newest CSV files of the save folder as a list. Returns the chosen
 * path, null if you cancelled, or undefined if there is no list to show (then
 * the Files picker is used).
 */
async function chooseFromRecent() {
  if (!RECENT_FILES_FROM_BOOKMARK) return undefined;
  const folder = saveFolder();
  if (!folder) return undefined;
  let files;
  try {
    files = listRecentCsv(folder);
  } catch (err) {
    console.log(`Could not list "${SAVE_FOLDER_BOOKMARK}": ${err && err.message}`);
    return undefined;
  }
  if (files.length === 0) return undefined;

  const alert = new Alert();
  alert.title = 'Beurer to FIT: choose the export';
  alert.message = `Newest first, from "${SAVE_FOLDER_BOOKMARK}"`;
  for (const f of files) {
    alert.addAction(`${shortDate(f.modified)}  ${f.name.replace(/^HealthManager_Pro_Export[ _-]*/i, '')}`);
  }
  alert.addAction('Other file...');
  alert.addCancelAction('Cancel');
  const index = await alert.presentSheet();
  if (index < 0) return null;
  if (index >= files.length) return undefined; // "Other file..."
  const chosen = files[index];
  try {
    await FileManager.local().downloadFileFromiCloud(chosen.path); // safe for files that are already local
  } catch (err) {
    console.log(`Download from iCloud failed: ${err && err.message}`);
  }
  return chosen.path;
}

/** Asks for the CSV: the list of recent files, else the Files picker. null = cancelled. */
async function pickInputFile() {
  const recent = await chooseFromRecent();
  if (recent === null) return null;
  if (recent) return recent;
  const picked = PICK_CSV_ONLY
    ? await DocumentPicker.open(['public.comma-separated-values-text'])
    : await DocumentPicker.openFile();
  return Array.isArray(picked) ? picked[0] : picked;
}

// A Beurer weight / blood pressure table starts with a header row "Date;Time;...".
const CSV_TEXT_RE = /(^|\n)\s*Date;Time;/i;

/** The arguments passed in by the share sheet or Shortcuts (empty lists if none). */
function sharedArgs() {
  const a = typeof args !== 'undefined' ? args : {};
  const list = (x) => (Array.isArray(x) ? x : []);
  return {
    fileURLs: list(a.fileURLs),
    urls: list(a.urls),
    texts: list(a.plainTexts),
    images: list(a.images),
    shortcut: a.shortcutParameter === undefined || a.shortcutParameter === null ? null : a.shortcutParameter,
  };
}

/** A "file://..." URL -> plain path (spaces etc. decoded); a plain path stays as it is. */
function fileUrlToPath(value) {
  if (!/^file:\/\//i.test(value)) return value;
  const raw = value.replace(/^file:\/\//i, '');
  try {
    return decodeURIComponent(raw);
  } catch (err) {
    return raw;
  }
}

/** The CSV given to the script from outside: { path, via } or { text, via }, or null. */
function findSharedInput() {
  const shared = sharedArgs();
  for (const f of shared.fileURLs) {
    if (typeof f === 'string' && f) return { path: fileUrlToPath(f), via: 'share sheet (file)' };
  }
  for (const u of shared.urls) {
    if (typeof u === 'string' && /^file:\/\//i.test(u)) return { path: fileUrlToPath(u), via: 'share sheet (link to a file)' };
  }
  for (const t of shared.texts) {
    if (typeof t === 'string' && CSV_TEXT_RE.test(t)) return { text: t, via: 'share sheet (text)' };
  }
  if (typeof shared.shortcut === 'string') {
    if (CSV_TEXT_RE.test(shared.shortcut)) return { text: shared.shortcut, via: 'Shortcuts (text)' };
    if (shared.shortcut.startsWith('/') || /^file:\/\//i.test(shared.shortcut)) {
      return { path: fileUrlToPath(shared.shortcut), via: 'Shortcuts (file)' };
    }
  }
  return null;
}

/** Where the script is running, in words. */
function runContext() {
  try {
    if (config.runsInActionExtension) return 'the share sheet extension';
    if (config.runsInApp) return 'the Scriptable app';
    if (config.runsWithSiri) return 'Siri / Shortcuts';
    return 'another context (widget, home screen, ...)';
  } catch (err) {
    return 'unknown';
  }
}

/**
 * True only when the script runs inside the Scriptable app. File bookmarks
 * (Scriptable's settings) cannot be used anywhere else, so FileManager is not
 * touched elsewhere at all; the first version, which worked from the share
 * sheet, did not use it either.
 */
function runsInApp() {
  try {
    return config.runsInApp === true;
  } catch (err) {
    return false;
  }
}

/** "File: name.csv" or "Text: 3456 characters" (only from the arguments, nothing else is touched). */
function describeInput(input) {
  if (input.text !== undefined) return `Text: ${input.text.length} characters`;
  return `File: ${input.path.split('/').pop()}`;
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

/** 'safari', 'inapp' or 'off' */
function garminMode() {
  const mode = String(OPEN_GARMIN_IMPORT).toLowerCase();
  return mode === 'safari' || mode === 'inapp' ? mode : 'off';
}

/** Opens Garmin Connect's Import Data page. */
async function openGarmin() {
  try {
    if (garminMode() === 'inapp') {
      await Safari.openInApp(GARMIN_IMPORT_URL, false);
    } else {
      Safari.open(GARMIN_IMPORT_URL);
      // Keep the script alive for a moment: ending it right away can cancel the
      // request when the script runs in the share sheet extension.
      await sleep(1500);
    }
  } catch (err) {
    console.log(`Could not open ${GARMIN_IMPORT_URL}: ${err && err.message}`);
  }
}

/**
 * The last popup, shown when the files are saved. With OPEN_GARMIN_IMPORT it
 * has a button that opens Garmin Connect's Import Data page.
 */
async function showFinal(title, message) {
  if (garminMode() === 'off') {
    await showMessage(title, message);
    return;
  }
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addAction('Open Garmin Connect');
  alert.addCancelAction('Close');
  const index = await alert.present();
  if (index === 0) await openGarmin(); // "Close" gives -1
}

/**
 * Ends a successful run: open Garmin at once (AUTO_OPEN_GARMIN), or show the
 * final popup. AUTO_OPEN_GARMIN only takes effect inside the Scriptable app:
 * in testing, opening Safari without a preceding tap worked when the script
 * ran in the app but not when it ran from the share sheet; from there the
 * final popup with its button is shown instead, and needs one tap.
 */
async function finish(title, message) {
  if (AUTO_OPEN_GARMIN && garminMode() !== 'off' && runsInApp()) {
    console.log(message);
    await openGarmin();
    return;
  }
  await showFinal(title, message);
}

/**
 * Renames the source CSV after a successful conversion, so Garmin Connect's
 * file picker (it also accepts plain .csv weight files) no longer offers it
 * next to the generated .tcx. csvPath is null when the source was shared
 * text, not a real file.
 */
async function renameProcessedCsv(csvPath) {
  if (!RENAME_PROCESSED_CSV || !csvPath) return;
  const suffix = String(PROCESSED_CSV_SUFFIX || '');
  if (!suffix || csvPath.toLowerCase().endsWith(suffix.toLowerCase())) return;
  try {
    FileManager.local().move(csvPath, csvPath + suffix);
    console.log(`Renamed the source CSV (added "${suffix}") so it won't show up in Garmin Connect's file picker`);
  } catch (err) {
    console.log(`Could not rename the source CSV, left as .csv: ${err && err.message}`);
  }
}

/** Path of the folder behind SAVE_FOLDER_BOOKMARK, or null if it is not available. */
function saveFolder() {
  try {
    const fm = FileManager.local();
    return fm.bookmarkExists(SAVE_FOLDER_BOOKMARK) ? fm.bookmarkedPath(SAVE_FOLDER_BOOKMARK) : null;
  } catch (err) {
    return null;
  }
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

/** Writes the files into the folder, each under a name unique in it; returns lines for the message. */
function saveToFolder(folder, outputs) {
  const fm = FileManager.local();
  return outputs.map((out) => {
    const name = uniqueOutputName(folder, out.baseName, OUTPUT_EXTENSION);
    out.name = name; // remember what was actually saved, e.g. for the picker fallback
    const target = fm.joinPath(folder, name);
    fm.write(target, Data.fromBytes(out.bytes));
    if (!fm.fileExists(target)) throw new Error(`${name} was not written`);
    return `\u2022 ${name}`;
  });
}

async function main() {
  // 1. What did we get? Say so first, before anything else can go wrong.
  const shared = findSharedInput();
  let content;
  let sourceCsvPath = null; // set only when the source is a real file, not shared text

  if (shared) {
    if (SHOW_DIAGNOSTICS) {
      await showMessage(
        'Beurer to FIT: file received',
        `${describeInput(shared)}\nReceived via: ${shared.via}\n\nTap OK to convert.`,
      );
    }
    if (shared.text !== undefined) {
      content = shared.text;
    } else {
      sourceCsvPath = shared.path;
      // Raw bytes -> one character per byte; the values we need are plain ASCII.
      content = bytesToLatin1(Data.fromFile(shared.path).getBytes());
    }
  } else {
    const got = sharedArgs();
    const total = got.fileURLs.length + got.urls.length + got.texts.length + got.images.length + (got.shortcut === null ? 0 : 1);
    if (total > 0 || !runsInApp()) {
      // Something was shared but it is no usable CSV, or we run where the Files
      // picker may not show up: explain instead of trying and staying silent.
      await showMessage(
        'Beurer to FIT: no CSV received',
        `Received: file URLs ${got.fileURLs.length}, URLs ${got.urls.length}, texts ${got.texts.length}, ` +
          `images ${got.images.length}${got.shortcut === null ? '' : ', Shortcuts input 1'}.\n` +
          `Running in: ${runContext()}.\n\n` +
          'In this script\'s settings turn on "File URLs" under Share Sheet Inputs (and "Text" if the Beurer ' +
          'app shares the export as text), and make sure "Always Run in App" is OFF. Then share the CSV again.',
      );
      return;
    }
    // Started by hand inside the app: pick the CSV.
    const inputPath = await pickInputFile();
    if (inputPath === null) return; // cancelled in the list
    if (!inputPath) throw new Error('No file selected');
    sourceCsvPath = inputPath;
    content = bytesToLatin1(Data.fromFile(inputPath).getBytes());
  }

  const zone = makeTimeZoneConverter();
  console.log(`Time zone: ${zone.name}`);
  const tables = parseBeurerCsv(content);

  let incrementalFolder = null;
  let incrementalState = {};
  if (INCREMENTAL) {
    incrementalFolder = saveFolder();
    if (incrementalFolder) incrementalState = loadIncrementalState(incrementalFolder);
    else console.log(`Incremental mode needs a usable "${SAVE_FOLDER_BOOKMARK}" bookmark; running a full conversion instead.`);
  }
  let anyParsedRows = false;

  const summary = [];
  const outputs = []; // { name, bytes, category, maxUtcMs }

  if (tables.weight) {
    console.log('Weight:');
    let rows = prepare(tables.weight, zone.toUtcMs,
      ['weight', 'bmi', 'fat', 'water', 'musclePercent', 'bone', 'metabolicAge']);
    const parsedCount = rows.length;
    anyParsedRows = anyParsedRows || parsedCount > 0;
    if (incrementalFolder && typeof incrementalState.weight === 'number') {
      rows = rows.filter((m) => m.utcMs > incrementalState.weight);
    }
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
        baseName: OUTPUT_NAME_WEIGHT,
        bytes: buildFit(FILE_TYPE.WEIGHT, MESG.WEIGHT_SCALE, WEIGHT_SCALE_FIELDS, rows),
        category: 'weight',
        maxUtcMs: rows[rows.length - 1].utcMs, // prepare() sorts ascending
      });
      summary.push(`Weight: ${rows.length} measurement(s)`);
    } else if (incrementalFolder && parsedCount > 0) {
      summary.push('Weight: no new measurements since the last run');
    } else {
      summary.push('Weight: table has no measurements');
    }
  }

  if (tables.bloodPressure) {
    console.log('Blood pressure:');
    let rows = prepare(tables.bloodPressure, zone.toUtcMs, ['sys', 'dia', 'map', 'pulse', 'heartRateType']);
    const parsedCount = rows.length;
    anyParsedRows = anyParsedRows || parsedCount > 0;
    if (incrementalFolder && typeof incrementalState.bloodPressure === 'number') {
      rows = rows.filter((m) => m.utcMs > incrementalState.bloodPressure);
    }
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
        baseName: OUTPUT_NAME_BLOOD_PRESSURE,
        bytes: buildFit(FILE_TYPE.BLOOD_PRESSURE, MESG.BLOOD_PRESSURE, BLOOD_PRESSURE_FIELDS, rows),
        category: 'bloodPressure',
        maxUtcMs: rows[rows.length - 1].utcMs,
      });
      summary.push(`Blood pressure: ${rows.length} measurement(s)`);
    } else if (incrementalFolder && parsedCount > 0) {
      summary.push('Blood pressure: no new measurements since the last run');
    } else {
      summary.push('Blood pressure: table has no measurements');
    }
  }

  if (outputs.length === 0) {
    if (incrementalFolder && anyParsedRows) {
      await showMessage('Beurer to FIT: up to date', `${summary.join('\n')}\n\nNo new measurements since the last run.`);
      return;
    }
    throw new Error('No measurements found, no FIT file written');
  }

  if (shared && SHOW_DIAGNOSTICS) {
    await showMessage(
      'Beurer to FIT: converted',
      `Read ${(content.length / 1024).toFixed(1)} KB.\n${summary.join('\n')}\nRunning in: ${runContext()}\n\nTap OK to save.`,
    );
  }

  const title = `Beurer to FIT ${VERSION}`;
  const info = `${summary.join('\n')}\nTime zone: ${zone.name}`;
  const note = OUTPUT_EXTENSION === 'fit' ? ''
    : `\n\nThe output is FIT files named .${OUTPUT_EXTENSION} so that iOS lets you select them in Garmin Connect web.`;

  // Any context: a settings bookmark is unusable in the share sheet, where
  // "folder" is then null and you are asked where to save (see step 4 above).
  const folder = saveFolder();
  let saved = null;
  if (folder) {
    try {
      saved = saveToFolder(folder, outputs);
    } catch (err) {
      // e.g. the bookmark is stale: fall through to the save dialog
      console.log(`Could not save to the "${SAVE_FOLDER_BOOKMARK}" bookmark (${err && err.message}); asking where to save`);
    }
  }
  if (saved) {
    if (incrementalFolder) {
      for (const out of outputs) updateIncrementalState(incrementalState, out.category, out.maxUtcMs);
      saveIncrementalState(incrementalFolder, incrementalState);
    }
    await renameProcessedCsv(sourceCsvPath);
    await finish(title, `${info}\n\nSaved to "${SAVE_FOLDER_BOOKMARK}":\n${saved.join('\n')}${note}`);
    return;
  }

  if (SHOW_DIAGNOSTICS) {
    await showMessage(
      title,
      `${info}\n\nNo usable "${SAVE_FOLDER_BOOKMARK}" bookmark here: next you are asked where to save ` +
        `${outputs.length === 1 ? 'the file' : 'each file'}.` +
        (runsInApp()
          ? `\nTip: a Scriptable file bookmark named "${SAVE_FOLDER_BOOKMARK}" saves them without asking.`
          : `\nFrom the share sheet this is currently unavoidable: a bookmark made in Scriptable's settings only works inside the app, and Shortcuts' "Create File Bookmark" action bookmarks a single file, not a folder.`) +
        note,
    );
  }
  const savedNames = [];
  const savedOutputs = [];
  for (const out of outputs) {
    const name = `${out.baseName}.${OUTPUT_EXTENSION}`;
    try {
      const destination = await DocumentPicker.exportData(Data.fromBytes(out.bytes), name);
      // an empty list means nothing was saved; anything else counts as saved
      if (!(Array.isArray(destination) && destination.length === 0)) {
        savedNames.push(name);
        savedOutputs.push(out);
      }
    } catch (err) {
      console.log(`Not saved: ${name} (${err && err.message})`);
    }
  }
  if (savedNames.length === 0) {
    await showMessage(title, 'Nothing was saved.');
  } else {
    if (incrementalFolder) {
      for (const out of savedOutputs) updateIncrementalState(incrementalState, out.category, out.maxUtcMs);
      saveIncrementalState(incrementalFolder, incrementalState);
    }
    await renameProcessedCsv(sourceCsvPath);
    await finish(title, `Saved ${savedNames.length} file(s):\n${savedNames.map((n) => `\u2022 ${n}`).join('\n')}`);
  }
}

main()
  .catch(async (err) => {
    const message = err && err.message ? err.message : String(err);
    console.log(`Error: ${message}`);
    await showMessage('Beurer to FIT: error', message);
  })
  .then(() => Script.complete());
