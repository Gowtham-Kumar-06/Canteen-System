// fix-port.js
const { exec } = require('child_process');
const fs = require('fs');
const os = require('os');

console.log('🔧 Fixing port issues...');

const platform = os.platform();

// Kill process on port 5000
if (platform === 'win32') {
    // Windows
    exec('netstat -ano | findstr :5000', (error, stdout) => {
        if (stdout) {
            const lines = stdout.trim().split('\n');
            lines.forEach(line => {
                const parts = line.trim().split(/\s+/);
                const pid = parts[parts.length - 1];
                if (pid && !isNaN(pid)) {
                    console.log(`🛑 Killing process ${pid} using port 5000...`);
                    exec(`taskkill /PID ${pid} /F`, (err) => {
                        if (err) console.log(`Could not kill process ${pid}`);
                    });
                }
            });
        }
        console.log('✅ Port 5000 should be free now');
        console.log('\n👉 Run: node server.js');
    });
} else {
    // Mac/Linux
    exec('lsof -ti:5000', (error, stdout) => {
        if (stdout) {
            const pids = stdout.trim().split('\n');
            pids.forEach(pid => {
                if (pid) {
                    console.log(`🛑 Killing process ${pid} using port 5000...`);
                    exec(`kill -9 ${pid}`);
                }
            });
        }
        console.log('✅ Port 5000 should be free now');
        console.log('\n👉 Run: node server.js');
    });
}