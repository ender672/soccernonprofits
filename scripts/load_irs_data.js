const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse');
const { db } = require('../src/db/index');

const csvPath = path.resolve(__dirname, '../data/raw/eo_ca.csv');

async function loadData() {
  console.log('Starting data import...');

  // Use a transaction for better performance
  const insert = db.prepare(`
    INSERT OR REPLACE INTO irs_eo_ca (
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

  const parser = fs.createReadStream(csvPath).pipe(parse({
    columns: true,
    trim: true,
    skip_empty_lines: true,
    cast: (value, context) => {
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

  console.log(`\nImport complete. Total rows: ${count}`);
}

loadData().catch(err => {
  console.error(err);
  process.exit(1);
});
