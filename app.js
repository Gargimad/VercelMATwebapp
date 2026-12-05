require("dotenv").config();
const crypto = require("crypto");

const express = require("express");
const path = require("path");
const cors = require("cors");
const { Resend } = require("resend");

const resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : null;

const { createClient } = require("@supabase/supabase-js");


const app = express();

const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error(
        "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
    );
}

const supabaseAdmin = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);


// ============================================================
// MIDDLEWARE
// ============================================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));


// ============================================================
// SHARED HELPERS
// ============================================================

const handle = (label, fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (error) {
        console.error(`${label} error:`, error);

        if (!res.headersSent) {
            res.status(500).json({
                error: "Something went wrong."
            });
        }
    }
};


async function getProfile(profileId) {
    const { data, error } = await supabaseAdmin
        .from("profiles")
        .select(`
            id,
            first_name,
            last_name,
            student_id,
            role,
            created_at
        `)
        .eq("id", profileId)
        .maybeSingle();

    if (error) {
        console.error("getProfile error:", error);
        return null;
    }

    return data;
}


function generateVerificationToken() {
    return crypto.randomBytes(32).toString("hex");
}


function getAppUrl() {
    const appUrl =
        process.env.APP_URL ||
        (process.env.VERCEL_URL
            ? `https://${process.env.VERCEL_URL}`
            : `http://localhost:${PORT}`);

    return appUrl.replace(/\/$/, "");
}


function getSessionHours(session) {
    if (
        session.duration_hours !== null &&
        session.duration_hours !== undefined &&
        !Number.isNaN(Number(session.duration_hours))
    ) {
        return Number(session.duration_hours);
    }

    if (session.scheduled_start && session.scheduled_end) {
        const start = new Date(session.scheduled_start).getTime();
        const end = new Date(session.scheduled_end).getTime();

        if (
            Number.isFinite(start) &&
            Number.isFinite(end) &&
            end > start
        ) {
            return (end - start) / (1000 * 60 * 60);
        }
    }

    return 1;
}


function formatSessionDateTime(session) {
    const value =
        session.scheduled_start ||
        session.scheduled_time;

    if (!value) {
        return "the scheduled session";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleString("en-US", {
        dateStyle: "full",
        timeStyle: "short"
    });
}


function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


// ============================================================
// ENRICHERS
// ============================================================

async function enrichTutoringRequests(requests) {
    if (!requests || requests.length === 0) {
        return [];
    }

    const profileIds = [
        ...new Set(
            requests.flatMap(r => [r.tutor_id, r.tutee_id])
        )
    ];

    const subjectIds = [
        ...new Set(requests.map(r => r.subject_id))
    ];

    const [
        { data: profiles, error: profilesError },
        { data: subjects, error: subjectsError }
    ] = await Promise.all([
        supabaseAdmin
            .from("profiles")
            .select("id, first_name, last_name, role")
            .in("id", profileIds),

        supabaseAdmin
            .from("subjects")
            .select("id, name, slug")
            .in("id", subjectIds)
    ]);

    if (profilesError) {
        console.error("Enrich profiles error:", profilesError);
    }

    if (subjectsError) {
        console.error("Enrich subjects error:", subjectsError);
    }

    const profileMap = new Map(
        (profiles || []).map(p => [p.id, p])
    );

    const subjectMap = new Map(
        (subjects || []).map(s => [String(s.id), s])
    );

    return requests.map(request => {
        const tutor = profileMap.get(request.tutor_id);
        const tutee = profileMap.get(request.tutee_id);
        const subject = subjectMap.get(String(request.subject_id));

        return {
            ...request,
            tutor_first_name: tutor?.first_name || "",
            tutor_last_name: tutor?.last_name || "",
            tutee_first_name: tutee?.first_name || "",
            tutee_last_name: tutee?.last_name || "",
            subject_name: subject?.name || "Math",
            subject_slug: subject?.slug || ""
        };
    });
}


async function enrichMatchRequests(requests) {
    if (!requests || requests.length === 0) {
        return [];
    }

    const tuteeIds = [
        ...new Set(requests.map(r => r.tutee_id))
    ];

    const subjectIds = [
        ...new Set(requests.map(r => r.subject_id))
    ];

    const [
        { data: tutees },
        { data: subjects }
    ] = await Promise.all([
        supabaseAdmin
            .from("profiles")
            .select("id, first_name, last_name, student_id")
            .in("id", tuteeIds),

        supabaseAdmin
            .from("subjects")
            .select("id, name, slug")
            .in("id", subjectIds)
    ]);

    const tuteeMap = new Map(
        (tutees || []).map(t => [t.id, t])
    );

    const subjectMap = new Map(
        (subjects || []).map(s => [String(s.id), s])
    );

    return requests.map(request => {
        const tutee = tuteeMap.get(request.tutee_id);
        const subject = subjectMap.get(String(request.subject_id));

        return {
            ...request,
            tutee_first_name: tutee?.first_name || "",
            tutee_last_name: tutee?.last_name || "",
            tutee_student_id: tutee?.student_id || "",
            subject_name: subject?.name || "Math",
            subject_slug: subject?.slug || ""
        };
    });
}


async function enrichSessions(sessions) {
    if (!sessions || sessions.length === 0) {
        return [];
    }

    const userIds = [
        ...new Set(
            sessions.flatMap(s => [s.tutor_id, s.tutee_id])
        )
    ];

    const { data: profiles } =
        await supabaseAdmin
            .from("profiles")
            .select("id, first_name, last_name")
            .in("id", userIds);

    const profileMap = new Map(
        (profiles || []).map(p => [p.id, p])
    );

    return sessions.map(session => {
        const tutor = profileMap.get(session.tutor_id);
        const tutee = profileMap.get(session.tutee_id);

        return {
            ...session,
            tutor_first_name: tutor?.first_name || "",
            tutor_last_name: tutor?.last_name || "",
            tutee_first_name: tutee?.first_name || "",
            tutee_last_name: tutee?.last_name || ""
        };
    });
}


// ============================================================
// TEACHER VERIFICATION EMAIL
// ============================================================

async function sendTeacherVerificationEmail(session) {
    if (!resend) {
        throw new Error("RESEND_API_KEY is not configured.");
    }

    if (!session.teacher_email) {
        throw new Error(
            "No teacher email was provided for this session."
        );
    }

    if (!session.verification_token) {
        throw new Error(
            "No verification token exists for this session."
        );
    }

    const tutorName =
        `${session.tutor_first_name || ""} ${session.tutor_last_name || ""}`
            .trim() || "The tutor";

    const tuteeName =
        `${session.tutee_first_name || ""} ${session.tutee_last_name || ""}`
            .trim() || "The tutee";

    const hours = getSessionHours(session);
    const timeText = formatSessionDateTime(session);
    const appUrl = getAppUrl();

    const verifyBase =
        `${appUrl}/verify-session/${encodeURIComponent(
            session.verification_token
        )}`;

    const approveUrl = `${verifyBase}?decision=approved`;
    const denyUrl = `${verifyBase}?decision=denied`;

    const fromAddress =
        process.env.EMAIL_FROM ||
        "JCHS Math Tutoring <onboarding@resend.dev>";

    await resend.emails.send({
        from: fromAddress,
        to: session.teacher_email,
        subject: `Tutoring Verification — ${tutorName}`,

        html: `
            <div style="
                font-family: Arial, sans-serif;
                max-width: 650px;
                margin: 0 auto;
                padding: 30px;
                color: #222;
            ">

                <h2 style="
                    color: #153F78;
                    margin-bottom: 24px;
                ">
                    JCHS Math Tutoring — Session Verification
                </h2>

                <p>
                    Hello ${escapeHtml(session.teacher_name || "Teacher")},
                </p>

                <p>
                    A tutoring session has been completed and
                    requires your verification.
                </p>

                <div style="
                    background: #f5f1e8;
                    border-radius: 8px;
                    padding: 20px;
                    margin: 24px 0;
                ">

                    <p>
                        <strong>Tutor:</strong>
                        ${escapeHtml(tutorName)}
                    </p>

                    <p>
                        <strong>Tutee:</strong>
                        ${escapeHtml(tuteeName)}
                    </p>

                    <p>
                        <strong>Subject:</strong>
                        ${escapeHtml(session.subject || "Math")}
                    </p>

                    <p>
                        <strong>Hours:</strong>
                        ${escapeHtml(hours)}
                    </p>

                    <p>
                        <strong>Time:</strong>
                        ${escapeHtml(timeText)}
                    </p>

                </div>

                <p>
                    Did
                    <strong>${escapeHtml(tutorName)}</strong>
                    tutor
                    <strong>${escapeHtml(tuteeName)}</strong>
                    under your supervision for
                    <strong>${escapeHtml(hours)} hour(s)</strong>
                    at
                    <strong>${escapeHtml(timeText)}</strong>?
                </p>

                <div style="
                    margin: 30px 0;
                    text-align: center;
                ">

                    <a href="${approveUrl}"
                       style="
                           display: inline-block;
                           background: #2071A7;
                           color: white;
                           padding: 14px 24px;
                           border-radius: 6px;
                           text-decoration: none;
                           font-weight: bold;
                           margin-right: 10px;
                       ">
                        Approve
                    </a>

                    <a href="${denyUrl}"
                       style="
                           display: inline-block;
                           background: #777;
                           color: white;
                           padding: 14px 24px;
                           border-radius: 6px;
                           text-decoration: none;
                           font-weight: bold;
                       ">
                        Deny
                    </a>

                </div>

                <p style="
                    color: #666;
                    font-size: 13px;
                ">
                    If you did not supervise this session,
                    please select Deny.
                </p>

            </div>
        `
    });
}

const routeContext = {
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
};

require("./routes/pages")(routeContext);
require("./routes/accounts")(routeContext);
require("./routes/tutoring")(routeContext);
require("./routes/sessions")(routeContext);
require("./routes/matches")(routeContext);
require("./routes/session-management")(routeContext);
require("./routes/verification-hours")(routeContext);
require("./routes/chat")(routeContext);

// ============================================================
// 404 — MUST be last
// ============================================================

app.use((req, res) => {
    res.status(404).send("Page not found.");
});


// ============================================================
// START SERVER
// ============================================================

if (process.env.NODE_ENV !== "production") {
    app.listen(PORT, () => {
        console.log(
            `Server running at http://localhost:${PORT}`
        );
    });
}


module.exports = app;