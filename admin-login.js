const CONFIG = {
    apiUrl: 'http://localhost:3000/api'
};

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    // Show loading
    document.getElementById('loginBtnText').style.display = 'none';
    document.getElementById('loginBtnLoading').style.display = 'inline';
    
    try {
        const response = await fetch(`${CONFIG.apiUrl}/admin/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Save token
            localStorage.setItem('adminToken', data.token);
            localStorage.setItem('adminUsername', data.username);
            
            showSuccess('Login berhasil! Redirecting...');
            
            setTimeout(() => {
                window.location.href = 'admin-dashboard.html';
            }, 1000);
        } else {
            showError(data.message || 'Username atau password salah');
        }
    } catch (error) {
        console.error('Login error:', error);
        showError('Terjadi kesalahan saat login');
    } finally {
        // Hide loading
        document.getElementById('loginBtnText').style.display = 'inline';
        document.getElementById('loginBtnLoading').style.display = 'none';
    }
});

function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
    
    setTimeout(() => {
        errorDiv.style.display = 'none';
    }, 5000);
}

function showSuccess(message) {
    const successDiv = document.getElementById('successMessage');
    successDiv.textContent = message;
    successDiv.style.display = 'block';
}
