const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');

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
    return;
  }

  console.log(`Downloading ${url}...`);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        return false; // File not found (end of sequence?)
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

async function main() {
  console.log(`Starting download for ${YEAR} IRS 990 Data...`);
  console.log(`Target Directory: ${DATA_DIR}`);

  // 1. Download the Index File
  const indexUrl = `${BASE_URL}/index_${YEAR}.csv`;
  const indexPath = path.join(DATA_DIR, `index_${YEAR}.csv`);
  await downloadFile(indexUrl, indexPath);

  // 2. Download XML Zip Files
  // Files are typically named 2024_TEOS_XML_01A.zip, 02A.zip, etc.
  // We'll try to download them sequentially until we hit a 404.
  console.log('\nStarting download of XML ZIP files...');
  
  let index = 1;
  let keepGoing = true;

  while (keepGoing) {
    // Format index as 2 digits (e.g., "01", "12")
    const idxStr = index.toString().padStart(2, '0');
    // Try 'A' suffix first (most common)
    const filename = `${YEAR}_TEOS_XML_${idxStr}A.zip`;
    const url = `${BASE_URL}/${filename}`;
    const destPath = path.join(DATA_DIR, filename);

    const exists = fs.existsSync(destPath);
    const success = await downloadFile(url, destPath);
    
    if (!success && !exists) {
        console.log(`Stopping at index ${index} (404 Not Found or Error).`);
        keepGoing = false;
    } else {
        index++;
    }

    // Safety break
    if (index > 50) {
        console.log("Safety limit reached (50 files). Stopping.");
        keepGoing = false;
    }
  }

  console.log('\nDownload process completed.');
}

main().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
