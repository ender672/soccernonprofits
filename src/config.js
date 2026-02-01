const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const defaults = {
  dataDir: './data/raw',
};

function loadConfig() {
  let configPath;

  const ENV_OVERRIDE_VAR = 'SOCCER_NONPROFITS_CONFIG_PATH';
  if (process.env[ENV_OVERRIDE_VAR]) {
    configPath = path.resolve(process.env[ENV_OVERRIDE_VAR]);
  } else {
    configPath = path.join(process.cwd(), 'soccer-nonprofits-config.yaml');
  }

  let loadedConfig = {};
  if (fs.existsSync(configPath)) {
    const fileContent = fs.readFileSync(configPath, 'utf8');
    loadedConfig = yaml.load(fileContent);
  }
  const finalConfig = { ...defaults, ...loadedConfig };

  if (finalConfig.dataDir) {
    finalConfig.dataDir = path.resolve(process.cwd(), finalConfig.dataDir);
  }

  return finalConfig;
}

module.exports = { loadConfig };
