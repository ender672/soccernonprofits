# Report Generator

This module generates a static HTML report of soccer non-profits based on the data in the local database.

## Usage

To generate the report, run:

```bash
node report_generator/generate.js
```

The report will be generated as `report_generator/index.html`.

## Contents

The current report (`index.html`) includes:
- Top 200 soccer-related non-profits by income.
- Basic information: EIN, Name, City, State, NTEE code, Income, and Assets.
