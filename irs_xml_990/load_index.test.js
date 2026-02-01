const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const Database = require('better-sqlite3');
const { run } = require('./load_index');

const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
const SCHEMA = fs.readFileSync(SCHEMA_PATH, 'utf8');

const SOCCER_EIN = '111111111';
const NON_SOCCER_EIN = '222222222';
const TEST_YEAR = 2024;

let db;
let tempDir;
let indexFile;

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(SCHEMA);
  // Also need soccer_nonprofits table for filtering
  db.exec('CREATE TABLE soccer_nonprofits (ein TEXT PRIMARY KEY)');
  db.prepare('INSERT INTO soccer_nonprofits (ein) VALUES (?)').run(SOCCER_EIN);

  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'irs-index-test-'));
  indexFile = path.join(tempDir, 'index_2024.csv');
});

afterEach(() => {
  db.close();
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('filters out non-soccer organizations from the index and stores sub_year', async () => {
  const csvContent = [
    'RETURN_ID,FILING_TYPE,EIN,TAX_PERIOD,SUB_DATE,TAXPAYER_NAME,RETURN_TYPE,DLN,OBJECT_ID,XML_BATCH_ID',
    `1,E-FILE,${SOCCER_EIN},202412,1/28/2024 8:00:04 AM,Soccer Club,990,1234567890,100000000000000001,BATCH1`,
    `2,E-FILE,${NON_SOCCER_EIN},202412,2024,Basketball Club,990,1234567891,100000000000000002,BATCH1`
  ].join('\n');

  fs.writeFileSync(indexFile, csvContent);

  const result = await run(db, indexFile, TEST_YEAR, true);

  assert.strictEqual(result.count, 1, 'Only one record should be processed');
  assert.strictEqual(result.skipped, 1, 'One record should be skipped');

  const rows = db.prepare('SELECT * FROM irs_990_index').all();
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].ein, SOCCER_EIN);
  assert.strictEqual(rows[0].taxpayer_name, 'Soccer Club');
  assert.strictEqual(rows[0].sub_year, 2024);
  // Check that it's a normalized timestamp containing the correct date
  assert.ok(rows[0].sub_date.startsWith('2024-01-28'), `Expected sub_date to start with 2024-01-28, got ${rows[0].sub_date}`);
  assert.ok(rows[0].sub_date.includes(':'), 'Expected sub_date to include time component');
});

