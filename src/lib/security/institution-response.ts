const institutionFields = [
  'id', 'name', 'slug', 'nickname', 'domain', 'location', 'city', 'state', 'contact_email',
  'contact_phone', 'status', 'plan_id', 'plan_name', 'student_count', 'staff_count',
  'max_student_capacity', 'max_staff_capacity', 'logo_icon', 'monthly_fee',
  'per_student_fee', 'base_fee', 'payment_status', 'next_due_date', 'last_paid_at',
  'last_paid_amount', 'billing_cycle', 'created_at', 'updated_at', 'app_display_name',
  'primary_color', 'teacher_primary_color', 'logo_url', 'tagline', 'features',
] as const;

const metadataFields = [
  'admin_name', 'admin_email', 'admin_phone', 'admin_designation', 'institution_type',
  'website', 'address', 'affiliation', 'academic_levels', 'active_addons',
  'annual_discount_applied', 'staff_rate', 'billing_cycle', 'razorpay_payment_id', 'logo_key',
  'max_storage_gb',
] as const;

export function publicInstitutionMetadata(value: unknown): Record<string, any> {
  try {
    const fields = typeof value === 'string' ? JSON.parse(value) : value;
    return Object.fromEntries(metadataFields.flatMap((key) => {
      const entry: unknown = fields?.[key];
      return typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean' ||
        (Array.isArray(entry) && entry.every((item) => typeof item === 'string'))
        ? [[key, entry]] : [];
    }));
  } catch {
    return {};
  }
}

export function publicInstitution(value: Record<string, any>) {
  return {
    ...Object.fromEntries(institutionFields.map((key) => [key, value[key]])),
    metadata: publicInstitutionMetadata(value.notes),
  };
}
