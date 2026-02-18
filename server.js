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

let db;

async function connectDB() {
    db = await mysql.createConnection({
        host: "localhost",
        user: "root",
        password: "nani84421",
        database: "canteen_system",
        port: 5320
    });
    console.log("Connected to MySQL database");
}
connectDB();

const JWT_SECRET = "super-secret-key";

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

        const [result] = await db.execute(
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
        const [results] = await db.execute(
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
        res.status(500).json({ error: err.message });
    }
});

// ================= GET MENU =================
app.get('/api/menu', async (req, res) => {
    try {
        const [results] = await db.execute(
            'SELECT * FROM menu_items WHERE is_available = 1'
        );
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ================= GET PROFILE =================
app.get('/api/users/profile', authenticateToken, async (req, res) => {
    try {
        const [results] = await db.execute(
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
        const [rows] = await db.execute(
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
        const [result] = await db.execute(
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
            await db.execute(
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
        const [results] = await db.execute(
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
        const [results] = await db.execute(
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
        await db.execute(
            "UPDATE orders SET status = ? WHERE id = ?",
            [status, orderId]
        );
        res.json({ message: "Order status updated successfully" });
    } catch (err) {
        console.error("Status update error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});