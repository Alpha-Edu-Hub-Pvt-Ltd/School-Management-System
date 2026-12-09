-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('HOLIDAY', 'VACATION', 'ACADEMIC', 'EXAM', 'SCHOOL_EVENT', 'SPORTS', 'CULTURAL', 'PARENT_TEACHER_MEETING', 'ADMISSION', 'RESULT', 'DEADLINE', 'STAFF_EVENT', 'MEETING', 'OTHER');

-- CreateEnum
CREATE TYPE "EventAudience" AS ENUM ('EVERYONE', 'STUDENTS', 'PARENTS', 'TEACHERS', 'STAFF', 'STUDENTS_AND_PARENTS', 'TEACHERS_AND_STAFF', 'ADMIN_ONLY');

-- CreateEnum
CREATE TYPE "EventRecurrence" AS ENUM ('NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CalendarEventStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'VISITING_FACULTY');

-- CreateEnum
CREATE TYPE "TeacherStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "GradeGroup" AS ENUM ('FOUNDATION', 'PRIMARY', 'MIDDLE', 'SECONDARY', 'SENIOR_SECONDARY');

-- CreateEnum
CREATE TYPE "FeedbackCycleFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'CUSTOM');

-- CreateEnum
CREATE TYPE "FeedbackCycleStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "FeedbackQuestionType" AS ENUM ('RATING', 'EMOJI_RATING', 'SINGLE_SELECT', 'MULTI_SELECT', 'TEXT');

-- AlterTable
ALTER TABLE "TeacherProfile" ADD COLUMN     "address" TEXT,
ADD COLUMN     "alternatePhone" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "dateOfBirth" TIMESTAMP(3),
ADD COLUMN     "designation" TEXT DEFAULT 'Teacher',
ADD COLUMN     "employmentType" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
ADD COLUMN     "gender" TEXT,
ADD COLUMN     "pinCode" TEXT,
ADD COLUMN     "qualifications" JSONB,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "status" "TeacherStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "clerkUserId" TEXT;

-- CreateTable
CREATE TABLE "InstitutionApplication" (
    "id" UUID NOT NULL,
    "applicationNumber" TEXT NOT NULL,
    "institutionName" TEXT NOT NULL,
    "institutionType" TEXT NOT NULL,
    "officialEmail" TEXT NOT NULL,
    "officialPhone" TEXT NOT NULL,
    "website" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'India',
    "postalCode" TEXT NOT NULL,
    "studentCount" INTEGER,
    "teacherCount" INTEGER,
    "staffCount" INTEGER,
    "campusCount" INTEGER DEFAULT 1,
    "academicLevels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "administratorName" TEXT NOT NULL,
    "administratorEmail" TEXT NOT NULL,
    "administratorPhone" TEXT NOT NULL,
    "administratorDesignation" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "tenantId" UUID,
    "adminUserId" UUID,
    "activationToken" TEXT,
    "activationExpiresAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "academicYearId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "eventType" "CalendarEventType" NOT NULL DEFAULT 'SCHOOL_EVENT',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "isAllDay" BOOLEAN NOT NULL DEFAULT true,
    "location" TEXT,
    "organizer" TEXT,
    "contactInfo" TEXT,
    "isImportant" BOOLEAN NOT NULL DEFAULT false,
    "audience" "EventAudience" NOT NULL DEFAULT 'EVERYONE',
    "recurrence" "EventRecurrence" NOT NULL DEFAULT 'NONE',
    "sendNotification" BOOLEAN NOT NULL DEFAULT false,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "status" "CalendarEventStatus" NOT NULL DEFAULT 'ACTIVE',
    "isSpecialWorkingDay" BOOLEAN NOT NULL DEFAULT false,
    "isHoliday" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackCycle" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "academicYearId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "frequency" "FeedbackCycleFrequency" NOT NULL DEFAULT 'QUARTERLY',
    "status" "FeedbackCycleStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackTemplate" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "gradeGroup" "GradeGroup" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackQuestion" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "questionText" TEXT NOT NULL,
    "helperText" TEXT,
    "questionType" "FeedbackQuestionType" NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FeedbackQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackOption" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "emoji" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FeedbackOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackSubmission" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "feedbackCycleId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "subjectId" UUID,
    "classGradeId" UUID,
    "sectionId" UUID,
    "gradeGroup" "GradeGroup" NOT NULL,
    "overallRating" DECIMAL(3,2),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackAnswer" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "ratingValue" DECIMAL(3,2),
    "textValue" TEXT,
    "selectedOptions" JSONB,

    CONSTRAINT "FeedbackAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIConversation" (
    "id" UUID NOT NULL,
    "tenantId" UUID,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New Conversation',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIMessage" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionApplication_applicationNumber_key" ON "InstitutionApplication"("applicationNumber");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionApplication_activationToken_key" ON "InstitutionApplication"("activationToken");

-- CreateIndex
CREATE INDEX "InstitutionApplication_status_idx" ON "InstitutionApplication"("status");

-- CreateIndex
CREATE INDEX "InstitutionApplication_officialEmail_idx" ON "InstitutionApplication"("officialEmail");

-- CreateIndex
CREATE INDEX "InstitutionApplication_administratorEmail_idx" ON "InstitutionApplication"("administratorEmail");

-- CreateIndex
CREATE INDEX "InstitutionApplication_createdAt_idx" ON "InstitutionApplication"("createdAt");

-- CreateIndex
CREATE INDEX "CalendarEvent_tenantId_startDate_endDate_idx" ON "CalendarEvent"("tenantId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "CalendarEvent_tenantId_academicYearId_idx" ON "CalendarEvent"("tenantId", "academicYearId");

-- CreateIndex
CREATE INDEX "CalendarEvent_tenantId_eventType_idx" ON "CalendarEvent"("tenantId", "eventType");

-- CreateIndex
CREATE INDEX "CalendarEvent_tenantId_audience_idx" ON "CalendarEvent"("tenantId", "audience");

-- CreateIndex
CREATE INDEX "CalendarEvent_tenantId_status_idx" ON "CalendarEvent"("tenantId", "status");

-- CreateIndex
CREATE INDEX "FeedbackCycle_tenantId_status_idx" ON "FeedbackCycle"("tenantId", "status");

-- CreateIndex
CREATE INDEX "FeedbackCycle_tenantId_startDate_endDate_idx" ON "FeedbackCycle"("tenantId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "FeedbackTemplate_tenantId_idx" ON "FeedbackTemplate"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackTemplate_tenantId_gradeGroup_key" ON "FeedbackTemplate"("tenantId", "gradeGroup");

-- CreateIndex
CREATE INDEX "FeedbackQuestion_templateId_displayOrder_idx" ON "FeedbackQuestion"("templateId", "displayOrder");

-- CreateIndex
CREATE INDEX "FeedbackOption_questionId_displayOrder_idx" ON "FeedbackOption"("questionId", "displayOrder");

-- CreateIndex
CREATE INDEX "FeedbackSubmission_tenantId_teacherId_feedbackCycleId_idx" ON "FeedbackSubmission"("tenantId", "teacherId", "feedbackCycleId");

-- CreateIndex
CREATE INDEX "FeedbackSubmission_tenantId_feedbackCycleId_idx" ON "FeedbackSubmission"("tenantId", "feedbackCycleId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackSubmission_studentId_teacherId_feedbackCycleId_key" ON "FeedbackSubmission"("studentId", "teacherId", "feedbackCycleId");

-- CreateIndex
CREATE INDEX "FeedbackAnswer_submissionId_idx" ON "FeedbackAnswer"("submissionId");

-- CreateIndex
CREATE INDEX "FeedbackAnswer_questionId_idx" ON "FeedbackAnswer"("questionId");

-- CreateIndex
CREATE INDEX "AIConversation_tenantId_userId_idx" ON "AIConversation"("tenantId", "userId");

-- CreateIndex
CREATE INDEX "AIConversation_userId_updatedAt_idx" ON "AIConversation"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "AIMessage_conversationId_createdAt_idx" ON "AIMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "FeeInvoice_tenantId_studentId_dueDate_idx" ON "FeeInvoice"("tenantId", "studentId", "dueDate" ASC);

-- CreateIndex
CREATE INDEX "FeeInvoice_tenantId_dueDate_balanceAmount_idx" ON "FeeInvoice"("tenantId", "dueDate", "balanceAmount");

-- CreateIndex
CREATE INDEX "FeePayment_tenantId_createdAt_idx" ON "FeePayment"("tenantId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StudentAttendance_tenantId_date_idx" ON "StudentAttendance"("tenantId", "date");

-- CreateIndex
CREATE INDEX "StudentAttendance_tenantId_studentId_date_idx" ON "StudentAttendance"("tenantId", "studentId", "date" DESC);

-- CreateIndex
CREATE INDEX "StudentProfile_tenantId_rollNumber_idx" ON "StudentProfile"("tenantId", "rollNumber");

-- CreateIndex
CREATE INDEX "TimetableEntry_tenantId_sectionId_dayOfWeek_idx" ON "TimetableEntry"("tenantId", "sectionId", "dayOfWeek");

-- CreateIndex
CREATE UNIQUE INDEX "User_clerkUserId_key" ON "User"("clerkUserId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- AddForeignKey
ALTER TABLE "InstitutionApplication" ADD CONSTRAINT "InstitutionApplication_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitutionApplication" ADD CONSTRAINT "InstitutionApplication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitutionApplication" ADD CONSTRAINT "InstitutionApplication_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackCycle" ADD CONSTRAINT "FeedbackCycle_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackCycle" ADD CONSTRAINT "FeedbackCycle_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTemplate" ADD CONSTRAINT "FeedbackTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackQuestion" ADD CONSTRAINT "FeedbackQuestion_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "FeedbackTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackOption" ADD CONSTRAINT "FeedbackOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "FeedbackQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSubmission" ADD CONSTRAINT "FeedbackSubmission_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSubmission" ADD CONSTRAINT "FeedbackSubmission_feedbackCycleId_fkey" FOREIGN KEY ("feedbackCycleId") REFERENCES "FeedbackCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSubmission" ADD CONSTRAINT "FeedbackSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackSubmission" ADD CONSTRAINT "FeedbackSubmission_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "TeacherProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackAnswer" ADD CONSTRAINT "FeedbackAnswer_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "FeedbackSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackAnswer" ADD CONSTRAINT "FeedbackAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "FeedbackQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIConversation" ADD CONSTRAINT "AIConversation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIConversation" ADD CONSTRAINT "AIConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIMessage" ADD CONSTRAINT "AIMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AIConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

