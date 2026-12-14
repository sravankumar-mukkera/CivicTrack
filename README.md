# CivicTrack – Smart Civic Issue Reporting and Management Platform

A full-stack web application that enables citizens to report public issues, track complaints, and connect with local officers for efficient issue management and resolution.

<p align="center">
  <b>React · Vite · Python · Django REST Framework · PostgreSQL</b>
</p>

<p align="center">
  <a href="https://civic-track-alpha.vercel.app">Live Application</a> ·
  <a href="https://civictrack-backend-ik8i.onrender.com/admin/">Admin Panel</a>
</p>

---

## About the Project

CivicTrack is designed to digitize the process of reporting and managing civic issues in local communities.

Citizens can report problems such as potholes, garbage accumulation, drainage blockages, damaged streetlights, and water supply issues by submitting descriptions, location details, and photographs.

The backend automatically identifies eligible officers based on the complaint department and geographic jurisdiction. Officers can manage assigned complaints, update their status, and track their progress through a dedicated dashboard.

The platform also provides administrative management through Django's built-in Admin interface.

## Problem Statement

Traditional civic complaint systems may involve manual procedures, repeated office visits, delays, and limited complaint tracking.

Citizens may also lack visibility into whether their complaints have been received, assigned, or resolved.

CivicTrack addresses these challenges through a centralized digital complaint management platform.

## Key Features

### 1. Resident Module
- Resident registration and login.
- Browse public civic issues.
- Submit new complaints.
- Upload issue photographs directly.
- Select country, state, city, and ward.
- Track personal complaints.
- Edit or withdraw eligible reports.
- Upvote public issues.
- View complaint details and activity timelines.
- Search, filter, sort, and paginate issues.

### 2. Officer Module
- Dedicated officer login.
- Officer registration with an invitation code.
- Department-based officer registration.
- View assigned complaints.
- Verify submitted complaints.
- Update complaint statuses.
- Resolve or reject complaints where permitted.
- View dashboard statistics and analytics.
- Manage complaints within authorized departments and geographic jurisdictions.

### 3. Administrator Module
Administrative management is provided through Django's built-in Admin panel.

Authorized administrators can:
- Manage resident and officer records.
- Assign officers to departments.
- Configure geographic jurisdictions.
- Manage issue records and other registered application data.
- Supervise platform information.

### 4. Automatic Officer Assignment

One of CivicTrack's important features is location-based automatic officer assignment.

When a resident submits a complaint, the backend searches for an eligible active officer based on:

- Department or issue category.
- Ward.
- City.
- State.
- Country.

The system prioritizes the most specific matching geographic jurisdiction:

**Ward → City → State → Country**

If an eligible officer is found, the complaint is assigned to that officer and the assignment is recorded in the issue timeline.

The system also enforces department and geographic restrictions to prevent unauthorized officers from managing complaints outside their jurisdiction.

### 5. Direct Image Upload and Validation

CivicTrack allows residents to upload issue photographs directly instead of entering image URLs.

Implemented image validation includes:
- JPG, PNG, and WebP formats.
- Maximum file size of 5 MB.
- Minimum image dimensions of 200 × 200 pixels.
- Corrupted image detection.
- Blank or solid image rejection.
- Filename validation.
- JPEG compression.
- Image data storage in PostgreSQL.

### 6. Complaint Status Tracking

Complaints follow a controlled status workflow:

`Reported → Verified → In Progress → Resolved`

Additional outcomes include rejected and withdrawn complaints where permitted.

The backend enforces valid status transitions.

### 7. Issue Timeline and Community Upvotes
- Records important complaint updates.
- Stores update author and role information.
- Tracks status changes.
- Allows residents to upvote public issues.

### 8. Search, Filters and Pagination

Users can explore complaints using:
- Category.
- Ward.
- Country, state, and city.
- Status.
- Priority and severity.
- Text search.
- Sorting and pagination.

### 9. Officer Dashboard and Analytics

The officer dashboard provides:
- Complaint counts across different statuses.
- Average resolution time.
- Status breakdown.
- Top wards.
- Seven-day complaint trends.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite, HTML, CSS, JavaScript |
| Backend | Python, Django, Django REST Framework |
| Authentication | SimpleJWT |
| Database | PostgreSQL |
| Local Development Database | SQLite |
| Image Processing | Pillow |
| API Communication | Fetch API, REST APIs |
| Version Control | Git, GitHub |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## System Architecture

CivicTrack follows a three-layer architecture.

```text
                USERS
                  |
                  v
        REACT + VITE FRONTEND
          (Presentation Layer)
                  |
                  |
          Fetch API / REST API
                  |
                  v
          DJANGO REST FRAMEWORK
          (Application Layer)
                  |
          Authentication
          Business Logic
          Permissions
          Officer Assignment
          Validation
                  |
                  v
              DJANGO ORM
                  |
                  v
             POSTGRESQL
              (Data Layer)
```

### Application Workflow

1. A resident registers and logs in.
2. The resident submits a civic issue with a photograph and location.
3. The frontend sends the request to the Django backend.
4. The backend validates the submitted information.
5. The backend searches for an eligible local officer.
6. The issue is assigned when a matching officer is found.
7. The officer verifies and updates the complaint.
8. Residents can track the complaint through its activity timeline.
9. The officer dashboard displays complaint statistics.

## Database Models

The main application models include:

| Model | Description |
|---|---|
| User | Stores resident and officer account information, roles, departments, and location details. |
| Issue | Stores civic complaint details, categories, status, location, and image data. |
| IssueUpdate | Maintains complaint activity history and status updates. |
| Upvote | Tracks resident upvotes on public issues. |

## Authentication and Security

CivicTrack implements several backend security mechanisms:

- JWT-based authentication.
- Access and refresh token management.
- Refresh-token blacklisting on logout.
- Role-based permissions.
- Department-based officer authorization.
- Geographic jurisdiction restrictions.
- Sensitive issue access protection.
- Server-side validation.
- Controlled complaint status transitions.
- CORS configuration for the deployed frontend.

## API Overview

Important API routes include:

| Endpoint | Purpose |
|---|---|
| `/api/users/` | User authentication-related operations |
| `/api/users/profile/` | User profile |
| `/api/users/logout/` | Logout |
| `/api/locations/` | Location presets |
| `/api/issues/` | Civic issue operations |
| `/api/issues/<id>/updates/` | Issue activity timeline |
| `/admin/` | Django administration |

The exact HTTP methods and permissions depend on the individual endpoint.

---

## Project Structure

```text
CivicTrack/
│
├── backend/
│   ├── accounts/
│   │   ├── migrations/
│   │   ├── management/
│   │   │   └── commands/
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── issues/
│   │   ├── migrations/
│   │   ├── management/
│   │   │   └── commands/
│   │   ├── models.py
│   │   ├── views.py
│   │   ├── image_utils.py
│   │   └── urls.py
│   │
│   ├── build.sh
│   └── manage.py
│
├── frontend/
│   ├── public/
│   │   └── images/
│   │       └── issues/
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── api/
│   │   └── ...
│   │
│   ├── package.json
│   └── vercel.json
│
├── render.yaml
└── README.md
```

*This is a simplified overview of the main project structure.*

---

## Installation and Local Setup

### Prerequisites

Install the following:

- Python 3.11 or compatible project-supported version.
- Node.js.
- npm.
- Git.
- PostgreSQL (if using PostgreSQL locally).

### 1. Clone the Repository

```bash
git clone https://github.com/sravankumar-mukkera/CivicTrack.git
```

```bash
cd CivicTrack
```

### 2. Backend Setup

Open the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv env
```

Activate the virtual environment.

Windows PowerShell:

```powershell
env\Scripts\Activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables and database settings according to the project's backend configuration.

Run migrations:

```bash
python manage.py migrate
```

Create an administrator account if one does not already exist:

```bash
python manage.py createsuperuser
```

Start the development server:

```bash
python manage.py runserver
```

Backend development URL:

```text
http://127.0.0.1:8000/
```

Django Admin:

```text
http://127.0.0.1:8000/admin/
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Configure the frontend API base URL to point to your local Django backend, following the variable expected by the project's `api.js`.

Start the frontend:

```bash
npm run dev
```

Frontend development URL:

```text
http://localhost:5173/
```

---

## Environment Configuration

Configure environment variables according to the backend and frontend settings.

Important production configuration includes:

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Django secret key |
| `DEBUG` | Django debug setting |
| `DATABASE_URL` | Production database connection |
| `ALLOWED_HOSTS` | Permitted backend hosts |
| `CORS_ALLOWED_ORIGINS` | Permitted frontend origins |
| `DJANGO_SUPERUSER_USERNAME` | Automated administrator username |
| `DJANGO_SUPERUSER_PASSWORD` | Automated administrator password |
| `OFFICER_INVITE_CODE` | Officer registration authorization |

The frontend also requires its API base URL to be configured according to the frontend API client.

**Security:** Never commit real passwords, secret keys, database credentials, or private environment files to GitHub. Use environment variables and keep sensitive configuration out of version control.

---

## Deployment

CivicTrack is deployed using cloud hosting platforms.

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Production Database | Render PostgreSQL |
| Source Code | GitHub |

### Live Links

**Frontend Application:**  
https://civic-track-alpha.vercel.app

**Backend:**  
https://civictrack-backend-ik8i.onrender.com

**Django Admin:**  
https://civictrack-backend-ik8i.onrender.com/admin/

The project uses GitHub-based deployment workflows to publish code updates to the connected hosting services.

---

## Testing and Quality Checks

The latest reported verification results include:

- Backend tests: 13/13 passed.
- ESLint: 0 errors.
- Vite production build: successful.
- Frontend deployment: verified online.
- Backend deployment: verified online.
- Django Admin login page: HTTP 200.
- API and location endpoint checks: successful.

Testing covers authentication, issue creation, image validation, status transitions, role permissions, sensitive issue access, officer assignment, and geographic isolation.

---

## Future Enhancements

Possible future improvements include:

- Email and SMS notifications.
- Interactive map-based issue visualization.
- Native Android and iOS applications.
- AI-based civic issue image classification.
- Advanced public analytics.
- Government department API integration.
- Dedicated React-based administrator dashboard.

These are proposed enhancements and are not represented as current implemented features.

---

## Project Benefits

- Simplifies civic complaint registration.
- Improves complaint visibility and tracking.
- Supports location-based officer assignment.
- Enforces department and geographic access restrictions.
- Maintains complaint activity history.
- Provides officers with analytics.
- Offers centralized administrative management.
- Makes the complaint management process more transparent.

## Author

**Sravan Kumar Mukkera**

GitHub:  
https://github.com/sravankumar-mukkera

---

## Conclusion

CivicTrack provides a centralized digital platform for citizens to report civic problems and for local officers to manage and resolve complaints.

By combining React, Django REST Framework, PostgreSQL, JWT authentication, image validation, geographic officer assignment, and cloud deployment, CivicTrack demonstrates a practical full-stack solution for civic issue management.

**Built with the goal of making local communities more connected, responsive, and accountable.**
