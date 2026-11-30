
# ResuCheck
### Smart Resume Analysis & Career Preparation Platform

**Check. Improve. Get Hired.**

ResuCheck is a web-based resume analysis and career preparation platform that helps job seekers evaluate their resumes against specific job descriptions, identify improvement areas and prepare for interviews.

---

## 1. Project Overview

A resume plays an important role in the job application process. However, candidates may find it difficult to understand whether their resume includes relevant keywords, required skills and appropriate formatting.

ResuCheck addresses this problem by providing a structured resume analysis and career preparation experience through a simple web interface.

Users can upload their resumes, provide a target job description and receive an analysis with actionable suggestions.

## 2. Objectives

- Analyse resumes against job descriptions.
- Calculate an indicative ATS-style score.
- Identify matched and missing keywords.
- Evaluate basic resume formatting.
- Identify technical and soft skill gaps.
- Generate professional summary suggestions.
- Recommend relevant job roles.
- Support interview preparation.
- Generate downloadable analysis reports.

## 3. Key Features

### Resume Analysis
- PDF and DOCX resume upload.
- Resume text extraction.
- ATS-style score out of 100.
- Resume formatting checks.

### Job Description Matching
- Keyword matching.
- Matched keyword identification.
- Missing keyword identification.
- Resume and job requirement comparison.

### Career Preparation
- Technical skill gap analysis.
- Soft skill gap analysis.
- Job role recommendations.
- Interview questions grouped into HR, technical and behavioural categories.
- Sample answers and answering tips.

### Resume Improvement
- Priority-based improvement suggestions.
- Professional summary generation.
- Resume bullet point improvement.

### Reports and History
- Downloadable PDF analysis report.
- Previous analysis history.
- Latest analysis restoration after page refresh using browser storage.

## 4. Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive design |
| JavaScript | Application logic and interactivity |
| PDF.js | PDF text extraction |
| Mammoth.js | DOCX text extraction |
| jsPDF | PDF report generation |
| LocalStorage | Saving analysis and history |

## 5. How to Run the Project

1. Download or open the ResuCheck project folder.
2. Open the folder in Visual Studio Code.
3. Make sure all four files are present:
   - `index.html`
   - `style.css`
   - `script.js`
   - `README.md`
4. Install the Live Server extension in VS Code.
5. Right-click `index.html`.
6. Select **Open with Live Server**.
7. The website will open in your browser.

An active internet connection is required to load the external JavaScript libraries used for document extraction and PDF generation.

## 6. How the Platform Works

1. The user uploads a resume in PDF or DOCX format.
2. The user pastes a target job description.
3. JavaScript extracts the resume text using the relevant document library.
4. The application analyses keywords, formatting and skills.
5. A weighted ATS-style score is calculated.
6. The results are displayed in the analysis dashboard.
7. The user can explore suggestions, job roles and interview preparation questions.
8. The user can download a PDF report and access saved analysis history.

## 7. Analysis Methodology

The current ATS-style score is calculated using three components:

| Component | Weight |
|---|---:|
| Formatting Analysis | 35% |
| Keyword Matching | 45% |
| Skill Alignment | 20% |

The final score is an indicative score calculated using ResuCheck's own rule-based criteria.

It is not an official score from an employer's Applicant Tracking System.

## 8. Data Storage

ResuCheck uses the browser's LocalStorage to save the latest analysis and a limited history of previous analyses.

The saved results can be restored after refreshing the page in the same browser.

The original uploaded file is not permanently stored as a downloadable file.

## 9. Limitations

- The analysis is rule-based and does not use a trained AI model.
- The ATS-style score is indicative, not an actual employer ATS result.
- Scanned PDFs without selectable text are not supported by the current PDF extraction method.
- Analysis quality depends on the information present in the resume and job description.
- External JavaScript libraries require an internet connection.
- Resume data and history are stored locally in the browser.

## 10. Future Scope

- Integration with secure AI-based resume feedback.
- Support for additional document formats.
- Improved resume formatting and layout detection.
- More advanced job-role recommendations.
- Interactive interview practice.
- Cloud-based user accounts and secure storage.
- Resume template recommendations.
- Advanced skill assessment and learning resources.

## 11. Conclusion

ResuCheck provides a convenient platform for analysing resumes and identifying areas that may need improvement.

By combining keyword matching, formatting analysis, skill gap identification, resume suggestions and interview preparation, the platform aims to help candidates prepare more effectively for job opportunities.

---

**ResuCheck — Check. Improve. Get Hired.**
