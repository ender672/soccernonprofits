const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse');
const assert = require('assert');
const { db } = require('../src/db');

// Configuration
const args = process.argv.slice(2);
const yearArg = args.find(arg => !arg.startsWith('--'));
const YEAR = yearArg ? parseInt(yearArg) : 2024;

if (isNaN(YEAR)) {
  console.error('Invalid year provided.');
  process.exit(1);
}

const DATA_DIR = path.resolve(__dirname, `../data/raw/${YEAR}_990`);
const INDEX_FILE = path.join(DATA_DIR, `index_${YEAR}.csv`);

if (!fs.existsSync(INDEX_FILE)) {
  console.error(`Index file not found: ${INDEX_FILE}`);
  process.exit(1);
}

// Ensure schema is applied
const schemaPath = path.resolve(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

// Strict Validation Constants
const REQUIRED_COLUMNS = [
  'RETURN_ID', 'FILING_TYPE', 'EIN', 'TAX_PERIOD', 'SUB_DATE', 
  'TAXPAYER_NAME', 'RETURN_TYPE', 'DLN', 'OBJECT_ID'
];

async function main() {
  console.log('Loading soccer nonprofit EINs...');
  const soccerEins = new Set(db.prepare('SELECT ein FROM soccer_nonprofits').all().map(r => r.ein));
  console.log(`Targeting ${soccerEins.size} soccer nonprofits.`);

  console.log(`Processing index file: ${INDEX_FILE}`);
  
  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO irs_990_index 
    (return_id, filing_type, ein, tax_period, sub_date, taxpayer_name, return_type, dln, object_id, xml_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const parser = fs.createReadStream(INDEX_FILE).pipe(parse({
    columns: true,
    trim: true,
    skip_empty_lines: true
  }));

  let count = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 1000;

  const processBatch = db.transaction((records) => {
    for (const record of records) {
      insertStmt.run(
        record.RETURN_ID,
        record.FILING_TYPE,
        record.EIN,
        record.TAX_PERIOD,
        record.SUB_DATE,
        record.TAXPAYER_NAME,
        record.RETURN_TYPE,
        record.DLN,
        record.OBJECT_ID,
        record.XML_BATCH_ID || null
      );
    }
  });

  for await (const record of parser) {
    if (!soccerEins.has(record.EIN)) {
      skipped++;
      continue;
    }

    // 1. Assert Columns
    for (const col of REQUIRED_COLUMNS) {
        assert.ok(record[col] !== undefined, `Row ${count + 1}: Missing required column ${col}`);
    }

    // 2. Assert Data Types and Formats
    // RETURN_ID: Numeric string (if present)
    if (record.RETURN_ID !== '') {
        assert.match(record.RETURN_ID, /^\d+$/, `Row ${count + 1}: RETURN_ID should be numeric, got "${record.RETURN_ID}"`);
    }
    
    // FILING_TYPE: Non-empty string
    assert.ok(typeof record.FILING_TYPE === 'string' && record.FILING_TYPE.length > 0, `Row ${count + 1}: FILING_TYPE should be non-empty string`);

    // EIN: 9 digits
    assert.match(record.EIN, /^\d{9}$/, `Row ${count + 1}: EIN should be 9 digits, got "${record.EIN}"`);

    // TAX_PERIOD: YYYYMM (6 digits)
    assert.match(record.TAX_PERIOD, /^\d{6}$/, `Row ${count + 1}: TAX_PERIOD should be YYYYMM, got "${record.TAX_PERIOD}"`);

    // SUB_DATE: Numeric/Date string. Extract year if it's a date.
    let subDateYear = record.SUB_DATE;
    if (subDateYear.includes('/')) {
        // Handle M/D/YYYY ...
        const match = subDateYear.match(/\/(\d{4})(\s|$)/);
        if (match) {
            subDateYear = match[1];
        }
    }

    // Default nonsense years (like 9999) to the current processing YEAR
    if (subDateYear === '9999') {
        subDateYear = YEAR.toString();
    }

    assert.match(subDateYear, /^\d{4}$/, `Row ${count + 1}: SUB_DATE (year) should be 4 digits, got "${subDateYear}" from "${record.SUB_DATE}"`);
    record.SUB_DATE = subDateYear;

    // TAXPAYER_NAME: String
    assert.ok(typeof record.TAXPAYER_NAME === 'string', `Row ${count + 1}: TAXPAYER_NAME should be string`);

    // RETURN_TYPE: String (e.g. 990, 990EZ, 990PF)
    assert.ok(typeof record.RETURN_TYPE === 'string' && record.RETURN_TYPE.length > 0, `Row ${count + 1}: RETURN_TYPE should be non-empty string`);

    // DLN: Numeric string (usually 14 digits)
    assert.match(record.DLN, /^\d+$/, `Row ${count + 1}: DLN should be numeric, got "${record.DLN}"`);

    // OBJECT_ID: Numeric string (18 digits)
    assert.match(record.OBJECT_ID, /^\d+$/, `Row ${count + 1}: OBJECT_ID should be numeric, got "${record.OBJECT_ID}"`);

    // XML_BATCH_ID: String (optional)
    if (record.XML_BATCH_ID !== undefined) {
        assert.ok(typeof record.XML_BATCH_ID === 'string' && record.XML_BATCH_ID.length > 0, `Row ${count + 1}: XML_BATCH_ID should be non-empty string`);
    }

    batch.push(record);
    if (batch.length >= BATCH_SIZE) {
      processBatch(batch);
      count += batch.length;
      batch = [];
      if (count % 10000 === 0) console.log(`Processed ${count} records...`);
    }
  }

  if (batch.length > 0) {
    processBatch(batch);
    count += batch.length;
  }

  console.log(`Successfully processed ${count} soccer records into irs_990_index (skipped ${skipped} non-soccer).`);
}

main().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
