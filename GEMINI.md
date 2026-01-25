## Overview
This project aims to build a database of nonprofits. It is a Node.js data pipeline. Its primary purpose is to orchestrate a structured ETL process—automating the downloading, cleaning, and processing of raw datasets—while leveraging a local SQLite database for persistent storage and querying.

## Prerequisites
* Use node.js v22 and don't worry about backwards compatibility.

## Coding Standards

### Prioritize Debuggability
We want this application to be easy to debug and troubleshoot.

* If any unexpected conditions occur, we want an immediate exception with a backtrace. Avoid catching exceptions.
* Actively test for unexpected conditions and throw exceptions when they occur. i.e. assert.
* Don't worry about friendly user messages.

### No Logging
Don't add any logging unless instructed to do so.

### Start by putting logic in Script entry points
Put as much logic as possible into executable script entry points. Use helper & utility functions only when they can be used unchanged, or when the change can be made without adding conditionals, e.g. they are applicable to all users of the helper. Only extract common code into reusable modules when there is significant overlap between scripts and there are enough examples to warrant extracting the logic.

### Hard Coding is Okay
It is okay to hard-code values in code. The only time that this isn't okay is if there are production and non-production environments, and we need specific values to differ.

## Project Structure

config/                 # Configuration settings
docs/                   # Documentation
└── database_schema.md  # Detailed database table and column definitions
data/                   # Data storage (usually .gitignored)
├── raw/                # Temporary download location for raw files
└── app.db              # Your SQLite3 database file
scripts/                # The actual executable entry points
src/                    # Reusable code modules
├── db/                 # Database connection and models
│   ├── index.js        # DB connection setup
│   └── schema.sql      # Database initialization SQL
└── utils/              # Helpers (logging, date formatting)
tests/
└── integration/        # Integration tests
.env                    # Secrets (API keys) - DO NOT COMMIT
.gitignore
package.json
README.md