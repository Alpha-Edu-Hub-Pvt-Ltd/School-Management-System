# Student & Teacher Client App Integration Specification

This single document contains everything required to build the new **Student & Teacher App** in a separate repository while connecting seamlessly to the existing **Alpha Edu Hub** backend architecture.

---

## 1. System Overview & Architecture

### Backend Deployment & Network Details
- **Production API Base URL:** `https://alphaeduhub.in`
- **Development API Base URL:** `http://localhost:3000` (or `http://10.0.2.2:3000` for Android emulator)
- **Database Engine:** PostgreSQL (Supabase with connection pooling)
- **Authentication Model:** Dual-layer Session Architecture
  - **Primary JWT Token:** Signed HS256 JWT containing `userId`, `role`, `email`, `tenantId`. Supports both HTTP cookies (`session_token`) and `Authorization: Bearer <token>` headers.
  - **Multi-Tenant Context:** Every API request is tenant-scoped via the `x-institution-id` header or the active session tenant ID.

### Supported User Roles in the App
| Role in App | Backend Role | Database Source Table | Primary Identifier |
| :--- | :--- | :--- | :--- |
| **Student** | `STUDENT` | `institutional_students` | Pure integer registration number (`26101` where 26 = admission year, 101 = student #), or personal email |
| **Teacher / Faculty** | `TEACHER` | `institutional_staff` | Work Email (`FAC-2026-XXX@alphaeduhub.in`), Personal Gmail, or Staff Code |

---

## 2. Environment Variables (.env) for the New Repo

Create a `.env` file in the root of the new repository:

```env
# Backend API Base URL
NEXT_PUBLIC_API_URL=https://alphaeduhub.in
# Or for mobile app frameworks (React Native / Flutter / Expo / Capacitor):
# EXPO_PUBLIC_API_URL=https://alphaeduhub.in
# REACT_APP_API_URL=https://alphaeduhub.in

# App Configuration
APP_NAME="Alpha Edu Hub Campus"
APP_ENV="production"
```

---

## 3. Authentication Architecture & Workflows

### 3.1 Unified Login Endpoint
- **URL:** `POST /api/auth/login`
- **Headers:** `Content-Type: application/json`

#### Request Body (Student Login)
```json
{
  "email": "26101",
  "password": "TemporaryOrUpdatedPassword123"
}
```
> **Student Login Credential:** Clean pure integer registration number (e.g. `26101` where `26` is the admission year and `101` is the sequential student number). No dashes, no email suffix required. Students can also use their personal email.
> **Teacher Login:** Teachers use the same endpoint with their institutional faculty code (`FAC-2026-001@alphaeduhub.in`) or personal Gmail.

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "userId": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
    "tenantId": "c86a6358-86d1-4ba2-bfce-4a7b97e58428",
    "role": "STUDENT", 
    "email": "stu-2026-101@alphaeduhub.in",
    "firstName": "Anupam",
    "lastName": "Yadav",
    "avatarUrl": null,
    "mustChangePassword": false
  },
  "redirectUrl": "/new-student"
}
```
*(For Teachers, `user.role` will be `"TEACHER"` and `redirectUrl` will be `"/new-teacher"`).*

#### Error Response (`401 Unauthorized`)
```json
{
  "success": false,
  "error": "Invalid email or password."
}
```

### 3.2 Required Headers for Authenticated Requests
In your new repo, configure your HTTP client (Axios, Fetch, Dio) to attach these headers to every subsequent request:

```http
Authorization: Bearer <token>
x-institution-id: <user.tenantId>
Content-Type: application/json
```

### 3.3 Password Change / First Login Reset
If `user.mustChangePassword === true`, prompt the user to change their password:
- **URL:** `POST /api/auth/change-password`
- **Request Body:**
```json
{
  "email": "stu-2026-101@alphaeduhub.in",
  "oldPassword": "TemporaryPassword123",
  "newPassword": "NewSecurePassword456!"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Password changed successfully."
}
```

### 3.4 Logout Flow
To log out, the client app simply clears stored credentials (`token`, `user`, `institutionId`) from SecureStorage / LocalStorage, and optionally calls:
- **URL:** `POST /api/auth/logout`

---

## 4. Student Platform API Specifications

### 4.1 Get Student Profile & Academic Details
- **Endpoint:** `GET /api/institution/students/:id`
- **URL Parameter:** `:id` = `user.userId`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload (`student` object):
```json
{
  "success": true,
  "student": {
    "id": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
    "institution_id": "c86a6358-86d1-4ba2-bfce-4a7b97e58428",
    "institution_name": "Delhi Public Academy",
    "student_code": "STU-2026-101",
    "full_name": "Anupam Yadav",
    "student_email": "stu-2026-101@alphaeduhub.in",
    "class_grade": "Class 10",
    "section": "A",
    "roll_number": "101",
    "dob": "2010-05-14",
    "gender": "Male",
    "blood_group": "B+",
    "parent_name": "Rajesh Yadav",
    "parent_phone": "+919876543210",
    "parent_email": "parent.rajesh@gmail.com",
    "emergency_contact": "+919876543210",
    "address": "42 Civil Lines, North Campus",
    "attendance_percentage": "96.4",
    "fee_status": "Paid",
    "fee_amount_due": 0,
    "fee_amount_paid": 45000,
    "fee_history": [
      {
        "receiptNo": "REC-2026-904",
        "date": "2026-04-10",
        "amount": 45000,
        "term": "Term 1 Tuition & Library Fee",
        "status": "Paid"
      }
    ],
    "remarks": [
      {
        "date": "2026-10-15",
        "author": "Dr. Anand Ramanujan",
        "text": "Excellent participation in advanced mathematics seminar."
      }
    ],
    "status": "active"
  }
}
```

### 4.2 Get Class Timetable & Schedule
- **Endpoint:** `GET /api/institution/timetable`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
```json
{
  "success": true,
  "academicYear": "2026-2027",
  "status": "active",
  "periodsCount": 8,
  "schedule": {
    "Class 10-A": {
      "Monday": [
        {
          "period": 1,
          "time": "08:30 - 09:15",
          "subject": "Mathematics",
          "teacher": "Dr. Anand Ramanujan",
          "room": "Room 204"
        },
        {
          "period": 2,
          "time": "09:15 - 10:00",
          "subject": "Physics",
          "teacher": "Pooja Venkatesh",
          "room": "Physics Lab A"
        }
      ]
    }
  }
}
```

### 4.3 Get Campus Notices & Circulars
- **Endpoint:** `GET /api/institution/notices`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
```json
{
  "success": true,
  "notices": [
    {
      "id": "not-1",
      "title": "Annual Sports Meet 2026 Schedule",
      "category": "Events",
      "priority": "High",
      "date": "2026-11-20",
      "content": "All students must report in full physical education uniform by 08:00 AM."
    }
  ]
}
```

### 4.4 Get Student Examination Report Card
- **Endpoint:** `GET /api/institution/results/report-card?student_id=:id`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

---

## 5. Teacher / Faculty Platform API Specifications

### 5.1 Get Teacher Dashboard & Academic Roster
- **Endpoint:** `GET /api/teacher/dashboard?staff_id=:id`
- **URL Parameter:** `:id` = `user.userId`
- **Headers:** `Authorization: Bearer <token>`, `x-institution-id: <user.tenantId>`

#### Response Payload:
```json
{
  "success": true,
  "teacher": {
    "id": "fac-uuid-1234",
    "staff_code": "FAC-2026-001",
    "full_name": "Dr. Anand Ramanujan",
    "email": "anand.ramanujan@gmail.com",
    "phone": "+919871122331",
    "designation": "Senior Mathematics Faculty",
    "department": "Mathematics",
    "academic_duties": {
      "homeroomClass": "Class 10-A",
      "subjectsTaught": ["Mathematics", "Statistics"]
    }
  },
  "assignedHomeroom": "Class 10-A",
  "classes": [
    { "name": "Class 10-A", "studentCount": 38, "subject": "Mathematics" },
    { "name": "Class 12-B", "studentCount": 32, "subject": "Calculus" }
  ],
  "students": [
    {
      "id": "d748f2c3-88bc-4613-ba14-5b4d7904001a",
      "student_code": "STU-2026-101",
      "full_name": "Anupam Yadav",
      "class_grade": "Class 10",
      "section": "A",
      "roll_number": "101",
      "attendance_percentage": "96.4",
      "fee_status": "Paid"
    }
  ],
  "stats": {
    "assignedClassesCount": 2,
    "totalStudentsCount": 70,
    "attendanceRate": "96.8%",
    "pendingEvaluationsCount": 4
  }
}
```

### 5.2 Teacher Assignments & Homework
- **List Assignments:** `GET /api/teacher/assignments?teacher_id=:id`
- **Create Assignment:** `POST /api/teacher/assignments`
  ```json
  {
    "title": "Quadratic Equations Problem Set 4",
    "description": "Complete problems 1 to 15 on page 84.",
    "classGrade": "Class 10",
    "section": "A",
    "dueDate": "2026-12-05",
    "totalMarks": 25
  }
  ```

### 5.3 Mark Attendance / Gradebook
- **Submit Student Marks:** `POST /api/institution/results/marks`
  ```json
  {
    "examId": "exam-midterm-2026",
    "subject": "Mathematics",
    "classGrade": "Class 10",
    "section": "A",
    "marks": [
      { "studentId": "d748f2c3-88bc-4613-ba14-5b4d7904001a", "score": 94, "maxScore": 100 }
    ]
  }
  ```

### 5.4 Dedicated Faculty Timetable
- **Endpoint:** `GET /api/teacher/timetable?staff_id=:id&day=:day`
- **Parameters:**
  - `staff_id`: Teacher UUID or staff code
  - `day` (optional): `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`
- **Response Payload:**
  ```json
  {
    "success": true,
    "teacher": {
      "id": "fac-uuid-1234",
      "staff_code": "FAC-2026-001",
      "full_name": "Dr. Anand Ramanujan",
      "designation": "Senior Faculty",
      "department": "Mathematics"
    },
    "day": "Monday",
    "daySchedule": [
      {
        "id": "tt-Monday-1",
        "day": "Monday",
        "periodNumber": 1,
        "timeRange": "08:30 AM - 09:15 AM",
        "startTime": "08:30 AM",
        "endTime": "09:15 AM",
        "subject": "Mathematics",
        "classTitle": "Class 10-A",
        "room": "Room 204",
        "building": "Academic Block",
        "isBreak": false,
        "isFreePeriod": false,
        "status": "upcoming"
      }
    ],
    "weeklySchedule": { "Monday": [...], "Tuesday": [...] },
    "totalWeeklyClasses": 24
  }
  ```

### 5.5 Leave Management & Applications
- **Get Leave Balance & History:** `GET /api/teacher/leave?staff_id=:id`
- **Response Payload:**
  ```json
  {
    "success": true,
    "quota": {
      "casual_leave_quota": 12,
      "casual_leave_taken": 2,
      "casual_leave_balance": 10,
      "earned_leave_quota": 15,
      "earned_leave_taken": 0,
      "earned_leave_balance": 15,
      "medical_leave_quota": 10,
      "medical_leave_taken": 0,
      "medical_leave_balance": 10,
      "total_remaining_days": 35
    },
    "leave_balance": 10,
    "applications": [
      {
        "id": "leave-1740000000",
        "leave_type": "casual",
        "start_date": "2026-12-10",
        "end_date": "2026-12-11",
        "days_count": 2,
        "reason": "Family function",
        "status": "PENDING",
        "applied_at": "2026-11-27T10:00:00Z"
      }
    ]
  }
  ```
- **Apply for Leave:** `POST /api/teacher/leave`
  ```json
  {
    "staff_id": "fac-uuid-1234",
    "leave_type": "casual",
    "start_date": "2026-12-10",
    "end_date": "2026-12-11",
    "days_count": 2,
    "reason": "Personal work"
  }
  ```

### 5.6 Digital Study Materials & Courseware
- **List Materials:** `GET /api/teacher/materials?class_grade=:grade&section=:sec&subject=:subj&staff_id=:id`
- **Response Payload:**
  ```json
  {
    "success": true,
    "count": 1,
    "materials": [
      {
        "id": "mat-uuid-1",
        "title": "Calculus Foundations Chapter 3",
        "description": "Derivative applications and worked examples.",
        "subject": "Mathematics",
        "classGrade": "Class 10",
        "section": "A",
        "targetClass": "Class 10 - Section A",
        "fileUrl": "https://storage.alphaeduhub.in/materials/ch3.pdf",
        "fileName": "ch3.pdf",
        "fileSizeBytes": 2450000,
        "fileType": "application/pdf",
        "teacherName": "Dr. Anand Ramanujan",
        "createdAt": "2026-11-27T10:00:00Z"
      }
    ]
  }
  ```
- **Upload / Publish Material:** `POST /api/teacher/materials`
  ```json
  {
    "staff_id": "fac-uuid-1234",
    "classGrade": "Class 10",
    "section": "A",
    "subject": "Mathematics",
    "title": "Calculus Foundations Chapter 3",
    "description": "Derivative applications and worked examples.",
    "fileUrl": "https://storage.alphaeduhub.in/materials/ch3.pdf",
    "fileName": "ch3.pdf",
    "fileSizeBytes": 2450000,
    "fileType": "application/pdf"
  }
  ```

### 5.7 Faculty Payroll & Monthly Salary Slips
- **Endpoint:** `GET /api/teacher/payroll?staff_id=:id`
- **Response Payload:**
  ```json
  {
    "success": true,
    "teacher": {
      "id": "fac-uuid-1234",
      "staff_code": "FAC-2026-001",
      "full_name": "Dr. Anand Ramanujan",
      "monthly_salary": 58400
    },
    "salary_net": 52620,
    "latestSlip": {
      "id": "slip-uuid-1",
      "billingMonth": "November",
      "billingYear": 2026,
      "cycle": "November 2026",
      "basicPay": 32120,
      "hra": 14600,
      "specialAllowance": 11680,
      "grossSalary": 58400,
      "pfDeduction": 3854,
      "taxDeduction": 1926,
      "otherDeductions": 0,
      "totalDeductions": 5780,
      "netSalary": 52620,
      "paymentStatus": "PAID",
      "transactionRef": "TXN-2026-SLIP101",
      "disbursedAt": "2026-11-25T00:00:00Z"
    },
    "salarySlips": [...]
  }
  ```

### 5.8 Faculty Profile & Dossier (Flattened Properties)
- **Get Profile:** `GET /api/teacher/profile?staff_id=:id`
- **Update Profile:** `PUT /api/teacher/profile`
- The profile payload returns flattened properties directly at the top level of the `teacher` object:
  - `address`: string (from `personal_details.address`)
  - `emergency_contact`: string / phone (from `personal_details.emergency_contact`)
  - `date_of_birth`: string / ISO date (from `personal_details.dob`)
  - `academic_qualifications`: string (from `personal_details.qualifications`)
  - `blood_group`: string (from `personal_details.blood_group`)
  - `alt_phone`: string (from `personal_details.alt_phone`)
  - `bio`: string (from `personal_details.bio`)
  - `leave_balance`: number (from `leave_details.casual_leave_balance`)
  - `salary_net`: number (from `monthly_salary` or latest slip)

---

## 6. TypeScript Data Models for the New Repo

Place this in `src/types/api.ts` in your new repository:

```typescript
export type AppRole = 'STUDENT' | 'TEACHER';

export interface UserSession {
  userId: string;
  tenantId: string;
  role: AppRole;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  mustChangePassword: boolean;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: UserSession;
  redirectUrl?: string;
  error?: string;
}

export interface StudentProfile {
  id: string;
  institution_id: string;
  institution_name: string;
  student_code: string;
  full_name: string;
  student_email: string;
  class_grade: string;
  section: string;
  roll_number: string;
  dob: string;
  gender: string;
  blood_group: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact: string;
  address: string;
  attendance_percentage: string;
  fee_status: 'Paid' | 'Due' | 'Pending';
  fee_amount_due: number;
  fee_amount_paid: number;
  fee_history: Array<{
    receiptNo: string;
    date: string;
    amount: number;
    term: string;
    status: string;
  }>;
  remarks: Array<{
    date: string;
    author: string;
    text: string;
  }>;
  status: string;
}

export interface TeacherProfile {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  academic_duties?: {
    homeroomClass?: string;
    subjectsTaught?: string[];
  };
}

export interface TimetableSlot {
  period: number;
  time: string;
  subject: string;
  teacher: string;
  room: string;
}
```

---

## 7. Ready-to-Use API Client Service

Place this file at `src/services/apiClient.ts` in the new repo. It handles base URLs, token attachment, tenant header resolution, and token persistence:

```typescript
import axios, { AxiosInstance } from 'axios';
import { LoginResponse, StudentProfile, TeacherProfile } from '@/types/api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://alphaeduhub.in';

class CampusApiClient {
  private client: AxiosInstance;
  private token: string | null = null;
  private tenantId: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to automatically inject Authorization and Tenant headers
    this.client.interceptors.request.use((config) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }
      if (this.tenantId) {
        config.headers['x-institution-id'] = this.tenantId;
      }
      return config;
    });

    // Response interceptor for session expiration
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          this.clearSession();
          if (typeof window !== 'undefined') {
            window.location.href = '/login?session_expired=1';
          }
        }
        return Promise.reject(error);
      }
    );
  }

  public setSession(token: string, tenantId: string) {
    this.token = token;
    this.tenantId = tenantId;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('campus_token', token);
      localStorage.setItem('campus_tenant_id', tenantId);
    }
  }

  public restoreSession() {
    if (typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('campus_token');
      this.tenantId = localStorage.getItem('campus_tenant_id');
    }
  }

  public clearSession() {
    this.token = null;
    this.tenantId = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('campus_token');
      localStorage.removeItem('campus_tenant_id');
      localStorage.removeItem('campus_user');
    }
  }

  // --- Auth APIs ---
  public async login(email: string, password: string): Promise<LoginResponse> {
    const res = await this.client.post<LoginResponse>('/api/auth/login', { email, password });
    if (res.data.success && res.data.token && res.data.user) {
      this.setSession(res.data.token, res.data.user.tenantId);
    }
    return res.data;
  }

  // --- Student APIs ---
  public async getStudentProfile(studentId: string): Promise<StudentProfile> {
    const res = await this.client.get<{ success: boolean; student: StudentProfile }>(
      `/api/institution/students/${studentId}`
    );
    return res.data.student;
  }

  public async getTimetable(): Promise<any> {
    const res = await this.client.get('/api/institution/timetable');
    return res.data;
  }

  public async getNotices(): Promise<any> {
    const res = await this.client.get('/api/institution/notices');
    return res.data.notices;
  }

  // --- Teacher APIs ---
  public async getTeacherDashboard(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/dashboard?staff_id=${teacherId}`);
    return res.data;
  }

  public async getTeacherAssignments(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/assignments?teacher_id=${teacherId}`);
    return res.data;
  }

  public async getTeacherTimetable(teacherId: string, day?: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/timetable?staff_id=${teacherId}${day ? `&day=${day}` : ''}`);
    return res.data;
  }

  public async getTeacherLeave(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/leave?staff_id=${teacherId}`);
    return res.data;
  }

  public async applyTeacherLeave(payload: { staff_id: string; leave_type: string; start_date: string; end_date: string; days_count?: number; reason: string }): Promise<any> {
    const res = await this.client.post('/api/teacher/leave', payload);
    return res.data;
  }

  public async getStudyMaterials(filters: { class_grade?: string; section?: string; subject?: string; staff_id?: string } = {}): Promise<any> {
    const params = new URLSearchParams(filters as any).toString();
    const res = await this.client.get(`/api/teacher/materials${params ? `?${params}` : ''}`);
    return res.data;
  }

  public async uploadStudyMaterial(payload: any): Promise<any> {
    const res = await this.client.post('/api/teacher/materials', payload);
    return res.data;
  }

  public async getTeacherPayroll(teacherId: string): Promise<any> {
    const res = await this.client.get(`/api/teacher/payroll?staff_id=${teacherId}`);
    return res.data;
  }
}

export const campusApi = new CampusApiClient();
```

---

## 8. Database Architecture & Tables (Reference)

For institutional management and backend maintenance, the database schema includes:

```sql
-- 1. Courseware & Study Materials
CREATE TABLE IF NOT EXISTS institutional_study_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
    teacher_name TEXT NOT NULL,
    class_grade TEXT NOT NULL,
    section TEXT NOT NULL,
    subject TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    file_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size_bytes BIGINT DEFAULT 0,
    file_type TEXT DEFAULT 'application/pdf',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Faculty Salary Slips & Monthly Billing
CREATE TABLE IF NOT EXISTS institutional_salary_slips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
    billing_month VARCHAR(20) NOT NULL,
    billing_year INT NOT NULL,
    basic_pay NUMERIC(12,2) NOT NULL DEFAULT 0,
    hra NUMERIC(12,2) NOT NULL DEFAULT 0,
    special_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
    pf_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
    tax_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
    other_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
    net_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
    payment_status VARCHAR(20) DEFAULT 'PAID',
    transaction_ref VARCHAR(100),
    disbursed_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 9. Summary Checklist for the New Repo

1. **Clone / Initialize:** Start your clean frontend repository (Next.js, Vite React, React Native, or Flutter).
2. **Copy Specification:** Keep this file as `STUDENT_TEACHER_APP_INTEGRATION_SPEC.md` for reference.
3. **Set Base URL:** Set `NEXT_PUBLIC_API_URL=https://alphaeduhub.in` in `.env`.
4. **Copy Client:** Place `apiClient.ts` in your services folder.
5. **No DB Config Needed:** The new repo needs **no database credentials, Supabase keys, or Prisma setup**. All business logic and database transactions remain hosted and secured on the Alpha Edu Hub backend.
