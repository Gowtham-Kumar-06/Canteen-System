document.addEventListener("DOMContentLoaded", function () {
    // Test QR code generation on page load
    console.log("Testing QR code generation...");
    const testImg = new Image();
    testImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=test';
    testImg.onload = () => console.log('✅ QR Server is working!');
    testImg.onerror = () => console.log('❌ QR Server failed, will use fallback');

    const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? "http://localhost:5002/api" 
    : "https://canteen-system-cyan.vercel.app/api";

    let token = localStorage.getItem("token");
    let currentUser = null;
    let menuItems = [];
    let cart = [];

    // ================= SESSION MANAGEMENT =================
    // Check if this is a new session/new window
    function checkSession() {
        const sessionId = sessionStorage.getItem('sessionId');
        if (!sessionId) {
            // New window/tab - generate new session ID
            sessionStorage.setItem('sessionId', Date.now().toString());
            
            // If user was logged in from another window, force logout
            if (token) {
                localStorage.removeItem("token");
                token = null;
                currentUser = null;
                showLogin();
                showToast('New window detected. Please login again.', 'warning');
                return false;
            }
        }
        return true;
    }

    // Call session check
    checkSession();

    // ================= PAGE REFERENCES =================
    const pages = {
        login: document.getElementById("loginPage"),
        register: document.getElementById("registerPage"),
        app: document.getElementById("appContainer")
    };

    const dashboards = {
        student: document.getElementById("studentDashboard"),
        worker: document.getElementById("workerDashboard"),
        admin: document.getElementById("adminDashboard")
    };

    const checkoutModal = document.getElementById("checkoutModal");
    const closeModalBtn = document.querySelector("#checkoutModal .close-modal");
    const confirmOrderBtn = document.getElementById("confirmOrderBtn");

    // ================= PAGE SWITCH =================
    function showLogin() {
        pages.login.classList.add("active");
        pages.register.classList.remove("active");
        pages.app.classList.remove("active");
    }

    function showRegister() {
        pages.register.classList.add("active");
        pages.login.classList.remove("active");
        pages.app.classList.remove("active");
    }

    function showApp() {
        pages.app.classList.add("active");
        pages.login.classList.remove("active");
        pages.register.classList.remove("active");

        document.querySelectorAll(".dashboard").forEach(d => d.style.display = "none");

        console.log("Current user type:", currentUser.userType);

        if (currentUser.userType === "worker") {
            console.log("Showing worker dashboard");
            dashboards.worker.style.display = "flex";
            setupWorkerNavigation();
            // Load menu items into global array first
            loadMenuItemsForWorker();
        } else if (currentUser.userType === "admin") {
            dashboards.admin.style.display = "flex";
            // Setup admin navigation
        } else {
            console.log("Showing student dashboard");
            dashboards.student.style.display = "flex";
            setupStudentNavigation();
            loadStudentDashboard();
        }

        const userNameElement = document.getElementById("userName");
        if (userNameElement && currentUser) {
            userNameElement.textContent = currentUser.fullName;
        }
    }

    // ================= AUTH CHECK =================
    if (token) {
        try {
            const payload = JSON.parse(atob(token.split(".")[1]));
            currentUser = {
                id: payload.id,
                fullName: payload.name,
                userType: payload.user_type,
                admission: payload.admission_number
            };
            // Load menu items from localStorage if available
            loadMenuItemsFromStorage();
            showApp();
        } catch {
            localStorage.removeItem("token");
            showLogin();
        }
    } else {
        showLogin();
    }

    // ================= STORAGE FUNCTIONS =================
    function saveMenuItemsToStorage() {
        localStorage.setItem('canteenMenuItems', JSON.stringify(menuItems));
    }

    function loadMenuItemsFromStorage() {
        const stored = localStorage.getItem('canteenMenuItems');
        if (stored) {
            try {
                menuItems = JSON.parse(stored);
            } catch (e) {
                console.error('Error loading stored menu items', e);
            }
        }
    }

    // ================= LOGIN =================
    document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();

        const admission = document.getElementById("loginAdmissionNumber").value;
        const password = document.getElementById("loginPassword").value;

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ admission_number: admission, password })
            });

            const data = await response.json();

            if (response.ok) {
                token = data.token;
                localStorage.setItem("token", token);

                const payload = JSON.parse(atob(token.split(".")[1]));
                currentUser = {
                    id: payload.id,
                    fullName: payload.name,
                    userType: payload.user_type,
                    admission: payload.admission_number
                };

                // Load menu items when logging in
                await fetchMenuItemsFromServer();
                showApp();
            } else {
                alert(data.error || "Login failed");
            }
        } catch (error) {
            alert("Server error. Please try again.");
        }
    });

    // ================= REGISTER =================
    document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();

        const password = document.getElementById("regPassword").value;
        const confirm = document.getElementById("regConfirmPassword").value;

        if (password !== confirm) {
            alert("Passwords do not match");
            return;
        }

        try {
            const response = await fetch(`${API_URL}/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    admission_number: document.getElementById("regAdmissionNumber").value,
                    full_name: document.getElementById("regFullName").value,
                    email: document.getElementById("regEmail").value,
                    phone: document.getElementById("regPhone").value,
                    user_type: document.getElementById("regUserType").value,
                    password
                })
            });

            const data = await response.json();

            if (response.ok) {
                alert("Registration successful! Please login.");
                showLogin();
            } else {
                alert(data.error || "Registration failed");
            }
        } catch (error) {
            alert("Server error. Please try again.");
        }
    });

    // ================= SHOW LOGIN/REGISTER LINKS =================
    document.getElementById("showRegister")?.addEventListener("click", (e) => {
        e.preventDefault();
        showRegister();
    });

    document.getElementById("showLogin")?.addEventListener("click", (e) => {
        e.preventDefault();
        showLogin();
    });

    // ================= LOGOUT =================
    document.getElementById("logoutBtn")?.addEventListener("click", () => {
        localStorage.removeItem("token");
        sessionStorage.removeItem('sessionId');
        location.reload();
    });

    // ================= FETCH MENU FROM SERVER =================
    async function fetchMenuItemsFromServer() {
        try {
            const response = await fetch(`${API_URL}/menu`);
            if (response.ok) {
                const items = await response.json();
                menuItems = items;
                saveMenuItemsToStorage();
                return items;
            }
        } catch (error) {
            console.error("Error fetching menu from server:", error);
        }
        return [];
    }

    // ================= STUDENT DASHBOARD SETUP =================
    function setupStudentNavigation() {
        const links = document.querySelectorAll("#studentDashboard .nav-link");

        links.forEach(link => {
            link.addEventListener("click", (e) => {
                e.preventDefault();

                const pageId = link.getAttribute("data-page");

                links.forEach(l => l.classList.remove("active"));
                link.classList.add("active");

                document.querySelectorAll("#studentDashboard .page-content")
                    .forEach(p => p.classList.remove("active"));

                const page = document.getElementById(pageId);
                if (page) page.classList.add("active");

                if (pageId === "studentMenu") loadMenu();
                if (pageId === "studentOrders") loadStudentOrders();
                if (pageId === "studentProfile") loadProfile();
            });
        });

        // Default page = Menu
        const defaultLink = document.querySelector("#studentDashboard .nav-link");
        if (defaultLink) defaultLink.click();
    }

    function loadStudentDashboard() {
        loadMenu();
        updateCart();
    }

    // ================= LOAD MENU FOR STUDENT =================
    async function loadMenu() {
        try {
            // First try to get from server, then fallback to localStorage
            let items = await fetchMenuItemsFromServer();
            if (!items || items.length === 0) {
                items = menuItems;
            } else {
                menuItems = items;
            }

            const menuContainer = document.getElementById("menuContainer");
            if (!menuContainer) return;

            menuContainer.innerHTML = "";

            // Filter only available items for students
            const availableItems = menuItems.filter(item => item.is_available !== false);

            if (availableItems.length === 0) {
                menuContainer.innerHTML = "<p style='text-align: center; padding: 40px;'>No items available at the moment</p>";
                return;
            }

            availableItems.forEach(item => {
                const cartItem = cart.find(c => c.id === item.id);
                const quantity = cartItem ? cartItem.quantity : 0;

                menuContainer.innerHTML += `
                    <div class="menu-item">
                        <div class="menu-item-img">
                            <i class="fas fa-utensils"></i>
                        </div>
                        <div class="menu-item-content">
                            <h3>${item.name}</h3>
                            <p>${item.description || 'Delicious food item'}</p>
                            <div class="menu-item-price">
                                <span class="price">₹${item.price}</span>
                                <div class="quantity-controls">
                                    <button class="quantity-btn minus-btn" data-id="${item.id}" ${quantity === 0 ? 'disabled' : ''}>-</button>
                                    <span class="quantity" id="qty-${item.id}">${quantity}</span>
                                    <button class="quantity-btn plus-btn" data-id="${item.id}">+</button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            });

            // Add event listeners to plus/minus buttons
            document.querySelectorAll('.plus-btn').forEach(btn => {
                btn.addEventListener('click', () => addToCart(parseInt(btn.dataset.id)));
            });

            document.querySelectorAll('.minus-btn').forEach(btn => {
                btn.addEventListener('click', () => removeFromCart(parseInt(btn.dataset.id)));
            });

        } catch (error) {
            console.error("Error loading menu:", error);
        }
    }

    // ================= CART FUNCTIONS =================
    function addToCart(itemId) {
        const item = menuItems.find(i => i.id === itemId);
        if (!item) return;

        // Check if item is available
        if (item.is_available === false) {
            showToast('This item is currently not available', 'error');
            return;
        }

        const existingItem = cart.find(i => i.id === itemId);
        if (existingItem) {
            existingItem.quantity++;
        } else {
            cart.push({
                id: item.id,
                name: item.name,
                price: item.price,
                quantity: 1
            });
        }

        updateCart();
        updateMenuQuantity(itemId);
    }

    function removeFromCart(itemId) {
        const existingItem = cart.find(i => i.id === itemId);
        if (existingItem) {
            if (existingItem.quantity > 1) {
                existingItem.quantity--;
            } else {
                cart = cart.filter(i => i.id !== itemId);
            }
        }
        updateCart();
        updateMenuQuantity(itemId);
    }

    function updateMenuQuantity(itemId) {
        const qtySpan = document.getElementById(`qty-${itemId}`);
        if (qtySpan) {
            const cartItem = cart.find(i => i.id === itemId);
            qtySpan.textContent = cartItem ? cartItem.quantity : 0;

            const minusBtn = qtySpan.parentElement.querySelector('.minus-btn');
            if (minusBtn) {
                minusBtn.disabled = !cartItem || cartItem.quantity === 0;
            }
        }
    }

    function updateCart() {
        const cartItems = document.getElementById("cartItems");
        const cartTotal = document.getElementById("cartTotal");

        if (!cartItems || !cartTotal) return;

        cartItems.innerHTML = "";
        let total = 0;

        cart.forEach(item => {
            const itemTotal = item.price * item.quantity;
            total += itemTotal;

            cartItems.innerHTML += `
                <div class="cart-item">
                    <div>
                        <strong>${item.name}</strong> x ${item.quantity}
                    </div>
                    <div>₹${itemTotal}</div>
                </div>
            `;
        });

        cartTotal.textContent = total;
    }

    // ================= CHECKOUT =================
    document.getElementById("checkoutBtn")?.addEventListener("click", () => {
        if (!cart.length) {
            alert("Cart is empty");
            return;
        }

        // Check if all items in cart are still available
        const unavailableItems = cart.filter(cartItem => {
            const menuItem = menuItems.find(m => m.id === cartItem.id);
            return menuItem && menuItem.is_available === false;
        });

        if (unavailableItems.length > 0) {
            const names = unavailableItems.map(i => i.name).join(', ');
            alert(`The following items are no longer available: ${names}. Please remove them from cart.`);
            return;
        }

        checkoutModal.classList.add("active");

        const checkoutItems = document.getElementById("checkoutItems");
        const checkoutTotal = document.getElementById("checkoutTotal");
        const qrContainer = document.getElementById("qrCodeContainer");
        const confirmOrderBtn = document.getElementById("confirmOrderBtn");

        checkoutItems.innerHTML = "";
        let total = 0;

        cart.forEach(item => {
            const itemTotal = item.price * item.quantity;
            total += itemTotal;

            checkoutItems.innerHTML += `
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span>${item.name} x ${item.quantity}</span>
                    <span>₹${itemTotal}</span>
                </div>
            `;
        });

        checkoutTotal.textContent = total;
        
        // Hide QR code initially
        qrContainer.style.display = "none";
        qrContainer.innerHTML = "";
        
        // Reset to cash payment as default
        const cashRadio = document.querySelector('input[name="paymentMethod"][value="cash"]');
        if (cashRadio) {
            cashRadio.checked = true;
            confirmOrderBtn.textContent = "Confirm Order (Cash on Pickup)";
        }
    });

    // CLOSE MODAL
    closeModalBtn?.addEventListener("click", () => {
        checkoutModal.classList.remove("active");
    });

    // PAYMENT METHOD CHANGE
    const paymentRadios = document.querySelectorAll('input[name="paymentMethod"]');
    paymentRadios.forEach(radio => {
        radio.addEventListener('change', function(e) {
            const qrContainer = document.getElementById("qrCodeContainer");
            const checkoutTotal = document.getElementById("checkoutTotal");
            const confirmOrderBtn = document.getElementById("confirmOrderBtn");
            
            if (this.value === 'online') {
                const amount = parseFloat(checkoutTotal.textContent);
                if (amount > 0) {
                    generateQRCode(amount);
                }
                confirmOrderBtn.textContent = "Pay with UPI";
            } else {
                qrContainer.style.display = "none";
                qrContainer.innerHTML = "";
                confirmOrderBtn.textContent = "Confirm Order (Cash on Pickup)";
            }
        });
    });

    // GENERATE QR CODE
    function generateQRCode(amount) {
        const upiID = "9618919586-2@axl"; // CHANGE THIS TO YOUR ACTUAL UPI ID
        const payeeName = "JNTUA Canteen";
        const note = "Canteen Order";
        
        const upiURL = `upi://pay?pa=${upiID}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
        
        const qrContainer = document.getElementById("qrCodeContainer");
        qrContainer.innerHTML = "";
        qrContainer.style.display = "flex";
        qrContainer.style.flexDirection = "column";
        qrContainer.style.alignItems = "center";
        qrContainer.style.justifyContent = "center";
        qrContainer.style.padding = "20px";
        qrContainer.style.backgroundColor = "#f9f9f9";
        qrContainer.style.borderRadius = "10px";
        qrContainer.style.margin = "15px 0";
        
        const instructions = document.createElement('p');
        instructions.innerHTML = `Scan to pay <strong>₹${amount}</strong><br>Using any UPI app`;
        instructions.style.marginBottom = "15px";
        instructions.style.fontWeight = "bold";
        instructions.style.color = "#333";
        qrContainer.appendChild(instructions);
        
        const qrImg = document.createElement('img');
        qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(upiURL)}`;
        qrImg.alt = "UPI QR Code";
        qrImg.style.width = "220px";
        qrImg.style.height = "220px";
        qrImg.style.border = "3px solid white";
        qrImg.style.borderRadius = "15px";
        qrImg.style.boxShadow = "0 4px 8px rgba(0,0,0,0.1)";
        qrImg.style.backgroundColor = "white";
        qrImg.style.padding = "5px";
        qrImg.style.cursor = "pointer";
        qrImg.style.margin = "10px auto";
        
        qrImg.onerror = function() {
            this.style.display = "none";
            
            const fallbackDiv = document.createElement('div');
            fallbackDiv.style.padding = "30px";
            fallbackDiv.style.backgroundColor = "#f0f0f0";
            fallbackDiv.style.borderRadius = "10px";
            fallbackDiv.style.textAlign = "center";
            fallbackDiv.style.width = "100%";
            fallbackDiv.innerHTML = `
                <p style="margin-bottom: 15px; color: #666;">Click to pay via UPI:</p>
                <a href="${upiURL}" style="display: inline-block; padding: 15px 30px; background: #FF6B6B; color: white; text-decoration: none; border-radius: 10px; font-weight: bold; font-size: 18px;">
                    <i class="fas fa-mobile-alt"></i> Pay ₹${amount}
                </a>
                <p style="margin-top: 20px; font-weight: bold; font-size: 16px;">UPI ID: ${upiID}</p>
            `;
            qrContainer.appendChild(fallbackDiv);
        };
        
        qrImg.addEventListener('click', () => {
            window.location.href = upiURL;
            setTimeout(() => {
                placeOrder('online', amount);
            }, 2000);
        });
        
        qrContainer.appendChild(qrImg);
        
        const upiText = document.createElement('p');
        upiText.innerHTML = `UPI ID: <strong>${upiID}</strong>`;
        upiText.style.fontSize = "14px";
        upiText.style.color = "#666";
        upiText.style.marginTop = "15px";
        upiText.style.marginBottom = "5px";
        upiText.style.padding = "8px 12px";
        upiText.style.backgroundColor = "#f0f0f0";
        upiText.style.borderRadius = "5px";
        upiText.style.fontFamily = "monospace";
        upiText.style.wordBreak = "break-all";
        qrContainer.appendChild(upiText);
        
        const copyButton = document.createElement('button');
        copyButton.innerHTML = '<i class="fas fa-copy"></i> Copy UPI ID';
        copyButton.style.marginTop = '10px';
        copyButton.style.padding = '10px 25px';
        copyButton.style.backgroundColor = '#4ECDC4';
        copyButton.style.color = 'white';
        copyButton.style.border = 'none';
        copyButton.style.borderRadius = '5px';
        copyButton.style.cursor = 'pointer';
        copyButton.style.fontSize = '14px';
        copyButton.style.fontWeight = 'bold';
        
        copyButton.addEventListener('click', () => {
            navigator.clipboard.writeText(upiID).then(() => {
                copyButton.innerHTML = '<i class="fas fa-check"></i> Copied!';
                copyButton.style.backgroundColor = '#06D6A0';
                setTimeout(() => {
                    copyButton.innerHTML = '<i class="fas fa-copy"></i> Copy UPI ID';
                    copyButton.style.backgroundColor = '#4ECDC4';
                }, 2000);
            }).catch(() => {
                alert('Please copy this UPI ID manually: ' + upiID);
            });
        });
        
        qrContainer.appendChild(copyButton);
        
        const autoNote = document.createElement('div');
        autoNote.style.marginTop = "15px";
        autoNote.style.textAlign = "center";
        autoNote.style.padding = "10px";
        autoNote.style.backgroundColor = "#d4edda";
        autoNote.style.borderRadius = "5px";
        autoNote.style.width = "100%";
        autoNote.innerHTML = `
            <p style="margin-bottom: 5px; color: #155724;">
                <i class="fas fa-info-circle"></i> 
                Click QR code to pay. Order will auto-confirm.
            </p>
        `;
        qrContainer.appendChild(autoNote);
    }

    // ================= PLACE ORDER FUNCTION =================
    async function placeOrder(paymentMethod, totalAmount) {
        try {
            const response = await fetch(`${API_URL}/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    items: cart,
                    totalAmount,
                    paymentMethod
                })
            });

            if (response.ok) {
                showToast('Order placed successfully!', 'success');
                
                cart = [];
                updateCart();
                checkoutModal.classList.remove("active");
                
                document.getElementById("qrCodeContainer").innerHTML = "";
                document.getElementById("qrCodeContainer").style.display = "none";
                
                loadMenu();
                
                if (document.getElementById("studentOrders")?.classList.contains("active")) {
                    loadStudentOrders();
                }
            } else {
                const data = await response.json();
                alert(data.error || "Order failed");
            }
        } catch (error) {
            alert("Server error. Please try again.");
        }
    }

    // ================= CONFIRM ORDER (for Cash) =================
    confirmOrderBtn?.addEventListener("click", async () => {
        const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value;
        const totalAmount = parseFloat(document.getElementById("checkoutTotal").textContent);

        if (paymentMethod === 'cash') {
            await placeOrder('cash', totalAmount);
        }
    });

    // ================= TOAST NOTIFICATION =================
    function showToast(message, type = 'success') {
        let toast = document.getElementById('toastNotification');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'toastNotification';
            toast.style.position = 'fixed';
            toast.style.top = '20px';
            toast.style.right = '20px';
            toast.style.zIndex = '9999';
            toast.style.display = 'none';
            document.body.appendChild(toast);
        }

        const colors = {
            success: { bg: '#d4edda', border: '#28a745', icon: 'fa-check-circle', title: 'Success' },
            error: { bg: '#f8d7da', border: '#dc3545', icon: 'fa-exclamation-circle', title: 'Error' },
            warning: { bg: '#fff3cd', border: '#ffc107', icon: 'fa-exclamation-triangle', title: 'Warning' }
        };

        const color = colors[type] || colors.success;

        toast.innerHTML = `
            <div style="background: white; border-radius: 10px; padding: 15px 25px; box-shadow: 0 5px 20px rgba(0,0,0,0.2); display: flex; align-items: center; gap: 12px; min-width: 300px; border-left: 4px solid ${color.border};">
                <i class="fas ${color.icon}" style="font-size: 24px; color: ${color.border};"></i>
                <div>
                    <div style="font-weight: bold; margin-bottom: 5px;">${color.title}</div>
                    <div style="color: #666;">${message}</div>
                </div>
                <button onclick="this.parentElement.parentElement.style.display='none'" style="margin-left: auto; background: none; border: none; cursor: pointer; font-size: 18px;">&times;</button>
            </div>
        `;
        toast.style.display = 'block';
        
        setTimeout(() => {
            toast.style.display = 'none';
        }, 3000);
    }

    // ================= MENU ITEMS MANAGEMENT =================
    let currentEditItemId = null;
    let itemsToDelete = null;

    // ================= LOAD MENU ITEMS FOR WORKER =================
    async function loadMenuItemsForWorker() {
        try {
            console.log("Loading menu items for worker...");
            
            // Always fetch fresh data
            await fetchMenuItemsFromServer();
            
            const menuContainer = document.getElementById("workerMenuContainer");
            if (!menuContainer) {
                console.error("Worker menu container not found!");
                return;
            }

            menuContainer.innerHTML = "";

            if (menuItems.length === 0) {
                menuContainer.innerHTML = "<p style='text-align: center; padding: 40px; color: #666;'>No menu items available. Click 'Add New Item' to create one.</p>";
                return;
            }

            menuItems.forEach(item => {
                const menuItem = document.createElement('div');
                menuItem.className = 'menu-item';
                menuItem.style.marginBottom = '15px';
                menuItem.style.backgroundColor = 'white';
                menuItem.style.borderRadius = '10px';
                menuItem.style.boxShadow = '0 2px 5px rgba(0,0,0,0.1)';
                menuItem.style.transition = 'all 0.3s ease';
                menuItem.id = `menu-item-${item.id}`;
                
                menuItem.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 20px;">
                        <div style="flex: 1;">
                            <h3 style="margin: 0 0 10px 0; color: #2D3047; font-size: 1.2rem;">${item.name}</h3>
                            <p style="margin: 0 0 10px 0; color: #666; font-size: 14px;">${item.description || 'Delicious food item'}</p>
                            <p style="margin: 0 0 10px 0; font-weight: bold; color: #FF6B6B; font-size: 1.2rem;">₹${item.price}</p>
                            <div style="display: flex; align-items: center; gap: 15px; margin-top: 5px;">
                                <label style="display: flex; align-items: center; gap: 5px; cursor: pointer; padding: 5px 10px; background: ${item.is_available !== false ? '#d4edda' : '#f8d7da'}; border-radius: 20px;">
                                    <input type="checkbox" class="availability-toggle" data-id="${item.id}" ${item.is_available !== false ? 'checked' : ''} style="width: 16px; height: 16px;">
                                    <span style="font-size: 12px; color: ${item.is_available !== false ? '#28a745' : '#dc3545'}; font-weight: 600;">
                                        ${item.is_available !== false ? 'Available' : 'Not Available'}
                                    </span>
                                </label>
                                <span style="color: #666; font-size: 12px;">
                                    <i class="fas fa-clock"></i> Added: ${new Date(item.created_at || Date.now()).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button class="btn btn-small edit-menu-item" data-id="${item.id}" 
                                    style="padding: 8px 15px; background: #4ECDC4; color: white; border: none; border-radius: 5px; cursor: pointer; transition: all 0.3s;">
                                <i class="fas fa-edit"></i> Edit
                            </button>
                            <button class="btn btn-small delete-menu-item" data-id="${item.id}" 
                                    style="padding: 8px 15px; background: #dc3545; color: white; border: none; border-radius: 5px; cursor: pointer; transition: all 0.3s;">
                                <i class="fas fa-trash"></i> Delete
                            </button>
                        </div>
                    </div>
                `;
                menuContainer.appendChild(menuItem);
            });

            // Add event listeners for availability toggles
            document.querySelectorAll('.availability-toggle').forEach(checkbox => {
                checkbox.addEventListener('change', async function(e) {
                    const itemId = this.dataset.id;
                    const isAvailable = this.checked;
                    await toggleItemAvailability(itemId, isAvailable);
                });
            });

            // Add event listeners for edit buttons
            document.querySelectorAll('.edit-menu-item').forEach(btn => {
                btn.addEventListener('click', () => {
                    const itemId = btn.dataset.id;
                    openEditMenuItemModal(itemId);
                });
            });

            // Add event listeners for delete buttons
            document.querySelectorAll('.delete-menu-item').forEach(btn => {
                btn.addEventListener('click', () => {
                    const itemId = btn.dataset.id;
                    openDeleteConfirmationModal(itemId);
                });
            });

        } catch (error) {
            console.error("Error loading worker menu:", error);
            const menuContainer = document.getElementById("workerMenuContainer");
            if (menuContainer) {
                menuContainer.innerHTML = "<p style='color: #dc3545; text-align: center; padding: 40px;'>Error loading menu items. Please refresh the page.</p>";
            }
            showToast('Error loading menu items', 'error');
        }
    }

    // ================= TOGGLE ITEM AVAILABILITY =================
    async function toggleItemAvailability(itemId, isAvailable) {
        try {
            const itemIndex = menuItems.findIndex(i => i.id == itemId);
            if (itemIndex !== -1) {
                menuItems[itemIndex].is_available = isAvailable;
                
                // Save to storage
                saveMenuItemsToStorage();
                
                // Update UI
                const menuItem = document.getElementById(`menu-item-${itemId}`);
                if (menuItem) {
                    const statusLabel = menuItem.querySelector('.availability-toggle + span');
                    const container = menuItem.querySelector('label');
                    
                    if (isAvailable) {
                        container.style.background = '#d4edda';
                        statusLabel.style.color = '#28a745';
                        statusLabel.textContent = 'Available';
                    } else {
                        container.style.background = '#f8d7da';
                        statusLabel.style.color = '#dc3545';
                        statusLabel.textContent = 'Not Available';
                    }
                }
                
                // Immediately update student menu if it's open
                if (document.getElementById("studentMenu")?.classList.contains("active")) {
                    loadMenu(); // Refresh student menu
                } else {
                    // Even if not active, we want to update the data for when they open it
                    // This will make the change visible when they switch to menu tab
                }
                
                // Remove from cart if item becomes unavailable
                if (!isAvailable) {
                    const cartIndex = cart.findIndex(c => c.id == itemId);
                    if (cartIndex !== -1) {
                        cart.splice(cartIndex, 1);
                        updateCart();
                        showToast(`${menuItems[itemIndex].name} removed from cart as it's no longer available`, 'warning');
                    }
                }
                
                showToast(`Item marked as ${isAvailable ? 'available' : 'not available'}`, 'success');
            }
        } catch (error) {
            console.error("Error toggling availability:", error);
            showToast('Error updating availability', 'error');
            
            const checkbox = document.querySelector(`.availability-toggle[data-id="${itemId}"]`);
            if (checkbox) {
                checkbox.checked = !isAvailable;
            }
        }
    }

    // ================= OPEN EDIT MENU ITEM MODAL =================
    function openEditMenuItemModal(itemId) {
        const item = menuItems.find(i => i.id == itemId);
        if (!item) return;
        
        let modal = document.getElementById('menuItemModal');
        if (!modal) {
            modal = createMenuItemModal();
        }
        
        currentEditItemId = itemId;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Edit Menu Item';
        document.getElementById('itemName').value = item.name || '';
        document.getElementById('itemDescription').value = item.description || '';
        document.getElementById('itemPrice').value = item.price || '';
        document.getElementById('itemCategory').value = item.category || 'Main Course';
        document.getElementById('itemAvailable').checked = item.is_available !== false;
        document.getElementById('itemId').value = item.id;
        
        modal.classList.add('active');
    }

    // ================= OPEN ADD MENU ITEM MODAL =================
    function openAddMenuItemModal() {
        let modal = document.getElementById('menuItemModal');
        if (!modal) {
            modal = createMenuItemModal();
        }
        
        currentEditItemId = null;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-plus"></i> Add New Menu Item';
        document.getElementById('itemName').value = '';
        document.getElementById('itemDescription').value = '';
        document.getElementById('itemPrice').value = '';
        document.getElementById('itemCategory').value = 'Main Course';
        document.getElementById('itemAvailable').checked = true;
        document.getElementById('itemId').value = '';
        
        modal.classList.add('active');
    }

    // ================= CREATE MENU ITEM MODAL =================
    function createMenuItemModal() {
        const modalHTML = `
            <div id="menuItemModal" class="modal">
                <div class="modal-content" style="max-width: 500px;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #FF6B6B 0%, #FF8E8E 100%);">
                        <h2 id="modalTitle" style="color: white; margin: 0;"><i class="fas fa-utensils"></i> Add Menu Item</h2>
                        <span class="close-modal" id="closeMenuItemModal" style="color: white; font-size: 28px;">&times;</span>
                    </div>
                    <div class="modal-body" style="padding: 25px;">
                        <form id="menuItemForm">
                            <div class="form-group">
                                <label for="itemName" style="font-weight: 600; color: #2D3047;">
                                    <i class="fas fa-tag"></i> Item Name *
                                </label>
                                <input type="text" id="itemName" required 
                                       style="width: 100%; padding: 12px; border: 2px solid #e1e5e9; border-radius: 8px; font-size: 16px;">
                            </div>
                            
                            <div class="form-group">
                                <label for="itemDescription" style="font-weight: 600; color: #2D3047;">
                                    <i class="fas fa-align-left"></i> Description
                                </label>
                                <textarea id="itemDescription" rows="3" 
                                          style="width: 100%; padding: 12px; border: 2px solid #e1e5e9; border-radius: 8px; font-size: 16px;"></textarea>
                            </div>
                            
                            <div class="form-group">
                                <label for="itemPrice" style="font-weight: 600; color: #2D3047;">
                                    <i class="fas fa-rupee-sign"></i> Price (₹) *
                                </label>
                                <input type="number" id="itemPrice" step="0.01" min="0" required 
                                       style="width: 100%; padding: 12px; border: 2px solid #e1e5e9; border-radius: 8px; font-size: 16px;">
                            </div>
                            
                            <div class="form-group">
                                <label for="itemCategory" style="font-weight: 600; color: #2D3047;">
                                    <i class="fas fa-list"></i> Category
                                </label>
                                <select id="itemCategory" 
                                        style="width: 100%; padding: 12px; border: 2px solid #e1e5e9; border-radius: 8px; font-size: 16px;">
                                    <option value="Main Course">Main Course</option>
                                    <option value="Starter">Starter</option>
                                    <option value="Breakfast">Breakfast</option>
                                    <option value="Beverage">Beverage</option>
                                    <option value="Snack">Snack</option>
                                    <option value="Fast Food">Fast Food</option>
                                </select>
                            </div>
                            
                            <div class="form-group">
                                <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                                    <input type="checkbox" id="itemAvailable" checked style="width: 18px; height: 18px;">
                                    <span style="font-weight: 600; color: #2D3047;">
                                        <i class="fas fa-check-circle" style="color: #28a745;"></i> Available for ordering
                                    </span>
                                </label>
                            </div>
                            
                            <input type="hidden" id="itemId">
                            
                            <div style="display: flex; gap: 10px; margin-top: 20px;">
                                <button type="submit" class="btn btn-primary" style="flex: 2; padding: 14px; font-size: 16px;">
                                    <i class="fas fa-save"></i> Save Item
                                </button>
                                <button type="button" class="btn btn-outline" id="cancelMenuItemBtn" style="flex: 1; padding: 14px; font-size: 16px;">
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>

            <div id="deleteConfirmModal" class="modal">
                <div class="modal-content" style="max-width: 400px; text-align: center;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #dc3545 0%, #ff6b6b 100%);">
                        <h2 style="color: white; margin: 0;"><i class="fas fa-exclamation-triangle"></i> Confirm Delete</h2>
                        <span class="close-modal" id="closeDeleteModal" style="color: white; font-size: 28px;">&times;</span>
                    </div>
                    <div class="modal-body" style="padding: 30px;">
                        <i class="fas fa-trash-alt" style="font-size: 48px; color: #dc3545; margin-bottom: 20px;"></i>
                        <p style="font-size: 18px; margin-bottom: 20px; color: #2D3047;">
                            Are you sure you want to delete <strong id="deleteItemName"></strong>?
                        </p>
                        <p style="color: #666; margin-bottom: 25px;">This action cannot be undone.</p>
                        <div style="display: flex; gap: 10px;">
                            <button class="btn btn-danger" id="confirmDeleteBtn" style="flex: 1; padding: 12px;">
                                <i class="fas fa-trash"></i> Delete
                            </button>
                            <button class="btn btn-outline" id="cancelDeleteBtn" style="flex: 1; padding: 12px;">
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        document.getElementById('closeMenuItemModal').addEventListener('click', () => {
            document.getElementById('menuItemModal').classList.remove('active');
        });
        
        document.getElementById('cancelMenuItemBtn').addEventListener('click', () => {
            document.getElementById('menuItemModal').classList.remove('active');
        });
        
        document.getElementById('closeDeleteModal').addEventListener('click', () => {
            document.getElementById('deleteConfirmModal').classList.remove('active');
            itemsToDelete = null;
        });
        
        document.getElementById('cancelDeleteBtn').addEventListener('click', () => {
            document.getElementById('deleteConfirmModal').classList.remove('active');
            itemsToDelete = null;
        });
        
        document.getElementById('confirmDeleteBtn').addEventListener('click', deleteMenuItem);
        
        document.getElementById('menuItemForm').addEventListener('submit', saveMenuItem);
        
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.classList.remove('active');
                if (e.target.id === 'deleteConfirmModal') {
                    itemsToDelete = null;
                }
            }
        });
        
        return document.getElementById('menuItemModal');
    }

    // ================= OPEN DELETE CONFIRMATION MODAL =================
    function openDeleteConfirmationModal(itemId) {
        const item = menuItems.find(i => i.id == itemId);
        if (!item) return;
        
        let modal = document.getElementById('deleteConfirmModal');
        if (!modal) {
            createMenuItemModal();
            modal = document.getElementById('deleteConfirmModal');
        }
        
        itemsToDelete = itemId;
        document.getElementById('deleteItemName').textContent = item.name;
        modal.classList.add('active');
    }

    // ================= SAVE MENU ITEM =================
    async function saveMenuItem(event) {
        event.preventDefault();
        
        const itemData = {
            name: document.getElementById('itemName').value,
            description: document.getElementById('itemDescription').value,
            price: parseFloat(document.getElementById('itemPrice').value),
            category: document.getElementById('itemCategory').value,
            is_available: document.getElementById('itemAvailable').checked
        };
        
        const itemId = document.getElementById('itemId').value;
        
        try {
            if (itemId) {
                // Edit existing item
                const itemIndex = menuItems.findIndex(i => i.id == itemId);
                if (itemIndex !== -1) {
                    menuItems[itemIndex] = { ...menuItems[itemIndex], ...itemData };
                    showToast('Item updated successfully', 'success');
                }
            } else {
                // Add new item
                const newItem = {
                    id: Date.now(), // Temporary ID
                    ...itemData,
                    created_at: new Date().toISOString()
                };
                menuItems.push(newItem);
                showToast('New item added successfully', 'success');
            }
            
            // Save to localStorage
            saveMenuItemsToStorage();
            
            // Close modal
            document.getElementById('menuItemModal').classList.remove('active');
            
            // Refresh worker menu
            await loadMenuItemsForWorker();
            
            // Immediately update student menu if it's open
            if (document.getElementById("studentMenu")?.classList.contains("active")) {
                loadMenu();
            }
            
        } catch (error) {
            console.error("Error saving menu item:", error);
            showToast('Error saving menu item', 'error');
        }
    }

    // ================= DELETE MENU ITEM =================
    async function deleteMenuItem() {
        if (!itemsToDelete) return;
        
        try {
            // Remove item from array
            menuItems = menuItems.filter(i => i.id != itemsToDelete);
            
            // Save to localStorage
            saveMenuItemsToStorage();
            
            // Close modal
            document.getElementById('deleteConfirmModal').classList.remove('active');
            
            // Refresh worker menu
            await loadMenuItemsForWorker();
            
            // Immediately update student menu if it's open
            if (document.getElementById("studentMenu")?.classList.contains("active")) {
                loadMenu();
            }
            
            // Remove from cart if item was in cart
            const cartIndex = cart.findIndex(c => c.id == itemsToDelete);
            if (cartIndex !== -1) {
                cart.splice(cartIndex, 1);
                updateCart();
            }
            
            showToast('Item deleted successfully', 'success');
            itemsToDelete = null;
            
        } catch (error) {
            console.error("Error deleting menu item:", error);
            showToast('Error deleting menu item', 'error');
        }
    }

    // ================= LOAD ALL ORDERS (for Worker) =================
    async function loadAllOrders() {
        try {
            console.log("Fetching all orders...");
            
            const response = await fetch(`${API_URL}/orders`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const orders = await response.json();
            console.log("Orders loaded:", orders);
            
            const container = document.getElementById("workerOrdersContainer");
            if (!container) return;

            container.innerHTML = "";

            if (orders.length === 0) {
                container.innerHTML = "<p style='text-align: center; padding: 20px;'>No orders yet</p>";
                return;
            }

            orders.forEach(order => {
                const orderCard = document.createElement('div');
                orderCard.className = 'order-card';
                orderCard.innerHTML = `
                    <div class="order-header">
                        <span class="order-number">Order #${order.order_number}</span>
                        <span class="order-status status-${order.status}">${order.status}</span>
                    </div>
                    <div class="order-details">
                        <p><strong>Student:</strong> ${order.full_name || 'Unknown'}</p>
                        <p><strong>Admission No:</strong> ${order.admission_number}</p>
                        <p><strong>Total Amount:</strong> ₹${order.total_amount}</p>
                        <p><strong>Payment:</strong> ${order.payment_method} (${order.payment_status})</p>
                        <p><strong>Date:</strong> ${new Date(order.order_date).toLocaleString()}</p>
                    </div>
                    <div class="order-actions">
                        <label><strong>Update Status:</strong></label>
                        <select class="order-status-select" data-order-id="${order.id}" style="margin-left: 10px; padding: 5px; border-radius: 5px;">
                            <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                            <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                            <option value="preparing" ${order.status === 'preparing' ? 'selected' : ''}>Preparing</option>
                            <option value="ready" ${order.status === 'ready' ? 'selected' : ''}>Ready</option>
                            <option value="completed" ${order.status === 'completed' ? 'selected' : ''}>Completed</option>
                            <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                        </select>
                    </div>
                `;
                container.appendChild(orderCard);
            });

            document.querySelectorAll('.order-status-select').forEach(select => {
                select.addEventListener('change', async (e) => {
                    const orderId = e.target.dataset.orderId;
                    const newStatus = e.target.value;

                    try {
                        const response = await fetch(`${API_URL}/orders/${orderId}/status`, {
                            method: 'PUT',
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`
                            },
                            body: JSON.stringify({ status: newStatus })
                        });

                        if (response.ok) {
                            showToast('Status updated successfully', 'success');
                            loadAllOrders();
                        } else {
                            showToast('Failed to update status', 'error');
                        }
                    } catch (error) {
                        console.error('Error updating status:', error);
                        showToast('Error updating status', 'error');
                    }
                });
            });

        } catch (error) {
            console.error("Error loading orders:", error);
            const container = document.getElementById("workerOrdersContainer");
            if (container) {
                container.innerHTML = "<p style='color: #dc3545; text-align: center; padding: 20px;'>Error loading orders. Please try again.</p>";
            }
        }
    }

    // ================= SETUP WORKER NAVIGATION =================
    function setupWorkerNavigation() {
        console.log("Setting up worker navigation");
        
        const links = document.querySelectorAll("#workerDashboard .nav-link");

        links.forEach(link => {
            link.addEventListener("click", (e) => {
                e.preventDefault();

                const pageId = link.getAttribute("data-page");
                console.log("Worker navigation clicked:", pageId);

                links.forEach(l => l.classList.remove("active"));
                link.classList.add("active");

                document.querySelectorAll("#workerDashboard .page-content")
                    .forEach(page => page.classList.remove("active"));

                const page = document.getElementById(pageId);
                if (page) {
                    page.classList.add("active");
                    
                    if (pageId === "workerOrders") {
                        console.log("Loading worker orders...");
                        loadAllOrders();
                    } else if (pageId === "workerMenu") {
                        console.log("Loading worker menu...");
                        loadMenuItemsForWorker();
                    }
                }
            });
        });

        const addBtn = document.getElementById("addMenuItemBtn");
        if (addBtn) {
            addBtn.replaceWith(addBtn.cloneNode(true));
            document.getElementById("addMenuItemBtn")?.addEventListener("click", () => {
                openAddMenuItemModal();
            });
        }

        const defaultLink = document.querySelector("#workerDashboard .nav-link");
        if (defaultLink) {
            defaultLink.click();
        }
    }

    // ================= LOAD STUDENT ORDERS =================
    async function loadStudentOrders() {
        try {
            const response = await fetch(`${API_URL}/orders/my-orders`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const orders = await response.json();
            const container = document.getElementById("studentOrdersContainer");

            if (!container) return;

            container.innerHTML = "";

            if (orders.length === 0) {
                container.innerHTML = "<p>No orders yet</p>";
                return;
            }

            orders.forEach(order => {
                container.innerHTML += `
                    <div class="order-card">
                        <h4>Order #${order.order_number}</h4>
                        <p>Total: ₹${order.total_amount}</p>
                        <p>Status: <span class="order-status status-${order.status}">${order.status}</span></p>
                        <p>Payment: ${order.payment_method} (${order.payment_status})</p>
                        <p>Date: ${new Date(order.order_date).toLocaleString()}</p>
                    </div>
                `;
            });
        } catch (error) {
            console.error("Error loading orders:", error);
        }
    }

    // ================= LOAD PROFILE =================
    async function loadProfile() {
        try {
            const response = await fetch(`${API_URL}/profile`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                document.getElementById("studentProfile").innerHTML =
                    "<p>Failed to load profile</p>";
                return;
            }

            document.getElementById("studentProfile").innerHTML = `
                <div class="profile-card">
                    <p><strong>Name:</strong> ${data.full_name}</p>
                    <p><strong>Admission No:</strong> ${data.admission_number}</p>
                    <p><strong>Email:</strong> ${data.email || "-"}</p>
                    <p><strong>Phone:</strong> ${data.phone || "-"}</p>
                    <p><strong>User Type:</strong> ${data.user_type}</p>
                </div>
            `;
        } catch (err) {
            document.getElementById("studentProfile").innerHTML =
                "<p>Server error loading profile</p>";
        }
    }

    // Close modal when clicking outside
    window.addEventListener('click', (e) => {
        if (e.target === checkoutModal) {
            checkoutModal.classList.remove('active');
            document.getElementById("qrCodeContainer").innerHTML = "";
            document.getElementById("qrCodeContainer").style.display = "none";
        }
    });

    // Refresh student menu every 30 seconds to sync with worker changes
    setInterval(() => {
        if (document.getElementById("studentMenu")?.classList.contains("active")) {
            fetchMenuItemsFromServer().then(() => {
                loadMenu();
            });
        }
    }, 30000);
});