const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { populateSoccerNonprofits } = require('./populate');

const BMF_SCHEMA_PATH = path.resolve(__dirname, '../irs_bmf/schema.sql');
const SOCCER_SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');

const BMF_SCHEMA = fs.readFileSync(BMF_SCHEMA_PATH, 'utf8');
const SOCCER_SCHEMA = fs.readFileSync(SOCCER_SCHEMA_PATH, 'utf8');
const TEST_EIN = '123456789';

// --- Helper Functions ---

const setupTestDb = () => {
  const db = new Database(':memory:');
  db.exec(BMF_SCHEMA);
  db.exec(SOCCER_SCHEMA);
  return db;
};

const insertNonprofit = (name, sort_name, ntee_cd = null, state = 'NY') => 
  db.prepare('INSERT INTO irs_eo_bmf (ein, name, sort_name, ntee_cd, asset_amt, income_amt, revenue_amt, state) VALUES (?, ?, ?, ?, 0, 0, 0, ?)')
    .run(TEST_EIN, name, sort_name, ntee_cd, state);

const isSoccer = () => !!db.prepare('SELECT 1 FROM soccer_nonprofits WHERE ein = ?').get(TEST_EIN);

let db;

beforeEach(() => {
  db = setupTestDb();
});

afterEach(() => {
  db.close();
});

// --- Tests ---

// Positive Matches - Name
test('matches name: Downtown Soccer Club', () => {
  insertNonprofit('Downtown Soccer Club', 'DOWNTOWN CLUB');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches name: City Futbol Academy', () => {
  insertNonprofit('City Futbol Academy', 'CITY ACADEMY');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches name: Atletico San Jose', () => {
  insertNonprofit('Atletico San Jose', 'SAN JOSE CLUB');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

// Positive Matches - Sort Name
test('matches sort_name: YOUTH SOCCER ALLIANCE', () => {
  insertNonprofit('Youth Sports League', 'YOUTH SOCCER ALLIANCE');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches sort_name: GLOBAL FUTBOL', () => {
  insertNonprofit('Global Kickers', 'GLOBAL FUTBOL');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches sort_name: ATLETICO RUNNERS', () => {
  insertNonprofit('Runners United', 'ATLETICO RUNNERS');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

// Case Insensitivity Checks
test('matches mixed case: uphill SOCCER team', () => {
  insertNonprofit('uphill SOCCER team', 'UPHILL');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches mixed case: mixed Case FuTbOl', () => {
  insertNonprofit('mixed Case FuTbOl', 'MIXED');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

// Positive Matches - Standalone FC/SC
test('matches standalone FC: Gotham FC', () => {
  insertNonprofit('Gotham FC', 'GOTHAM');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone FC: FC Cincinnati', () => {
  insertNonprofit('FC Cincinnati', 'CINCINNATI');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone FC: Chicago FC United', () => {
  insertNonprofit('Chicago FC United', 'CHICAGO');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone FC: Some Club / SOME FC', () => {
  insertNonprofit('Some Club', 'SOME FC');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone SC: SC Del Sol', () => {
  insertNonprofit('SC Del Sol', 'DEL SOL');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone SC: Nashville SC', () => {
  insertNonprofit('Nashville SC', 'NASHVILLE');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone FC: Just FC', () => {
  insertNonprofit('Just FC', 'JUST');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches standalone SC: Just SC', () => {
  insertNonprofit('Just SC', 'JUST');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

// Positive Matches - Spaced F C
test('matches spaced F C: F C Stars', () => {
  insertNonprofit('F C Stars', 'STARS');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches spaced F C: Rapid Fire F C', () => {
  insertNonprofit('Rapid Fire F C', 'RAPID FIRE');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

// Negative Matches
test('ignores: Basketball Association', () => {
  insertNonprofit('Basketball Association', 'BASKETBALL ASSOC');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores: Tennis Club', () => {
  insertNonprofit('Tennis Club', 'TENNIS CLUB');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores: Community Foundation', () => {
  insertNonprofit('Community Foundation', 'COMMUNITY FDN');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores: Theatre Group', () => {
  insertNonprofit('Theatre Group', 'THEATRE GRP');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

// Negative Matches - Embedded FC/SC
test('ignores embedded FC: KFC Foundation', () => {
  insertNonprofit('KFC Foundation', 'KFC FDN');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores embedded SC: Science Club', () => {
  insertNonprofit('Science Club', 'SCIENCE');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores embedded SC: Disc Golf', () => {
  insertNonprofit('Disc Golf', 'DISC GOLF');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores embedded SC: School District', () => {
  insertNonprofit('School District', 'SCHOOL');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores embedded FC: Offcenter Art', () => {
  insertNonprofit('Offcenter Art', 'OFFCENTER');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores: Fairview Heights Medical Group SC', () => {
  insertNonprofit('Fairview Heights Medical Group SC', 'FAIRVIEW MEDICAL');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores: FC CornerStone Christian Academy', () => {
  insertNonprofit('FC CornerStone Christian Academy', 'CORNERSTONE ACADEMY');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores spaced FC false positive: H D F C', () => {
  insertNonprofit('Henry St H D F C', 'HENRY ST');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores spaced FC false positive: U F C W', () => {
  insertNonprofit('U F C W Local 1459', 'UFCW');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores spaced FC false positive: A F C', () => {
  insertNonprofit('Quality A F C Home', 'QUALITY');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores spaced FC false positive: F C C', () => {
  insertNonprofit('First Christian Church F C C', 'FCC');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

// NTEE Code Tests
test('matches NTEE Code N64: Random Name', () => {
  insertNonprofit('Random Name', 'RANDOM', 'N64');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches NTEE Code N64: Another Sport Group', () => {
  insertNonprofit('Another Sport Group', 'ANOTHER', 'N64');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('ignores non-matching NTEE: A10', () => {
  insertNonprofit('Random Name', 'RANDOM', 'A10');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores non-matching NTEE: N65', () => {
  insertNonprofit('Basketball', 'BASKETBALL', 'N65');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores null NTEE', () => {
  insertNonprofit('Null NTEE', 'NULL', null);
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

// New Filtering Tests

test('ignores non-soccer name with health NTEE: SC Health Sciences', () => {
  insertNonprofit('SC Health Sciences', 'HEALTH', 'B11'); // B11 is education, should be filtered
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores residences: National Church Residences', () => {
  insertNonprofit('National Church Residences', 'RESIDENCES', 'L210');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores hospice: Hospice of the Valleys SC', () => {
  insertNonprofit('Hospice of the Valleys SC', 'HOSPICE', 'P74Z');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('ignores squash: StreetSquash Inc', () => {
  insertNonprofit('StreetSquash Inc', 'SQUASH', 'N64');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('matches soccer name even with non-sport NTEE: Homeless Soccer SC', () => {
  insertNonprofit('Homeless Soccer SC', 'SOCCER', 'P74Z');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('ignores HD FC: 573 Warren Street HD FC', () => {
  insertNonprofit('573 Warren Street HD FC', 'WARREN', 'L200');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

// State SC Tests

test('ignores SC match if in SC state: South Carolina Foundation SC', () => {
  insertNonprofit('South Carolina Foundation SC', 'SC FOUNDATION', null, 'SC');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), false);
});

test('matches SC match if in SC state but has Soccer: South Carolina Soccer SC', () => {
  insertNonprofit('South Carolina Soccer SC', 'SC SOCCER', null, 'SC');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});

test('matches SC match if not in SC state: Manhattan SC', () => {
  insertNonprofit('Manhattan SC', 'MANHATTAN', null, 'NY');
  populateSoccerNonprofits(db);
  assert.strictEqual(isSoccer(), true);
});
