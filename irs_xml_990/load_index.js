const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse');
const assert = require('assert');

const REQUIRED_COLUMNS = [
  'RETURN_ID', 'FILING_TYPE', 'EIN', 'TAX_PERIOD', 'SUB_DATE', 
  'TAXPAYER_NAME', 'RETURN_TYPE', 'DLN', 'OBJECT_ID'
];

async function run(db, indexFile, year, silent = false) {
  const log = (...args) => { if (!silent) console.log(...args); };

  log('Loading soccer nonprofit EINs...');
  const soccerEins = new Set(db.prepare('SELECT ein FROM soccer_nonprofits').all().map(r => r.ein));
  log(`Targeting ${soccerEins.size} soccer nonprofits.`);

  log(`Processing index file: ${indexFile}`);
  
  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO irs_990_index 
    (return_id, filing_type, ein, tax_period, sub_date, sub_year, taxpayer_name, return_type, dln, object_id, xml_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const parser = fs.createReadStream(indexFile).pipe(parse({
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
        record.SUB_YEAR,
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
    if (record.RETURN_ID !== '') {
      assert.match(record.RETURN_ID, /^\d+$/, `Row ${count + 1}: RETURN_ID should be numeric, got "${record.RETURN_ID}"`);
    }
    
    assert.ok(typeof record.FILING_TYPE === 'string' && record.FILING_TYPE.length > 0, `Row ${count + 1}: FILING_TYPE should be non-empty string`);
    assert.match(record.EIN, /^\d{9}$/, `Row ${count + 1}: EIN should be 9 digits, got "${record.EIN}"`);
    assert.match(record.TAX_PERIOD, /^\d{6}$/, `Row ${count + 1}: TAX_PERIOD should be YYYYMM, got "${record.TAX_PERIOD}"`);

    const rawSubDate = record.SUB_DATE;
    let subYear = null;
    let normalizedSubDate = rawSubDate;

    // Try parsing as a full date/time first (e.g. "1/28/2019 8:00:04 AM")
    if (rawSubDate.includes('/') || rawSubDate.includes('-')) {
      const parsedDate = new Date(rawSubDate);
      if (!isNaN(parsedDate.getTime())) {
        subYear = parsedDate.getFullYear();
        // Normalize to YYYY-MM-DD HH:MM:SS if it looks like a full timestamp
        if (rawSubDate.includes(':')) {
          normalizedSubDate = parsedDate.toISOString().replace('T', ' ').replace(/\..+/, '');
        } else {
          // Just a date
          normalizedSubDate = parsedDate.toISOString().split('T')[0];
        }
      }
    }

    // Fallback/Validation for year
    if (!subYear) {
      const match = rawSubDate.match(/(\d{4})/);
      if (match) {
        subYear = parseInt(match[1]);
      }
    }

    if (subYear === 9999 || !subYear) {
      subYear = year;
    }

    assert.ok(subYear >= 2000 && subYear <= 2100, `Row ${count + 1}: Invalid year ${subYear} from SUB_DATE "${rawSubDate}"`);
    
    record.SUB_DATE = normalizedSubDate;
    record.SUB_YEAR = subYear;

    assert.ok(typeof record.TAXPAYER_NAME === 'string', `Row ${count + 1}: TAXPAYER_NAME should be string`);
    assert.ok(typeof record.RETURN_TYPE === 'string' && record.RETURN_TYPE.length > 0, `Row ${count + 1}: RETURN_TYPE should be non-empty string`);
    assert.match(record.DLN, /^\d+$/, `Row ${count + 1}: DLN should be numeric, got "${record.DLN}"`);
    assert.match(record.OBJECT_ID, /^\d+$/, `Row ${count + 1}: OBJECT_ID should be numeric, got "${record.OBJECT_ID}"`);

    if (record.XML_BATCH_ID !== undefined && record.XML_BATCH_ID !== '') {
      assert.ok(typeof record.XML_BATCH_ID === 'string' && record.XML_BATCH_ID.length > 0, `Row ${count + 1}: XML_BATCH_ID should be non-empty string`);
    }

    batch.push(record);
    if (batch.length >= BATCH_SIZE) {
      processBatch(batch);
      count += batch.length;
      batch = [];
      if (count % 10000 === 0) log(`Processed ${count} records...`);
    }
  }

  if (batch.length > 0) {
    processBatch(batch);
    count += batch.length;
  }

  log(`Successfully processed ${count} soccer records into irs_990_index (skipped ${skipped} non-soccer).`);
  return { count, skipped };
}

if (require.main === module) {
  const { db } = require('../src/db');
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

  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  run(db, INDEX_FILE, YEAR).catch(err => {
    console.error('Fatal Error:', err);
    process.exit(1);
  });
}

module.exports = { run };