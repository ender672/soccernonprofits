const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse');
const { db } = require('../src/db/index');

const rawDir = path.resolve(__dirname, '../data/raw');

// Initialize module schema
const schemaPath = path.resolve(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

async function loadFile(filePath) {
  console.log(`Importing ${path.basename(filePath)}...`);

  // Use a transaction for better performance
  const insert = db.prepare(`
    INSERT OR REPLACE INTO irs_eo_bmf (
      ein, name, ico, street, city, state, zip, group_no, subsection, affiliation,
      classification, ruling, deductibility, foundation, activity, organization, status,
      tax_period, asset_cd, income_cd, filing_req_cd, pf_filing_req_cd, acct_pd,
      asset_amt, income_amt, revenue_amt, ntee_cd, sort_name
    ) VALUES (
      @EIN, @NAME, @ICO, @STREET, @CITY, @STATE, @ZIP, @GROUP, @SUBSECTION, @AFFILIATION,
      @CLASSIFICATION, @RULING, @DEDUCTIBILITY, @FOUNDATION, @ACTIVITY, @ORGANIZATION, @STATUS,
      @TAX_PERIOD, @ASSET_CD, @INCOME_CD, @FILING_REQ_CD, @PF_FILING_REQ_CD, @ACCT_PD,
      @ASSET_AMT, @INCOME_AMT, @REVENUE_AMT, @NTEE_CD, @SORT_NAME
    )
  `);

  const insertMany = db.transaction((rows) => {
    for (const row of rows) {
      insert.run(row);
    }
  });

  const parser = fs.createReadStream(filePath).pipe(parse({
    columns: true,
    trim: true,
    skip_empty_lines: true,
    cast: (value) => {
      if (value === '') return null;
      return value;
    }
  }));

  let batch = [];
  const BATCH_SIZE = 5000;
  let count = 0;

  for await (const row of parser) {
    batch.push(row);
    if (batch.length >= BATCH_SIZE) {
      insertMany(batch);
      count += batch.length;
      process.stdout.write(`\rImported ${count} rows...`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    insertMany(batch);
    count += batch.length;
  }

  console.log(`\nImport of ${path.basename(filePath)} complete. Total rows: ${count}`);
}

async function loadAllData() {
  // Look for regional files first (eo1.csv, eo2.csv, etc.)
  let files = fs.readdirSync(rawDir).filter(f => /^eo\d\.csv$/.test(f));
  
  // If no regional files found, fall back to any eo_*.csv state files
  if (files.length === 0) {
    files = fs.readdirSync(rawDir).filter(f => f.startsWith('eo_') && f.endsWith('.csv'));
  }
  
  if (files.length === 0) {
    console.log('No IRS data files found in data/raw.');
    return;
  }

  for (const file of files) {
    await loadFile(path.join(rawDir, file));
  }
  
  console.log('All IRS data imported.');
}

loadAllData().catch(err => {
  console.error(err);
  process.exit(1);
});
