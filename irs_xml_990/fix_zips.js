const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const args = process.argv.slice(2);
const yearArg = args.find(arg => !arg.startsWith('--'));
const YEAR = yearArg ? parseInt(yearArg) : 2024;

if (isNaN(YEAR)) {
  throw new Error('Invalid year provided.');
}

const DATA_DIR = path.resolve(__dirname, `../data/raw/${YEAR}_990`);

if (!fs.existsSync(DATA_DIR)) {
  throw new Error(`Data directory does not exist: ${DATA_DIR}`);
}

const files = fs.readdirSync(DATA_DIR).filter(file => file.endsWith('.zip'));

for (const file of files) {
  const filePath = path.join(DATA_DIR, file);
  
  try {
    // Check integrity using unzip -t (test) -q (quiet)
    execSync(`unzip -t -q "${filePath}"`, { stdio: 'ignore' });
  } catch (err) {
    // Integrity check failed, attempt to fix
    const tempPath = path.join(DATA_DIR, `fixed_${file}`);
    
    try {
      // zip -FF (fixfix) --out (output file)
      execSync(`zip -FF "${filePath}" --out "${tempPath}"`, { stdio: 'ignore' });
      
      // Replace original file with fixed file
      fs.renameSync(tempPath, filePath);
    } catch (fixErr) {
      throw new Error(`Failed to fix corrupted file ${file}: ${fixErr.message}`);
    }
  }
}
