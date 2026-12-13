# Service employer career sources

Local verification on 10 December 2026 covered a representative group of 20 IT services employers, including TCS, Infosys and Capgemini. The selection uses no revenue or headcount ranking. All 20 domains have company records. Eight requested sources passed a connection test and have enabled board records. Accenture also has an existing division-specific board. The remaining eleven domains have no board.

| Employer and public source | Finding and integration status |
| --- | --- |
| [Infosys](https://career.infosys.com/jobs?countrycode=IN) | India job search loads a JavaScript application. A paginated feed with stable IDs and posting times is pending. |
| [TCS](https://ibegin.tcsapps.com/candidate/next/) | iBegin loads a JSON search using POST. The independent request returned HTTP 403. A worker-accessible feed is pending. |
| [Capgemini](https://careers.capgemini.com/search/) | Connected. SAP HTML search, job links and date-only listings. |
| [HCLTech](https://careers.hcltech.com/search/) | Connected. SAP JSON search via read-only POST, numeric IDs and date-only listings. |
| [Tech Mahindra](https://careers.techmahindra.com/) | The career portal returned HTML. A repeatable listing contract and date field are pending. |
| [Cognizant](https://careers.cognizant.com/global-en/jobs/) | The search page returned HTTP 403 during inspection. |
| [Wipro](https://careers.wipro.com/search/) | Connected. SAP JSON search via read-only POST, numeric IDs and date-only listings. |
| [LTIMindtree](https://careers.ltm.com/search/) | Connected. The current LTM SAP HTML site returned 36 unique records over two pages. |
| [Accenture](https://www.accenture.com/in-en/careers/jobsearch) | The local Greenhouse board covers Accenture Federal Services. The broader employer search uses a separate flow and has no verified adapter. |
| [IBM](https://www.ibm.com/careers/search) | The browser issued a POST to www-api.ibm.com/search/api/v2. Job-only filtering, pagination and posting timestamp mapping need verification. |
| [CGI](https://cgi.njoyn.com/corp/xweb/xweb.asp?CLID=21001&page=joblisting) | Njoyn redirected the listing request to visitor validation. An unattended source is pending. |
| [NTT DATA](https://careers-inc.nttdata.com/search/) | Connected. SAP HTML search with paginated job rows and date-only listings. |
| [DXC Technology](https://careers.dxc.com/job-search-results/) | The older search URL returned 404. The current search page returns HTML. Its listing feed needs verification. |
| [Mphasis](https://careers.mphasis.com/) | The employer links its job search to Mphasis on RippleHire. A verified adapter is pending. |
| [Kyndryl](https://kyndryl.wd5.myworkdayjobs.com/KyndrylProfessionalCareers) | The Workday board returned HTTP 429. A successful listing test is pending. |
| [Hexaware](https://hexaware.com/careers/) | Connected. The Oracle Recruiting public endpoint returned 315 distinct requisitions across two pages. All 315 had date-only publication values. |
| [Persistent Systems](https://www.persistent.com/careers/) | The careers landing page responded on retry. A machine-readable listing was not verified. |
| [Sopra Steria](https://careers.soprasteria.in/jobs) | Connected. SmartRecruiters public company postings responded with the Sopra Steria identity and 2,157 listings at test time. |
| [Fujitsu](https://global.fujitsu/en-apac/careers/india) | The old global URL redirects to a corporate page. The official India careers page returned HTTP 429 during direct verification. |
| [Atos](https://jobs.atos.net/search/) | Connected. SAP HTML search, stable job links and date-only listings. |

## Import behavior

The six SAP sources return public HTML rows or JSON records. Job identity, title, source detail link and location come from the list. Only a timestamp including a time and offset can establish eligibility within the previous 24 hours. Date-only records can update an existing job when observed. Large boards can exceed the shared 41-page, byte or time budget. The extraction then remains partial and cannot establish that unseen jobs closed. Full coverage of those large boards is pending.

The two local roles enabled for new imports were UI/UX Designer and Product Designer. Connection counts describe all source listings. This check did not establish that a new matching job reached publication.

Hexaware extraction returned 315 unique postings in two requests. The running local API returned HTTP 200 and worker health passed after starting the local worker. The Oracle adapter was added after those processes started.
