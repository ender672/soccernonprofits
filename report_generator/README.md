# Report Generator

This module generates a static HTML report of soccer non-profits based on the data in the local database.

## Usage

To generate the summary report (index and CSV):
```bash
node report_generator/generate_summary.js
```
Or via npm:
```bash
npm run report:generate_summary
```

To generate the detail pages for each non-profit:
```bash
node report_generator/generate_detail_pages.js
```
Or via npm:
```bash
npm run report:generate_details
```

The report will be generated in `report_generator/public/`.
- Main index: `report_generator/public/index.html`
- CSV export: `report_generator/public/soccer_nonprofits.csv`
- Detail pages: `report_generator/public/details/`

## Contents

The current report includes:
- List of soccer-related non-profits.
- Basic information: EIN, Name, City, State, Income, and Assets.
- Detailed financial history and compensation data for each organization.
