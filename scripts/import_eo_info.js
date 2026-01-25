const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');
const { db } = require('../src/db/index');

const PDF_PATH = path.resolve(__dirname, '../data/raw/eo-info.pdf');
const TXT_PATH = path.resolve(__dirname, '../data/raw/eo-info.txt');

function convertPdfToText() {
  console.log('Converting PDF to text...');
  try {
    // Check if pdftotext is available
    execSync('pdftotext -v', { stdio: 'ignore' });
    
    // Convert
    execSync(`pdftotext -layout "${PDF_PATH}" "${TXT_PATH}"`);
    console.log(`Text extracted to ${TXT_PATH}`);
  } catch (err) {
    console.error('Error executing pdftotext. Please ensure it is installed (e.g., poppler-utils on Linux).');
    throw err;
  }
}

function parseAndInsert() {
  console.log('Parsing text data...');
  const text = fs.readFileSync(TXT_PATH, 'utf8');
  const lines = text.split('\n');

  let currentSection = null;
  
  // Buffers for batch insert
  const data = {
    affiliation: [],
    deductibility: [],
    foundation: [],
    organization_type: [],
    status: [],
    asset: [],
    income: [],
    filing_requirement: [],
    pf_filing_requirement: [],
    ntee: [],
    activity: [],
    subsection_classification: []
  };

  // State for multiline parsing
  let lastEntry = null;

  // Regex patterns
  // Most tables: Code (at start of line, maybe whitespace) ... Description
  // Subsection table: Subsection ... Classification ... Description
  
  let foundMalformedLine = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trimEnd(); // Keep indentation for context if needed, but usually regex handles it. 
    // However, pdftotext -layout preserves whitespace. 
    // Let's trim start for checking headers, but keep original for column detection if needed.
    const trimmedLine = line.trim();
    
    if (!trimmedLine) {
        lastEntry = null;
        continue;
    }
    if (trimmedLine.includes('Page') && trimmedLine.includes('of')) continue; // Skip page numbers if simple

    // Detect Sections
    if (trimmedLine === 'AFFILIATION CODE') { currentSection = 'affiliation'; lastEntry = null; continue; }
    if (trimmedLine === 'DEDUCTIBILITY CODE') { currentSection = 'deductibility'; lastEntry = null; continue; }
    if (trimmedLine === 'FOUNDATION CODE') { currentSection = 'foundation'; lastEntry = null; continue; }
    if (trimmedLine === 'TYPE OF ORGANIZATION CODE') { currentSection = 'organization_type'; lastEntry = null; continue; }
    if (trimmedLine === 'EXEMPT ORGANIZATION STATUS CODE') { currentSection = 'status'; lastEntry = null; continue; }
    if (trimmedLine === 'ASSET CODE/INCOME CODE TABLE') { currentSection = 'asset_income'; lastEntry = null; continue; }
    if (trimmedLine === 'FILING REQUIREMENT CODE') { currentSection = 'filing_requirement'; lastEntry = null; continue; }
    if (trimmedLine === 'PF FILING REQUIREMENT CODE') { currentSection = 'pf_filing_requirement'; lastEntry = null; continue; }
    if (trimmedLine === 'ACCOUNTING PERIOD') { currentSection = null; lastEntry = null; continue; }
    if (trimmedLine === 'ACTIVITY CODES') { currentSection = 'activity'; lastEntry = null; continue; }
    if (trimmedLine === 'NATIONAL TAXONOMY OF EXEMPT ENTITIES - CORE CODES') { currentSection = 'ntee'; lastEntry = null; continue; }
    // Note: PF FILING REQUIREMENT CODE seems to be just text description in some versions or similar to Filing Req?
    // Let's check the text file content again later if needed. For now, let's stick to the main ones.
    if (trimmedLine === 'TABLE OF EO SUBSECTION AND CLASSIFICATION CODES') { currentSection = 'subsection_classification'; lastEntry = null; continue; }

    // Stop parsing when we hit next big header or end of relevant data
    // The file ends with headers like "definitions" which we are skipping basically by looking for specific tables
    // But we need to know when a table *ends*.
    // Usually a new header stops it. But "Code" and "Description" subheaders appear.
    if (trimmedLine.startsWith('Code') && trimmedLine.includes('Description')) continue;
    if (trimmedLine.startsWith('Subsection') && trimmedLine.includes('Classification')) continue;
    
    // Parsing logic based on section
    if (currentSection) {
        // Check if we hit a new section (heuristic: all caps, not a code line)
        // But some descriptions have caps. 
        // Let's rely on the parsing success.
        
        if (currentSection === 'subsection_classification') {
            // Layout: Subsection (col), Classification (col), Description (col)
            // Regex: Whitespace? Digits Whitespace Digits Whitespace Text
            // Example: "01       1       Government Instrumentality"
            const match = line.match(/^\s*(\d+)\s+(\d+)\s+(.+)$/);
            if (match) {
                lastEntry = { subsection_code: match[1], classification_code: match[2], description: match[3] };
                data.subsection_classification.push(lastEntry);
            } else if (lastEntry) {
                // Continuation
                // Be careful not to match garbage. 
                // If line is indented significantly, it's a continuation.
                // Or if it doesn't look like a start of new code.
                // For this table, codes are numbers.
                if (!line.match(/^\s*\d+/)) {
                   lastEntry.description += ' ' + trimmedLine;
                }
            }
        } else if (currentSection === 'asset_income') {
            // Layout: Code (digit) Whitespace Description
            const match = line.match(/^\s*(\d+)\s+(.+)$/);
            if (match) {
                const code = match[1];
                const desc = match[2];
                // This section feeds both Asset and Income tables
                data.asset.push({ code, description: desc });
                data.income.push({ code, description: desc });
                lastEntry = { type: 'asset_income', code, description: desc }; // just for continuation tracking
            } else if (lastEntry && !line.match(/^\s*\d+/)) {
                // Update both last entries in the arrays?
                // It's easier to fix up the arrays at the end or update references.
                // Since I pushed objects, I can update the object if I hold a reference?
                // Yes, JS objects are references.
                const lastAsset = data.asset[data.asset.length - 1];
                const lastIncome = data.income[data.income.length - 1];
                lastAsset.description += ' ' + trimmedLine;
                lastIncome.description += ' ' + trimmedLine;
            }
        } else {
             // Generic parsing for 2-column tables (Code, Description)
             // Codes can be digits (01, 1), or mixed? Foundation is 00, 02... Status 01... 
             // Affiliation 1, 2...
             // Filing Req 01...
             // Regex: ^\s*([\w\d]+)\s+(.+)$
             // But be careful of lines that are just text.
             
             // Specific checks per section to be safer
             let match = null;
             if (currentSection === 'foundation') match = line.match(/^\s*(\d{2})\s+(.+)$/);
             else if (currentSection === 'status') match = line.match(/^\s*(\d{2})\s+(.+)$/);
             else if (currentSection === 'filing_requirement') match = line.match(/^\s*(\d{2})\s+(.+)$/);
             else if (currentSection === 'deductibility') match = line.match(/^\s*(\d)\s+(.+)$/);
             else if (currentSection === 'affiliation') match = line.match(/^\s*(\d)\s+(.+)$/); // 1-9
             else if (currentSection === 'organization_type') match = line.match(/^\s*(\d)\s+(.+)$/);
             else if (currentSection === 'pf_filing_requirement') match = line.match(/^\s*(\d)\s+(.+)$/);
             else if (currentSection === 'activity') {
                 match = line.match(/^\s*(\d{1,3})\s+(.+)$/);
                 if (match) {
                     // Pad to 3 digits
                     const code = match[1].padStart(3, '0');
                     const description = match[2].trim();
                     lastEntry = { code, description };
                     data.activity.push(lastEntry);
                     continue; // Skip the generic match below
                 } else if (line.trim().startsWith('--')) {
                     // Skip cross-references
                     lastEntry = null;
                     continue;
                 }
             }
             else if (currentSection === 'ntee') {
                 // Special handling for malformed line in some PDF extractions
                 // "N   M99 Public Safety, Disaster Preparedness & Relief N.E.C Recreation & Sports"
                 // This line combines the end of M section (M99) and the start of N section (N header)
                 if (line.includes('M99 Public Safety, Disaster Preparedness & Relief N.E.C Recreation & Sports')) {
                      foundMalformedLine = true;
                      // Add M99
                      data.ntee.push({ code: 'M99', description: 'Public Safety, Disaster Preparedness & Relief N.E.C' });
                      // Add N header
                      data.ntee.push({ code: 'N', description: 'Recreation & Sports' });
                      lastEntry = { code: 'N', description: 'Recreation & Sports' }; // Set lastEntry in case next line is a continuation (unlikely for header but safe)
                      continue;
                 }

                 // NTEE codes can be A or A01 or A6A
                 match = line.match(/^\s*([A-Z][A-Z0-9]{0,2})\s+(.+)$/);
             }
             
             if (match) {
                 lastEntry = { code: match[1], description: match[2] };
                 data[currentSection].push(lastEntry);
             } else if (lastEntry) {
                 // Continuation?
                 // If it starts with a potential code, do not treat as continuation.
                 // E.g. in Affiliation, "1 ...". Next line "2 ...".
                 // But "Intermediate - This code is used..." might wrap.
                 // If generic text line, append.
                 lastEntry.description += ' ' + trimmedLine;
             }
        }
    }
  }

  assert(foundMalformedLine, 'Expected malformed line not found in PDF extraction. PDF format may have changed or pdftotext output differs.');

  // Database Insertion
  const insertStmt = (table) => db.prepare(`INSERT OR REPLACE INTO ${table} (code, description) VALUES (@code, @description)`);
  const insertSubClassStmt = db.prepare(`INSERT OR REPLACE INTO eo_subsection_classification (subsection_code, classification_code, description) VALUES (@subsection_code, @classification_code, @description)`);

  const insertTransactions = db.transaction(() => {
    for (const row of data.affiliation) insertStmt('eo_affiliation').run(row);
    for (const row of data.deductibility) insertStmt('eo_deductibility').run(row);
    for (const row of data.foundation) insertStmt('eo_foundation').run(row);
    for (const row of data.organization_type) insertStmt('eo_organization_type').run(row);
    for (const row of data.status) insertStmt('eo_status').run(row);
    for (const row of data.asset) insertStmt('eo_asset').run(row);
    for (const row of data.income) insertStmt('eo_income').run(row);
    for (const row of data.filing_requirement) insertStmt('eo_filing_requirement').run(row);
    for (const row of data.pf_filing_requirement) insertStmt('eo_pf_filing_requirement').run(row);
    for (const row of data.ntee) insertStmt('eo_ntee').run(row);
    for (const row of data.activity) insertStmt('eo_activity').run(row);
    for (const row of data.subsection_classification) insertSubClassStmt.run(row);
  });

  console.log('Inserting data into database...');
  insertTransactions();
  console.log('Done.');
}

// Main execution
if (!fs.existsSync(PDF_PATH)) {
    console.error(`PDF file not found at ${PDF_PATH}. Please run download_eo_info.js first.`);
    process.exit(1);
}

// Ensure raw dir exists for txt (it should if PDF is there)
convertPdfToText();
parseAndInsert();
