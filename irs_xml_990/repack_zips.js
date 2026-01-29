const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const yauzl = require('yauzl');
const os = require('os');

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

function checkYauzlCompatible(filePath) {
  return new Promise((resolve) => {
    let isResolved = false;
    const done = (result) => {
      if (!isResolved) {
        isResolved = true;
        resolve(result);
      }
    };

    yauzl.open(filePath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return done(false);

      zipfile.on('error', () => done(false));

      zipfile.on('entry', (entry) => {
        // yauzl supports 0 (Stored) and 8 (Deflated)
        if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
          zipfile.close();
          return done(false);
        }
        zipfile.readEntry();
      });

      zipfile.on('end', () => done(true));

      zipfile.readEntry();
    });
  });
}

(async () => {
  console.log(`Checking ${files.length} files in ${DATA_DIR} for yauzl compatibility...`);

  for (const file of files) {
    const filePath = path.join(DATA_DIR, file);
    
    // Check Yauzl Compatibility and Repack if needed
    const isCompatible = await checkYauzlCompatible(filePath);
    
    if (!isCompatible) {
      console.log(`Repacking ${file} (yauzl incompatible)...`);
      
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repack-'));
      const tempZip = path.join(DATA_DIR, `repack_${file}`);
      
      try {
        // Unzip to temp dir (unzip can often handle Deflate64 and other formats)
        execSync(`unzip -q "${filePath}" -d "${tempDir}"`, { stdio: 'ignore' });
        
        // Zip contents back up (standard zip uses Deflate, which yauzl supports)
        execSync(`zip -q -r "${tempZip}" .`, { cwd: tempDir, stdio: 'ignore' });
        
        // Replace original file with repacked file
        fs.renameSync(tempZip, filePath);
        console.log(`Successfully repacked ${file}`);
        
      } catch (err) {
        console.error(`Failed to repack ${file}: ${err.message}`);
        if (fs.existsSync(tempZip)) {
          fs.unlinkSync(tempZip);
        }
      } finally {
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      }
    }
  }
  
  console.log('Done.');
})();