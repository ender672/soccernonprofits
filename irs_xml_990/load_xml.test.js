const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execSync } = require('node:child_process');
const Database = require('better-sqlite3');
const { run } = require('./load_xml');

const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
const SCHEMA = fs.readFileSync(SCHEMA_PATH, 'utf8');

const TEST_YEAR = 2024;
const TEST_BATCH_ID = '2024_BATCH_1';
const TEST_OBJECT_ID = '123456789012345678';
const TEST_EIN = '987654321';

let db;
let tempDir;

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(SCHEMA);
  // Add soccer_nonprofits table for JOIN
  db.exec('CREATE TABLE soccer_nonprofits (ein TEXT PRIMARY KEY)');
  db.prepare('INSERT INTO soccer_nonprofits (ein) VALUES (?)').run(TEST_EIN);

  // Create temp dir for mock data using os.tmpdir()
  const tempPrefix = path.join(os.tmpdir(), 'irs-xml-test-');
  tempDir = fs.mkdtempSync(tempPrefix);
});

afterEach(() => {
  db.close();
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('loads and parses a zipped XML file correctly', async () => {
  // 1. Fabricate sample XML content
  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<Return xmlns="http://www.irs.gov/efile">
  <ReturnHeader>
    <TaxYr>${TEST_YEAR}</TaxYr>
    <TaxPeriodBeginDt>2024-01-01</TaxPeriodBeginDt>
    <TaxPeriodEndDt>2024-12-31</TaxPeriodEndDt>
    <ReturnTs>2025-02-01T10:00:00</ReturnTs>
  </ReturnHeader>
  <ReturnData>
    <IRS990>
      <GrossReceiptsAmt>1234567</GrossReceiptsAmt>
      <TotalRevenueAmt>1000000</TotalRevenueAmt>
      <TotalExpensesAmt>900000</TotalExpensesAmt>
      <NetAssetsOrFundBalancesEOYAmt>500000</NetAssetsOrFundBalancesEOYAmt>
      <Form990PartVIISectionAGrp>
        <PersonNm>Jane Soccer</PersonNm>
        <TitleTxt>Executive Director</TitleTxt>
        <AverageHoursPerWeekRt>40</AverageHoursPerWeekRt>
        <ReportableCompFromOrgAmt>120000</ReportableCompFromOrgAmt>
      </Form990PartVIISectionAGrp>
    </IRS990>
  </ReturnData>
</Return>
`;

  const xmlFileName = `${TEST_OBJECT_ID}_public.xml`;
  const xmlFilePath = path.join(tempDir, xmlFileName);
  fs.writeFileSync(xmlFilePath, xmlContent);

  // 2. Zip the XML file
  const zipPath = path.join(tempDir, `${TEST_BATCH_ID}.zip`);
  // Use system zip command as per project requirements
  execSync(`zip -j ${zipPath} ${xmlFilePath}`);
  fs.unlinkSync(xmlFilePath);

  // 3. Populate irs_990_index
  db.prepare(`
    INSERT INTO irs_990_index (object_id, ein, xml_batch_id, return_type)
    VALUES (?, ?, ?, ?)
  `).run(TEST_OBJECT_ID, TEST_EIN, TEST_BATCH_ID, '990');

  // 4. Run the parser
  const processed = await run(db, tempDir, TEST_YEAR, Infinity, true);
  assert.strictEqual(processed, 1);

  // 5. Verify financials
  const financials = db.prepare('SELECT * FROM irs_990_financials WHERE object_id = ?').get(TEST_OBJECT_ID);
  assert.ok(financials, 'Financials should be inserted');
  assert.strictEqual(financials.ein, TEST_EIN);
  assert.strictEqual(financials.gross_receipts, 1234567);
  assert.strictEqual(financials.total_revenue, 1000000);
  assert.strictEqual(financials.total_expenses, 900000);
  assert.strictEqual(financials.net_assets_eoy, 500000);

  // 6. Verify compensation
  const compensation = db.prepare('SELECT * FROM irs_990_compensation WHERE object_id = ?').all(TEST_OBJECT_ID);
  assert.strictEqual(compensation.length, 1);
  assert.strictEqual(compensation[0].name, 'Jane Soccer');
  assert.strictEqual(compensation[0].title, 'Executive Director');
  assert.strictEqual(compensation[0].compensation_org, 120000);
});

test('loads and parses a zipped 990EZ XML file correctly', async () => {
  const TEST_OBJECT_ID_EZ = '888888888888888888';
  const TEST_BATCH_ID_EZ = '2024_BATCH_EZ';

  // 1. Fabricate sample XML content for 990EZ
  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<Return xmlns="http://www.irs.gov/efile">
  <ReturnHeader>
    <TaxYr>${TEST_YEAR}</TaxYr>
    <TaxPeriodBeginDt>2024-01-01</TaxPeriodBeginDt>
    <TaxPeriodEndDt>2024-12-31</TaxPeriodEndDt>
    <ReturnTs>2025-02-01T10:00:00</ReturnTs>
  </ReturnHeader>
  <ReturnData>
    <IRS990EZ>
      <GrossReceiptsAmt>50000</GrossReceiptsAmt>
      <TotalRevenueAmt>45000</TotalRevenueAmt>
      <TotalExpensesAmt>40000</TotalExpensesAmt>
      <OfficerDirectorTrusteeEmplGrp>
        <PersonNm>Bob Smith</PersonNm>
        <TitleTxt>Treasurer</TitleTxt>
        <AverageHoursPerWeekRt>5</AverageHoursPerWeekRt>
        <CompensationAmt>0</CompensationAmt>
      </OfficerDirectorTrusteeEmplGrp>
    </IRS990EZ>
  </ReturnData>
</Return>
`;

  const xmlFileName = `${TEST_OBJECT_ID_EZ}_public.xml`;
  const xmlFilePath = path.join(tempDir, xmlFileName);
  fs.writeFileSync(xmlFilePath, xmlContent);

  // 2. Zip the XML file
  const zipPath = path.join(tempDir, `${TEST_BATCH_ID_EZ}.zip`);
  execSync(`zip -j ${zipPath} ${xmlFilePath}`);
  fs.unlinkSync(xmlFilePath);

  // 3. Populate irs_990_index
  db.prepare(`
    INSERT INTO irs_990_index (object_id, ein, xml_batch_id, return_type)
    VALUES (?, ?, ?, ?)
  `).run(TEST_OBJECT_ID_EZ, TEST_EIN, TEST_BATCH_ID_EZ, '990EZ');

  // 4. Run the parser
  const processed = await run(db, tempDir, TEST_YEAR, Infinity, true);
  assert.strictEqual(processed, 1);

  // 5. Verify financials
  const financials = db.prepare('SELECT * FROM irs_990_financials WHERE object_id = ?').get(TEST_OBJECT_ID_EZ);
  assert.ok(financials);
  assert.strictEqual(financials.gross_receipts, 50000);
  assert.strictEqual(financials.return_type, '990EZ');

  // 6. Verify compensation
  const compensation = db.prepare('SELECT * FROM irs_990_compensation WHERE object_id = ?').all(TEST_OBJECT_ID_EZ);
  assert.strictEqual(compensation.length, 1);
  assert.strictEqual(compensation[0].name, 'Bob Smith');
  assert.strictEqual(compensation[0].title, 'Treasurer');
});

test('ignores XML files in ZIP that are not in the index', async () => {
  const UNINDEXED_OBJECT_ID = '999999999999999999';
  const INDEXED_OBJECT_ID = '777777777777777777';
  const BATCH_ID = '2024_MIXED_BATCH';

  // 1. Create two XML files
  const xmlContent = (id) => `<?xml version="1.0" encoding="UTF-8"?>
<Return xmlns="http://www.irs.gov/efile">
  <ReturnHeader><TaxYr>${TEST_YEAR}</TaxYr></ReturnHeader>
  <ReturnData><IRS990><TotalRevenueAmt>100</TotalRevenueAmt></IRS990></ReturnData>
</Return>`;

  const file1 = path.join(tempDir, `${UNINDEXED_OBJECT_ID}_public.xml`);
  const file2 = path.join(tempDir, `${INDEXED_OBJECT_ID}_public.xml`);
  fs.writeFileSync(file1, xmlContent(UNINDEXED_OBJECT_ID));
  fs.writeFileSync(file2, xmlContent(INDEXED_OBJECT_ID));

  // 2. Zip both files into the same batch
  const zipPath = path.join(tempDir, `${BATCH_ID}.zip`);
  execSync(`zip -j ${zipPath} ${file1} ${file2}`);
  fs.unlinkSync(file1);
  fs.unlinkSync(file2);

  // 3. ONLY index the second one
  db.prepare(`
    INSERT INTO irs_990_index (object_id, ein, xml_batch_id, return_type)
    VALUES (?, ?, ?, ?)
  `).run(INDEXED_OBJECT_ID, TEST_EIN, BATCH_ID, '990');

  // 4. Run the parser
  await run(db, tempDir, TEST_YEAR, Infinity, true);

  // 5. Verify only the indexed one was stored
  const indexedResult = db.prepare('SELECT 1 FROM irs_990_financials WHERE object_id = ?').get(INDEXED_OBJECT_ID);
  const unindexedResult = db.prepare('SELECT 1 FROM irs_990_financials WHERE object_id = ?').get(UNINDEXED_OBJECT_ID);

  assert.ok(indexedResult, 'Indexed organization should be stored');
  assert.strictEqual(unindexedResult, undefined, 'Unindexed organization should be ignored even if XML is in ZIP');
});
