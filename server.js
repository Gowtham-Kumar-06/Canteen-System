const express = require('express');
const mysql = require("mysql2/promise");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5002;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Serve static files from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Handle root route to serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Add this near the top of your routes
app.get('/api/test', (req, res) => {
    res.json({ 
        message: "API is working!",
        timestamp: new Date().toISOString()
    });
});

// ===== SIMPLE TEST ROUTE - ADD THIS AT THE TOP =====
app.get('/api/test', (req, res) => {
    res.json({ 
        message: "API is working!", 
        timestamp: new Date().toISOString(),
        env: process.env.NODE_ENV || 'development'
    });
});

// ===== ROOT ROUTE TO CHECK IF SERVER IS RUNNING =====
app.get('/', (req, res) => {
    res.json({ 
        status: "Server is running",
        message: "Canteen System API",
        endpoints: ["/api/test", "/api/menu", "/api/login", "/api/register"]
    });
});

// TiDB Cloud connection pool
let pool;

async function getPool() {
    if (!pool) {
        pool = mysql.createPool({
            host: process.env.TIDB_HOST,
            user: process.env.TIDB_USER,
            password: process.env.TIDB_PASSWORD,
            database: process.env.TIDB_DATABASE,
            port: 4000,
            ssl: {
                rejectUnauthorized: true
            },
            connectionLimit: 10,
            waitForConnections: true,
            enableKeepAlive: true,
            keepAliveInitialDelay: 0
        });
        console.log("✅ TiDB Cloud connected!");
    }
    return pool;
}

// ===== ADD THIS TEST ROUTE RIGHT HERE =====
app.get('/api/test-db', async (req, res) => {
    try {
        const pool = await getPool();
        const [result] = await pool.execute('SELECT 1 as connection_test');
        res.json({ 
            success: true, 
            message: "✅ Database connected successfully!",
            data: result,
            host: process.env.TIDB_HOST,
            user: process.env.TIDB_USER,
            database: process.env.TIDB_DATABASE
        });
    } catch (error) {
        console.error("❌ Database connection error:", error);
        res.status(500).json({ 
            success: false, 
            error: error.message,
            code: error.code,
            sqlMessage: error.sqlMessage,
            host: process.env.TIDB_HOST,
            user: process.env.TIDB_USER,
            database: process.env.TIDB_DATABASE
        });
    }
});

const JWT_SECRET = process.env.JWT_SECRET || "canteen-system-super-secret-key-2026-84421";

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: "Token required" });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: "Invalid token" });
        req.user = user;
        next();
    });
}

// ================= REGISTER =================
app.post('/api/register', async (req, res) => {
    const { admission_number, full_name, email, phone, password, user_type } = req.body;

    if (!admission_number || !password || !full_name) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const pool = await getPool();

        const [result] = await pool.execute(
            `INSERT INTO users (admission_number, full_name, email, phone, password, user_type) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [admission_number, full_name, email || null, phone || null, hashedPassword, user_type || 'student']
        );

        res.status(201).json({ message: "User registered successfully", userId: result.insertId });
    } catch (err) {
        console.error("Registration error:", err);
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: "Admission number already exists" });
        }
        res.status(500).json({ error: err.message });
    }
});

// ================= LOGIN =================
app.post('/api/login', async (req, res) => {
    const { admission_number, password } = req.body;

    try {
        const pool = await getPool();
        const [results] = await pool.execute(
            'SELECT * FROM users WHERE admission_number = ?',
            [admission_number]
        );

        if (results.length === 0) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const user = results[0];
        const valid = await bcrypt.compare(password, user.password);

        if (!valid) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const token = jwt.sign(
            {
                id: user.id,
                admission_number: user.admission_number,
                user_type: user.user_type,
                name: user.full_name
            },
            JWT_SECRET,
            { expiresIn: "24h" }
        );

        res.json({ token, userType: user.user_type });
    } catch (err) {
         console.error("Login error:", err);
        res.status(500).json({ error: err.message });
    }
});

// ================= GET MENU =================
app.get('/api/menu', async (req, res) => {
    try {
        const pool = await getPool();
        const [results] = await pool.execute(
            'SELECT * FROM menu_items'
        );
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ================= GET PROFILE =================
app.get('/api/users/profile', authenticateToken, async (req, res) => {
    try {
        const pool = await getPool();
        const [results] = await pool.execute(
            'SELECT admission_number, full_name, email, phone, user_type FROM users WHERE id = ?',
            [req.user.id]
        );
        res.json(results[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ================= PROFILE ALIAS =================
app.get("/api/profile", authenticateToken, async (req, res) => {
    try {
        const pool = await getPool();
        const [rows] = await pool.execute(
            "SELECT full_name, admission_number, email, phone, user_type FROM users WHERE id = ?",
            [req.user.id]
        );
        res.json(rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

// ================= CREATE ORDER =================
app.post('/api/orders', authenticateToken, async (req, res) => {
    const { items, totalAmount, paymentMethod } = req.body;

    if (!items || items.length === 0) {
        return res.status(400).json({ error: "Cart is empty" });
    }

    const orderNumber = "ORD" + Date.now();
    const paymentStatus = paymentMethod === "online" ? "paid" : "pending";

    try {
        const pool = await getPool();
        const [result] = await pool.execute(
            `INSERT INTO orders 
            (order_number, user_id, admission_number, total_amount, status, payment_method, payment_status)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                orderNumber,
                req.user.id,
                req.user.admission_number,
                totalAmount,
                "pending",
                paymentMethod,
                paymentStatus
            ]
        );

        const orderId = result.insertId;

        for (const item of items) {
            await pool.execute(
                `INSERT INTO order_items 
                (order_id, menu_item_id, quantity, price)
                VALUES (?, ?, ?, ?)`,
                [orderId, item.id, item.quantity, item.price]
            );
        }

        res.json({ message: "Order placed successfully", orderId });
    } catch (err) {
        console.error("Order Insert Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// ================= GET ALL ORDERS (Worker/Admin) =================
app.get('/api/orders', authenticateToken, async (req, res) => {
    if (req.user.user_type !== 'worker' && req.user.user_type !== 'admin') {
        return res.status(403).json({ error: "Access denied" });
    }

    try {
        const pool = await getPool();
        const [results] = await pool.execute(
            `SELECT o.*, u.full_name 
             FROM orders o
             JOIN users u ON o.user_id = u.id
             ORDER BY o.order_date DESC`
        );
        res.json(results);
    } catch (err) {
        console.error("Fetch orders error:", err);
        res.status(500).json({ error: err.message });
    }
});

// ================= GET STUDENT ORDERS =================
app.get('/api/orders/my-orders', authenticateToken, async (req, res) => {
    try {
        const pool = await getPool();
        const [results] = await pool.execute(
            'SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC',
            [req.user.id]
        );
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ================= UPDATE ORDER STATUS =================
app.put('/api/orders/:id/status', authenticateToken, async (req, res) => {
    if (req.user.user_type !== 'worker' && req.user.user_type !== 'admin') {
        return res.status(403).json({ error: "Unauthorized" });
    }

    const { status } = req.body;
    const orderId = req.params.id;

    try {
        const pool = await getPool();
        await pool.execute(
            "UPDATE orders SET status = ? WHERE id = ?",
            [status, orderId]
        );
        res.json({ message: "Order status updated successfully" });
    } catch (err) {
        console.error("Status update error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Export for Vercel
module.exports = app;

// For local development only
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Local server running on port ${PORT}`);
    });
}