// debug-server.js
const express = require('express');
const app = express();
const PORT = 5002;

// Simple test server
app.use(express.json());
app.use(express.static('public'));

// Test endpoint
app.post('/api/register', (req, res) => {
    console.log('Registration attempt:', req.body);
    res.json({ 
        message: 'Test registration successful',
        data: req.body 
    });
});

app.get('/api/test', (req, res) => {
    res.json({ message: 'API is working!' });
});

app.listen(PORT, () => {
    console.log(`✅ Debug server running on http://localhost:${PORT}`);
    console.log(`📁 Serving files from: ${__dirname}/public`);
});