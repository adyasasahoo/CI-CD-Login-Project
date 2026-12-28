
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const session = require("express-session");
const { Pool } = require("pg");
const path = require("path");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const localDatabaseKeys = [
    "DB_USER",
    "DB_HOST",
    "DB_NAME",
    "DB_PASSWORD",
    "DB_PORT"
];

const hasLocalDatabaseConfig = localDatabaseKeys.every(
    key => Boolean(process.env[key])
);

const useDatabaseUrl = Boolean(process.env.DATABASE_URL) &&
    (process.env.NODE_ENV === "production" || !hasLocalDatabaseConfig);

if (!useDatabaseUrl && !hasLocalDatabaseConfig) {
    throw new Error("Database configuration is missing.");
}

const pool = useDatabaseUrl
    ? new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false }
    })
    : new Pool({
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT)
    });

console.log(
    `PostgreSQL configuration: ${
        useDatabaseUrl ? "DATABASE_URL" : "local DB_* settings"
    }`
);

function logDatabaseError(operation, error) {
    console.error(`${operation} failed:`, {
        code: error.code || "UNKNOWN",
        severity: error.severity || undefined
    });
}

// MIDDLEWARE
app.set("trust proxy", 1);

app.use(cors());
app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// AUTHENTICATION MIDDLEWARE
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.redirect(303, "/");
    }

    next();
}

// WELCOME PAGE - PROTECTED
app.get("/welcome.html", requireAuth, (req, res) => {
    res.set("Cache-Control", "no-store");
    res.sendFile(
        path.join(__dirname, "public", "welcome.html")
    );
});

// POWER BI DASHBOARD - PROTECTED
const serveDashboard = (req, res) => {
    res.set("Cache-Control", "no-store");

    res.sendFile(
        path.join(__dirname, "public", "superstore_dashboard.html")
    );
};

app.get("/dashboard.html", requireAuth, serveDashboard);
app.get("/superstore_dashboard.html", requireAuth, serveDashboard);

// CURRENT USER INFORMATION
app.get("/api/me", requireAuth, (req, res) => {
    res.set("Cache-Control", "no-store");

    res.json({
        user: {
            fullName: req.session.user.fullName,
            email: req.session.user.email
        }
    });
});

// REGISTRATION API
app.post("/api/register", async (req, res) => {
    try {
        const { fullName, email, password } = req.body;

        if (!fullName || !email || !password) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }

        if (fullName.trim().length > 100) {
            return res.status(400).json({
                message: "Name must be under 100 characters."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                message: "Please enter a valid email address."
            });
        }

        const existingUser = await pool.query(
            "SELECT id FROM users WHERE email = $1",
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (full_name, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING id, full_name, email, created_at`,
            [fullName.trim(), normalizedEmail, passwordHash]
        );

        res.status(201).json({
            message: "Registration successful!",
            user: result.rows[0]
        });

    } catch (error) {
        logDatabaseError("Registration", error);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// LOGIN API
app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await pool.query(
            `SELECT id, full_name, email, password_hash
             FROM users WHERE email = $1`,
            [normalizedEmail]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = result.rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    message: "Unable to create login session."
                });
            }

            req.session.user = {
                id: user.id,
                fullName: user.full_name,
                email: user.email
            };

            req.session.save((saveError) => {
                if (saveError) {
                    return res.status(500).json({
                        message: "Unable to save login session."
                    });
                }

                res.json({
                    message: "Login successful!",
                    user: req.session.user
                });
            });
        });

    } catch (error) {
        logDatabaseError("Login", error);

        res.status(500).json({
            message: "Something went wrong. Please try again."
        });
    }
});

// LOGOUT API
app.post("/api/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                message: "Unable to log out."
            });
        }

        res.clearCookie("connect.sid", {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production"
        });

        res.json({
            message: "Logged out successfully!"
        });
    });
});

// OPTIONAL LOGOUT LINK
app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.redirect(303, "/");
    });
});

// STATIC FILES
app.use(express.static(path.join(__dirname, "public")));

// TEST ROUTE
app.get("/api/test", (req, res) => {
    res.json({
        message: "Backend server is working successfully!"
    });
});

// START SERVER
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Open your application: http://localhost:${PORT}`);
});
// DATABASE CONNECTION CHECK
pool.query("SELECT NOW()")
    .then(() => {
        console.log("PostgreSQL connected successfully!");
    })
    .catch(error => {
        logDatabaseError("Database connection", error);
    });
