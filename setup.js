const fs = require('fs');
const { exec } = require('child_process');

console.log('🚀 Setting up Canteen System...');

// Create package.json
const packageJson = {
  name: "canteen-system",
  version: "1.0.0",
  description: "Canteen Pre-Order System",
  main: "server.js",
  scripts: {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  keywords: ["canteen", "food", "ordering", "system"],
  author: "",
  license: "ISC",
  dependencies: {
    "express": "^4.18.2",
    "mysql2": "^3.6.0",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.0.0",
    "cors": "^2.8.5",
    "dotenv": "^16.0.3"
  }
};

fs.writeFileSync('package.json', JSON.stringify(packageJson, null, 2));
console.log('✅ Created package.json');

// Install dependencies
console.log('📦 Installing dependencies...');
exec('npm install', (error, stdout, stderr) => {
  if (error) {
    console.error(`❌ Error: ${error.message}`);
    return;
  }
  if (stderr) {
    console.error(`⚠️ Warning: ${stderr}`);
  }
  console.log(stdout);
  console.log('✅ Dependencies installed');
  
  // Create .env file if it doesn't exist
  if (!fs.existsSync('.env')) {
    const envContent = `DB_HOST=localhost
DB_USER=root
DB_PASSWORD=nani84421
DB_NAME=canteen_system
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=5320`;
    
    fs.writeFileSync('.env', envContent);
    console.log('✅ Created .env file');
  }
  
  // Create public folder if it doesn't exist
  if (!fs.existsSync('public')) {
    fs.mkdirSync('public');
    console.log('✅ Created public folder');
  }
  
  console.log('\n🎉 Setup complete!');
  console.log('\nNext steps:');
  console.log('1. Copy server.js code to server.js file');
  console.log('2. Create index.html, style.css, script.js in public folder');
  console.log('3. Run: node server.js');
  console.log('4. Open: http://localhost:5001');
});