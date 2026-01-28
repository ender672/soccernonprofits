const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');

async function downloadEoInfo() {
  const url = 'https://www.irs.gov/pub/irs-soi/eo-info.pdf';
  const destPath = path.resolve(__dirname, '../data/raw/eo-info.pdf');

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to download IRS EO info: ${response.status} ${response.statusText}`);
  }

  const destDir = path.dirname(destPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  const fileStream = fs.createWriteStream(destPath);
  await finished(Readable.fromWeb(response.body).pipe(fileStream));
}

downloadEoInfo().catch(err => {
  console.error(err);
  process.exit(1);
});
