const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');
const { XMLParser } = require('fast-xml-parser');

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_'
});

async function run(db, dataDir, year, limit = Infinity, silent = false) {
  const log = (...args) => { if (!silent) console.log(...args); };
  const warn = (...args) => { if (!silent) console.warn(...args); };

  log(`Processing XML files for year ${year}...`);

  // Fetch all entries for the year from the index table, explicitly joining with soccer_nonprofits
  const entries = db.prepare(`
    SELECT idx.* FROM irs_990_index idx
    JOIN soccer_nonprofits sn ON idx.ein = sn.ein
    WHERE idx.xml_batch_id LIKE ? 
    AND idx.return_type IN ('990', '990EZ', '990PF')
  `).all(`${year}%`);

  log(`Found ${entries.length} target entries in irs_990_index for ${year}.`);

  // Group by batch ID
  const batchMap = new Map();
  for (const entry of entries) {
    const batchId = entry.xml_batch_id;
    if (!batchId) continue;
    if (!batchMap.has(batchId)) {
      batchMap.set(batchId, []);
    }
    batchMap.get(batchId).push(entry);
  }

  const insertFinancials = db.prepare(`
      INSERT OR REPLACE INTO irs_990_financials (
          object_id, ein, tax_year, tax_period_begin, tax_period_end, return_ts, return_type,
          gross_receipts, contributions_grants, program_service_revenue, investment_income,
          other_revenue, total_revenue, grants_paid, benefits_paid, salaries_comp,
          fundraising_expenses, other_expenses, total_expenses, revenue_less_expenses,
          total_assets_boy, total_assets_eoy, total_liabilities_boy, total_liabilities_eoy,
          net_assets_boy, net_assets_eoy
      ) VALUES (
          @object_id, @ein, @tax_year, @tax_period_begin, @tax_period_end, @return_ts, @return_type,
          @gross_receipts, @contributions_grants, @program_service_revenue, @investment_income,
          @other_revenue, @total_revenue, @grants_paid, @benefits_paid, @salaries_comp,
          @fundraising_expenses, @other_expenses, @total_expenses, @revenue_less_expenses,
          @total_assets_boy, @total_assets_eoy, @total_liabilities_boy, @total_liabilities_eoy,
          @net_assets_boy, @net_assets_eoy
      )
  `);

  const insertCompensation = db.prepare(`
      INSERT INTO irs_990_compensation (
          object_id, ein, name, title, hours_per_week, compensation_org, compensation_related, other_compensation
      ) VALUES (
          @object_id, @ein, @name, @title, @hours_per_week, @compensation_org, @compensation_related, @other_compensation
      )
  `);

  const deleteCompensation = db.prepare('DELETE FROM irs_990_compensation WHERE object_id = ?');

  let processedTotal = 0;
  for (const [batchId, batchEntries] of batchMap) {
    if (processedTotal >= limit) break;

    const zipPath = path.join(dataDir, `${batchId.toUpperCase()}.zip`);
    if (!fs.existsSync(zipPath)) {
      warn(`Zip file not found: ${zipPath}. Skipping.`);
      continue;
    }

    log(`Processing batch: ${batchId} (${batchEntries.length} target entries)...`);
    const entryMap = new Map(batchEntries.map(e => [e.object_id, e]));
    const countInBatch = await processZip(zipPath, entryMap, limit - processedTotal, {
      insertFinancials,
      insertCompensation,
      deleteCompensation
    });
    processedTotal += countInBatch;
    log(`Total processed so far: ${processedTotal}`);
  }

  log('Done.');
  return processedTotal;
}

function processZip(zipPath, entryMap, limit, statements) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);

      let processedInZip = 0;

      zipfile.on('close', () => {
        resolve(processedInZip);
      });

      zipfile.on('error', (err) => {
        reject(err);
      });

      zipfile.readEntry();

      zipfile.on('entry', (entry) => {
        if (processedInZip >= limit || processedInZip >= entryMap.size) {
          zipfile.close();
          return;
        }

        const fileName = entry.fileName;
        const baseName = path.basename(fileName);
        const match = baseName.match(/^(\d+)_public\.xml$/);

        if (match) {
          const objectId = match[1];
          if (entryMap.has(objectId)) {
            zipfile.openReadStream(entry, (err, readStream) => {
              if (err) return reject(err);

              const chunks = [];
              readStream.on('data', chunk => chunks.push(chunk));
              readStream.on('end', () => {
                const xmlContent = Buffer.concat(chunks);
                const row = entryMap.get(objectId);
                try {
                  processXml(xmlContent, row, statements);
                  processedInZip++;
                  zipfile.readEntry();
                } catch (e) {
                  zipfile.close();
                  reject(new Error(`Error processing ${fileName} in ${zipPath}: ${e.message}`));
                }
              });
              readStream.on('error', (err) => reject(err));
            });
            return;
          }
        }

        zipfile.readEntry();
      });
    });
  });
}

function getValue(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'object' && val !== null) {
    return val['#text'] !== undefined ? val['#text'] : null;
  }
  return val;
}

function processXml(xmlContent, row, statements) {
  const { insertFinancials, insertCompensation, deleteCompensation } = statements;
  let financials = {};
  let compensation = [];
  const parsed = parser.parse(xmlContent);
  const returnData = parsed.Return;
    
  if (!returnData) {
    throw new Error(`Missing <Return> element in XML for Object ID: ${row.object_id}`);
  }

  const header = returnData.ReturnHeader;
  const data = returnData.ReturnData;
  const returnType = row.return_type;

  if (!data) {
    throw new Error(`Missing <ReturnData> element in XML for Object ID: ${row.object_id}`);
  }

  if (returnType === '990') {
    const doc = data.IRS990;
    if (!doc) throw new Error(`Missing <IRS990> element for Object ID: ${row.object_id}`);
    financials = extract990(doc);
    compensation = extractCompensation990(doc);
  } else if (returnType === '990EZ') {
    const doc = data.IRS990EZ;
    if (!doc) throw new Error(`Missing <IRS990EZ> element for Object ID: ${row.object_id}`);
    financials = extract990EZ(doc);
    compensation = extractCompensation990EZ(doc);
  } else if (returnType === '990PF') {
    const doc = data.IRS990PF;
    if (!doc) throw new Error(`Missing <IRS990PF> element for Object ID: ${row.object_id}`);
    financials = extract990PF(doc);
  }

  // Common Header Info
  financials.object_id = row.object_id;
  financials.ein = row.ein;
  financials.tax_year = header.TaxYr ? parseInt(getValue(header.TaxYr)) : null;
  financials.tax_period_begin = getValue(header.TaxPeriodBeginDt);
  financials.tax_period_end = getValue(header.TaxPeriodEndDt);
  financials.return_ts = getValue(header.ReturnTs);
  financials.return_type = returnType;

  const numericFields = [
    'gross_receipts', 'contributions_grants', 'program_service_revenue', 
    'investment_income', 'other_revenue', 'total_revenue', 'grants_paid', 
    'benefits_paid', 'salaries_comp', 'fundraising_expenses', 'other_expenses', 
    'total_expenses', 'revenue_less_expenses', 'total_assets_boy', 
    'total_assets_eoy', 'total_liabilities_boy', 'total_liabilities_eoy', 
    'net_assets_boy', 'net_assets_eoy'
  ];
    
  numericFields.forEach(f => {
    financials[f] = getValue(financials[f]);
    if (financials[f] === '') financials[f] = null;
  });

  insertFinancials.run(financials);

  deleteCompensation.run(row.object_id);
    
  for (const comp of compensation) {
    insertCompensation.run({
      object_id: row.object_id,
      ein: row.ein,
      name: getValue(comp.name),
      title: getValue(comp.title),
      hours_per_week: getValue(comp.hours_per_week),
      compensation_org: getValue(comp.compensation_org) || 0,
      compensation_related: getValue(comp.compensation_related) || 0,
      other_compensation: getValue(comp.other_compensation) || 0
    });
  }
}

function extractCompensation990(doc) {
  const comps = [];
  const sectionA = doc.Form990PartVIISectionAGrp;
    
  if (sectionA) {
    const entries = Array.isArray(sectionA) ? sectionA : [sectionA];
        
    entries.forEach(entry => {
      comps.push({
        name: entry.PersonNm,
        title: entry.TitleTxt,
        hours_per_week: entry.AverageHoursPerWeekRt,
        compensation_org: entry.ReportableCompFromOrgAmt,
        compensation_related: entry.ReportableCompFromRltdOrgAmt,
        other_compensation: entry.OtherCompensationAmt
      });
    });
  }
  return comps;
}

function extractCompensation990EZ(doc) {
  const comps = [];
  const list = doc.OfficerDirectorTrusteeEmplGrp;
    
  if (list) {
    const entries = Array.isArray(list) ? list : [list];
    entries.forEach(entry => {
      comps.push({
        name: entry.PersonNm,
        title: entry.TitleTxt,
        hours_per_week: entry.AverageHoursPerWeekRt,
        compensation_org: entry.CompensationAmt,
        compensation_related: 0,
        other_compensation: 0
      });
    });
  }
  return comps;
}

function extract990(doc) {
  return {
    gross_receipts: doc.GrossReceiptsAmt,
    contributions_grants: doc.ContributionsGrantsAmt,
    program_service_revenue: doc.ProgramServiceRevenueAmt,
    investment_income: doc.InvestmentIncomeAmt,
    other_revenue: doc.OtherRevenueAmt,
    total_revenue: doc.TotalRevenueAmt || doc.CYTotalRevenueAmt,
    grants_paid: doc.GrantsAmt || doc.CYGrantsAndSimilarPaidAmt,
    benefits_paid: doc.BenefitsPaidToMembersAmt || doc.CYBenefitsPaidToMembersAmt,
    salaries_comp: doc.SalariesOtherCompEmplyBnftAmt || doc.CYSalariesCompEmpBnftPaidAmt,
    fundraising_expenses: doc.TotalFundraisingExpenseAmt || doc.CYTotalFundraisingExpenseAmt,
    other_expenses: doc.OtherExpensesAmt || doc.CYOtherExpensesAmt,
    total_expenses: doc.TotalExpensesAmt || doc.CYTotalExpensesAmt,
    revenue_less_expenses: doc.RevenueLessExpensesAmt || doc.CYRevenueLessExpensesAmt,
        
    total_assets_boy: doc.TotalAssetsBOYAmt,
    total_assets_eoy: doc.TotalAssetsEOYAmt,
    total_liabilities_boy: doc.TotalLiabilitiesBOYAmt,
    total_liabilities_eoy: doc.TotalLiabilitiesEOYAmt,
    net_assets_boy: doc.NetAssetsOrFundBalancesBOYAmt,
    net_assets_eoy: doc.NetAssetsOrFundBalancesEOYAmt
  };
}

function extract990EZ(doc) {
  return {
    gross_receipts: doc.GrossReceiptsAmt,
    contributions_grants: doc.ContributionsGiftsGrantsEtcAmt,
    program_service_revenue: doc.ProgramServiceRevenueAmt,
    investment_income: doc.InvestmentIncomeAmt,
    other_revenue: doc.OtherRevenueAmt,
    total_revenue: doc.TotalRevenueAmt,
    grants_paid: doc.GrantsAndSimilarAmountsPaidAmt,
    benefits_paid: doc.BenefitsPaidToOrForMembersAmt,
    salaries_comp: doc.SalariesOtherCompBnftAmt || doc.SalariesOtherCompEmplyBnftAmt,
    fundraising_expenses: doc.FundraisingGrossIncomeAmt,
    other_expenses: doc.OtherExpensesTotalAmt || doc.OtherExpensesAmt,
    total_expenses: doc.TotalExpensesAmt,
    revenue_less_expenses: doc.ExcessOrDeficitForYearAmt,
        
    total_assets_boy: doc.TotalAssetsBOYAmt,
    total_assets_eoy: doc.TotalAssetsEOYAmt,
    total_liabilities_boy: doc.TotalLiabilitiesBOYAmt,
    total_liabilities_eoy: doc.TotalLiabilitiesEOYAmt,
    net_assets_boy: doc.NetAssetsOrFundBalancesBOYAmt,
    net_assets_eoy: doc.NetAssetsOrFundBalancesEOYAmt
  };
}

function extract990PF(doc) {
  const analysis = doc.AnalysisOfRevenueAndExpenses;
  const balance = doc.BalanceSheets;
    
  return {
    gross_receipts: null,
    contributions_grants: analysis?.ContriGiftsGrantsEtcRevAndExpnssAmt,
    program_service_revenue: null,
    investment_income: analysis?.InvstIncmRevAndExpnssAmt,
    other_revenue: analysis?.OtherIncomeRevAndExpnssAmt,
    total_revenue: analysis?.TotalRevenueRevAndExpnssAmt,
        
    grants_paid: analysis?.ContriGiftsPaidRevAndExpnssAmt,
    benefits_paid: null,
    salaries_comp: analysis?.CompOfOfficersRevAndExpnssAmt,
        
    total_expenses: analysis?.TotalExpnsRevAndExpnssAmt,
    revenue_less_expenses: null,
        
    total_assets_boy: balance?.TotalAssetsBOYAmt,
    total_assets_eoy: balance?.TotalAssetsEOYAmt,
    total_liabilities_boy: balance?.TotalLiabilitiesBOYAmt,
    total_liabilities_eoy: balance?.TotalLiabilitiesEOYAmt,
    net_assets_boy: balance?.TotalFundNetAssetsBOYAmt,
    net_assets_eoy: balance?.TotalFundNetAssetsEOYAmt
  };
}

if (require.main === module) {
  const { db } = require('../src/db');
  const args = process.argv.slice(2);
  const limitArg = args.find(arg => arg.startsWith('--limit='));
  const LIMIT = limitArg ? parseInt(limitArg.split('=')[1]) : Infinity;

  const yearArg = args.find(arg => !arg.startsWith('--'));
  const YEAR = yearArg ? parseInt(yearArg) : 2025;

  if (isNaN(YEAR)) {
    console.error('Invalid year provided.');
    process.exit(1);
  }

  const DATA_DIR = path.resolve(__dirname, `../data/raw/${YEAR}_990`);
  run(db, DATA_DIR, YEAR, LIMIT).catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { run, processXml, extract990, extract990EZ, extract990PF };