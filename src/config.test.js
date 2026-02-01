const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { loadConfig } = require('./config');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'soccer-config-test-'));

beforeEach(() => {
  // Clear environment variable before each test
  delete process.env.SOCCER_NONPROFITS_CONFIG_PATH;
  
  // Remove default config file if it exists in current working directory
  const defaultConfigPath = path.join(process.cwd(), 'soccer-nonprofits-config.yaml');
  if (fs.existsSync(defaultConfigPath)) {
    fs.renameSync(defaultConfigPath, defaultConfigPath + '.bak');
  }
});

afterEach(() => {
  // Restore default config file if it was backed up
  const defaultConfigPath = path.join(process.cwd(), 'soccer-nonprofits-config.yaml');
  if (fs.existsSync(defaultConfigPath + '.bak')) {
    fs.renameSync(defaultConfigPath + '.bak', defaultConfigPath);
  }
});

test('returns defaults when no config file exists', () => {
  const config = loadConfig();
  assert.strictEqual(config.dataDir, path.resolve(process.cwd(), './data/raw'));
});

test('loads config from custom path via environment variable', () => {
  const customConfigPath = path.join(tempDir, 'custom-config.yaml');
  const customDataDir = '/tmp/custom-data';
  fs.writeFileSync(customConfigPath, `dataDir: ${customDataDir}`);

  process.env.SOCCER_NONPROFITS_CONFIG_PATH = customConfigPath;
  const config = loadConfig();

  assert.strictEqual(config.dataDir, path.resolve(process.cwd(), customDataDir));
});

test('loads config from default path', () => {
  const defaultConfigPath = path.join(process.cwd(), 'soccer-nonprofits-config.yaml');
  const customDataDir = './custom-data-default';
  fs.writeFileSync(defaultConfigPath, `dataDir: ${customDataDir}`);

  try {
    const config = loadConfig();
    assert.strictEqual(config.dataDir, path.resolve(process.cwd(), customDataDir));
  } finally {
    fs.unlinkSync(defaultConfigPath);
  }
});

test('merges defaults with loaded config', () => {
  const customConfigPath = path.join(tempDir, 'merge-config.yaml');
  fs.writeFileSync(customConfigPath, 'customOption: true');

  process.env.SOCCER_NONPROFITS_CONFIG_PATH = customConfigPath;
  const config = loadConfig();

  assert.strictEqual(config.dataDir, path.resolve(process.cwd(), './data/raw'));
  assert.strictEqual(config.customOption, true);
});

test('handles absolute dataDir path', () => {
  const customConfigPath = path.join(tempDir, 'abs-config.yaml');
  const absDataDir = path.resolve(tempDir, 'absolute-data');
  fs.writeFileSync(customConfigPath, `dataDir: ${absDataDir}`);

  process.env.SOCCER_NONPROFITS_CONFIG_PATH = customConfigPath;
  const config = loadConfig();

  assert.strictEqual(config.dataDir, absDataDir);
});
