module.exports = function registerRoutes(context) {
const {
    app,
    supabaseAdmin,
    PORT,
    path,
    rootDir: __dirname,
    resend,
    handle,
    getProfile,
    generateVerificationToken,
    getAppUrl,
    getSessionHours,
    formatSessionDateTime,
    escapeHtml,
    enrichTutoringRequests,
    enrichMatchRequests,
    enrichSessions,
    sendTeacherVerificationEmail
} = context;

// ============================================================
// BASIC ROUTES
// ============================================================

app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "public", "index.html")
    );
});


app.get("/login", (req, res) => {
    res.sendFile(
        path.join(__dirname, "public", "login.html")
    );
});


app.get("/signup", (req, res) => {
    res.sendFile(
        path.join(__dirname, "public", "signup.html")
    );
});

app.get("/tutor-match", (req, res) => {
    res.sendFile(
        path.join(__dirname, "public", "tutor-match.html")
    );
});


app.get("/api/test-email", async (req, res) => {
    try {
        if (!resend) {
            return res.status(500).json({
                error: "RESEND_API_KEY is not configured."
            });
        }

        const { data, error } = await resend.emails.send({
            from:
                process.env.EMAIL_FROM ||
                "JCHS Math Tutoring <onboarding@resend.dev>",
            to: ["gargimadala10@gmail.com"],
            subject: "JCHS Math Tutoring — Resend Test",
            html: `
                <h2>Email test successful! 🎉</h2>
                <p>Your JCHS Math Tutoring app can now send emails through Resend.</p>
            `
        });

        if (error) {
            console.error("Resend error:", error);

            return res.status(500).json({
                error:
                    error.message || "Failed to send email."
            });
        }

        res.json({
            success: true,
            message: "Test email sent!",
            id: data?.id
        });
    } catch (error) {
        console.error("Test email error:", error);

        res.status(500).json({
            error:
                "Unexpected error while sending test email."
        });
    }
});


// ============================================================
// DASHBOARD
// ============================================================

app.get(
    "/dashboard",
    handle("GET /dashboard", async (req, res) => {
        const profileId = req.query.id;

        if (!profileId) {
            return res.redirect("/login");
        }

        const profile = await getProfile(profileId);

        if (!profile) {
            return res.redirect("/login");
        }

        res.render("dashboard", {
            profile: profile,
            user: profile
        });
    })
);

};
