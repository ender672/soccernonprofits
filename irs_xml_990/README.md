# IRS 990 XML Data Module

This module handles the downloading, parsing, and storage of IRS Form 990 XML data.
It operates as an autonomous unit within the pipeline.

## Structure

*   `download.js`: Downloads the raw XML ZIP files and the index CSV from the IRS website for the configured year (default 2024).
*   `load.js`: Parses the downloaded XML files and extracts financial and compensation data into the database.
*   `schema.sql`: Defines the database tables (`irs_990_financials`, `irs_990_compensation`) used by this module.

## Usage

### 1. Download Data
Run the download script to fetch the raw data into `data/raw/{YEAR}_990`. You can optionally specify the year (default is 2024).

```bash
node irs_xml_990/download.js [YEAR]
# Example: node irs_xml_990/download.js 2025
```

### 2. Load Data
Run the load script to process the XML files and populate the database.
Note: Currently, this script filters for organizations present in the `soccer_nonprofits` table.

```bash
node irs_xml_990/load.js [YEAR]
# Example: node irs_xml_990/load.js 2025
```

## Data Sources
*   IRS 990 XML Data: https://www.irs.gov/charities-non-profits/form-990-series-downloads
