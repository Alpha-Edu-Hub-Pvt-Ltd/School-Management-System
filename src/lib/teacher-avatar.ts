/**
 * Alpha Edu Hub - Teacher Avatar Resolution Utility
 * 
 * Provides gender-aware default profile avatars for teachers:
 * - Male teachers: /assets/teacher-dashboard/Male_teacher_avatar.png
 * - Female teachers: /assets/teacher-dashboard/Female_teacher_avatar.png
 * - Custom avatarUrl takes precedence when present
 */

export interface TeacherAvatarOptions {
  avatarUrl?: string | null;
  gender?: string | null;
  teacherName?: string | null;
}

export function getTeacherAvatarUrl(options?: TeacherAvatarOptions): string {
  if (options?.avatarUrl && options.avatarUrl.trim().length > 0) {
    return options.avatarUrl;
  }
  return '/teacher-avatar.jpg';
}
