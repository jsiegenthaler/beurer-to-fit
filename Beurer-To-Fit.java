/*
 * Beurer-To-Fit.java
 *
 * Version:  1.0.1
 * Created:  2026-12-19
 *
 * Java port of beurer-to-fit.js. Converts a "beurer HealthManager Pro"
 * export (CSV) with measurements from Beurer devices (body composition
 * scale, blood pressure monitor) into FIT files for Garmin Connect
 * (Garmin Connect web > Import Data), keeping the exact measurement date
 * and time. One FIT file per category in the export:
 *
 *   Weight          -> <export name>_Weight.fit            (scale)
 *                      weight, BMI, body fat, body water, muscle, bone,
 *                      metabolic age
 *   Blood pressure  -> <export name>_Blood_Pressure.fit    (BP monitor)
 *                      systolic, diastolic, MAP, pulse, irregular heartbeat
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
 * Runs on Java 8 or newer. No libraries needed.
 *
 * Usage (ready-made jar, works with any Java 8+ runtime):
 *   java -jar beurer-to-fit.jar <export.csv> [output-folder] [--tz <zone>]
 *
 * Usage (from source, needs a Java 11+ JDK, no separate compile step):
 *   java Beurer-To-Fit.java <export.csv> [output-folder] [--tz <zone>]
 *
 * Build the jar yourself (needs a JDK):
 *   javac Beurer-To-Fit.java
 *   jar cfe beurer-to-fit.jar BeurerToFit *.class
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
 * as local time of the computer running the tool; use --tz if the
 * measurements were taken in another zone (e.g. --tz Europe/London).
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
 */

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class BeurerToFit {

    static final String VERSION = "1.0.1";

    // -----------------------------------------------------------------------
    // FIT constants (from the Garmin FIT SDK profile)
    // -----------------------------------------------------------------------

    /** FIT timestamps count seconds since 1989-12-31 00:00:00 UTC, not 1970. */
    static final long FIT_EPOCH_SECONDS = 631_065_600L;

    // Base type codes used in definition messages.
    static final int ENUM = 0x00;
    static final int UINT8 = 0x02;
    static final int UINT16 = 0x84;
    static final int UINT32 = 0x86;
    static final int UINT32Z = 0x8c;

    // Global message numbers.
    static final int MESG_FILE_ID = 0;
    static final int MESG_WEIGHT_SCALE = 30;
    static final int MESG_FILE_CREATOR = 49;
    static final int MESG_BLOOD_PRESSURE = 51;

    static final int FILE_TYPE_WEIGHT = 9;
    static final int FILE_TYPE_BLOOD_PRESSURE = 14;
    static final int MANUFACTURER_DEVELOPMENT = 255;
    static final int HEART_RATE_TYPE_NORMAL = 0;
    static final int HEART_RATE_TYPE_IRREGULAR = 1;
    static final int BP_STATUS_NO_ERROR = 0;

    /** One field of a message: field number, size in bytes, base type, scale. */
    static final class Field {
        final int num, size, type, scale;
        Field(int num, int size, int type, int scale) {
            this.num = num; this.size = size; this.type = type; this.scale = scale;
        }
        /** FIT's "no value" marker for this field's size. */
        long invalid() { return size == 1 ? 0xFFL : 0xFFFFL; }
    }

    // Each message is defined once and reused for every row, so the file
    // stays small no matter how many measurements it contains.
    // Values are written in exactly this order.
    static final Field[] FILE_ID_FIELDS = {
        new Field(0, 1, ENUM, 1),     // type
        new Field(1, 2, UINT16, 1),   // manufacturer
        new Field(2, 2, UINT16, 1),   // product
        new Field(3, 4, UINT32Z, 1),  // serial_number
        new Field(4, 4, UINT32, 1),   // time_created
    };

    static final Field[] FILE_CREATOR_FIELDS = {
        new Field(0, 2, UINT16, 1),   // software_version
    };

    // scale = FIT stores value * scale as an integer (82.35 kg -> 8235).
    static final Field TIMESTAMP     = new Field(253, 4, UINT32, 1);

    static final Field WEIGHT        = new Field(0, 2, UINT16, 100);  // kg
    static final Field PERCENT_FAT   = new Field(1, 2, UINT16, 100);  // %
    static final Field HYDRATION     = new Field(2, 2, UINT16, 100);  // %
    static final Field BONE_MASS     = new Field(4, 2, UINT16, 100);  // kg
    static final Field MUSCLE_MASS   = new Field(5, 2, UINT16, 100);  // kg
    static final Field METABOLIC_AGE = new Field(10, 1, UINT8, 1);    // years
    static final Field BMI           = new Field(13, 2, UINT16, 10);  // kg/m²

    static final Field[] WEIGHT_SCALE_FIELDS = {
        TIMESTAMP, WEIGHT, PERCENT_FAT, HYDRATION, BONE_MASS, MUSCLE_MASS, METABOLIC_AGE, BMI,
    };

    static final Field SYSTOLIC        = new Field(0, 2, UINT16, 1);  // mmHg
    static final Field DIASTOLIC       = new Field(1, 2, UINT16, 1);  // mmHg
    static final Field MEAN_ARTERIAL   = new Field(2, 2, UINT16, 1);  // mmHg
    static final Field HEART_RATE      = new Field(6, 1, UINT8, 1);   // bpm
    static final Field HEART_RATE_TYPE = new Field(7, 1, ENUM, 1);    // 0 normal, 1 irregular
    static final Field BP_STATUS       = new Field(8, 1, ENUM, 1);    // 0 no error

    static final Field[] BLOOD_PRESSURE_FIELDS = {
        TIMESTAMP, SYSTOLIC, DIASTOLIC, MEAN_ARTERIAL, HEART_RATE, HEART_RATE_TYPE, BP_STATUS,
    };

    // -----------------------------------------------------------------------
    // CRC (FIT uses a CRC-16 computed 4 bits at a time with this table)
    // -----------------------------------------------------------------------

    private static final int[] CRC_TABLE = {
        0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
        0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400,
    };

    static int fitCrc(byte[] data, int from, int to, int crc) {
        for (int i = from; i < to; i++) {
            int b = data[i] & 0xFF; // Java bytes are signed; & 0xFF makes 0..255
            int tmp = CRC_TABLE[crc & 0xF];
            crc = ((crc >> 4) & 0x0FFF) ^ tmp ^ CRC_TABLE[b & 0xF];
            tmp = CRC_TABLE[crc & 0xF];
            crc = ((crc >> 4) & 0x0FFF) ^ tmp ^ CRC_TABLE[(b >> 4) & 0xF];
        }
        return crc;
    }

    // -----------------------------------------------------------------------
    // Minimal FIT writer
    // -----------------------------------------------------------------------

    static final class FitWriter {
        private final ByteArrayOutputStream records = new ByteArrayOutputStream();
        private final Field[][] definitions = new Field[16][]; // by local number

        /** Definition message: tells the reader which fields follow. */
        void define(int localNum, int globalNum, Field[] fields) {
            records.write(0x40 | localNum); // 0x40 = "this is a definition"
            records.write(0);               // reserved
            records.write(0);               // architecture: 0 = little endian
            writeLE(globalNum, 2);
            records.write(fields.length);
            for (Field f : fields) {
                records.write(f.num);
                records.write(f.size);
                records.write(f.type);
            }
            definitions[localNum] = fields;
        }

        /** Data message: raw integer values, in the same order as the definition. */
        void write(int localNum, long... values) {
            Field[] fields = definitions[localNum];
            if (fields == null) throw new IllegalStateException("Local message " + localNum + " was never defined");
            if (values.length != fields.length) throw new IllegalArgumentException("Expected " + fields.length + " values");
            records.write(localNum);
            for (int i = 0; i < fields.length; i++) writeLE(values[i], fields[i].size);
        }

        private void writeLE(long value, int size) {
            for (int i = 0; i < size; i++) records.write((int) (value >>> (8 * i)) & 0xFF);
        }

        /** Builds header + records + file CRC into one byte array. */
        byte[] toBytes() {
            byte[] data = records.toByteArray();
            byte[] out = new byte[14 + data.length + 2];

            out[0] = 14;   // header size
            out[1] = 0x10; // protocol version 1.0
            putLE(out, 2, 2100, 2);          // profile version 21.00
            putLE(out, 4, data.length, 4);
            out[8] = '.'; out[9] = 'F'; out[10] = 'I'; out[11] = 'T';
            putLE(out, 12, fitCrc(out, 0, 12, 0), 2);

            System.arraycopy(data, 0, out, 14, data.length);
            putLE(out, 14 + data.length, fitCrc(out, 0, 14 + data.length, 0), 2);
            return out;
        }

        private static void putLE(byte[] buf, int offset, long value, int size) {
            for (int i = 0; i < size; i++) buf[offset + i] = (byte) (value >>> (8 * i));
        }
    }

    // -----------------------------------------------------------------------
    // Beurer CSV parsing
    // -----------------------------------------------------------------------

    static final Pattern DATE_RE = Pattern.compile("^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})$");       // 16.09.2026
    static final Pattern TIME_RE = Pattern.compile("^(\\d{1,2}):(\\d{2})(?::(\\d{2}))?$");        // 07:43
    static final Pattern HEIGHT_RE =
        Pattern.compile("^height\\s+(\\d+(?:[.,]\\d+)?)\\s*cm\\b", Pattern.CASE_INSENSITIVE);  // Height  180 cm
    static final Pattern YES_RE = Pattern.compile("^(yes|ja|oui|si|1|true)$", Pattern.CASE_INSENSITIVE);

    // Header name (lower case) -> our key, per table.
    static final Map<String, String> WEIGHT_COLUMNS = new HashMap<>();
    static final Map<String, String> BP_COLUMNS = new HashMap<>();
    static {
        String[][] weight = {
            {"date", "date"}, {"time", "time"}, {"kg", "weight"}, {"bmi", "bmi"}, {"body fat", "fat"},
            {"water", "water"}, {"muscles", "musclePercent"}, {"bone", "bone"}, {"metabolic age", "metabolicAge"},
        };
        String[][] bp = {
            {"date", "date"}, {"time", "time"}, {"sys", "sys"}, {"dia", "dia"}, {"pulse", "pulse"},
            {"map", "map"}, {"ihb", "ihb"}, {"hsd", "hsd"},
        };
        for (String[] kv : weight) WEIGHT_COLUMNS.put(kv[0], kv[1]);
        for (String[] kv : bp) BP_COLUMNS.put(kv[0], kv[1]);
    }

    /** Common part of every measurement. */
    abstract static class Measurement {
        int lineNo;
        LocalDateTime local;
        Instant utc;
        /** Values that make two rows "exact duplicates" (besides the time). */
        abstract String fingerprint();
    }

    static final class WeightRow extends Measurement {
        double weight;
        Double bmi, fat, water, musclePercent, muscleKg, bone, metabolicAge; // null = not measured
        String fingerprint() {
            return weight + "|" + bmi + "|" + fat + "|" + water + "|" + musclePercent + "|" + bone + "|" + metabolicAge;
        }
    }

    static final class BloodPressureRow extends Measurement {
        double sys, dia, map;
        Double pulse;           // null = not measured
        Integer heartRateType;  // null = unknown
        String fingerprint() {
            return sys + "|" + dia + "|" + map + "|" + pulse + "|" + heartRateType;
        }
    }

    /** One data row of a table, with access to cells by our key. */
    static final class TableRow {
        final int lineNo;
        final List<String> cells;
        final Map<String, Integer> idx;
        final LocalDateTime local;
        TableRow(int lineNo, List<String> cells, Map<String, Integer> idx, LocalDateTime local) {
            this.lineNo = lineNo; this.cells = cells; this.idx = idx; this.local = local;
        }
        String get(String key) {
            Integer i = idx.get(key);
            return (i != null && i < cells.size()) ? cells.get(i) : "";
        }
    }

    /** Returns the number, or null for empty / 0 / invalid ("not measured"). */
    static Double parseNumber(String text) {
        if (text == null || text.isEmpty()) return null;
        try {
            double n = Double.parseDouble(text.replace(',', '.')); // 82,4 or 82.4
            return (n > 0 && !Double.isInfinite(n)) ? n : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    static int group(Matcher m, int g) {
        String v = m.group(g);
        return v == null ? 0 : Integer.parseInt(v);
    }

    /** dd.mm.yyyy + hh:mm[:ss] -> LocalDateTime, or null if invalid (31.02., 25:00 ...). */
    static LocalDateTime parseDateTime(String dateText, String timeText) {
        Matcher d = DATE_RE.matcher(dateText);
        Matcher t = TIME_RE.matcher(timeText);
        if (!d.matches() || !t.matches()) return null;
        try {
            return LocalDateTime.of(group(d, 3), group(d, 2), group(d, 1), group(t, 1), group(t, 2), group(t, 3));
        } catch (DateTimeException e) {
            return null;
        }
    }

    /** Rounds to the given number of decimals (same results as the JS version). */
    static double round(double value, int decimals) {
        double f = Math.pow(10, decimals);
        return Math.round(value * f) / f;
    }

    /**
     * Splits one CSV line into cells. Cells may or may not be quoted, so a
     * comment like "a;b" in quotes stays one cell. "" = a literal quote.
     * Returns null if a quote is never closed.
     */
    static List<String> splitCsvLine(String line, char delimiter) {
        List<String> cells = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (inQuotes) {
                if (ch == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') { cell.append('"'); i++; }
                else if (ch == '"') inQuotes = false;
                else cell.append(ch);
            } else if (ch == '"' && cell.toString().trim().isEmpty()) {
                inQuotes = true;
                cell.setLength(0); // drop spaces before an opening quote
            } else if (ch == delimiter) {
                cells.add(cell.toString().trim());
                cell.setLength(0);
            } else {
                cell.append(ch);
            }
        }
        if (inQuotes) return null;
        cells.add(cell.toString().trim());
        return cells;
    }

    /** Index of the header row: first cell "Date" and all `mustHave` names present, or -1. */
    static int findHeader(String[] lines, String... mustHave) {
        for (int i = 0; i < lines.length; i++) {
            List<String> cells = new ArrayList<>();
            for (String c : lines[i].split(";", -1)) cells.add(c.trim().toLowerCase(Locale.ROOT));
            if (!cells.get(0).equals("date")) continue;
            boolean all = true;
            for (String name : mustHave) if (!cells.contains(name)) { all = false; break; }
            if (all) return i;
        }
        return -1;
    }

    /** Reads the data rows of one table; it ends at the first line whose first cell is not a date. */
    static List<TableRow> readTable(String[] lines, int headerIndex, Map<String, String> columnMap, String... required) {
        List<String> header = splitCsvLine(lines[headerIndex], ';');
        if (header == null) throw new IllegalArgumentException("Line " + (headerIndex + 1) + ": unclosed quote");
        Map<String, Integer> idx = new HashMap<>();
        for (int i = 0; i < header.size(); i++) {
            String key = columnMap.get(header.get(i).toLowerCase(Locale.ROOT));
            if (key != null && !idx.containsKey(key)) idx.put(key, i);
        }
        for (String key : required) {
            if (!idx.containsKey(key)) {
                throw new IllegalArgumentException("Line " + (headerIndex + 1) + ": column for \"" + key + "\" not found");
            }
        }

        List<TableRow> rows = new ArrayList<>();
        for (int i = headerIndex + 1; i < lines.length; i++) {
            String line = lines[i].trim();
            String firstCell = line.split(";", -1)[0].replace("\"", "").trim();
            if (!DATE_RE.matcher(firstCell).matches()) break; // end of table
            int lineNo = i + 1;

            List<String> cells = splitCsvLine(line, ';');
            if (cells == null) throw new IllegalArgumentException("Line " + lineNo + ": unclosed quote");
            TableRow partial = new TableRow(lineNo, cells, idx, null);
            LocalDateTime local = parseDateTime(partial.get("date"), partial.get("time"));
            if (local == null) {
                throw new IllegalArgumentException("Line " + lineNo + ": invalid date/time \""
                    + partial.get("date") + " " + partial.get("time") + "\"");
            }
            rows.add(new TableRow(lineNo, cells, idx, local));
        }
        return rows;
    }

    static List<WeightRow> parseWeightRows(List<TableRow> tableRows, Double heightM) {
        List<WeightRow> rows = new ArrayList<>();
        for (TableRow t : tableRows) {
            Double weight = parseNumber(t.get("weight"));
            if (weight == null) {
                throw new IllegalArgumentException("Line " + t.lineNo + ": invalid weight \"" + t.get("weight") + "\"");
            }
            WeightRow r = new WeightRow();
            r.lineNo = t.lineNo;
            r.local = t.local;
            r.weight = weight;
            r.bmi = parseNumber(t.get("bmi"));
            if (r.bmi == null && heightM != null) r.bmi = round(weight / (heightM * heightM), 1);
            r.fat = parseNumber(t.get("fat"));
            r.water = parseNumber(t.get("water"));
            r.musclePercent = parseNumber(t.get("musclePercent"));
            // FIT wants muscle mass in kg; Beurer gives % of body weight.
            r.muscleKg = r.musclePercent == null ? null : Math.round(weight * r.musclePercent) / 100.0;
            r.bone = parseNumber(t.get("bone"));
            r.metabolicAge = parseNumber(t.get("metabolicAge"));
            rows.add(r);
        }
        return rows;
    }

    static List<BloodPressureRow> parseBloodPressureRows(List<TableRow> tableRows) {
        List<BloodPressureRow> rows = new ArrayList<>();
        for (TableRow t : tableRows) {
            Double sys = parseNumber(t.get("sys"));
            Double dia = parseNumber(t.get("dia"));
            if (sys == null) throw new IllegalArgumentException("Line " + t.lineNo + ": invalid systolic value \"" + t.get("sys") + "\"");
            if (dia == null) throw new IllegalArgumentException("Line " + t.lineNo + ": invalid diastolic value \"" + t.get("dia") + "\"");

            BloodPressureRow r = new BloodPressureRow();
            r.lineNo = t.lineNo;
            r.local = t.local;
            r.sys = sys;
            r.dia = dia;
            // FIT stores MAP in whole mmHg; Beurer gives e.g. 90.3.
            Double map = parseNumber(t.get("map"));
            r.map = map != null ? map : round((sys + 2 * dia) / 3, 1);
            r.pulse = parseNumber(t.get("pulse"));

            String ihb = t.get("ihb"), hsd = t.get("hsd");
            if (YES_RE.matcher(ihb).matches() || YES_RE.matcher(hsd).matches()) r.heartRateType = HEART_RATE_TYPE_IRREGULAR;
            else if (!ihb.isEmpty() || !hsd.isEmpty()) r.heartRateType = HEART_RATE_TYPE_NORMAL;
            else r.heartRateType = null; // unknown if neither column has a value
            rows.add(r);
        }
        return rows;
    }

    /** Both tables of the export; a missing table is null. */
    static final class Tables {
        List<WeightRow> weight;
        List<BloodPressureRow> bloodPressure;
    }

    static Tables parseBeurerCsv(String content) {
        // Remove a UTF-8 "byte order mark". Read as ISO-8859-1 it shows up
        // as the 3 characters "ï»¿".
        if (content.startsWith("\u00EF\u00BB\u00BF")) content = content.substring(3);
        else if (content.startsWith("\uFEFF")) content = content.substring(1);

        String[] lines = content.split("\r?\n", -1);

        // Height from the "User details" block (used for BMI if BMI is empty).
        Double heightM = null;
        for (String line : lines) {
            Matcher m = HEIGHT_RE.matcher(line.trim());
            if (m.find()) { heightM = Double.parseDouble(m.group(1).replace(',', '.')) / 100; break; }
        }

        int weightHeader = findHeader(lines, "kg");
        int bpHeader = findHeader(lines, "sys", "dia");
        if (weightHeader == -1 && bpHeader == -1) {
            throw new IllegalArgumentException("No weight or blood pressure table found in the export");
        }

        Tables tables = new Tables();
        if (weightHeader != -1) {
            tables.weight = parseWeightRows(readTable(lines, weightHeader, WEIGHT_COLUMNS, "date", "time", "weight"), heightM);
        }
        if (bpHeader != -1) {
            tables.bloodPressure = parseBloodPressureRows(readTable(lines, bpHeader, BP_COLUMNS, "date", "time", "sys", "dia"));
        }
        return tables;
    }

    // -----------------------------------------------------------------------
    // Main
    // -----------------------------------------------------------------------

    static long toFitTimestamp(Instant instant) {
        return instant.getEpochSecond() - FIT_EPOCH_SECONDS;
    }

    /** value * scale as an integer, or FIT's "invalid" marker when missing/too big. */
    static long encode(Number value, Field field) {
        if (value == null) return field.invalid();
        long raw = Math.round(value.doubleValue() * field.scale);
        return (raw >= 0 && raw < field.invalid()) ? raw : field.invalid();
    }

    /** 82.0 -> "82", 82.30 -> "82.3", null -> "-" (same output as the JS version). */
    static String show(Double value, String unit) {
        return value == null ? "-" : BigDecimal.valueOf(value).stripTrailingZeros().toPlainString() + unit;
    }

    /**
     * Converts local times to UTC, sorts, drops exact duplicates (same time
     * and values) and prints what is skipped.
     */
    static <T extends Measurement> List<T> prepare(List<T> rows, ZoneId zone) {
        // java.time handles summer/winter time; in the repeated autumn hour
        // it picks the earlier (summer time) moment.
        for (T r : rows) r.utc = r.local.atZone(zone).toInstant();
        List<T> sorted = new ArrayList<>(rows);
        sorted.sort((a, b) -> {
            int c = a.utc.compareTo(b.utc);
            return c != 0 ? c : Integer.compare(a.lineNo, b.lineNo);
        });

        Map<String, Integer> seen = new HashMap<>(); // fingerprint -> first line number
        List<T> result = new ArrayList<>();
        for (T r : sorted) {
            String key = r.utc + "|" + r.fingerprint();
            Integer first = seen.get(key);
            if (first != null) {
                System.out.println("  line " + r.lineNo + ": duplicate of line " + first + ", skipped");
                continue;
            }
            seen.put(key, r.lineNo);
            result.add(r);
        }
        return result;
    }

    /** Starts a FIT file: file_id, file_creator, and the definition of local message 2. */
    static FitWriter startFit(int fileType, int globalMesg, Field[] fields) {
        FitWriter fit = new FitWriter();
        fit.define(0, MESG_FILE_ID, FILE_ID_FIELDS);
        fit.write(0, fileType, MANUFACTURER_DEVELOPMENT, 1, 1, toFitTimestamp(Instant.now()));
        fit.define(1, MESG_FILE_CREATOR, FILE_CREATOR_FIELDS);
        fit.write(1, 100);
        fit.define(2, globalMesg, fields);
        return fit;
    }

    static final String USAGE = String.join(System.lineSeparator(),
        "beurer-to-fit " + VERSION,
        "Converts a beurer HealthManager Pro export (CSV) into FIT files for Garmin",
        "Connect (Garmin Connect web > Import Data), keeping the exact measurement time.",
        "One file per category in the export:",
        "  <export name>_Weight.fit           weight, BMI, fat, water, muscle, bone, ...",
        "  <export name>_Blood_Pressure.fit   systolic, diastolic, MAP, pulse",
        "",
        "Usage:",
        "  java -jar beurer-to-fit.jar <export.csv> [output-folder] [--tz <IANA zone>]",
        "",
        "Arguments:",
        "  export.csv      CSV exported from HealthManager Pro, unchanged (required)",
        "  output-folder   Where to write the FIT files (default: same folder as the CSV)",
        "  --tz <zone>     Time zone of the measurement times, e.g. Europe/Berlin",
        "                  (default: this computer's time zone)",
        "  --help, -h      Show this help",
        "  --version       Show the version",
        "",
        "Examples:",
        "  java -jar beurer-to-fit.jar HealthManager_Pro_Export.csv",
        "  java -jar beurer-to-fit.jar HealthManager_Pro_Export.csv C:\\Temp\\fit",
        "",
        "Export in the app: Menu > Export data > choose period > categories \"Weight\"",
        "and/or \"Blood pressure\" > Format CSV > Share.",
        "Details: see the comment at the top of Beurer-To-Fit.java.");

    /** Thrown for user mistakes: printed as "Error: ..." without a stack trace. */
    static final class UserError extends RuntimeException {
        private static final long serialVersionUID = 1L;
        UserError(String message) { super(message); }
    }

    static int run(String[] argv) throws IOException {
        String tz = null; // null = this computer's time zone
        boolean help = false, version = false;
        List<String> files = new ArrayList<>();

        for (int i = 0; i < argv.length; i++) {
            String arg = argv[i];
            if (arg.equals("--help") || arg.equals("-h")) help = true;
            else if (arg.equals("--version")) version = true;
            else if (arg.equals("--tz")) {
                if (i + 1 >= argv.length) throw new UserError("--tz needs a time zone, e.g. --tz Europe/Berlin");
                tz = argv[++i];
            } else if (arg.startsWith("-")) throw new UserError("Unknown option \"" + arg + "\" (see --help)");
            else files.add(arg);
        }

        if (version) {
            System.out.println(VERSION);
            return 0;
        }
        if (help || files.isEmpty()) {
            (help ? System.out : System.err).println(USAGE);
            return help ? 0 : 1;
        }
        if (files.size() > 2) throw new UserError("Too many arguments (see --help)");

        Path input = Paths.get(files.get(0));
        if (!Files.isRegularFile(input)) throw new UserError("Input file not found: " + input);

        Path outputDir;
        if (files.size() > 1) outputDir = Paths.get(files.get(1));
        else outputDir = input.getParent() != null ? input.getParent() : Paths.get("");
        if (!Files.isDirectory(outputDir.toString().isEmpty() ? Paths.get(".") : outputDir)) {
            throw new UserError("Output folder not found: " + outputDir);
        }
        String name = input.getFileName().toString();
        int dot = name.lastIndexOf('.');
        String baseName = dot > 0 ? name.substring(0, dot) : name;

        ZoneId zone;
        try {
            // No --tz: use this computer's time zone.
            zone = tz == null ? ZoneId.systemDefault() : ZoneId.of(tz);
        } catch (DateTimeException e) {
            throw new UserError("Invalid time zone specified: " + tz);
        }
        System.out.println("Time zone: " + zone.getId());

        // ISO-8859-1 reads any byte safely; the values we need are plain ASCII.
        String content = new String(Files.readAllBytes(input), StandardCharsets.ISO_8859_1);

        Tables tables;
        try {
            tables = parseBeurerCsv(content);
        } catch (IllegalArgumentException e) {
            throw new UserError(e.getMessage());
        }
        int written = 0;

        if (tables.weight != null) {
            System.out.println("Weight:");
            List<WeightRow> rows = prepare(tables.weight, zone);
            FitWriter fit = startFit(FILE_TYPE_WEIGHT, MESG_WEIGHT_SCALE, WEIGHT_SCALE_FIELDS);
            for (WeightRow m : rows) {
                // Same order as WEIGHT_SCALE_FIELDS.
                fit.write(2,
                    toFitTimestamp(m.utc),
                    encode(m.weight, WEIGHT),
                    encode(m.fat, PERCENT_FAT),
                    encode(m.water, HYDRATION),
                    encode(m.bone, BONE_MASS),
                    encode(m.muscleKg, MUSCLE_MASS),
                    encode(m.metabolicAge, METABOLIC_AGE),
                    encode(m.bmi, BMI));

                String muscle = m.muscleKg == null ? "-"
                    : show(m.muscleKg, " kg") + " (" + show(m.musclePercent, " %") + ")";
                System.out.println("  line " + m.lineNo + ": " + show(m.weight, " kg")
                    + ", bmi " + show(m.bmi, "") + ", fat " + show(m.fat, " %")
                    + ", water " + show(m.water, " %") + ", muscle " + muscle
                    + ", bone " + show(m.bone, " kg") + ", met.age " + show(m.metabolicAge, "")
                    + ", " + m.utc + " (UTC)");
            }
            written += writeFile(fit, rows.size(), outputDir.resolve(baseName + "_Weight.fit"), "weight");
        }

        if (tables.bloodPressure != null) {
            System.out.println("Blood pressure:");
            List<BloodPressureRow> rows = prepare(tables.bloodPressure, zone);
            FitWriter fit = startFit(FILE_TYPE_BLOOD_PRESSURE, MESG_BLOOD_PRESSURE, BLOOD_PRESSURE_FIELDS);
            for (BloodPressureRow m : rows) {
                // Same order as BLOOD_PRESSURE_FIELDS.
                fit.write(2,
                    toFitTimestamp(m.utc),
                    encode(m.sys, SYSTOLIC),
                    encode(m.dia, DIASTOLIC),
                    encode(m.map, MEAN_ARTERIAL),
                    encode(m.pulse, HEART_RATE),
                    encode(m.heartRateType, HEART_RATE_TYPE),
                    encode(BP_STATUS_NO_ERROR, BP_STATUS));

                String rhythm = m.heartRateType == null ? "-"
                    : m.heartRateType == HEART_RATE_TYPE_IRREGULAR ? "irregular" : "regular";
                System.out.println("  line " + m.lineNo + ": " + show(m.sys, "") + "/" + show(m.dia, "")
                    + " mmHg, MAP " + Math.round(m.map) + ", pulse " + show(m.pulse, "")
                    + ", rhythm " + rhythm + ", " + m.utc + " (UTC)");
            }
            written += writeFile(fit, rows.size(), outputDir.resolve(baseName + "_Blood_Pressure.fit"), "blood pressure");
        }

        if (written == 0) throw new UserError("No measurements found, no FIT file written");
        return 0;
    }

    /** Writes the file if it has measurements; returns 1 if written, else 0. */
    static int writeFile(FitWriter fit, int count, Path out, String tableName) throws IOException {
        if (count == 0) {
            System.out.println("  No measurements in the " + tableName + " table, no file written");
            return 0;
        }
        Files.write(out, fit.toBytes());
        System.out.println("  Wrote " + count + " measurement(s) to " + out);
        return 1;
    }

    public static void main(String[] args) {
        int exitCode;
        try {
            exitCode = run(args);
        } catch (UserError e) {
            System.err.println("Error: " + e.getMessage());
            exitCode = 1;
        } catch (IOException e) {
            System.err.println("Error: " + e);
            exitCode = 1;
        }
        System.exit(exitCode);
    }
}
