# Soccer Nonprofits
This project builds a database of soccer nonprofits with financial data.

## Prerequisites
* Use node.js v22 and don't worry about backwards compatibility.

## Coding Standards

### Each Feature is its own Vertical Slice
Every feature of this application has its own directory. Inside, it has its own table schemas, raw data fetching, and data processing scripts. A feature should not modify data in tables that belong to other features, though it may read data from tables that belong to other features.

### Prioritize Debuggability
Make the application easy to debug and troubleshoot.

* If any unexpected conditions occur, thrown an immediate exception with a backtrace. Don't catch exceptions.
* Actively test for unexpected conditions at runtime and throw exceptions when they occur. i.e. assert.
* Don't worry about friendly user messages.

### No Logging
Don't add logging. Output should be reserved for exceptions only.

### Hard Coding is Okay
It is okay to hard-code values in code. The only time that this isn't okay is if there are production and non-production environments, and we need specific values to differ.

### Idempotency
Make sure that scripts can be re-run after crashing, or re-run multiple times, and that the data will still be correct.

## Project Structure

docs/                   # Documentation
└── database_schema.md  # Detailed database schema and column definitions
data/                   # Data storage (.gitignored)
├── raw/                # Temporary download location for raw files
└── app.db              # The SQLite3 database file
src/                    # Reusable code modules
├── db/                 # Database connection and models
│   └── index.js        # DB connection setup
└── utils/              # Helpers
.gitignore
package.json