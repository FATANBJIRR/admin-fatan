const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// JWT Secret Key
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key-change-this-in-production';

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false // Allow inline scripts for development
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// Stricter rate limit for admin login
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5, // 5 attempts per 15 minutes
    message: 'Too many login attempts, please try again later'
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname)));

// Homepage route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Admin routes
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'admin-login.html'));
});

// Database simulation (gunakan MongoDB/MySQL di production)
const transactions = new Map();
const discounts = new Map();
const adminUsers = new Map();

// Initialize default admin user
// Password: admin123 (HARUS DIGANTI DI PRODUCTION!)
const defaultAdminPassword = bcrypt.hashSync('admin123', 10);
adminUsers.set('admin', {
    username: 'admin',
    password: defaultAdminPassword,
    created_at: Date.now()
});

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    
    try {
        const verified = jwt.verify(token, JWT_SECRET);
        req.admin = verified;
        next();
    } catch (error) {
        return res.status(403).json({ success: false, message: 'Invalid or expired token' });
    }
}

// Input validation and sanitization
function sanitizeInput(input) {
    if (typeof input === 'string') {
        return input.trim().replace(/[<>]/g, '');
    }
    return input;
}

// Tripay Configuration
const TRIPAY_API_KEY = process.env.TRIPAY_API_KEY || 'YOUR_API_KEY';
const TRIPAY_PRIVATE_KEY = process.env.TRIPAY_PRIVATE_KEY || 'YOUR_PRIVATE_KEY';
const TRIPAY_MERCHANT_CODE = process.env.TRIPAY_MERCHANT_CODE || 'YOUR_MERCHANT_CODE';
const TRIPAY_MODE = process.env.TRIPAY_MODE || 'sandbox'; // 'sandbox' or 'production'

const TRIPAY_BASE_URL = TRIPAY_MODE === 'production' 
    ? 'https://tripay.co.id/api' 
    : 'https://tripay.co.id/api-sandbox';

// Helper function to create signature
function createSignature(merchantRef, amount) {
    const data = TRIPAY_MERCHANT_CODE + merchantRef + amount;
    return crypto.createHmac('sha256', TRIPAY_PRIVATE_KEY)
        .update(data)
        .digest('hex');
}

// ==========================================
// ADMIN ROUTES (PROTECTED)
// ==========================================

// Admin Login
app.post('/api/admin/login', loginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body;
        
        // Sanitize input
        const cleanUsername = sanitizeInput(username);
        
        // Get admin user
        const admin = adminUsers.get(cleanUsername);
        
        if (!admin) {
            return res.status(401).json({ 
                success: false, 
                message: 'Username atau password salah' 
            });
        }
        
        // Verify password
        const validPassword = await bcrypt.compare(password, admin.password);
        
        if (!validPassword) {
            return res.status(401).json({ 
                success: false, 
                message: 'Username atau password salah' 
            });
        }
        
        // Generate JWT token
        const token = jwt.sign(
            { username: admin.username },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({
            success: true,
            token: token,
            username: admin.username
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan saat login'
        });
    }
});

// Get Dashboard Stats
app.get('/api/admin/stats', authenticateToken, (req, res) => {
    try {
        const allTransactions = Array.from(transactions.values());
        const now = Date.now() / 1000;
        const thisMonthStart = new Date();
        thisMonthStart.setDate(1);
        thisMonthStart.setHours(0, 0, 0, 0);
        const thisMonthTimestamp = thisMonthStart.getTime() / 1000;
        
        // Calculate stats
        const totalTransactions = allTransactions.length;
        const thisMonthTransactions = allTransactions.filter(t => t.created_at >= thisMonthTimestamp);
        const successTransactions = thisMonthTransactions.filter(t => t.status === 'PAID').length;
        const pendingTransactions = allTransactions.filter(t => t.status === 'UNPAID').length;
        const totalRevenue = thisMonthTransactions
            .filter(t => t.status === 'PAID')
            .reduce((sum, t) => sum + (t.amount || 0), 0);
        
        res.json({
            success: true,
            stats: {
                totalRevenue,
                totalTransactions,
                successTransactions,
                pendingTransactions
            }
        });
    } catch (error) {
        console.error('Error getting stats:', error);
        res.status(500).json({ success: false, message: 'Error getting stats' });
    }
});

// Get All Transactions
app.get('/api/admin/transactions', authenticateToken, (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 0;
        let allTransactions = Array.from(transactions.values());
        
        // Sort by date (newest first)
        allTransactions.sort((a, b) => b.created_at - a.created_at);
        
        if (limit > 0) {
            allTransactions = allTransactions.slice(0, limit);
        }
        
        res.json({
            success: true,
            transactions: allTransactions
        });
    } catch (error) {
        console.error('Error getting transactions:', error);
        res.status(500).json({ success: false, message: 'Error getting transactions' });
    }
});

// Get Discounts
app.get('/api/admin/discounts', authenticateToken, (req, res) => {
    try {
        const allDiscounts = Array.from(discounts.values());
        res.json({
            success: true,
            discounts: allDiscounts
        });
    } catch (error) {
        console.error('Error getting discounts:', error);
        res.status(500).json({ success: false, message: 'Error getting discounts' });
    }
});

// Get Single Discount
app.get('/api/admin/discounts/:id', authenticateToken, (req, res) => {
    try {
        const discount = discounts.get(req.params.id);
        
        if (!discount) {
            return res.status(404).json({ success: false, message: 'Discount not found' });
        }
        
        res.json({
            success: true,
            discount: discount
        });
    } catch (error) {
        console.error('Error getting discount:', error);
        res.status(500).json({ success: false, message: 'Error getting discount' });
    }
});

// Create Discount
app.post('/api/admin/discounts', authenticateToken, (req, res) => {
    try {
        const {
            code,
            type,
            value,
            min_purchase,
            max_discount,
            quota,
            start_date,
            end_date,
            status
        } = req.body;
        
        // Validate input
        if (!code || !type || !value || !quota) {
            return res.status(400).json({ 
                success: false, 
                message: 'Missing required fields' 
            });
        }
        
        // Sanitize code
        const cleanCode = sanitizeInput(code).toUpperCase();
        
        // Check if code already exists
        const existing = Array.from(discounts.values()).find(d => d.code === cleanCode);
        if (existing) {
            return res.status(400).json({ 
                success: false, 
                message: 'Kode voucher sudah ada' 
            });
        }
        
        const discountId = 'DISC-' + Date.now();
        const discountData = {
            id: discountId,
            code: cleanCode,
            type: sanitizeInput(type),
            value: parseFloat(value),
            min_purchase: parseFloat(min_purchase) || 0,
            max_discount: max_discount ? parseFloat(max_discount) : null,
            quota: parseInt(quota),
            used: 0,
            start_date: sanitizeInput(start_date),
            end_date: sanitizeInput(end_date),
            status: sanitizeInput(status) || 'active',
            created_at: Math.floor(Date.now() / 1000)
        };
        
        discounts.set(discountId, discountData);
        
        res.json({
            success: true,
            message: 'Diskon berhasil dibuat',
            discount: discountData
        });
    } catch (error) {
        console.error('Error creating discount:', error);
        res.status(500).json({ success: false, message: 'Error creating discount' });
    }
});

// Update Discount
app.put('/api/admin/discounts/:id', authenticateToken, (req, res) => {
    try {
        const discountId = req.params.id;
        const existingDiscount = discounts.get(discountId);
        
        if (!existingDiscount) {
            return res.status(404).json({ success: false, message: 'Discount not found' });
        }
        
        const {
            code,
            type,
            value,
            min_purchase,
            max_discount,
            quota,
            start_date,
            end_date,
            status
        } = req.body;
        
        const updatedDiscount = {
            ...existingDiscount,
            code: sanitizeInput(code).toUpperCase(),
            type: sanitizeInput(type),
            value: parseFloat(value),
            min_purchase: parseFloat(min_purchase) || 0,
            max_discount: max_discount ? parseFloat(max_discount) : null,
            quota: parseInt(quota),
            start_date: sanitizeInput(start_date),
            end_date: sanitizeInput(end_date),
            status: sanitizeInput(status),
            updated_at: Math.floor(Date.now() / 1000)
        };
        
        discounts.set(discountId, updatedDiscount);
        
        res.json({
            success: true,
            message: 'Diskon berhasil diupdate',
            discount: updatedDiscount
        });
    } catch (error) {
        console.error('Error updating discount:', error);
        res.status(500).json({ success: false, message: 'Error updating discount' });
    }
});

// Delete Discount
app.delete('/api/admin/discounts/:id', authenticateToken, (req, res) => {
    try {
        const discountId = req.params.id;
        const discount = discounts.get(discountId);
        
        if (!discount) {
            return res.status(404).json({ success: false, message: 'Discount not found' });
        }
        
        discounts.delete(discountId);
        
        res.json({
            success: true,
            message: 'Diskon berhasil dihapus'
        });
    } catch (error) {
        console.error('Error deleting discount:', error);
        res.status(500).json({ success: false, message: 'Error deleting discount' });
    }
});

// Change Admin Password
app.post('/api/admin/change-password', authenticateToken, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body;
        const username = req.admin.username;
        
        const admin = adminUsers.get(username);
        
        if (!admin) {
            return res.status(404).json({ success: false, message: 'Admin not found' });
        }
        
        // Verify old password
        const validPassword = await bcrypt.compare(oldPassword, admin.password);
        
        if (!validPassword) {
            return res.status(401).json({ 
                success: false, 
                message: 'Password lama salah' 
            });
        }
        
        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        admin.password = hashedPassword;
        adminUsers.set(username, admin);
        
        res.json({
            success: true,
            message: 'Password berhasil diubah'
        });
    } catch (error) {
        console.error('Error changing password:', error);
        res.status(500).json({ success: false, message: 'Error changing password' });
    }
});

// Apply Discount (for customer checkout)
app.post('/api/apply-discount', async (req, res) => {
    try {
        const { code, amount } = req.body;
        
        const cleanCode = sanitizeInput(code).toUpperCase();
        const discount = Array.from(discounts.values()).find(d => d.code === cleanCode);
        
        if (!discount) {
            return res.status(404).json({ 
                success: false, 
                message: 'Kode voucher tidak ditemukan' 
            });
        }
        
        // Check if discount is active
        if (discount.status !== 'active') {
            return res.status(400).json({ 
                success: false, 
                message: 'Voucher tidak aktif' 
            });
        }
        
        // Check quota
        if (discount.used >= discount.quota) {
            return res.status(400).json({ 
                success: false, 
                message: 'Kuota voucher sudah habis' 
            });
        }
        
        // Check date validity
        const now = new Date();
        const startDate = new Date(discount.start_date);
        const endDate = new Date(discount.end_date);
        
        if (now < startDate || now > endDate) {
            return res.status(400).json({ 
                success: false, 
                message: 'Voucher sudah tidak berlaku' 
            });
        }
        
        // Check minimum purchase
        if (amount < discount.min_purchase) {
            return res.status(400).json({ 
                success: false, 
                message: `Minimal pembelian ${discount.min_purchase}` 
            });
        }
        
        // Calculate discount
        let discountAmount = 0;
        if (discount.type === 'percentage') {
            discountAmount = (amount * discount.value) / 100;
            if (discount.max_discount && discountAmount > discount.max_discount) {
                discountAmount = discount.max_discount;
            }
        } else {
            discountAmount = discount.value;
        }
        
        const finalAmount = amount - discountAmount;
        
        res.json({
            success: true,
            discount: {
                code: discount.code,
                amount: discountAmount,
                final_amount: finalAmount
            }
        });
    } catch (error) {
        console.error('Error applying discount:', error);
        res.status(500).json({ success: false, message: 'Error applying discount' });
    }
});

// ==========================================
// PUBLIC ROUTES (PAYMENT GATEWAY)
// ==========================================

// Helper function to create signature
function createSignature(merchantRef, amount) {
    const data = TRIPAY_MERCHANT_CODE + merchantRef + amount;
    return crypto.createHmac('sha256', TRIPAY_PRIVATE_KEY)
        .update(data)
        .digest('hex');
}

// Database simulation (gunakan MongoDB/MySQL di production)
const transactions = new Map();

// Routes

// Get payment channels
app.get('/api/payment-channels', async (req, res) => {
    try {
        const response = await axios.get(`${TRIPAY_BASE_URL}/merchant/payment-channel`, {
            headers: {
                'Authorization': `Bearer ${TRIPAY_API_KEY}`
            }
        });

        res.json({
            success: true,
            data: response.data.data
        });
    } catch (error) {
        console.error('Error fetching payment channels:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch payment channels',
            error: error.response?.data || error.message
        });
    }
});

// Create transaction
app.post('/api/create-transaction', async (req, res) => {
    try {
        const {
            method,
            merchant_ref,
            amount,
            customer_name,
            customer_email,
            customer_phone,
            order_items,
            return_url,
            expired_time
        } = req.body;

        // Create signature
        const signature = createSignature(merchant_ref, amount);

        // Prepare request data
        const requestData = {
            method: method,
            merchant_ref: merchant_ref,
            amount: amount,
            customer_name: customer_name,
            customer_email: customer_email,
            customer_phone: customer_phone,
            order_items: order_items,
            return_url: return_url,
            expired_time: expired_time,
            signature: signature
        };

        console.log('Creating transaction with data:', requestData);

        // Call Tripay API
        const response = await axios.post(
            `${TRIPAY_BASE_URL}/transaction/create`,
            requestData,
            {
                headers: {
                    'Authorization': `Bearer ${TRIPAY_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        // Save transaction to database
        const transactionData = {
            ...response.data.data,
            order_items: order_items,
            created_at: Math.floor(Date.now() / 1000)
        };
        
        transactions.set(merchant_ref, transactionData);

        res.json({
            success: true,
            data: response.data.data
        });

    } catch (error) {
        console.error('Error creating transaction:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to create transaction',
            error: error.response?.data || error.message
        });
    }
});

// Get transaction detail
app.get('/api/transaction-detail/:reference', async (req, res) => {
    try {
        const { reference } = req.params;

        const response = await axios.get(
            `${TRIPAY_BASE_URL}/transaction/detail`,
            {
                params: { reference },
                headers: {
                    'Authorization': `Bearer ${TRIPAY_API_KEY}`
                }
            }
        );

        res.json({
            success: true,
            data: response.data.data
        });

    } catch (error) {
        console.error('Error fetching transaction detail:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch transaction detail',
            error: error.response?.data || error.message
        });
    }
});

// Check transaction status (simplified)
app.get('/api/transaction-status/:reference', async (req, res) => {
    try {
        const { reference } = req.params;

        const response = await axios.get(
            `${TRIPAY_BASE_URL}/transaction/detail`,
            {
                params: { reference },
                headers: {
                    'Authorization': `Bearer ${TRIPAY_API_KEY}`
                }
            }
        );

        res.json({
            success: true,
            data: {
                reference: response.data.data.reference,
                merchant_ref: response.data.data.merchant_ref,
                payment_name: response.data.data.payment_name,
                amount: response.data.data.amount,
                status: response.data.data.status,
                created_at: response.data.data.created_at
            }
        });

    } catch (error) {
        console.error('Error checking transaction status:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to check transaction status',
            error: error.response?.data || error.message
        });
    }
});

// Callback handler from Tripay
app.post('/api/callback', (req, res) => {
    try {
        const callbackSignature = req.headers['x-callback-signature'];
        const callbackEvent = req.headers['x-callback-event'];
        
        console.log('Received callback:', callbackEvent);

        // Validate signature
        const json = JSON.stringify(req.body);
        const signature = crypto.createHmac('sha256', TRIPAY_PRIVATE_KEY)
            .update(json)
            .digest('hex');

        if (signature !== callbackSignature) {
            return res.status(400).json({
                success: false,
                message: 'Invalid signature'
            });
        }

        const data = req.body;

        // Handle payment status
        if (callbackEvent === 'payment_status') {
            const reference = data.reference;
            const status = data.status;

            console.log(`Transaction ${reference} status: ${status}`);

            // Update transaction in database
            if (transactions.has(data.merchant_ref)) {
                const transaction = transactions.get(data.merchant_ref);
                transaction.status = status;
                transactions.set(data.merchant_ref, transaction);
            }

            // Handle berdasarkan status
            if (status === 'PAID') {
                // Proses pembayaran berhasil
                console.log('Payment successful, processing order...');
                
                // Di sini Anda bisa:
                // 1. Kirim diamond ke game (integrasi dengan API game)
                // 2. Kirim notifikasi WhatsApp
                // 3. Update database
                // 4. Kirim email konfirmasi
                
                processOrder(data);
            }

            res.json({ success: true });
        } else {
            res.json({ success: true });
        }

    } catch (error) {
        console.error('Callback error:', error);
        res.status(500).json({
            success: false,
            message: 'Callback processing failed'
        });
    }
});

// Process order after payment
async function processOrder(paymentData) {
    console.log('Processing order for reference:', paymentData.reference);
    
    // Di sini implementasikan:
    // 1. Kirim diamond ke game account
    // 2. Kirim notifikasi ke customer
    // 3. Update status di database
    
    // Contoh: Kirim notifikasi WhatsApp (gunakan Fonnte/WA Gateway)
    try {
        const transaction = transactions.get(paymentData.merchant_ref);
        if (transaction && transaction.order_items && transaction.order_items.length > 0) {
            const item = transaction.order_items[0];
            const message = `
*Pembayaran Berhasil!*

Terima kasih atas pembayaran Anda.
Pesanan: ${item.name}
Total: Rp ${paymentData.amount.toLocaleString('id-ID')}

Diamond akan segera masuk ke akun game Anda dalam 1-5 menit.

Kode Transaksi: ${paymentData.reference}
            `.trim();

            console.log('Would send WhatsApp message:', message);
            // Implementasi kirim WA disini
        }
    } catch (error) {
        console.error('Error processing order:', error);
    }
}

// Get all transactions (for admin)
app.get('/api/transactions', (req, res) => {
    const allTransactions = Array.from(transactions.values());
    res.json({
        success: true,
        data: allTransactions
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Server is running',
        mode: TRIPAY_MODE,
        timestamp: new Date().toISOString()
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        success: false,
        message: 'Something went wrong!',
        error: err.message
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Mode: ${TRIPAY_MODE}`);
    console.log(`API URL: http://localhost:${PORT}/api`);
});

module.exports = app;
