-- Matches the synthetic principals in critical-journeys.spec.ts.
INSERT INTO institutions (id, name, slug, location, status)
VALUES ('11111111-1111-4111-8111-111111111111', 'Synthetic Playwright School',
        'synthetic-playwright-school', 'Test Campus', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO institutional_staff (id, institution_id, full_name, email, status)
VALUES ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111',
        'Synthetic Playwright Teacher', 'teacher@local.invalid', 'active')
ON CONFLICT (id) DO NOTHING;
