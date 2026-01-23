const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');

async function downloadIrsData() {
  const url = 'httpfs://www.irs.gov/pub/irs-soi/eo_ca.csv';
  const destPath = path.resolve(__dirname, '../data/raw/eo_ca.csv');

  console.log(`Downloading ${url}...`);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to download IRS data: ${response.status} ${response.statusText}`);
  }

  const destDir = path.dirname(destPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  const fileStream = fs.createWriteStream(destPath);
  await finished(Readable.fromWeb(response.body).pipe(fileStream));
  
  console.log(`File saved to ${destPath}`);
}

downloadIrsData().catch(err => {
  console.error(err);
  process.exit(1);
});
