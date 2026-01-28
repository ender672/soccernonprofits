# Soccer Nonprofits Data Pipeline Runbook

This document describes how to run the full data pipeline to generate the `soccer_nonprofits` database.

## Prerequisites

1.  **Node.js**: Ensure Node.js v22 or later is installed.
2.  **System Utilities**: 
    *   `pdftotext`: Required for parsing the IRS EO Info PDF.
        *   **Linux (Debian/Ubuntu)**: `sudo apt-get install poppler-utils`
        *   **macOS**: `brew install poppler`
        *   **Windows**: Install [Xpdf](http://www.xpdfreader.com/download.html) or Poppler binaries and ensure they are in your PATH.

## Pipeline Steps

The pipeline consists of several scripts located in the `scripts/` directory. They should be run in the following order.

### 1. Initialize Database

Sets up the SQLite database schema.

```bash
node scripts/init_db.js
```

**Output**: Creates `data/app.db`.

### 2. Process IRS Exempt Organizations Data

Downloads and loads the main dataset of California exempt organizations.

**Step 2a: Download Data**
Downloads `eo1.csv`...`eo4.csv` from the IRS website.

```bash
node irs_bmf/download.js
```

**Step 2b: Load Data**
Parses the CSV and populates the `irs_eo_bmf` table.

```bash
node irs_bmf/load.js
```

**Step 2c: Normalize Activities**
Populates the `organization_activity` table from `irs_eo_bmf`.

```bash
node irs_bmf/normalize_activities.js
```

### 3. Process IRS Reference Data

Downloads and parses the "EO Info" PDF to create lookup tables for codes (NTEE, Affiliation, etc.).

**Step 3a: Download PDF**
Downloads `eo-info.pdf`.

```bash
node irs_eo_info/download.js
```

**Step 3b: Import Reference Codes**
Converts the PDF to text and parses it into various lookup tables (`eo_ntee`, `eo_activity`, etc.).

```bash
node irs_eo_info/load.js
```
*Note: This step requires `pdftotext`.*

### 4. Identify Soccer Nonprofits

Filters the main dataset for soccer-related organizations based on name keywords and NTEE codes.

```bash
node scripts/populate_soccer_nonprofits.js
```

### 5. Process Financial Data (Form 990 XML)

Downloads and loads detailed financial data from IRS Form 990 XML returns.

**Step 5a: Download Data**
Downloads the index and XML files for a specific year (defaults to 2024).

```bash
node irs_xml_990/download.js [YEAR]
```

**Step 5b: Load Data**
Parses the XML files and populates financial/compensation tables for organizations in the `soccer_nonprofits` list.

```bash
node irs_xml_990/load.js [YEAR]
```

## Full Pipeline Command

You can run the entire pipeline in sequence using the `npm` script:

```bash
npm run pipeline
```

Alternatively, you can run the individual scripts via npm:

1.  `npm run db:init`
2.  `npm run data:download`
3.  `npm run data:load`
4.  `npm run ref:download`
5.  `npm run ref:import`
6.  `npm run soccer:populate`
7.  `npm run data:990:download`
8.  `npm run data:990:load`

## Manual Execution (Direct Node Commands)

If you prefer running the scripts directly:

```bash
node scripts/init_db.js && \
node irs_bmf/download.js && \
node irs_bmf/load.js && \
node irs_bmf/normalize_activities.js && \
node irs_eo_info/download.js && \
node irs_eo_info/load.js && \
node scripts/populate_soccer_nonprofits.js && \
node irs_xml_990/download.js && \
node irs_xml_990/load.js
```

## Troubleshooting

*   **`Error: spawn pdftotext ENOENT`**: This means `pdftotext` is not installed or not in your PATH. Install `poppler-utils` (Linux) or `poppler` (macOS).
*   **Database Locked**: If a script fails with a database lock error, ensure no other processes (like a database viewer) are holding the SQLite file open.
*   **Download Failures**: If downloads fail, check your internet connection. The scripts will exit with an error code.
