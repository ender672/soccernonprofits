const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');

// Configuration
const args = process.argv.slice(2);
const yearArg = args.find(arg => !arg.startsWith('--'));
const YEAR = yearArg ? parseInt(yearArg) : 2024;

if (isNaN(YEAR)) {
  console.error('Invalid year provided.');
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
 * Returns true if downloaded, false if skipped/failed (gracefully).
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
        console.log(`File not found (likely end of sequence): ${url}`);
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

async function main() {
  console.log(`Starting download for ${YEAR} IRS 990 Data...`);
  console.log(`Target Directory: ${DATA_DIR}`);

  // 1. Download the Index File
  const indexUrl = `${BASE_URL}/index_${YEAR}.csv`;
  const indexPath = path.join(DATA_DIR, `index_${YEAR}.csv`);
  await downloadFile(indexUrl, indexPath);

  // Note: We are ignoring the index file and brute-forcing the monthly ZIPs
  // because the file naming convention is predictable.

  console.log('\nStarting download of XML ZIP files...');
  
  if (YEAR <= 2020) {
    // Sequential naming for 2020 and earlier
    for (let i = 1; i <= 100; i++) {
      const filename = `download990xml_${YEAR}_${i}.zip`;
      const url = `${BASE_URL}/${filename}`;
      const destPath = path.join(DATA_DIR, filename);
      
      const success = await downloadFile(url, destPath);
      if (!success) {
        // Stop if we hit a 404, assuming end of sequence
        break;
      }
    }
  } else {
    // Monthly/Suffix naming for 2021 and later
    const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
    // Suffixes usually start at A and go up. We check a reasonable range.
    const suffixes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']; 

    for (const month of months) {
      let foundAnyForMonth = false;
      for (const suffix of suffixes) {
        const filename = `${YEAR}_TEOS_XML_${month}${suffix}.zip`;
        const url = `${BASE_URL}/${filename}`;
        const destPath = path.join(DATA_DIR, filename);
        
        const success = await downloadFile(url, destPath);
        if (success) {
          foundAnyForMonth = true;
        } else {
          // If 'A' fails, likely the month has no data (or future month).
          // If 'B' fails, likely only 'A' exists. Stop checking suffixes for this month.
          break; 
        }
      }
      if (!foundAnyForMonth) {
          // Not necessarily an error, just means no data for this month yet or data is sparse.
          // console.log(`No data found for month ${month}.`);
      }
    }
  }

  console.log('\nDownload process completed.');
}

main().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
