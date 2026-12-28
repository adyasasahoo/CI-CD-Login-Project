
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

// Prefer local DB_* settings for development. Render can use DATABASE_URL,
// including when no local settings are present in its environment.
const localDatabaseKeys = ["DB_USER", "DB_HOST", "DB_NAME", "DB_PASSWORD", "DB_PORT"];
const hasLocalDatabaseConfig = localDatabaseKeys.every((key) => Boolean(process.env[key]));
const useDatabaseUrl = Boolean(process.env.DATABASE_URL) &&
    (process.env.NODE_ENV === "production" || !hasLocalDatabaseConfig);

if (!useDatabaseUrl && !hasLocalDatabaseConfig) {
    throw new Error(
        "Database configuration is missing. Set DATABASE_URL or all local DB_USER, DB_HOST, DB_NAME, DB_PASSWORD, and DB_PORT values."
    );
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

console.log(`PostgreSQL configuration: ${useDatabaseUrl ? "DATABASE_URL" : "local DB_* settings"}`);

function logDatabaseError(operation, error) {
    // Log diagnostic codes only; never log connection strings or credentials.
    console.error(`${operation} failed:`, {
        code: error.code || error.errno || "UNKNOWN",
        severity: error.severity || undefined,
        routine: error.routine || undefined,
        syscall: error.syscall || undefined
    });
}


// Middleware
app.use(cors());
app.use(express.json());

// Session configuration

app.set("trust proxy", 1);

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

// Serve the existing custom dashboard only to authenticated sessions.
// The project currently stores the file as superstore_dashboard.html, so
// /dashboard.html maps to that file without changing its contents.
const serveDashboard = (req, res) => {
    if (!req.session.user) {
        return res.redirect(303, "/");
    }

    res.set("Cache-Control", "no-store");
    return res.sendFile("superstore_dashboard.html", {
        root: path.join(__dirname, "public")
    });
};

app.get("/dashboard.html", serveDashboard);
// Keep the existing on-disk filename protected as well.
app.get("/superstore_dashboard.html", serveDashboard);

// Provide a link target for a Sign Out button in the Power BI report.
app.get("/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).send("Unable to log out.");
        }

        res.clearCookie("connect.sid");
        return res.redirect(303, "/");
    });
});

// Static assets are public; dashboard HTML routes above are session-protected.
app.use(express.static(path.join(__dirname, "public")));


// Test route
app.get("/api/test", (req, res) => {
    res.json({
        message: "Backend server is working successfully!"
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
            "SELECT id, full_name, email, password_hash FROM users WHERE email = $1",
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

        // Create a new session after successful authentication
        req.session.regenerate((error) => {
            if (error) {
                console.error("Session error:", error.message);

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

        res.clearCookie("connect.sid");

        res.json({
            message: "Logged out successfully!"
        });
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

// Check database connection
pool.query("SELECT NOW()")
    .then(() => {
        console.log("PostgreSQL connected successfully!");
    })
    .catch((error) => {
        logDatabaseError("Database connection", error);
    });
