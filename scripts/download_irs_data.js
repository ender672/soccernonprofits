const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');

const REGIONAL_FILES = ['eo1.csv', 'eo2.csv', 'eo3.csv', 'eo4.csv'];

async function downloadFile(url, destPath) {
  console.log(`Downloading ${url}...`);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to download IRS data from ${url}: ${response.status} ${response.statusText}`);
  }

  const destDir = path.dirname(destPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  const fileStream = fs.createWriteStream(destPath);
  await finished(Readable.fromWeb(response.body).pipe(fileStream));
  console.log(`File saved to ${destPath}`);
}

async function downloadIrsData() {
  for (const file of REGIONAL_FILES) {
    const url = `https://www.irs.gov/pub/irs-soi/${file}`;
    const destPath = path.resolve(__dirname, `../data/raw/${file}`);
    await downloadFile(url, destPath);
  }
}

downloadIrsData().catch(err => {
  console.error(err);
  process.exit(1);
});
