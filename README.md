# beurer-to-fit

Convert a **beurer HealthManager Pro** CSV export (weight / body composition and blood pressure) into **FIT files** that you can import into **Garmin Connect** with the exact date **and time** of every measurement.

- **Weight file**: weight, BMI, body fat, body water, muscle, bone mass, metabolic age
- **Blood pressure file**: systolic, diastolic, mean arterial pressure, pulse, irregular heartbeat
- No dependencies, no installation, nothing is uploaded anywhere: the conversion runs entirely on your own device.
- Three equivalent versions: **Node.js**, **Java** (runs on Java 8 or newer) and **Scriptable** (iPhone / iPad).

> **Not affiliated.** This is an independent hobby project. It is not affiliated with, endorsed by or supported by Beurer GmbH or Garmin Ltd. "Beurer", "HealthManager Pro", "Garmin" and "Garmin Connect" are trademarks of their respective owners and are used here only to describe what the tool works with.
>
> **Not a medical device.** Values are passed on as Beurer exports them. Do not use this tool as a basis for medical decisions.

## Why

Garmin Connect's built-in CSV import for weight has no time-of-day column, so every imported measurement lands at midnight UTC. A FIT file carries the exact timestamp, and Garmin Connect's **Import Data** accepts it. HealthManager Pro can export all its measurements as CSV, but not as FIT. This tool bridges the two.

## Quick start

### 1. Export from the Beurer app

In **HealthManager Pro**: Open any measurement category e.g. **Weight**, scroll down and select **Show all measurements** > **Menu** (top right) > **Export** → choose the period using **Start date** and **End date** → choose the categories **Blood pressure** and/or **Weight** → selectthe format **CSV** and tap **Share**. Use the file exactly as the app writes it; do not edit it. Save the file, or open it using a suitable app in the Apple Share sheet (see below).

### 2. Convert

Pick one of the three versions, and provide it with the CSV file:

**Node.js** (needs Node.js 16 or newer; developed and tested with Node.js 22)

```
node beurer-to-fit.js examples/sample-export.csv
```

**Java** (needs Java 8 or newer; get `beurer-to-fit.jar` from the [Releases](../../releases) page, or see [Building the jar](#building-the-jar))

```
java -jar beurer-to-fit.jar examples/sample-export.csv
```

**Scriptable** (iPhone / iPad): see [Scriptable](#scriptable-iphone--ipad) below.

The FIT files are written next to the CSV (or into the folder you give as a second argument). One file is created per category found in the export:

| Category in the CSV | Output file                        |
| ------------------- | ---------------------------------- |
| Weight              | `<export name>_Weight.fit`         |
| Blood pressure      | `<export name>_Blood_Pressure.fit` |

A CSV with only one of the two categories works too, and then only that file is created. Example output (shortened):

```
Time zone: Europe/Berlin
Weight:
  line 15: 79.6 kg, bmi 24.6, fat 18.9 %, water 55 %, muscle 31.36 kg (39.4 %), bone 3.2 kg, met.age -, 2026-09-01T05:10:00Z (UTC)
  line 16: 79.2 kg, bmi 24.4, fat 18.7 %, water 55.2 %, muscle 31.36 kg (39.6 %), bone 3.2 kg, met.age -, 2026-09-03T05:05:00Z (UTC)
  ...
  Wrote 6 measurement(s) to examples/sample-export_Weight.fit
Blood pressure:
  line 27: 118/78 mmHg, MAP 91, pulse 64, rhythm regular, 2026-09-02T05:30:00Z (UTC)
  ...
  line 31: 127/84 mmHg, MAP 98, pulse 71, rhythm irregular, 2026-09-07T17:40:00Z (UTC)
  Wrote 5 measurement(s) to examples/sample-export_Blood_Pressure.fit
```

### 3. Import into Garmin Connect

Open Garmin Connect **on the web** → _Upload or Import Activity_ (the upload cloud icon) → "Import Data" → select the `.fit` file(s) → click the _Import Data_ button.

Garmin Connect will process the file and show _Import Complete_ once successful.

- After import, the data will immediately be visible in Garmin Connect Health Stats.
- **Avoid importing the same measurements twice.** Garmin Connect may then show duplicates. Export only the period since your last import, or delete the overlapping entries first.

## Command line options

```
node beurer-to-fit.js <export.csv> [output-folder] [--tz <zone>]
java -jar beurer-to-fit.jar <export.csv> [output-folder] [--tz <zone>]
```

| Argument        | Meaning                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------- |
| `export.csv`    | The Beurer export, unchanged (required)                                                       |
| `output-folder` | Where to write the FIT files (default: the folder of the CSV)                                 |
| `--tz <zone>`   | Time zone of the measurement times, e.g. `Europe/London` (default: this computer's time zone) |
| `--help`, `-h`  | Show help                                                                                     |
| `--version`     | Show the version                                                                              |

### Time zones

Beurer exports local times **without** a time zone, but FIT files store UTC. The tool reads the times as local time of the computer running it (or of `--tz`) and converts to UTC, taking summer/winter time into account. Garmin Connect then shows the measurement at the original local time.

Use `--tz` if the measurements were taken in a different zone than the one your computer is set to. In the one hour that happens twice when the clocks go back, the earlier (summer time) moment is used; a time inside the hour skipped when the clocks go forward is moved forward.

## What is converted

The tool reads the two **individual measurement tables** of the export ("Weight" and "Blood pressure"). Beurer's summary tables (_Whole day_, _Morning_, _Evening_) are ignored. Columns are found by their header name, so their order does not matter.

### Weight

| Beurer column              | Unit  | Written to FIT as | Notes                                                                     |
| -------------------------- | ----- | ----------------- | ------------------------------------------------------------------------- |
| Date, Time                 |       | timestamp         | `dd.mm.yyyy`, `hh:mm`                                                     |
| kg                         | kg    | weight            | required                                                                  |
| BMI                        | kg/m² | BMI               | if empty, calculated from the height in the export's "User details" block |
| Body fat                   | %     | body fat          |                                                                           |
| Water                      | %     | body water        |                                                                           |
| Muscles                    | %     | muscle mass       | **converted to kg**: weight × % / 100                                     |
| Bone                       | kg    | bone mass         |                                                                           |
| Metabolic age              | years | metabolic age     |                                                                           |
| Pulse, Comment, Medication |       | not written       | the FIT weight message has no field for them                              |

### Blood pressure

| Beurer column       | Unit   | Written to FIT as      | Notes                                                |
| ------------------- | ------ | ---------------------- | ---------------------------------------------------- |
| Date, Time          |        | timestamp              | as above                                             |
| Sys, Dia            | mmHg   | systolic, diastolic    | required                                             |
| Pulse               | bpm    | heart rate             |                                                      |
| MAP                 | mmHg   | mean arterial pressure | rounded to whole mmHg; if empty, (sys + 2 × dia) / 3 |
| IHB, HSD            | Yes/No | heart rhythm           | "Yes" in either column is stored as irregular        |
| Comment, Medication |        | not written            | the FIT blood pressure message has no text field     |

An empty cell or `0` means "not measured" and the value is left out. Decimals may use `.` or `,`. Exact duplicate rows (same time and same values, for example from a double sync) are written only once. UTF-8 (with or without BOM) and Windows "ANSI" files are both read.

## Scriptable (iPhone / iPad)

`beurer-to-fit.scriptable.js` does the same conversion inside the free [Scriptable](https://scriptable.app) app, so you can go straight from the Beurer app on your phone to FIT files.

1. Install Scriptable and tap **+**. Paste the contents of `beurer-to-fit.scriptable.js` and name the script.
2. Optional, to run it from the share sheet: in the script's settings turn on **Run in App** and, under _Share Sheet Inputs_, **File URLs**.
3. Export the CSV in HealthManager Pro and choose Scriptable in the share sheet, or run the script in Scriptable and pick the CSV in the Files app.
4. The script shows how many measurements it found and asks where to save each FIT file.

The time zone is a setting (`TIME_ZONE`) at the top of the script; `null` means the device's time zone. The Scriptable version produces the same FIT content as the Node.js version when both are given the same input and settings (only the file-creation time stored inside each FIT file differs).

## Limitations

- **Only the export layout seen so far is supported**: English app language, `;` as separator, dates as `dd.mm.yyyy`, 24-hour times, kilograms and centimetres, English column names. Beurer does not document the CSV layout. Exports made with other app languages or in other regions (for example the USA, which might use `mm/dd/yyyy` dates, 12-hour times or pounds) have not been seen. Such a file is **not silently misread**: the tool stops with an error that names the line, or reports that no table was found. If that happens, please open an issue (see below).
- Only weight and blood pressure are converted. Other categories in the export (activity, sleep, temperature, ...) are ignored.
- Muscle is converted from a percentage to kilograms. Beurer's "muscle" may not be measured the same way as the muscle mass of a Garmin scale, so trends are more meaningful than comparing the number to another device.
- Notes and medication cannot be transferred: the FIT format has no field for them.
- Garmin can change what its import accepts at any time. The FIT files use `manufacturer = 255` ("development"), the value intended for self-made files.

## Reporting an unsupported export

Please open an issue and include **only** the header row(s) of the table plus **one data row with the values changed**. Do **not** attach your real export: it contains your name, date of birth and all your measurements.

## Privacy

The tools read your CSV and write FIT files locally. They make no network connections and have no dependencies. The `.gitignore` in this repository excludes `*.csv` and `*.fit` (except `examples/sample-export.csv`) so that you do not commit your own health data by accident if you fork or modify the project.

## Building the jar

The jar is not committed; attach it to a GitHub Release instead. To build it you need a JDK (8 or newer):

```
javac -source 8 -target 8 BeurerToFit.java
jar cfe beurer-to-fit.jar BeurerToFit *.class
```

(A newer JDK prints a warning that source/target 8 is obsolete; that is harmless. The resulting jar runs on Java 8 and newer.)

With a JDK 11 or newer you can also skip the build and run the source directly:

```
java BeurerToFit.java examples/sample-export.csv
```

## Repository contents

| File                          | Purpose                                                    |
| ----------------------------- | ---------------------------------------------------------- |
| `beurer-to-fit.js`            | Node.js version                                            |
| `BeurerToFit.java`            | Java version (Java 8 or newer)                             |
| `beurer-to-fit.scriptable.js` | Scriptable (iOS / iPadOS) version                          |
| `examples/sample-export.csv`  | Invented sample export (fictional person) to try the tools |
| `LICENSE`                     | MIT license                                                |

The top of each source file documents the input format, the column mapping and all rules in detail. The three versions share the same logic; a fix in one has to be made in the others.

## License

[MIT](LICENSE)
