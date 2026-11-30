
/* =========================================================
   RESUCHECK
   Smart Resume Analysis & Career Preparation Platform
   ========================================================= */

"use strict";

const STORAGE_KEY = "resuCheckLatestAnalysis";
const HISTORY_KEY = "resuCheckHistory";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_HISTORY = 10;

let currentAnalysis = null;
let scriptPromises = {};

/* =========================================================
   DOM HELPERS
   ========================================================= */

const $ = (id) => document.getElementById(id);

function showMessage(message, type = "info") {
    const element = $("uploadMessage");
    if (!element) return;

    element.textContent = message;
    element.className = `upload-message ${type}`;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function safeText(element, value) {
    if (element) element.textContent = value ?? "";
}

function loadScript(url) {
    if (scriptPromises[url]) return scriptPromises[url];

    scriptPromises[url] = new Promise((resolve, reject) => {
        const existing = [...document.scripts].find(
            script => script.src === url
        );

        if (existing) {
            if (existing.dataset.loaded === "true") {
                resolve();
                return;
            }

            existing.addEventListener("load", resolve, { once: true });
            existing.addEventListener("error", reject, { once: true });
            return;
        }

        const script = document.createElement("script");
        script.src = url;
        script.async = true;

        script.onload = () => {
            script.dataset.loaded = "true";
            resolve();
        };

        script.onerror = () => {
            delete scriptPromises[url];
            reject(new Error("Could not load a required library."));
        };

        document.head.appendChild(script);
    });

    return scriptPromises[url];
}

/* =========================================================
   FILE EXTRACTION
   ========================================================= */

async function extractPDF(file) {
    await loadScript(
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"
    );

    if (!window.pdfjsLib) {
        throw new Error("PDF reader could not be initialized.");
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    const buffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({
        data: new Uint8Array(buffer)
    }).promise;

    let fullText = "";

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();

        const pageText = content.items
            .map(item => item.str)
            .join(" ");

        fullText += pageText + "\n";
    }

    if (!fullText.trim()) {
        throw new Error(
            "No selectable text found. Scanned PDFs are not supported yet."
        );
    }

    return fullText;
}

async function extractDOCX(file) {
    await loadScript(
        "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js"
    );

    if (!window.mammoth) {
        throw new Error("DOCX reader could not be initialized.");
    }

    const buffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer: buffer });

    if (!result.value.trim()) {
        throw new Error("No readable text found in this DOCX file.");
    }

    return result.value;
}

async function extractResumeText(file) {
    if (!file) throw new Error("Please select your resume first.");

    if (file.size > MAX_FILE_SIZE) {
        throw new Error("File size must be less than 10 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();

    if (extension === "pdf") return extractPDF(file);
    if (extension === "docx") return extractDOCX(file);

    throw new Error("Please upload a PDF or DOCX file.");
}

/* =========================================================
   TEXT PROCESSING
   ========================================================= */

function cleanText(text) {
    return String(text || "")
        .replace(/\s+/g, " ")
        .trim();
}

function tokenize(text) {
    return cleanText(text)
        .toLowerCase()
        .match(/[a-z][a-z0-9+#.-]*/g) || [];
}

function unique(values) {
    return [...new Set(values)];
}

function countOccurrences(text, phrase) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = text.match(new RegExp(`\\b${escaped}\\b`, "gi"));
    return matches ? matches.length : 0;
}

const SKILL_LIST = {
    technical: [
        "python", "java", "javascript", "typescript", "c++", "c",
        "html", "css", "react", "angular", "node.js", "express",
        "sql", "mysql", "mongodb", "postgresql", "firebase",
        "machine learning", "deep learning", "artificial intelligence",
        "data analysis", "data structures", "algorithms", "dsa",
        "git", "github", "docker", "aws", "azure", "cloud computing",
        "api", "rest api", "linux", "flask", "django", "pandas",
        "numpy", "excel", "power bi", "tableau", "figma",
        "cybersecurity", "networking", "testing", "debugging"
    ],

    soft: [
        "communication", "leadership", "teamwork",
        "problem solving", "time management", "adaptability",
        "critical thinking", "creativity", "collaboration",
        "presentation", "decision making", "project management",
        "analytical thinking", "attention to detail"
    ]
};

const STOP_WORDS = new Set([
    "the", "and", "for", "with", "from", "that", "this", "your",
    "you", "our", "are", "will", "have", "has", "was", "were",
    "job", "role", "work", "team", "candidate", "experience",
    "ability", "skills", "strong", "good", "using", "use",
    "required", "preferred", "responsibilities", "including",
    "years", "year", "knowledge", "looking", "seeking"
]);

function extractKeywords(jobDescription) {
    const words = tokenize(jobDescription);

    const frequentWords = words
        .filter(word => word.length > 2 && !STOP_WORDS.has(word))
        .filter(word => !/^\d+$/.test(word));

    const frequency = {};

    frequentWords.forEach(word => {
        frequency[word] = (frequency[word] || 0) + 1;
    });

    const singleKeywords = Object.entries(frequency)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 35)
        .map(entry => entry[0]);

    const phraseKeywords = SKILL_LIST.technical
        .concat(SKILL_LIST.soft)
        .filter(skill => jobDescription.toLowerCase().includes(skill));

    return unique([...phraseKeywords, ...singleKeywords]).slice(0, 45);
}

function detectSkills(text, skillList) {
    const lowerText = text.toLowerCase();

    return skillList.filter(skill => {
        return lowerText.includes(skill.toLowerCase());
    });
}

/* =========================================================
   FORMATTING ANALYSIS
   ========================================================= */

function analyzeFormatting(text) {
    const lower = text.toLowerCase();

    const checks = [
        {
            label: "Contact information",
            passed: /[\w.+-]+@[\w-]+\.[\w.-]+/.test(text) ||
                /\b\d{10}\b/.test(text),
            tip: "Add a professional email address and phone number."
        },
        {
            label: "Education section",
            passed: /\b(education|academic|university|college|degree)\b/.test(lower),
            tip: "Add a clearly labelled Education section."
        },
        {
            label: "Experience section",
            passed: /\b(experience|internship|employment|work history)\b/.test(lower),
            tip: "Include internships, work experience or relevant activities."
        },
        {
            label: "Skills section",
            passed: /\b(skills|technical skills|core competencies)\b/.test(lower),
            tip: "Add a dedicated Skills section."
        },
        {
            label: "Projects section",
            passed: /\b(projects|academic projects|personal projects)\b/.test(lower),
            tip: "Include projects with tools used and measurable outcomes."
        },
        {
            label: "Readable resume length",
            passed: text.trim().length >= 700,
            tip: "Add more relevant details to make your resume informative."
        }
    ];

    const passed = checks.filter(check => check.passed).length;
    const score = Math.round((passed / checks.length) * 100);

    return {
        score,
        checks,
        passed,
        total: checks.length
    };
}

/* =========================================================
   SKILL GAP ANALYSIS
   ========================================================= */

function analyzeSkillGaps(resumeText, jobDescription) {
    const requiredTechnical = detectSkills(
        jobDescription,
        SKILL_LIST.technical
    );

    const requiredSoft = detectSkills(
        jobDescription,
        SKILL_LIST.soft
    );

    const resumeTechnical = detectSkills(
        resumeText,
        SKILL_LIST.technical
    );

    const resumeSoft = detectSkills(
        resumeText,
        SKILL_LIST.soft
    );

    return {
        technical: requiredTechnical.filter(
            skill => !resumeTechnical.includes(skill)
        ),

        soft: requiredSoft.filter(
            skill => !resumeSoft.includes(skill)
        ),

        matchedTechnical: requiredTechnical.filter(
            skill => resumeTechnical.includes(skill)
        ),

        matchedSoft: requiredSoft.filter(
            skill => resumeSoft.includes(skill)
        )
    };
}

/* =========================================================
   KEYWORD MATCHING
   ========================================================= */

function analyzeKeywords(resumeText, jobDescription) {
    const keywords = extractKeywords(jobDescription);
    const resume = resumeText.toLowerCase();

    const matched = keywords.filter(keyword =>
        resume.includes(keyword.toLowerCase())
    );

    const missing = keywords.filter(keyword =>
        !resume.includes(keyword.toLowerCase())
    );

    const score = keywords.length
        ? Math.round((matched.length / keywords.length) * 100)
        : 0;

    return {
        keywords,
        matched,
        missing,
        score
    };
}

/* =========================================================
   PROFESSIONAL SUMMARY
   ========================================================= */

function generateProfessionalSummary(data) {
    const technical = data.skills.matchedTechnical;
    const soft = data.skills.matchedSoft;

    const skills = [...technical, ...soft].slice(0, 5);

    const skillText = skills.length
        ? skills.join(", ")
        : "problem-solving and continuous learning";

    const hasExperience =
        /\b(internship|professional experience|work experience|employment)\b/i
            .test(data.resumeText);

    const opening = hasExperience
        ? "Motivated professional"
        : "Motivated aspiring professional";

    const targetRole = inferPrimaryRole(data.jobDescription);

    return `${opening} with a background in ${skillText}. Interested in contributing to ${targetRole} opportunities through practical skills, collaboration and continuous learning. Focused on building effective solutions and delivering meaningful results.`;
}

/* =========================================================
   JOB ROLE RECOMMENDATIONS
   ========================================================= */

function inferPrimaryRole(text) {
    const lower = text.toLowerCase();

    const roles = [
        ["software developer", ["software developer", "software engineer", "java", "python"]],
        ["web developer", ["web developer", "html", "css", "react", "javascript"]],
        ["data analyst", ["data analyst", "data analysis", "sql", "power bi", "tableau"]],
        ["machine learning engineer", ["machine learning", "deep learning", "tensorflow"]],
        ["frontend developer", ["frontend", "front-end", "react", "javascript"]],
        ["backend developer", ["backend", "back-end", "node.js", "api"]],
        ["UI/UX designer", ["ui/ux", "figma", "user experience", "wireframe"]],
        ["cybersecurity analyst", ["cybersecurity", "network security", "security analyst"]]
    ];

    for (const [role, terms] of roles) {
        if (terms.some(term => lower.includes(term))) {
            return role;
        }
    }

    return "entry-level professional";
}

function recommendRoles(data) {
    const combined = (
        data.resumeText + " " + data.jobDescription
    ).toLowerCase();

    const roles = [
        {
            name: "Software Developer",
            terms: ["python", "java", "c++", "algorithms", "dsa"]
        },
        {
            name: "Frontend Developer",
            terms: ["html", "css", "javascript", "react", "frontend"]
        },
        {
            name: "Backend Developer",
            terms: ["node.js", "express", "sql", "api", "backend"]
        },
        {
            name: "Data Analyst",
            terms: ["sql", "excel", "data analysis", "power bi", "tableau"]
        },
        {
            name: "Machine Learning Engineer",
            terms: ["machine learning", "python", "deep learning", "artificial intelligence"]
        },
        {
            name: "UI/UX Designer",
            terms: ["figma", "design", "wireframe", "user experience"]
        },
        {
            name: "Cybersecurity Analyst",
            terms: ["cybersecurity", "networking", "linux", "security"]
        }
    ];

    return roles
        .map(role => ({
            name: role.name,
            score: role.terms.filter(term =>
                combined.includes(term)
            ).length
        }))
        .filter(role => role.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);
}

/* =========================================================
   IMPROVEMENT SUGGESTIONS
   ========================================================= */

function generateSuggestions(data) {
    const suggestions = [];

    if (data.keyword.score < 50) {
        suggestions.push({
            priority: "High",
            text: "Add more relevant job-description keywords naturally."
        });
    }

    if (data.formatting.score < 70) {
        suggestions.push({
            priority: "High",
            text: "Complete missing resume sections and improve structure."
        });
    }

    if (data.skills.technical.length > 0) {
        suggestions.push({
            priority: "High",
            text: `Build evidence of ${data.skills.technical.slice(0, 3).join(", ")} through projects or practice.`
        });
    }

    if (data.skills.soft.length > 0) {
        suggestions.push({
            priority: "Medium",
            text: `Show examples of ${data.skills.soft.slice(0, 3).join(", ")} in your experience.`
        });
    }

    if (!/\b(projects|personal projects|academic projects)\b/i.test(data.resumeText)) {
        suggestions.push({
            priority: "High",
            text: "Add 2-3 relevant projects with tools and outcomes."
        });
    }

    if (!/\b(internship|experience|employment)\b/i.test(data.resumeText)) {
        suggestions.push({
            priority: "Medium",
            text: "Include internships, volunteering or practical experience."
        });
    }

    if (!/\b\d+%|\b\d+\s*(users|clients|projects|hours)\b/i.test(data.resumeText)) {
        suggestions.push({
            priority: "Medium",
            text: "Use measurable results wherever possible."
        });
    }

    if (suggestions.length === 0) {
        suggestions.push({
            priority: "Low",
            text: "Keep tailoring your resume to each job application."
        });
    }

    return suggestions.slice(0, 6);
}

/* =========================================================
   INTERVIEW PREPARATION
   ========================================================= */

function generateInterviewQuestions(data) {
    const technicalSkills = data.skills.matchedTechnical;

    const technicalQuestion = technicalSkills.length
        ? `Explain how you have used ${technicalSkills[0]} in a project or practical task.`
        : "Which technical skill are you currently developing, and how are you practising it?";

    return [
        {
            category: "HR",
            question: "Tell me about yourself.",
            answer: "Start with your education or professional background, mention two relevant strengths, and connect them to the role you are applying for.",
            tip: "Keep your answer around 60-90 seconds. Avoid repeating your entire resume."
        },
        {
            category: "HR",
            question: "Why do you want this role?",
            answer: "Explain what interests you about the work, how your skills match the requirements, and what you hope to contribute.",
            tip: "Refer to the actual responsibilities in the job description."
        },
        {
            category: "Technical",
            question: technicalQuestion,
            answer: "Describe the problem, the tool or technology you used, your approach, and the result. If you have not used the skill yet, explain how you would learn it.",
            tip: "Use a real example. Never claim experience you do not have."
        },
        {
            category: "Technical",
            question: "Walk me through a project you have worked on.",
            answer: "Explain the project's purpose, your responsibilities, the technologies used, one challenge and how you solved it.",
            tip: "Be ready to explain your own contribution clearly."
        },
        {
            category: "Behavioural",
            question: "Tell me about a challenge you faced and how you handled it.",
            answer: "Use the STAR approach: Situation, Task, Action and Result. Focus on what you personally did.",
            tip: "Choose a genuine example from college, work or a project."
        },
        {
            category: "Behavioural",
            question: "How do you handle working in a team?",
            answer: "Describe how you communicate, divide responsibilities, listen to others and resolve disagreements.",
            tip: "Support your answer with a real example."
        }
    ];
}

/* =========================================================
   ATS-STYLE SCORE
   ========================================================= */

function calculateATSScore(keyword, formatting, skills) {
    const technicalTotal =
        skills.matchedTechnical.length + skills.technical.length;

    const softTotal =
        skills.matchedSoft.length + skills.soft.length;

    const skillTotal = technicalTotal + softTotal;

    const skillScore = skillTotal
        ? Math.round(
            (
                skills.matchedTechnical.length +
                skills.matchedSoft.length
            ) / skillTotal * 100
        )
        : 70;

    const score = Math.round(
        formatting.score * 0.35 +
        keyword.score * 0.45 +
        skillScore * 0.20
    );

    return Math.max(0, Math.min(100, score));
}

function getScoreMessage(score) {
    if (score >= 85) return "Excellent! Your resume is well aligned.";
    if (score >= 70) return "Good progress! A few improvements can help.";
    if (score >= 50) return "Your resume needs some targeted improvements.";
    return "Your resume needs significant improvement.";
}

/* =========================================================
   COMPLETE ANALYSIS
   ========================================================= */

function performAnalysis(resumeText, jobDescription, fileName) {
    const formatting = analyzeFormatting(resumeText);
    const keyword = analyzeKeywords(resumeText, jobDescription);
    const skills = analyzeSkillGaps(resumeText, jobDescription);

    const data = {
        fileName,
        date: new Date().toISOString(),
        resumeText: resumeText.slice(0, 50000),
        jobDescription: jobDescription.slice(0, 20000),
        formatting,
        keyword,
        skills
    };

    data.score = calculateATSScore(keyword, formatting, skills);
    data.scoreMessage = getScoreMessage(data.score);
    data.summary = generateProfessionalSummary(data);
    data.roles = recommendRoles(data);
    data.suggestions = generateSuggestions(data);
    data.questions = generateInterviewQuestions(data);

    return data;
}

/* =========================================================
   DISPLAY RESULTS
   ========================================================= */

function renderTags(element, items, emptyMessage) {
    if (!element) return;

    element.innerHTML = "";

    if (!items.length) {
        const span = document.createElement("span");
        span.textContent = emptyMessage;
        element.appendChild(span);
        return;
    }

    items.forEach(item => {
        const tag = document.createElement("span");
        tag.className = "keyword-tag";
        tag.textContent = item;
        element.appendChild(tag);
    });
}

function renderFormatting(data) {
    const list = $("formatList");
    if (!list) return;

    list.innerHTML = "";

    data.checks.forEach(check => {
        const li = document.createElement("li");
        li.textContent = `${check.passed ? "✓" : "!"} ${check.label}`;
        li.className = check.passed ? "check-passed" : "check-missing";
        list.appendChild(li);
    });

    safeText(
        $("formatSummary"),
        `${data.passed} of ${data.total} formatting checks passed.`
    );
}

function renderSkillGap(element, skills, category) {
    if (!element) return;

    element.innerHTML = "";

    const heading = document.createElement("li");
    heading.className = "skill-status";
    heading.textContent = skills.length
        ? `${skills.length} ${category.toLowerCase()} skill gap(s) identified`
        : `Great! No missing ${category.toLowerCase()} skills detected.`;

    element.appendChild(heading);

    skills.forEach(skill => {
        const li = document.createElement("li");
        li.className = "skill-gap-item";
        li.textContent = skill;
        element.appendChild(li);
    });
}

function renderSuggestions(suggestions) {
    const list = $("suggestionsList");
    if (!list) return;

    list.innerHTML = "";

    suggestions.forEach(item => {
        const li = document.createElement("li");
        li.className = "suggestion-item";

        const badge = document.createElement("span");
        badge.className = `priority-badge priority-${item.priority.toLowerCase()}`;
        badge.textContent = item.priority;

        const text = document.createElement("span");
        text.textContent = item.text;

        li.append(badge, text);
        list.appendChild(li);
    });
}

function renderRoles(roles) {
    const list = $("roleSuggestions");
    if (!list) return;

    list.innerHTML = "";

    if (!roles.length) {
        const li = document.createElement("li");
        li.textContent = "Explore entry-level roles related to your skills.";
        list.appendChild(li);
        return;
    }

    roles.forEach(role => {
        const li = document.createElement("li");
        li.textContent = role.name;
        list.appendChild(li);
    });
}

function renderInterviewQuestions(questions) {
    const list = $("interviewQuestions");
    if (!list) return;

    list.innerHTML = "";

    questions.forEach((item, index) => {
        const li = document.createElement("li");
        li.className = "interview-question";

        const category = document.createElement("span");
        category.className = "interview-category";
        category.textContent = item.category;

        const question = document.createElement("p");
        question.className = "interview-question-text";
        question.textContent = item.question;

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "answer-toggle";
        toggle.textContent = "View sample answer +";

        const answerBox = document.createElement("div");
        answerBox.className = "interview-answer";
        answerBox.hidden = true;

        const answerTitle = document.createElement("strong");
        answerTitle.textContent = "Sample answer";

        const answer = document.createElement("p");
        answer.textContent = item.answer;

        const tipTitle = document.createElement("strong");
        tipTitle.textContent = "Answering tip";

        const tip = document.createElement("p");
        tip.textContent = item.tip;

        answerBox.append(answerTitle, answer, tipTitle, tip);

        toggle.addEventListener("click", () => {
            answerBox.hidden = !answerBox.hidden;
            toggle.textContent = answerBox.hidden
                ? "View sample answer +"
                : "Hide sample answer −";
        });

        li.append(category, question, toggle, answerBox);
        list.appendChild(li);
    });
}

function displayResults(data) {
    currentAnalysis = data;

    const section = $("resultsSection");

    if (section) {
        section.classList.remove("hidden");
        section.style.display = "block";
    }

    safeText($("resultFileName"), data.fileName);
    safeText($("scoreValue"), data.score);
    safeText($("scoreMessage"), data.scoreMessage);

    const scoreBar = $("scoreBar");
    if (scoreBar) {
        scoreBar.style.width = `${data.score}%`;
    }

    safeText($("matchValue"), `${data.keyword.score}%`);
    safeText(
        $("matchSummary"),
        `${data.keyword.matched.length} of ${data.keyword.keywords.length} keywords matched.`
    );

    safeText($("formatValue"), `${data.formatting.score}%`);

    renderTags(
        $("matchedKeywords"),
        data.keyword.matched,
        "No matching keywords detected."
    );

    renderTags(
        $("missingKeywords"),
        data.keyword.missing,
        "All detected keywords are matched."
    );

    renderFormatting(data.formatting);
    // Resume Strength Breakdown

const technicalGaps = data.skills?.technical || [];
const softGaps = data.skills?.soft || [];
const matchedKeywords = data.keyword?.matched || [];

const skillsScore = Math.max(
    0,
    Math.min(100, 100 - (technicalGaps.length * 15) - (softGaps.length * 10))
);

const experienceScore = Math.min(
    100,
    Math.max(40, (data.roles?.length || 0) * 20 + 40)
);

const keywordScore = data.keyword?.score || 0;
const formattingScore = data.formatting?.score || 0;
const educationScore = data.score || 0;

const strengthScores = {
    skills: skillsScore,
    experience: experienceScore,
    keyword: keywordScore,
    format: formattingScore,
    education: educationScore
};

Object.entries(strengthScores).forEach(([key, value]) => {
    const label = document.getElementById(
        key === "format" ? "formatStrength" :
        key === "keyword" ? "keywordStrength" :
        key === "experience" ? "experienceStrength" :
        key === "education" ? "educationStrength" :
        "skillsStrength"
    );

    const bar = document.getElementById(
        key === "format" ? "formatStrengthBar" :
        key === "keyword" ? "keywordStrengthBar" :
        key === "experience" ? "experienceStrengthBar" :
        key === "education" ? "educationStrengthBar" :
        "skillsStrengthBar"
    );

    if (label && bar) {
        label.textContent = value + "%";
        bar.style.width = value + "%";
    }
});

    renderSkillGap(
        $("technicalGaps"),
        data.skills.technical,
        "Technical"
    );

    renderSkillGap(
        $("softGaps"),
        data.skills.soft,
        "Soft"
    );

    renderSuggestions(data.suggestions);
    safeText($("summaryDraft"), data.summary);
    renderRoles(data.roles);
    renderInterviewQuestions(data.questions);

    section?.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

/* =========================================================
   SAVE AND RESTORE ANALYSIS
   ========================================================= */

function saveLatestAnalysis(data) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
        console.warn("Latest analysis could not be saved:", error);
        showMessage(
            "Analysis completed, but browser storage is full. Your results may not survive refresh.",
            "warning"
        );
    }
}

function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
        return [];
    }
}

function saveHistory(data) {
    try {
        const history = getHistory();

        const record = {
            fileName: data.fileName,
            date: data.date,
            score: data.score,
            keywordScore: data.keyword.score,
            formattingScore: data.formatting.score,
            matchedCount: data.keyword.matched.length,
            missingCount: data.keyword.missing.length,
            summary: data.summary
        };

        history.unshift(record);

        localStorage.setItem(
            HISTORY_KEY,
            JSON.stringify(history.slice(0, MAX_HISTORY))
        );
    } catch (error) {
        console.warn("History could not be saved:", error);
    }
}

function restoreLatestAnalysis() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return;

        const data = JSON.parse(saved);

        if (data && typeof data.score === "number") {
            displayResults(data);
            showMessage("Your previous analysis has been restored.", "success");
        }
    } catch (error) {
        console.warn("Could not restore previous analysis:", error);
    }
}

/* =========================================================
   HISTORY MODAL
   ========================================================= */

function renderHistory() {
    const list = $("historyList");
    if (!list) return;

    const history = getHistory();
    list.innerHTML = "";

    if (!history.length) {
        list.textContent = "No previous analyses yet.";
        return;
    }

    history.forEach(record => {
        const item = document.createElement("div");
        item.className = "history-item";

        const name = document.createElement("strong");
        name.textContent = record.fileName || "Resume";

        const score = document.createElement("p");
        score.textContent = `ATS-style score: ${record.score}/100`;

        const date = document.createElement("small");
        date.textContent = new Date(record.date).toLocaleString();

        item.append(name, score, date);
        list.appendChild(item);
    });
}

function openHistory() {
    renderHistory();

    const modal = $("historyModal");
    if (modal) {
        modal.classList.remove("hidden");
        modal.style.display = "flex";
    }
}

function closeHistory() {
    const modal = $("historyModal");
    if (modal) {
        modal.classList.add("hidden");
        modal.style.display = "none";
    }
}

/* =========================================================
   BULLET POINT IMPROVEMENT
   ========================================================= */

function improveBulletPoint(text) {
    const original = cleanText(text);

    if (!original) {
        return "Please enter a resume bullet point first.";
    }

    let improved = original
        .replace(/^(i|we)\s+/i, "")
        .replace(/\bworked on\b/gi, "Contributed to")
        .replace(/\bhelped with\b/gi, "Supported")
        .replace(/\bdid\b/gi, "Executed")
        .replace(/\bmade\b/gi, "Developed")
        .replace(/\bused\b/gi, "Utilized")
        .replace(/\bresponsible for\b/gi, "Managed");

    improved = improved.charAt(0).toUpperCase() + improved.slice(1);

    if (!/^[A-Z][a-z]+/.test(improved)) {
        improved = "Developed " + improved;
    }

    if (!/[.!?]$/.test(improved)) {
        improved += ".";
    }

    return improved;
}

/* =========================================================
   PDF REPORT
   ========================================================= */

function pdfSafe(value) {
    return String(value ?? "")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

async function downloadPDFReport() {
    if (!currentAnalysis) {
        showMessage("Please analyse a resume first.", "warning");
        return;
    }

    try {
        await loadScript(
            "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"
        );

        if (!window.jspdf?.jsPDF) {
            throw new Error("PDF report library could not be loaded.");
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 18;
        const contentWidth = pageWidth - margin * 2;

        let y = 20;

        const navy = [27, 35, 69];
        const lavender = [123, 104, 190];
        const light = [244, 242, 251];
        const grey = [100, 100, 115];

        function addPageIfNeeded(height = 12) {
            if (y + height > pageHeight - 22) {
                doc.addPage();
                y = 22;
                addHeader();
            }
        }

        function addHeader() {
            doc.setFillColor(...navy);
            doc.rect(0, 0, pageWidth, 13, "F");
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(9);
            doc.text("RESUCHECK", margin, 8.5);
            doc.setFont("helvetica", "normal");
            doc.text("Check. Improve. Get Hired.", pageWidth - margin, 8.5, {
                align: "right"
            });
            doc.setTextColor(30, 30, 40);
        }

        function addSection(title) {
            addPageIfNeeded(20);

            y += 5;

            doc.setFillColor(...light);
            doc.roundedRect(margin, y - 5, contentWidth, 11, 2, 2, "F");

            doc.setTextColor(...navy);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.text(pdfSafe(title), margin + 4, y + 2);

            y += 13;
        }

        function addParagraph(text, size = 9) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(size);
            doc.setTextColor(55, 55, 65);

            const lines = doc.splitTextToSize(
                pdfSafe(text),
                contentWidth
            );

            const height = lines.length * 5 + 3;
            addPageIfNeeded(height);

            doc.text(lines, margin, y);
            y += height;
        }

        function addList(items) {
            if (!items || !items.length) {
                addParagraph("None detected.");
                return;
            }

            items.forEach(item => {
                addPageIfNeeded(10);
                addParagraph("- " + item);
            });
        }

        addHeader();

        doc.setFont("helvetica", "bold");
        doc.setTextColor(...navy);
        doc.setFontSize(22);
        doc.text("Resume Analysis Report", margin, 31);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(...grey);
        doc.text(
            `Resume: ${pdfSafe(currentAnalysis.fileName)}`,
            margin,
            39
        );
        doc.text(
            `Generated: ${new Date(currentAnalysis.date).toLocaleString()}`,
            margin,
            45
        );

        y = 55;

        // Score panel
        doc.setFillColor(...navy);
        doc.roundedRect(margin, y, contentWidth, 34, 3, 3, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("ATS-STYLE SCORE", margin + 7, y + 10);

        doc.setFontSize(24);
        doc.text(`${currentAnalysis.score}/100`, margin + 7, y + 25);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(
            pdfSafe(currentAnalysis.scoreMessage),
            pageWidth - margin - 7,
            y + 19,
            { align: "right" }
        );

        y += 43;

        addSection("Performance Overview");

        addParagraph(
            `Keyword match: ${currentAnalysis.keyword.score}% | Formatting: ${currentAnalysis.formatting.score}%`
        );

        addParagraph(
            `Matched keywords: ${currentAnalysis.keyword.matched.length} | Missing keywords: ${currentAnalysis.keyword.missing.length}`
        );

        addSection("Keyword Analysis");

        addParagraph("Matched keywords:");
        addList(currentAnalysis.keyword.matched);

        addParagraph("Missing keywords:");
        addList(currentAnalysis.keyword.missing);

        addSection("Formatting Analysis");

        currentAnalysis.formatting.checks.forEach(check => {
            addParagraph(
                `${check.passed ? "[PASS]" : "[NEEDS WORK]"} ${check.label}`
            );
        });

        addSection("Technical Skill Gaps");
        addList(currentAnalysis.skills.technical);

        addSection("Soft Skill Gaps");
        addList(currentAnalysis.skills.soft);

        addSection("Improvement Suggestions");

        currentAnalysis.suggestions.forEach(item => {
            addParagraph(`[${item.priority}] ${item.text}`);
        });

        addSection("Professional Summary");
        addParagraph(currentAnalysis.summary);

        addSection("Recommended Job Roles");
        addList(currentAnalysis.roles.map(role => role.name));

        addSection("Interview Preparation");

        currentAnalysis.questions.forEach(item => {
            addParagraph(`${item.category}: ${item.question}`);
            addParagraph(`Sample answer: ${item.answer}`);
            addParagraph(`Tip: ${item.tip}`);
        });

        // Footer and page numbers
        const pageCount = doc.internal.getNumberOfPages();

        for (let page = 1; page <= pageCount; page++) {
            doc.setPage(page);

            doc.setDrawColor(220, 218, 230);
            doc.line(
                margin,
                pageHeight - 15,
                pageWidth - margin,
                pageHeight - 15
            );

            doc.setFontSize(8);
            doc.setTextColor(...grey);
            doc.text(
                "ResuCheck | Check. Improve. Get Hired.",
                margin,
                pageHeight - 9
            );

            doc.text(
                `Page ${page} of ${pageCount}`,
                pageWidth - margin,
                pageHeight - 9,
                { align: "right" }
            );
        }

        const filename =
            (currentAnalysis.fileName || "resume")
                .replace(/\.[^.]+$/, "")
                .replace(/[^a-z0-9_-]/gi, "_");

        doc.save(`ResuCheck_${filename}_Report.pdf`);

    } catch (error) {
        console.error(error);
        showMessage(
            error.message || "Could not generate the PDF report.",
            "error"
        );
    }
}

/* =========================================================
   MAIN ANALYZE BUTTON
   ========================================================= */

async function handleAnalyze() {
    const file = $("resumeFile")?.files?.[0];
    const jobDescription = cleanText($("jobDescription")?.value);

    if (!file) {
        showMessage("Please upload your resume first.", "error");
        return;
    }

    if (!jobDescription) {
        showMessage("Please paste the job description.", "error");
        return;
    }

    const button = $("analyzeBtn");

    if (button) {
        button.disabled = true;
        button.textContent = "Analysing...";
    }

    showMessage("Reading your resume and analysing it...", "info");

    try {
        const resumeText = await extractResumeText(file);

        const analysis = performAnalysis(
            resumeText,
            jobDescription,
            file.name
        );

        saveLatestAnalysis(analysis);
        saveHistory(analysis);

        displayResults(analysis);

        showMessage(
            "Analysis completed successfully!",
            "success"
        );

    } catch (error) {
        console.error(error);
        showMessage(
            error.message || "Something went wrong during analysis.",
            "error"
        );
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Analyse Resume";
        }
    }
}

/* =========================================================
   COPY PROFESSIONAL SUMMARY
   ========================================================= */

async function copySummary() {
    const summary = $("summaryDraft")?.textContent || "";

    if (!summary) return;

    try {
        await navigator.clipboard.writeText(summary);
        showMessage("Professional summary copied!", "success");
    } catch {
        showMessage(
            "Copy was blocked by your browser. Please select and copy the text manually.",
            "warning"
        );
    }
}

/* =========================================================
   NEW ANALYSIS
   ========================================================= */

function startNewAnalysis() {
    $("resumeFile") && ($("resumeFile").value = "");
    $("jobDescription") && ($("jobDescription").value = "");

    currentAnalysis = null;

    localStorage.removeItem(STORAGE_KEY);

    const section = $("resultsSection");

    if (section) {
        section.classList.add("hidden");
        section.style.display = "none";
    }

    showMessage("Upload a new resume to begin.", "info");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

/* =========================================================
   MOBILE MENU
   ========================================================= */

function setupNavigation() {
    const toggle = $("menuToggle");
    const nav = $("mainNav");

    if (!toggle || !nav) return;

    toggle.addEventListener("click", () => {
        nav.classList.toggle("active");
        toggle.classList.toggle("active");
    });

    document.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", () => {
            nav.classList.remove("active");
            toggle.classList.remove("active");
        });
    });
}

/* =========================================================
   OPTIONAL INTERVIEW ANSWER STYLING
   ========================================================= */

function injectInterviewStyles() {
    if ($("resuCheckDynamicStyles")) return;

    const style = document.createElement("style");
    style.id = "resuCheckDynamicStyles";

    style.textContent = `
        .priority-badge,
        .interview-category {
            display: inline-block;
            padding: 5px 10px;
            margin: 0 8px 8px 0;
            border-radius: 20px;
            font-size: 11px;
            font-weight: 700;
            background: #eeeafb;
            color: #51418e;
        }

        .priority-high {
            background: #fff0ed;
            color: #b84b3e;
        }

        .priority-medium {
            background: #fff5df;
            color: #986b19;
        }

        .priority-low {
            background: #eaf7f0;
            color: #347b57;
        }

        .suggestion-item {
            margin-bottom: 12px;
        }

        .answer-toggle {
            display: inline-block;
            margin: 6px 0 12px;
            padding: 8px 12px;
            border: 1px solid #d9d1f2;
            border-radius: 8px;
            background: #f4f1fc;
            color: #51418e;
            cursor: pointer;
            font-weight: 600;
        }

        .interview-answer {
            padding: 14px;
            margin: 4px 0 14px;
            border-radius: 10px;
            background: #f7f5fc;
            border-left: 3px solid #8872c8;
        }

        .interview-answer p {
            margin: 6px 0 12px;
            line-height: 1.6;
        }

        .skill-status {
            font-weight: 700;
            margin-bottom: 10px;
        }

        .skill-gap-item {
            display: inline-block;
            margin: 4px;
            padding: 6px 10px;
            border-radius: 20px;
            background: #fff0ed;
            color: #a34c43;
        }

        .check-passed {
            color: #31805a;
        }

        .check-missing {
            color: #b36b32;
        }

        .history-item {
            padding: 12px;
            margin: 10px 0;
            border-radius: 10px;
            background: #f5f3fb;
        }
    `;

    document.head.appendChild(style);
}

/* =========================================================
   INITIALIZATION
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    injectInterviewStyles();

    const fileInput = $("resumeFile");

    if (fileInput) {
        fileInput.accept =
            ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }

    $("analyzeBtn")?.addEventListener("click", handleAnalyze);

    $("downloadReport")?.addEventListener(
        "click",
        downloadPDFReport
    );

    $("newAnalysis")?.addEventListener(
        "click",
        startNewAnalysis
    );

    $("openHistory")?.addEventListener(
        "click",
        openHistory
    );

    $("closeHistory")?.addEventListener(
        "click",
        closeHistory
    );

    $("clearHistory")?.addEventListener("click", () => {
        localStorage.removeItem(HISTORY_KEY);
        renderHistory();
        showMessage("Analysis history cleared.", "success");
    });

    $("rewriteBullet")?.addEventListener("click", () => {
        const input = $("bulletInput")?.value || "";
        safeText($("bulletOutput"), improveBulletPoint(input));
    });

    document.querySelectorAll(".copy-button").forEach(button => {
        button.addEventListener("click", copySummary);
    });

    $("historyModal")?.addEventListener("click", event => {
        if (event.target === $("historyModal")) {
            closeHistory();
        }
    });

    setupNavigation();
    restoreLatestAnalysis();
});
