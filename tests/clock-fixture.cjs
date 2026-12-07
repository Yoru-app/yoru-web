// Test child process only: synthetic clock controlled through an isolated fixture file.
const fs = require('fs');
const realNow = Date.now;
Date.now = () => realNow() + Number(fs.readFileSync(process.env.YORU_TEST_CLOCK_FILE, 'utf8') || 0);
