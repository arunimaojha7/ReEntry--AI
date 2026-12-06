export interface PortalJobSample {
  id: string;
  platform: 'LinkedIn Jobs' | 'Naukri.com' | 'Indeed';
  portalUrl: string;
  jobTitle: string;
  companyName: string;
  location: string;
  postedLabel: string;
  employmentType: string;
  description: string;
}

/**
 * Realistic job portal listings for testing the ReEntry AI Chrome Extension
 * detection and real Gemini AI matching engine across supported platforms.
 * Zero precomputed scores: clicking Analyze sends the full text to the backend AI.
 */
export const PORTAL_JOB_SAMPLES: PortalJobSample[] = [
  {
    id: 'linkedin-data-analyst',
    platform: 'LinkedIn Jobs',
    portalUrl: 'https://www.linkedin.com/jobs/view/3948271042/',
    jobTitle: 'Data Analyst — Commercial Operations',
    companyName: 'Meridian Health Analytics',
    location: 'Bengaluru, India (Hybrid)',
    postedLabel: 'Posted 2 days ago',
    employmentType: 'Full-time · Mid-Senior level',
    description: `About the Role:
Meridian Health Analytics is hiring a Data Analyst to partner with commercial and clinical operations leaders. We welcome candidates returning from career breaks and evaluate applications on demonstrated analytical skill.

Key Responsibilities:
- Query relational databases using SQL to track operational KPIs, retention cohorts, and revenue trends.
- Build and maintain executive interactive dashboards in Power BI and Tableau for weekly leadership reviews.
- Perform exploratory data analysis, anomaly detection, and reporting automation using Python (Pandas) and Microsoft Excel.
- Collaborate with product, finance, and operations stakeholders to translate analytical findings into clear recommendations.

Mandatory Skills & Requirements:
- Strong proficiency in SQL (joins, CTEs, aggregations) and Advanced SQL window functions.
- Hands-on experience with Python (Pandas, NumPy) and Excel (Pivot Tables, VLOOKUP/XLOOKUP).
- Proven experience building dashboards in Power BI or Tableau and strong Data Visualization fundamentals.
- Bachelor's degree in Statistics, Mathematics, Economics, Computer Science, or related quantitative discipline.
- 2+ years of relevant analytical experience or substantial project portfolio.
- Strong written and verbal communication and stakeholder management skills.

Preferred / Nice-to-Have Skills:
- Experience with Healthcare or SaaS operations domain analytics.
- Familiarity with statistical hypothesis testing and Git version control.`,
  },
  {
    id: 'naukri-business-analyst',
    platform: 'Naukri.com',
    portalUrl: 'https://www.naukri.com/job-listings-business-data-analyst-finbridge-technologies',
    jobTitle: 'Senior Business Data Analyst',
    companyName: 'FinBridge Technologies',
    location: 'Mumbai / Pune (Hybrid)',
    postedLabel: 'Posted 1 day ago',
    employmentType: 'Full-time · 3–6 Years Experience',
    description: `Role Overview:
FinBridge Technologies is seeking a detail-oriented Business Data Analyst to drive customer insights, credit risk reporting, and process improvement across retail banking products.

Responsibilities:
- Extract, clean, and analyze high-volume customer transaction datasets using SQL and Excel.
- Prepare monthly variance analysis, revenue forecasts, and KPI summary decks for senior leadership.
- Automate recurring reporting workflows in Python and validate data accuracy across source tables.
- Partner with cross-functional business stakeholders to define metrics and business requirements.

Required Qualifications:
- Proficiency in SQL, Microsoft Excel (Pivot Tables, formulas, financial reporting), and Data Analysis.
- Working knowledge of Python for data cleaning and exploratory analysis.
- Experience in Financial Services, Banking, or FinTech domain reporting.
- Strong communication, problem-solving, and stakeholder collaboration skills.
- Graduate or Postgraduate degree in Commerce, Finance, Economics, Engineering, or Analytics.

Preferred Qualifications:
- Exposure to Power BI dashboarding or JIRA / Agile reporting rituals.
- Certification in Data Analytics or Financial Modeling.`,
  },
  {
    id: 'indeed-frontend-engineer',
    platform: 'Indeed',
    portalUrl: 'https://www.indeed.com/viewjob?jk=8c92a4d719f0b112',
    jobTitle: 'Frontend Software Engineer (React & TypeScript)',
    companyName: 'Verve Commerce Labs',
    location: 'Remote (India / APAC)',
    postedLabel: 'Posted 4 days ago',
    employmentType: 'Full-time · Permanent',
    description: `Job Description:
Verve Commerce Labs builds modern merchant storefronts and analytics tools. We are looking for a Frontend Software Engineer who cares deeply about clean component architecture, accessibility, and performance.

What You Will Do:
- Build modular, responsive user interfaces using React, TypeScript, and Tailwind CSS.
- Integrate with backend REST APIs and handle loading, error, and empty states gracefully.
- Write automated end-to-end and unit tests using Playwright and Vitest, collaborating in GitHub Actions CI/CD workflows.
- Partner closely with UX designers in Figma to implement accessible WCAG AA interfaces.

Required Skills:
- Strong proficiency in JavaScript (ES6+), TypeScript, and React.
- Experience styling modern web apps with CSS / Tailwind CSS and integrating REST APIs.
- Familiarity with Git, automated testing (Playwright or Jest/Vitest), and Accessibility best practices.
- Clear written communication in a distributed Agile engineering team.

Preferred Skills:
- Experience with Docker containers, Node.js backend basics, or Figma design systems.
- Bachelor's degree in Computer Science or equivalent hands-on software engineering experience.`,
  },
];

export const SAMPLE_RETURNSHIP_CV_TEXT = `ANANYA SHARMA
Business & Data Analyst
Summary: Analytical professional with 4.5 years of experience in retail banking and e-commerce reporting, returning after a 3-year family care break. Skilled in SQL querying, Python data analysis, Excel financial reporting, and cross-functional stakeholder communication.

TECHNICAL SKILLS & TOOLS
- Programming & Querying: Python (Pandas, NumPy), SQL (MySQL, PostgreSQL basics)
- Spreadsheets & Reporting: Microsoft Excel (Pivot Tables, VLOOKUP, Power Query, Variance Analysis), Google Sheets
- Methods: Data Cleaning, Exploratory Data Analysis, KPI Reporting, Financial Reporting
- Soft Skills: Stakeholder Communication, Cross-Functional Collaboration, Problem Solving, Executive Presentation

WORK EXPERIENCE
Data & Reporting Analyst | Axis Retail Financial Services (2018 – 2021)
- Wrote SQL queries to extract and reconcile daily transaction volumes and customer retention cohorts across 1.2M retail accounts.
- Built automated Excel Pivot Table and Power Query monthly variance reports, reducing reporting turnaround by 35%.
- Used Python (Pandas) scripts to clean customer onboarding datasets and identify drop-off stages.
- Presented weekly KPI insights and risk summaries to product and operations leads.

Junior Business Analyst | KartPulse E-Commerce (2016 – 2018)
- Analyzed regional campaign conversion rates and inventory turnover using SQL and Excel.
- Documented business requirements and worked with engineering teams to validate reporting metrics.

Career Break — Family & Childcare Sabbatical (2021 – 2024)
- Focused on full-time caregiving while maintaining analytical skills through self-study and Python refresher exercises.

EDUCATION
B.Sc. in Statistics & Economics | University of Delhi (2016)

CERTIFICATIONS
- Google Data Analytics Professional Certificate (2024)
- SQL for Data Analysis Workshop (2023)

PROJECTS
- Retail Customer Retention EDA: Cleaned and analyzed 120,000 order records in Python (Pandas) to measure quarterly repeat-purchase rates.`;
