# CV Batch v3 - Ratings
Rated: 2026-04-05
Rater: cv-rater (cv-batch-v3 team)

---

### CV #1: Software Engineer III, NodeOS Cloud @ Google
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 6/10
CALIBRATION: 6/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 8/10
ISSUES:
- Job title in header says NodeOS, Cloud but the original job ID matches Agentic Evaluations (qual-1239); mismatched targeting undermines tailoring credibility
- CI/CD listed in Core Skills -- no CI/CD pipeline project evidenced in any bullet; skills-without-evidence violation persists
- cloud-deployed Node.js backend -- no cloud deployment demonstrated in any project bullet; AI Job Hunter not documented as cloud-deployed; mild fabrication risk
- open-source EXCLUDED correctly; design EXCLUDED correctly; testing EXCLUDED correctly
- ATS cites all reference project or work bullets -- gate passes cleanly
- All bullets within 15 words
VERDICT: Cleaner skills section than v2 but CI/CD in skills without evidence and unverified cloud deployment claims prevent a higher score on an already weak-fit Google role.

---

### CV #2: Software Engineer III, Agent Development Kit @ Google
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 6/10
CALIBRATION: 5/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 8/10
ISSUES:
- IT support specialist applying LLM tooling in production-grade personal projects -- production-grade is a forbidden inference; calibration violation carried from v1
- SQL listed in Core Skills under Programming -- AI Job Hunter uses JSON file storage not SQL; only Open Mind Property uses SQLite; SQL attribution for AI Job Hunter is false
- machine learning, enterprise, code reviews, best practices, design, safety all correctly EXCLUDED
- ATS cites all reference project or work bullets -- gate passes
- All bullets within 15 words
VERDICT: production-grade forbidden inference in the summary is a direct calibration violation that undermines the otherwise well-targeted LLM framing; this exact error appeared in v1 and survives into v3.

---

### CV #3: Software Engineer II, GenAI, Large Language Models Infrastructure @ Google
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 7/10
CALIBRATION: 7/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 9/10
ISSUES:
- SQL in Core Skills -- AI Job Hunter uses JSON file storage not SQL; SQL only backed by Open Mind Property SQLite project; partial skills-without-evidence issue
- enterprise Windows/Linux systems in work experience -- candidate resolves helpdesk tickets not enterprise infrastructure; enterprise attribution inflates work context
- design reviews, best practices, collaborate, stakeholders, product all correctly EXCLUDED
- All ATS cites reference project or work bullets -- gate passes
- All bullets within 15 words; no forbidden verbs
VERDICT: Strongest Google CV in v3 -- tight LLM framing, accurate exclusions, clean rule compliance; SQL over-attribution and enterprise inflation are the only remaining calibration concerns.

---

### CV #4: Software Engineer III, NodeOS Cloud @ Google
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 6/10
CALIBRATION: 5/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 7/10
ISSUES:
- production-ready applications in summary -- production-ready is functionally equivalent to forbidden production-grade; personal job scraper and family property app are not production systems
- CI/CD in Core Skills -- no CI/CD pipeline evidenced in any bullet; same skills-without-evidence issue as CV #1
- cloud-deployed backend -- same unverified cloud deployment claim as CV #1; no deployment evidence in project bullets
- troubleshooting ATS cite points to skills section context not a clean project/work bullet -- borderline ATS gate issue
- All bullets within 15 words
VERDICT: Two separate calibration violations (production-ready framing, CI/CD without evidence) and unverified cloud deployment claim make this weaker than it reads; near-identical problems to CV #1.

---

### CV #5: Software Engineer III, GKE Networking @ Google
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 5/10
CONTENT_QUALITY: 6/10
CALIBRATION: 8/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Kubernetes, GKE, containers, production, customers, network virtualization all correctly EXCLUDED -- exemplary calibration for a very weak-fit role
- network-level error handling in project bullet -- mild stretch; Express middleware error handling is not kernel-level networking work in the GKE sense
- Role requires kernel-level networking expertise; best honest framing correctly deployed from IT support
- ATS ceiling structurally hard-capped by correct exclusions; 5 of 10 keywords excluded
VERDICT: Most honest CV in the Google cluster -- every exclusion correct and every inclusion backed by evidence; structural fit gap to GKE networking means ATS ceiling cannot be raised without fabrication.

---

### CV #6: Mobile Developer (React Native) @ Digital Forms
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 8/10
CONTENT_QUALITY: 7/10
CALIBRATION: 6/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 8/10
ISSUES:
- analytics integration in Core Skills -- only evidence is Integrated analytics dashboard in AI Job Hunter project bullet; analytics integration as a skill is broader than one dashboard feature
- TypeScript correctly absent from skills -- fix from v2 confirmed
- collaborated with backend teams in work experience -- candidate is the sole backend developer on solo projects; implies team collaboration that did not exist; calibration concern from v1 and v2 not fixed
- All bullets within 15 words; projects before experience ordering correct
VERDICT: Best non-Google CV in v3 -- React Native app as lead evidence with correct ordering and TypeScript correctly removed; collaborated with backend teams claim remains a calibration gap not fixed from v1 and v2.

---

### CV #7: Junior Software Engineer @ GMV Innovating Solutions
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 7/10
CALIBRATION: 7/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Implemented automated classification and validation algorithms -- classification is Claude API performing classification not a candidate-built algorithm; framing implies original algorithm development; mild inflation
- satellite, earth observation, design, testing all correctly EXCLUDED
- All ATS cites reference project or work bullets -- gate passes cleanly
- All bullets within 15 words; no forbidden verbs
VERDICT: Solid junior CV with clean rule compliance and honest exclusions; algorithm inflation on Claude API classification work is the only calibration concern.

---

### CV #8: Junior Mobile Test Automation Engineer @ EPAM Systems
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 6/10
CALIBRATION: 5/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 8/10
ISSUES:
- Identified and resolved defects across 46-property integration points -- 46-property integration points implies 46 test scenarios; the app manages 46 properties not 46 integration test scenarios; framing is misleading
- Analyzed test results from AI scoring loop against 5 quality criteria -- the scoring loop evaluates CVs not QA test results; reframing as test result analysis is a stretch
- automated testing workflows in summary -- no actual testing framework used; Expo build pipeline is not automated test workflows
- Appium, XCUITest, Espresso still absent -- critical ATS miss for mobile test automation role; structural gap unchanged from v2
- unit tests correctly EXCLUDED; best practices correctly EXCLUDED
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: Multiple framing stretches on top of missing Appium/XCUITest ATS gap leave this CV with weak credibility for a mobile test automation role; calibration issues not fixed from v2.

---

### CV #9: Test Automation Engineer @ SMARTWARE
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 7/10
CALIBRATION: 7/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 9/10
ISSUES:
- reporting ATS cite points to structured workflows in work bullet -- implied reporting rather than explicit reporting evidence; borderline ATS gate pass
- Xray correctly EXCLUDED; scenarios correctly EXCLUDED
- Jira evidenced in work bullet: Tracked and resolved 200+ issues/month in Jira -- direct evidence; clean
- All bullets within 15 words; all ATS cites reference project or work bullets
VERDICT: Clean QA CV with Jira properly evidenced and all problematic keywords correctly excluded; only minor ATS implied-coverage borderline case prevents a higher score.

---

### CV #10: QA Automation Engineer (Cypress/Playwright) @ CodeTalent
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 7/10
CALIBRATION: 8/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Cypress, Playwright, TypeScript, E2E, GraphQL all correctly EXCLUDED -- exemplary calibration for a weak-fit role
- testing API integration across mobile platforms in Open Mind project bullet -- reasonable framing; REST backend with mobile client involves cross-platform API integration
- Both primary job title keywords (Cypress, Playwright) absent; structural ATS ceiling hard-capped
- All ATS cites reference project or work bullets -- gate passes
- All bullets within 15 words
VERDICT: Cleanest calibration in the QA cluster -- no inflation, no evidence-free skills, correct exclusions throughout; structural ATS ceiling from absent Cypress/Playwright is unavoidable without fabrication.

---

### CV #11: Sales / Presales Consultant - AI and CX Automation @ Axendi
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 8/10
CONTENT_QUALITY: 7/10
CALIBRATION: 7/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Built AI automation pipeline generating tailored outputs from 1000+ listings -- vague; Claude API and CV generation not named explicitly
- sales, presales, RPA, CX all correctly EXCLUDED -- major fix from v2 confirmed
- Translated technical requirements into actionable solutions for end users -- excellent presales analog from IT support; strongest honest bridge in the CV
- discovery evidenced in work bullet -- correctly placed
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: Best presales repositioning in the batch with RPA correctly removed and discovery correctly evidenced; vague AI pipeline description in the project bullet is the only remaining content weakness.

---

### CV #12: GCP Platform Engineer (BigQuery / Data and Services) @ Bank Pekao
OVERALL: 5/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 5/10
CALIBRATION: 4/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 8/10
ISSUES:
- SQL-based storage with analytics dashboard for AI Job Hunter -- AI Job Hunter uses JSON file storage not SQL; SQLite is Open Mind Property only; direct factual fabrication reappearing from v1 unfixed; critical calibration violation
- GCP, BigQuery, platform, cloud, collaboration all correctly EXCLUDED
- GCP and BigQuery absent from a GCP BigQuery-titled role; structural ATS ceiling unchanged from v2
- analytics-ready backend tracking property and booking data for Open Mind -- reasonable framing for SQLite-backed property app
- All bullets within 15 words
VERDICT: SQL fabrication for AI Job Hunter (JSON file storage presented as SQL-based) reappears from v1 unfixed; this alone disqualifies this CV for a data engineering role; calibration worse than v2 on this specific point.

---

### CV #13: Junior DevOps Engineer @ Match-Trade Technologies
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 8/10
CONTENT_QUALITY: 7/10
CALIBRATION: 8/10
ATS_COVERAGE: 8/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Bash in Programming skills -- evidenced directly in work bullet (PowerShell and Bash scripts); skills-without-evidence gate passes cleanly
- Built automated pipeline with AI tools supporting development workflow -- weak phrasing for generative AI; more specific: Built AI-powered classification pipeline using Claude API for job categorisation
- generative AI ATS cite points to AI tools supporting development workflow -- borderline; honest but project bullet could name Claude API explicitly
- All other ATS cites reference project or work bullets
- All bullets within 15 words; no forbidden verbs
VERDICT: Best-targeted CV in the non-Google cluster -- strong Linux/networking evidence chain, all key terms evidenced, Bash legitimately claimed; only weak generative AI bullet wording prevents an 8.

---

### CV #14: DevOps Engineer (Data) @ UPVANTA
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 6/10
CALIBRATION: 6/10
ATS_COVERAGE: 6/10
RULE_COMPLIANCE: 8/10
ISSUES:
- CI/CD concepts in Core Skills -- CI/CD concepts listed as a skill without a project demonstrating CI/CD tooling; CI/CD-style deployment in project bullet hedges this but skills section does not hedge
- CI/CD-style deployment with automated validation checks -- creative legitimate framing for a scripted deployment process; the -style qualifier is appropriate
- AWS, Jenkins, Databricks, Infrastructure as Code all correctly EXCLUDED -- major improvement from v1 confirmed
- managing infrastructure and system issues in work bullet -- helpdesk ticket resolution is not infrastructure management; mild inflation
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: CI/CD fabrication correctly removed but CI/CD concepts in skills with only CI/CD-style in projects remains a borderline skills-without-evidence issue; honest overall but structurally weak fit for the role.

---

### CV #15: Mid Azure Data Growth Engineer @ BRAVER IT
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 7/10
CALIBRATION: 8/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Azure, Databricks, PySpark, Apache Spark, ELT all correctly EXCLUDED -- full calibration fix from v1 and v2 confirmed
- ETL/ELT patterns in Core Skills -- ELT correctly EXCLUDED from ATS section but listed in skills; minor inconsistency; if ELT is excluded from the CV body it should not appear in the skills section
- ETL pipeline bullet is 14 words -- passes cleanly
- Headline correctly says Junior Data Engineer -- seniority inflation fix from v1 confirmed
- All bullets within 15 words; structural ATS ceiling from correct exclusions unavoidable
VERDICT: Two major fixes confirmed from v1 (seniority inflation and word count violations); ELT listed in skills while EXCLUDED from ATS section is a minor inconsistency; otherwise the cleanest calibration in the data engineering cluster.

---

### CV #16: Python Developer @ Axians IT Poland
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 5/10
CONTENT_QUALITY: 6/10
CALIBRATION: 7/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Python correctly EXCLUDED from ATS section -- fabrication fix from v1 confirmed; but primary role keyword is absent from entire CV body
- orchestration logic scheduling automated data processing runs -- creative legitimate framing for the scraper scheduler; no Airflow claim made; clean
- Airflow, Big Data tooling, on-premise all correctly EXCLUDED
- No Python projects visible on CV; applying for a Python Developer role with zero Python evidence means the CV is honest but structurally near-useless for this specific role
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: Python fabrication correctly removed and calibration much improved, but zero Python project evidence for a Python Developer role means structural ATS failure regardless of writing quality.

---

### CV #17: Big Data Developer (Java and Python) @ NESS Solution
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 6/10
CONTENT_QUALITY: 7/10
CALIBRATION: 8/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Java, Python, Big Data all correctly EXCLUDED -- forbidden verb fixes and architecture removal confirmed from v2
- architecture correctly absent from all bullets -- fix confirmed
- IT systems ATS cite points to IT support work experience -- legitimate; helpdesk work is genuinely IT systems experience
- Java and Python both absent from a Java+Python-titled role; structural ATS ceiling hard-capped
- All bullets within 15 words; no forbidden verbs
VERDICT: Both forbidden-verb violations and architecture claims correctly removed -- cleanest calibration fix sequence in the batch; Java/Python absence from a Java+Python role is the unavoidable structural ceiling.

---

### CV #18: Test Automation Engineer (Playwright) @ Square One Resources
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 7/10
CALIBRATION: 8/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Playwright, TypeScript, CI/CD correctly EXCLUDED -- TypeScript fix from v2 confirmed
- Integrated workflows with DevOps tooling for systematic issue tracking -- DevOps tooling is vague; Azure DevOps implied but not named; borderline ATS cite
- Azure DevOps ATS cite notes this as partial familiarity -- honest hedging; the bullet supports it at low confidence
- PowerShell and Bash evidenced in work bullet -- clean direct evidence
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: TypeScript and Playwright correctly removed -- strong improvement from v1; honest API testing and scripting framing is the best available bridge; only vague DevOps tooling phrasing prevents cleaner ATS verification.

---

### CV #19: QA Test Automation Engineer - Industrial Automation @ Sii
OVERALL: 6/10
RELEVANCE_OPTIMIZATION: 4/10
CONTENT_QUALITY: 6/10
CALIBRATION: 7/10
ATS_COVERAGE: 5/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Built reusable JavaScript library handling validation across 7 data sources -- the scrapers are 7 separate scraper modules not a reusable library; mild inflation of module-based code into library-level abstraction
- shared component library across platforms for Open Mind -- React Native components are reusable but shared component library overstates the architecture
- industrial, Structured Text, products correctly EXCLUDED
- code library ATS cite points to reusable JavaScript library project bullet -- self-referential cite to a slightly inflated claim
- Domain gap (PLC/SCADA) remains unbridgeable from JavaScript projects; unchanged from v2
- All bullets within 15 words; no forbidden verbs
VERDICT: Better calibration than v1 with industrial terms correctly excluded, but reusable library framing for scraper modules is mild inflation and the industrial automation domain gap remains unbridgeable.

---

### CV #20: Junior Automation Engineer @ Mars Polska (Young Professionals Program)
OVERALL: 7/10
RELEVANCE_OPTIMIZATION: 7/10
CONTENT_QUALITY: 7/10
CALIBRATION: 7/10
ATS_COVERAGE: 7/10
RULE_COMPLIANCE: 9/10
ISSUES:
- Implemented server-side optimization reducing processing overhead -- no metric provided; optimization claims without numbers are weak; what overhead was reduced and by how much?
- memory-efficient SQLite data management in Open Mind bullet -- reasonable framing for SQLite database usage
- server performance diagnostics in work bullet -- legitimate IT support work correctly front-loaded
- Historian, tags, industrial all correctly EXCLUDED -- all fixes from v1 and v2 confirmed
- All bullets within 15 words; ATS cites reference project/work bullets
VERDICT: Historian and forbidden-verb fixes confirmed, honest exclusions throughout; unquantified server-side optimization claim is the only remaining weakness in an otherwise well-calibrated young professionals application.

---
