# IRS 990 XML Data Module

This module handles the downloading, parsing, and storage of IRS Form 990 XML data.
It operates as an autonomous unit within the pipeline.

## Prerequisites

In addition to the Node.js dependencies listed in `package.json`, this module requires the following system utilities to be installed and available in your PATH:

*   `zip`: Used for repairing and repacking archive files.
*   `unzip`: Used for testing archive integrity and extracting files.

These are typically available on most Linux distributions (e.g., `sudo apt-get install zip unzip`) and macOS.

## Structure

*   `download.js`: Downloads the raw XML ZIP files and the index CSV from the IRS website for the configured year (default 2024).
*   `fix_zips.js`: Checks the integrity of downloaded ZIP files using `unzip`. Attempts to repair corrupted archives using `zip -FF`.
*   `repack_zips.js`: Checks if ZIP files are compatible with the streaming parser (`yauzl`). If not (e.g., using Deflate64 or incompatible compression), it repacks them using standard Deflate compression.
*   `parse_index.js`: Parses the index CSV and populates the `irs_990_index` table, filtering for soccer nonprofits.
*   `parse_xml.js`: Parses the downloaded XML files (based on entries in `irs_990_index`) and extracts financial and compensation data.
*   `load.js`: Legacy script that combines index parsing and XML loading.
*   `schema.sql`: Defines the database tables (`irs_990_financials`, `irs_990_compensation`, `irs_990_index`) used by this module.

## Usage

### 1. Download Data
Run the download script to fetch the raw data into `data/raw/{YEAR}_990`. You can optionally specify the year (default is 2024).

```bash
node irs_xml_990/download.js [YEAR]
# Example: node irs_xml_990/download.js 2025
```

### 2. Fix and Repack ZIPs (Recommended)
Before loading, it is highly recommended to run the fix and repack scripts to ensure all downloaded archives are valid and readable by the parser.

```bash
# Check for corruption and attempt repairs
node irs_xml_990/fix_zips.js [YEAR]

# Ensure compression method compatibility
node irs_xml_990/repack_zips.js [YEAR]
```

### 3. Parse Index
Populate the `irs_990_index` table with soccer-related organizations.

```bash
node irs_xml_990/parse_index.js [YEAR]
# Example: node irs_xml_990/parse_index.js 2025
```

### 4. Parse XML Data
Run the parse_xml script to process the XML files and populate the financials and compensation tables.

```bash
node irs_xml_990/parse_xml.js [YEAR] [--limit=N]
# Example: node irs_xml_990/parse_xml.js 2025
```

## Data Sources
*   IRS 990 XML Data: https://www.irs.gov/charities-non-profits/form-990-series-downloads
