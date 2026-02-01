# Gemini Instructions

## Prerequisites
* Use node.js v22 and don't worry about backwards compatibility.

## SQLite3 Database
The sqlite3 database is located in data/app.db

## Coding Standards

### Each Feature is its own Vertical Slice
Every feature of this application has its own directory. Inside, it has its own table schemas, raw data fetching, and data processing scripts. A feature should not modify data in tables that belong to other features, though it may read data from tables that belong to other features.

### Prioritize Debuggability
Make the application easy to debug and troubleshoot.

* If any unexpected conditions occur, throw an immediate exception with a backtrace. Don't catch exceptions.
* Actively test for unexpected conditions at runtime and throw exceptions when they occur. i.e. assert.
* Don't worry about friendly user messages.

### No Logging
Don't add logging. Output should be reserved for exceptions only.

### Hard Coding is Okay
It is okay to hard-code values in code. The only time that this isn't okay is if there are production and non-production environments, and we need specific values to differ.

### Idempotency
Make sure that scripts can be re-run after crashing, or re-run multiple times, and that the data will still be correct.
