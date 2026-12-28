// =================================
// GET PAGE SECTIONS
// =================================

const loginSection = document.getElementById("loginSection");
const registerSection = document.getElementById("registerSection");
const dashboardSection = document.getElementById("dashboardSection");


// =================================
// PASSWORD VISIBILITY TOGGLE
// =================================

document.querySelectorAll(".password-toggle").forEach(function (toggle) {
    toggle.addEventListener("click", function () {
        const input = document.getElementById(toggle.dataset.passwordTarget);

        if (!input) return;

        const showing = input.type === "password";

        input.type = showing ? "text" : "password";

        toggle.setAttribute("aria-pressed", String(showing));
        toggle.setAttribute(
            "aria-label",
            showing ? "Hide password" : "Show password"
        );
    });
});


// =================================
// SWITCH TO REGISTRATION
// =================================

const showRegister = document.getElementById("showRegister");

if (showRegister) {
    showRegister.addEventListener("click", function (event) {
        event.preventDefault();

        loginSection.hidden = true;
        registerSection.hidden = false;
    });
}


// =================================
// SWITCH TO LOGIN
// =================================

const showLogin = document.getElementById("showLogin");

if (showLogin) {
    showLogin.addEventListener("click", function (event) {
        event.preventDefault();

        registerSection.hidden = true;
        loginSection.hidden = false;
    });
}


// =================================
// PASSWORD STRENGTH CHECKER
// =================================

const registerPassword = document.getElementById("registerPassword");
const strengthBar = document.getElementById("strengthBar");
const strengthText = document.getElementById("strengthText");

if (registerPassword && strengthBar && strengthText) {

    registerPassword.addEventListener("input", function () {

        const password = registerPassword.value;
        let strength = 0;

        if (password.length >= 8) strength++;
        if (/[A-Z]/.test(password)) strength++;
        if (/[a-z]/.test(password)) strength++;
        if (/[0-9]/.test(password)) strength++;
        if (/[^A-Za-z0-9]/.test(password)) strength++;

        const levels = [
            { width: "0%", text: "Password strength" },
            { width: "20%", text: "Very Weak" },
            { width: "40%", text: "Weak" },
            { width: "60%", text: "Medium" },
            { width: "80%", text: "Strong" },
            { width: "100%", text: "Very Strong" }
        ];

        strengthBar.style.width = levels[strength].width;
        strengthText.textContent = levels[strength].text;

    });
}


// =================================
// USER REGISTRATION
// =================================

const registerForm = document.getElementById("registerForm");
const registerMessage = document.getElementById("registerMessage");

if (registerForm) {

    registerForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const fullName = document.getElementById("fullName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = registerPassword.value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        const terms = document.getElementById("terms").checked;

        registerMessage.textContent = "";
        registerMessage.style.color = "#F1D98A";

        if (password !== confirmPassword) {
            registerMessage.textContent = "Passwords do not match.";
            return;
        }

        if (password.length < 8) {
            registerMessage.textContent = "Password must contain at least 8 characters.";
            return;
        }

        if (!terms) {
            registerMessage.textContent = "Please accept the Terms and Conditions.";
            return;
        }

        const submitButton = registerForm.querySelector(".submit-btn");

        submitButton.disabled = true;
        submitButton.textContent = "Creating Account...";

        try {

            const response = await fetch("/api/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify({
                    fullName,
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Registration failed.");
            }

            registerMessage.style.color = "#90EE90";
            registerMessage.textContent = data.message || "Registration successful!";

            registerForm.reset();

            if (strengthBar) {
                strengthBar.style.width = "0%";
            }

            if (strengthText) {
                strengthText.textContent = "Password strength";
            }

        } catch (error) {

            registerMessage.style.color = "#FF7777";
            registerMessage.textContent = error.message;

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = "Create Account";

        }

    });

}


// =================================
// USER LOGIN
// =================================

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("message");

if (loginForm) {

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        loginMessage.textContent = "";

        const submitButton = loginForm.querySelector(".submit-btn");

        submitButton.disabled = true;
        submitButton.textContent = "Signing In...";

        try {

            const response = await fetch("/api/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Login failed.");
            }

            // REDIRECT TO DASHBOARD AFTER SUCCESSFUL LOGIN
            window.location.replace("/dashboard.html");

        } catch (error) {

            loginMessage.style.color = "#FF7777";
            loginMessage.textContent = error.message;

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = "Sign In";

        }

    });

}


// =================================
// GOLD PARTICLE ANIMATION
// =================================

const particleCanvas = document.createElement("canvas");

particleCanvas.id = "goldParticleCanvas";

document.body.prepend(particleCanvas);

const particleContext = particleCanvas.getContext("2d");

let particles = [];

function resizeParticleCanvas() {

    particleCanvas.width = window.innerWidth;
    particleCanvas.height = window.innerHeight;

}


class GoldParticle {

    constructor() {
        this.reset(true);
    }

    reset(initial = false) {

        this.x = Math.random() * particleCanvas.width;

        this.y = initial
            ? Math.random() * particleCanvas.height
            : particleCanvas.height + 10;

        this.radius = Math.random() * 0.9 + 0.3;

        this.speedX = (Math.random() - 0.5) * 0.2;

        this.speedY = -(Math.random() * 0.3 + 0.1);

        this.opacity = Math.random() * 0.35 + 0.1;

        this.glow = Math.random() * 10 + 4;

        this.twinkle = Math.random() * 0.015 + 0.003;

    }

    update() {

        this.x += this.speedX;
        this.y += this.speedY;

        this.opacity += (Math.random() - 0.5) * this.twinkle;

        this.opacity = Math.max(
            0.08,
            Math.min(0.55, this.opacity)
        );

        if (
            this.y < -10 ||
            this.x < -10 ||
            this.x > particleCanvas.width + 10
        ) {
            this.reset();
        }

    }

    draw() {

        particleContext.save();

        particleContext.globalAlpha = this.opacity;

        particleContext.shadowBlur = this.glow;

        particleContext.shadowColor = "#D4AF37";

        const gradient = particleContext.createRadialGradient(
            this.x,
            this.y,
            0,
            this.x,
            this.y,
            this.radius * 5
        );

        gradient.addColorStop(0, "#FFF2B0");
        gradient.addColorStop(0.3, "#F1D98A");
        gradient.addColorStop(1, "rgba(212,175,55,0)");

        particleContext.fillStyle = gradient;

        particleContext.beginPath();

        particleContext.arc(
            this.x,
            this.y,
            this.radius * 5,
            0,
            Math.PI * 2
        );

        particleContext.fill();

        particleContext.restore();

    }

}


// CREATE PARTICLES

function createParticles() {

    particles = [];

    const particleCount = Math.min(
        450,
        Math.floor(
            (window.innerWidth * window.innerHeight) / 3500
        )
    );

    for (let i = 0; i < particleCount; i++) {
        particles.push(new GoldParticle());
    }

}


// ANIMATE PARTICLES

function animateParticles() {

    particleContext.clearRect(
        0,
        0,
        particleCanvas.width,
        particleCanvas.height
    );

    particles.forEach(particle => {
        particle.update();
        particle.draw();
    });

    requestAnimationFrame(animateParticles);

}


// INITIALIZE PARTICLES

resizeParticleCanvas();

createParticles();

animateParticles();


window.addEventListener("resize", function () {

    resizeParticleCanvas();

    createParticles();

});


// =================================
// USER LOGOUT
// =================================

const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {

    logoutBtn.addEventListener("click", async function () {

        logoutBtn.disabled = true;
        logoutBtn.textContent = "Signing Out...";

        try {

            const response = await fetch("/api/logout", {
                method: "POST",
                credentials: "same-origin"
            });

            if (!response.ok) {
                throw new Error("Logout failed. Please try again.");
            }

            window.location.replace("/");

        } catch (error) {

            alert(error.message || "Unable to logout. Please try again.");

            logoutBtn.disabled = false;
            logoutBtn.textContent = "Sign Out";

        }

    });

}