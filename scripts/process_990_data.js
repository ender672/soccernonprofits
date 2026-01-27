const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { parse } = require('csv-parse');
const yauzl = require('yauzl');
const { XMLParser } = require('fast-xml-parser');
const { EventEmitter } = require('events');

const DB_PATH = path.join(__dirname, '../data/app.db');
const DATA_DIR = path.join(__dirname, '../data/raw/2024_990');
const INDEX_FILE = path.join(DATA_DIR, 'index_2024.csv');
const BATCH_SIZE = 100; // Transaction batch size

const db = new Database(DB_PATH);

// Initialize DB Schema
console.log('Initializing database schema...');
const schemaPath = path.join(__dirname, '../src/db/schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_"
});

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
        object_id, ein, name, title, hours_per_week, 
        compensation_org, compensation_related, other_compensation
    ) VALUES (
        @object_id, @ein, @name, @title, @hours_per_week,
        @compensation_org, @compensation_related, @other_compensation
    )
`);

const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const LIMIT = limitArg ? parseInt(limitArg.split('=')[1]) : Infinity;

async function main() {
    // 1. Load Target EINs
    console.log('Loading Target EINs from irs_eo_ca...');
    const targetEins = new Set();
    try {
        const rows = db.prepare('SELECT ein FROM irs_eo_ca').all();
        rows.forEach(r => targetEins.add(r.ein));
    } catch (e) {
        console.warn("Could not read irs_eo_ca. Processing all EINs found in index (this might be slow/large). Error:", e.message);
    }
    console.log(`Loaded ${targetEins.size} target EINs.`);

    // 2. Read CSV and group by Batch ID
    console.log('Reading Index CSV and grouping by batch...');
    const batchMap = new Map(); // batch_id -> Map<object_id, row>
    
    const parserStream = fs.createReadStream(INDEX_FILE).pipe(parse({ columns: true }));
    let count = 0;
    let skipped = 0;

    for await (const row of parserStream) {
        if (count >= LIMIT) break;

        // Filter by Target EINs if we have them
        if (targetEins.size > 0 && !targetEins.has(row.EIN)) {
            skipped++;
            continue;
        }

        // We only care about 990, 990EZ, 990PF for now.
        if (!['990', '990EZ', '990PF'].includes(row.RETURN_TYPE)) {
            skipped++;
            continue;
        }

        const batchId = row.XML_BATCH_ID;
        if (!batchMap.has(batchId)) {
            batchMap.set(batchId, new Map());
        }
        batchMap.get(batchId).set(row.OBJECT_ID, row);
        count++;
    }
    console.log(`Index processed. Scheduled ${count} returns for processing. Skipped ${skipped}.`);
    console.log(`Found ${batchMap.size} batches (zip files).`);

    // 3. Process each batch
    let processedTotal = 0;
    for (const [batchId, entries] of batchMap) {
        if (processedTotal >= LIMIT) break;

        const zipPath = path.join(DATA_DIR, `${batchId}.zip`);
        if (!fs.existsSync(zipPath)) {
            console.warn(`Zip file not found: ${zipPath}`);
            continue;
        }

        console.log(`Processing batch: ${batchId} (${entries.size} target entries)...`);
        const countInBatch = await processZip(zipPath, entries, LIMIT - processedTotal);
        processedTotal += countInBatch;
        console.log(`Total processed so far: ${processedTotal}`);
    }
    
    console.log('Done.');
}

function processZip(zipPath, entries, limit) {
    return new Promise((resolve, reject) => {
        let processedInZip = 0;
        yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
            if (err) return reject(err);

            zipfile.readEntry();

            zipfile.on('entry', (entry) => {
                if (processedInZip >= limit) {
                     zipfile.close();
                     resolve(processedInZip);
                     return;
                }

                if (/\/$/.test(entry.fileName)) {
                    zipfile.readEntry();
                    return;
                }

                const fileName = path.basename(entry.fileName);
                const match = fileName.match(/^(\d+)_public\.xml$/);
                
                if (match) {
                    const objectId = match[1];
                    if (entries.has(objectId)) {
                        const row = entries.get(objectId);
                        
                        zipfile.openReadStream(entry, (err, readStream) => {
                            if (err) {
                                console.error(`Error reading ${entry.fileName}:`, err);
                                zipfile.readEntry();
                                return;
                            }
                            
                            const chunks = [];
                            readStream.on('data', chunk => chunks.push(chunk));
                            readStream.on('end', () => {
                                const xmlContent = Buffer.concat(chunks).toString('utf8');
                                processXml(xmlContent, row);
                                processedInZip++;
                                zipfile.readEntry();
                            });
                            readStream.on('error', (err) => {
                                console.error(`Stream error ${entry.fileName}:`, err);
                                zipfile.readEntry();
                            });
                        });
                        return;
                    }
                }
                
                zipfile.readEntry();
            });

            zipfile.on('end', () => {
                console.log(`  Processed ${processedInZip} entries in ${path.basename(zipPath)}.`);
                resolve(processedInZip);
            });
            
            zipfile.on('error', (err) => {
                reject(err);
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

function processXml(xmlContent, row) {
    let financials = {};
    let compensation = [];
    try {
        const parsed = parser.parse(xmlContent);
        const returnData = parsed.Return;
        
        if (!returnData) return;

        const header = returnData.ReturnHeader;
        const data = returnData.ReturnData;
        const returnType = row.RETURN_TYPE;

        if (returnType === '990') {
            const doc = data.IRS990;
            if (doc) {
                financials = extract990(doc);
                compensation = extractCompensation990(doc);
            }
        } else if (returnType === '990EZ') {
            const doc = data.IRS990EZ;
            if (doc) {
                financials = extract990EZ(doc);
                compensation = extractCompensation990EZ(doc);
            }
        } else if (returnType === '990PF') {
             const doc = data.IRS990PF;
             if (doc) financials = extract990PF(doc);
             // 990PF compensation logic is complex, skipping for MVP
        }

        // Common Header Info
        financials.object_id = row.OBJECT_ID;
        financials.ein = row.EIN;
        financials.tax_year = header.TaxYr ? parseInt(getValue(header.TaxYr)) : null;
        financials.tax_period_begin = getValue(header.TaxPeriodBeginDt);
        financials.tax_period_end = getValue(header.TaxPeriodEndDt);
        financials.return_ts = getValue(header.ReturnTs);
        financials.return_type = returnType;

        // Ensure values are integers where expected (SQLite stores as number)
        // Convert to null if undefined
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

        const insertTx = db.transaction(() => {
            insertFinancials.run(financials);
            
            for (const comp of compensation) {
                insertCompensation.run({
                    object_id: row.OBJECT_ID,
                    ein: row.EIN,
                    name: getValue(comp.name),
                    title: getValue(comp.title),
                    hours_per_week: getValue(comp.hours_per_week),
                    compensation_org: getValue(comp.compensation_org) || 0,
                    compensation_related: getValue(comp.compensation_related) || 0,
                    other_compensation: getValue(comp.other_compensation) || 0
                });
            }
        });
        
        insertTx();

    } catch (e) {
        console.error(`Error processing XML for ${row.OBJECT_ID} (Batch: ${row.XML_BATCH_ID}):`, e.message);
        if (e.message.includes('bind')) {
            console.error('Financials:', JSON.stringify(financials, null, 2));
            if (compensation && compensation.length > 0) {
                console.error('Compensation (first entry):', JSON.stringify(compensation[0], null, 2));
            }
        }
    }
}

function extractCompensation990(doc) {
    // Form 990 Part VII - Compensation
    // Form990PartVIISectionAGrp
    const comps = [];
    const sectionA = doc.Form990PartVIISectionAGrp;
    
    if (sectionA) {
        // Can be an array or single object
        const entries = Array.isArray(sectionA) ? sectionA : [sectionA];
        
        entries.forEach(entry => {
            comps.push({
                name: entry.PersonNm,
                title: entry.TitleTxt,
                hours_per_week: entry.AverageHoursPerWeekRt,
                compensation_org: entry.ReportableCompFromOrgAmt, // Box D
                compensation_related: entry.ReportableCompFromRltdOrgAmt, // Box E
                other_compensation: entry.OtherCompensationAmt // Box F
            });
        });
    }
    return comps;
}

function extractCompensation990EZ(doc) {
    // Form 990EZ Part IV
    // OfficerDirectorTrusteeEmplGrp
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
                compensation_related: 0, // Not typically broken out on EZ like 990
                other_compensation: 0 // Not typically broken out on EZ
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
        fundraising_expenses: doc.FundraisingGrossIncomeAmt, // Best available summary
        other_expenses: doc.OtherExpensesTotalAmt || doc.OtherExpensesAmt,
        total_expenses: doc.TotalExpensesAmt,
        revenue_less_expenses: doc.ExcessOrDeficitForYearAmt, // Line 18
        
        total_assets_boy: doc.TotalAssetsBOYAmt,
        total_assets_eoy: doc.TotalAssetsEOYAmt,
        total_liabilities_boy: doc.TotalLiabilitiesBOYAmt,
        total_liabilities_eoy: doc.TotalLiabilitiesEOYAmt,
        net_assets_boy: doc.NetAssetsOrFundBalancesBOYAmt,
        net_assets_eoy: doc.NetAssetsOrFundBalancesEOYAmt
    };
}

function extract990PF(doc) {
    // PF is different. Part I Analysis of Revenue and Expenses
    // AnalysisOfRevenueAndExpenses -> TotalExpensesAndDisbRevAndExpnssAmt ?
    // Mapping PF is hard without exact schema matching. I'll do a best effort for summary.
    const analysis = doc.AnalysisOfRevenueAndExpenses;
    const balance = doc.BalanceSheets;
    
    return {
        gross_receipts: null,
        contributions_grants: analysis?.ContriGiftsGrantsEtcRevAndExpnssAmt,
        program_service_revenue: null,
        investment_income: analysis?.InvstIncmRevAndExpnssAmt,
        other_revenue: analysis?.OtherIncomeRevAndExpnssAmt,
        total_revenue: analysis?.TotalRevenueRevAndExpnssAmt,
        
        grants_paid: analysis?.ContriGiftsPaidRevAndExpnssAmt, // Or similar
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

main().catch(console.error);
