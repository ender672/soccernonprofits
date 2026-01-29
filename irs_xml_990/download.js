const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');
const { parse } = require('csv-parse');

// Configuration
const args = process.argv.slice(2);
const yearArg = args.find(arg => !arg.startsWith('--'));
const YEAR = yearArg ? parseInt(yearArg) : 2024;

if (isNaN(YEAR)) {
    console.error("Invalid year provided.");
    process.exit(1);
}

const BASE_URL = `https://apps.irs.gov/pub/epostcard/990/xml/${YEAR}`;
const DATA_DIR = path.resolve(__dirname, `../data/raw/${YEAR}_990`);

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * Downloads a file from a URL to a local destination.
 */
async function downloadFile(url, destPath) {
  if (fs.existsSync(destPath)) {
    console.log(`File already exists: ${path.basename(destPath)} (skipping)`);
    return true;
  }

  console.log(`Downloading ${url}...`);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        console.error(`File not found: ${url}`);
        return false;
      }
      throw new Error(`Failed to download ${url}: ${response.status} ${response.statusText}`);
    }

    const fileStream = fs.createWriteStream(destPath);
    await finished(Readable.fromWeb(response.body).pipe(fileStream));
    console.log(`Saved to ${destPath}`);
    return true;
  } catch (error) {
    console.error(`Error downloading ${url}:`, error.message);
    return false;
  }
}

async function getBatchIdsFromIndex(indexPath) {
    console.log('Parsing index file for Batch IDs...');
    const batchIds = new Set();
    const parser = fs.createReadStream(indexPath).pipe(parse({ columns: true }));

    for await (const row of parser) {
        if (row.XML_BATCH_ID) {
            batchIds.add(row.XML_BATCH_ID);
        }
    }
    return Array.from(batchIds);
}

async function main() {
  console.log(`Starting download for ${YEAR} IRS 990 Data...`);
  console.log(`Target Directory: ${DATA_DIR}`);

  // 1. Download the Index File
  const indexUrl = `${BASE_URL}/index_${YEAR}.csv`;
  const indexPath = path.join(DATA_DIR, `index_${YEAR}.csv`);
  await downloadFile(indexUrl, indexPath);

  // 2. Parse Index to find Zip Files
  const batchIds = await getBatchIdsFromIndex(indexPath);
  console.log(`Found ${batchIds.length} unique batches.`);

  // 3. Download XML Zip Files
  console.log('\nStarting download of XML ZIP files...');
  
  for (const batchId of batchIds) {
      const filename = `${batchId}.zip`;
      const url = `${BASE_URL}/${filename}`;
      const destPath = path.join(DATA_DIR, filename);
      
      await downloadFile(url, destPath);
  }

  console.log('\nDownload process completed.');
}

main().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});