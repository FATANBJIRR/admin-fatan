const CONFIG = {
    apiUrl: 'http://localhost:3000/api'
};

// Check authentication
function checkAuth() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        window.location.href = 'admin-login.html';
        return false;
    }
    return token;
}

// Initialize dashboard
document.addEventListener('DOMContentLoaded', function() {
    const token = checkAuth();
    if (!token) return;
    
    // Set admin username
    const username = localStorage.getItem('adminUsername');
    document.getElementById('adminUsername').textContent = username || 'Admin';
    
    // Load dashboard data
    loadDashboardStats();
    loadRecentTransactions();
    
    // Setup navigation
    setupNavigation();
    
    // Setup event listeners
    setupEventListeners();
    
    // Update time
    updateLastUpdate();
    setInterval(updateLastUpdate, 60000);
});

// Setup navigation
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.content-section');
    
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Remove active class from all
            navItems.forEach(nav => nav.classList.remove('active'));
            sections.forEach(section => section.classList.remove('active'));
            
            // Add active class
            item.classList.add('active');
            const sectionId = item.dataset.section + '-section';
            document.getElementById(sectionId).classList.add('active');
            
            // Update page title
            const title = item.textContent.trim();
            document.getElementById('pageTitle').textContent = title;
            
            // Load section data
            loadSectionData(item.dataset.section);
        });
    });
}

// Load section data
function loadSectionData(section) {
    switch(section) {
        case 'transactions':
            loadAllTransactions();
            break;
        case 'discounts':
            loadDiscounts();
            break;
        case 'products':
            loadProducts();
            break;
    }
}

// Setup event listeners
function setupEventListeners() {
    // Logout
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    // Refresh
    document.getElementById('refreshBtn').addEventListener('click', () => {
        const activeSection = document.querySelector('.nav-item.active').dataset.section;
        loadSectionData(activeSection);
        showNotification('Data berhasil direfresh', 'success');
    });
    
    // Filters
    document.getElementById('statusFilter')?.addEventListener('change', filterTransactions);
    document.getElementById('dateFilter')?.addEventListener('change', filterTransactions);
    
    // Export
    document.getElementById('exportBtn')?.addEventListener('click', exportTransactions);
    
    // Add discount
    document.getElementById('addDiscountBtn')?.addEventListener('click', openDiscountModal);
    document.getElementById('closeDiscountModal')?.addEventListener('click', closeDiscountModal);
    document.getElementById('discountForm')?.addEventListener('submit', saveDiscount);
    
    // Change password
    document.getElementById('changePasswordForm')?.addEventListener('submit', changePassword);
}

// Load dashboard stats
async function loadDashboardStats() {
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/stats`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            document.getElementById('totalRevenue').textContent = formatRupiah(data.stats.totalRevenue);
            document.getElementById('totalTransactions').textContent = data.stats.totalTransactions;
            document.getElementById('successTransactions').textContent = data.stats.successTransactions;
            document.getElementById('pendingTransactions').textContent = data.stats.pendingTransactions;
        }
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

// Load recent transactions
async function loadRecentTransactions() {
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/transactions?limit=5`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            displayRecentTransactions(data.transactions);
        }
    } catch (error) {
        console.error('Error loading recent transactions:', error);
    }
}

// Display recent transactions
function displayRecentTransactions(transactions) {
    const container = document.getElementById('recentTransactionsTable');
    
    if (!transactions || transactions.length === 0) {
        container.innerHTML = '<p class="empty-state">Belum ada transaksi</p>';
        return;
    }
    
    let html = `
        <table class="admin-table">
            <thead>
                <tr>
                    <th>Kode</th>
                    <th>Produk</th>
                    <th>User ID</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Tanggal</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    transactions.forEach(trx => {
        html += `
            <tr>
                <td>${trx.reference || trx.merchant_ref}</td>
                <td>${trx.product_name || '-'}</td>
                <td>${trx.user_id || '-'}</td>
                <td>${formatRupiah(trx.amount)}</td>
                <td><span class="status-badge status-${(trx.status || 'unpaid').toLowerCase()}">${trx.status}</span></td>
                <td>${formatDate(trx.created_at)}</td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    container.innerHTML = html;
}

// Load all transactions
async function loadAllTransactions() {
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/transactions`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            displayAllTransactions(data.transactions);
        }
    } catch (error) {
        console.error('Error loading transactions:', error);
    }
}

// Display all transactions
function displayAllTransactions(transactions) {
    const container = document.getElementById('transactionsTable');
    
    if (!transactions || transactions.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="icon">📭</div><p>Belum ada transaksi</p></div>';
        return;
    }
    
    let html = `
        <table class="admin-table">
            <thead>
                <tr>
                    <th>Kode</th>
                    <th>Produk</th>
                    <th>Item</th>
                    <th>User ID</th>
                    <th>WhatsApp</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Tanggal</th>
                    <th>Aksi</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    transactions.forEach(trx => {
        html += `
            <tr>
                <td>${trx.reference || trx.merchant_ref}</td>
                <td>${trx.product_name || '-'}</td>
                <td>${trx.item_name || '-'}</td>
                <td>${trx.user_id || '-'}</td>
                <td>${trx.whatsapp || '-'}</td>
                <td>${formatRupiah(trx.amount)}</td>
                <td><span class="status-badge status-${(trx.status || 'unpaid').toLowerCase()}">${trx.status}</span></td>
                <td>${formatDate(trx.created_at)}</td>
                <td>
                    <button class="action-btn btn-view" onclick="viewTransaction('${trx.reference || trx.merchant_ref}')">View</button>
                </td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    container.innerHTML = html;
}

// Filter transactions
function filterTransactions() {
    const status = document.getElementById('statusFilter').value;
    const date = document.getElementById('dateFilter').value;
    
    // Implement filter logic
    loadAllTransactions(); // Reload with filters
}

// Export transactions
function exportTransactions() {
    const token = checkAuth();
    window.open(`${CONFIG.apiUrl}/admin/transactions/export?token=${token}`, '_blank');
    showNotification('Ekspor dimulai...', 'success');
}

// Load discounts
async function loadDiscounts() {
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/discounts`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            displayDiscounts(data.discounts);
        }
    } catch (error) {
        console.error('Error loading discounts:', error);
    }
}

// Display discounts
function displayDiscounts(discounts) {
    const container = document.getElementById('discountsGrid');
    
    if (!discounts || discounts.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="icon">🎫</div><p>Belum ada diskon. Klik "Tambah Diskon" untuk memulai.</p></div>';
        return;
    }
    
    let html = '';
    
    discounts.forEach(discount => {
        const isActive = discount.status === 'active';
        const valueText = discount.type === 'percentage' 
            ? `${discount.value}%` 
            : formatRupiah(discount.value);
        
        html += `
            <div class="discount-card ${!isActive ? 'inactive' : ''}">
                <div class="discount-header">
                    <span class="discount-code">${discount.code}</span>
                    <span class="discount-badge ${isActive ? 'badge-active' : 'badge-inactive'}">
                        ${isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                </div>
                <div class="discount-info">
                    <p><strong>Diskon:</strong> ${valueText}</p>
                    <p><strong>Min. Pembelian:</strong> ${formatRupiah(discount.min_purchase || 0)}</p>
                    <p><strong>Kuota:</strong> ${discount.used || 0} / ${discount.quota}</p>
                    <p><strong>Berlaku:</strong> ${formatDate(discount.start_date)} - ${formatDate(discount.end_date)}</p>
                </div>
                <div class="discount-actions">
                    <button class="action-btn btn-edit" onclick="editDiscount('${discount.id}')">Edit</button>
                    <button class="action-btn btn-delete" onclick="deleteDiscount('${discount.id}')">Hapus</button>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// Open discount modal
function openDiscountModal() {
    document.getElementById('discountModalTitle').textContent = 'Tambah Diskon';
    document.getElementById('discountForm').reset();
    document.getElementById('discountId').value = '';
    document.getElementById('discountModal').style.display = 'block';
}

// Close discount modal
function closeDiscountModal() {
    document.getElementById('discountModal').style.display = 'none';
}

// Save discount
async function saveDiscount(e) {
    e.preventDefault();
    const token = checkAuth();
    
    const discountData = {
        id: document.getElementById('discountId').value,
        code: document.getElementById('discountCode').value.toUpperCase(),
        type: document.getElementById('discountType').value,
        value: parseFloat(document.getElementById('discountValue').value),
        min_purchase: parseFloat(document.getElementById('minPurchase').value) || 0,
        max_discount: parseFloat(document.getElementById('maxDiscount').value) || null,
        quota: parseInt(document.getElementById('discountQuota').value),
        start_date: document.getElementById('startDate').value,
        end_date: document.getElementById('endDate').value,
        status: document.getElementById('discountStatus').value
    };
    
    try {
        const url = discountData.id 
            ? `${CONFIG.apiUrl}/admin/discounts/${discountData.id}`
            : `${CONFIG.apiUrl}/admin/discounts`;
        
        const method = discountData.id ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(discountData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Diskon berhasil disimpan', 'success');
            closeDiscountModal();
            loadDiscounts();
        } else {
            showNotification(data.message || 'Gagal menyimpan diskon', 'error');
        }
    } catch (error) {
        console.error('Error saving discount:', error);
        showNotification('Terjadi kesalahan', 'error');
    }
}

// Edit discount
async function editDiscount(id) {
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/discounts/${id}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const discount = data.discount;
            document.getElementById('discountModalTitle').textContent = 'Edit Diskon';
            document.getElementById('discountId').value = discount.id;
            document.getElementById('discountCode').value = discount.code;
            document.getElementById('discountType').value = discount.type;
            document.getElementById('discountValue').value = discount.value;
            document.getElementById('minPurchase').value = discount.min_purchase || 0;
            document.getElementById('maxDiscount').value = discount.max_discount || '';
            document.getElementById('discountQuota').value = discount.quota;
            document.getElementById('startDate').value = discount.start_date;
            document.getElementById('endDate').value = discount.end_date;
            document.getElementById('discountStatus').value = discount.status;
            
            document.getElementById('discountModal').style.display = 'block';
        }
    } catch (error) {
        console.error('Error loading discount:', error);
    }
}

// Delete discount
async function deleteDiscount(id) {
    if (!confirm('Yakin ingin menghapus diskon ini?')) return;
    
    const token = checkAuth();
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/discounts/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Diskon berhasil dihapus', 'success');
            loadDiscounts();
        } else {
            showNotification(data.message || 'Gagal menghapus diskon', 'error');
        }
    } catch (error) {
        console.error('Error deleting discount:', error);
        showNotification('Terjadi kesalahan', 'error');
    }
}

// Load products
function loadProducts() {
    // Implementation for loading products
    const container = document.getElementById('productsGrid');
    container.innerHTML = '<div class="empty-state"><div class="icon">🎮</div><p>Fitur manajemen produk dalam pengembangan</p></div>';
}

// Change password
async function changePassword(e) {
    e.preventDefault();
    const token = checkAuth();
    
    const oldPassword = document.getElementById('oldPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    
    if (newPassword !== confirmPassword) {
        showNotification('Password baru tidak cocok', 'error');
        return;
    }
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/change-password`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ oldPassword, newPassword })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Password berhasil diubah', 'success');
            document.getElementById('changePasswordForm').reset();
        } else {
            showNotification(data.message || 'Gagal mengubah password', 'error');
        }
    } catch (error) {
        console.error('Error changing password:', error);
        showNotification('Terjadi kesalahan', 'error');
    }
}

// View transaction
function viewTransaction(reference) {
    alert('Detail transaksi: ' + reference);
    // Implement modal or redirect to detail page
}

// Logout
function logout() {
    if (confirm('Yakin ingin logout?')) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUsername');
        window.location.href = 'admin-login.html';
    }
}

// Update last update time
function updateLastUpdate() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('lastUpdate').textContent = timeString;
}

// Show notification
function showNotification(message, type = 'info') {
    // Simple notification (you can use toast library)
    alert(message);
}

// Format Rupiah
function formatRupiah(amount) {
    return 'Rp ' + parseInt(amount).toLocaleString('id-ID');
}

// Format Date
function formatDate(timestamp) {
    if (!timestamp) return '-';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('id-ID', { 
        day: '2-digit', 
        month: 'short', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}
