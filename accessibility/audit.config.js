// Accessibility Audit Configuration for AstroPro
// WCAG 2.1 AA Compliance Testing with axe-core

module.exports = {
  // Test configuration
  testConfig: {
    // URLs to test
    urls: [
      { path: '/', name: 'Homepage' },
      { path: '/login', name: 'Login Page' },
      { path: '/register', name: 'Registration Page' },
      { path: '/consultants', name: 'Consultant Directory' },
      { path: '/consultants/[id]', name: 'Consultant Profile', params: { id: 'consultant_1' } },
      { path: '/consultant/dashboard', name: 'Consultant Dashboard' },
      { path: '/consultant/onboarding', name: 'Consultant Onboarding' },
      { path: '/appointments', name: 'Appointments List' },
      { path: '/appointments/[id]', name: 'Appointment Detail', params: { id: 'apt_1' } },
      { path: '/payments', name: 'Payments Page' },
      { path: '/settings', name: 'User Settings' },
      { path: '/admin', name: 'Admin Dashboard' },
      { path: '/admin/kyc', name: 'Admin KYC Viewer' },
      { path: '/admin/emails/preview', name: 'Email Template Preview' },
    ],

    // Viewports to test
    viewports: [
      { width: 375, height: 667, name: 'mobile' },
      { width: 768, height: 1024, name: 'tablet' },
      { width: 1280, height: 720, name: 'desktop' },
      { width: 1920, height: 1080, name: 'desktop-large' },
    ],

    // axe-core rules to include/exclude
    axeConfig: {
      rules: {
        // Required for WCAG 2.1 AA
        'color-contrast': { enabled: true },
        'text-spacing': { enabled: true },
        'focus-visible': { enabled: true },
        'keyboard': { enabled: true },
        'aria-allowed-attr': { enabled: true },
        'aria-required-attr': { enabled: true },
        'aria-valid-attr-value': { enabled: true },
        'label': { enabled: true },
        'button-name': { enabled: true },
        'link-name': { enabled: true },
        'image-alt': { enabled: true },
        'document-title': { enabled: true },
        'html-has-lang': { enabled: true },
        'landmark-one-main': { enabled: true },
        'region': { enabled: true },
        'heading-order': { enabled: true },
        'list': { enabled: true },
        'listitem': { enabled: true },
        'table-header': { enabled: true },
        'form-field-multiple-labels': { enabled: true },
        'input-image-alt': { enabled: true },
        'link-in-text-block': { enabled: true },
        'skip-link': { enabled: true },

        // Best practices (AAA or advisory)
        'color-contrast-enhanced': { enabled: false },
        'focus-order-semantics': { enabled: false },
      },

      // Tags to run (wcag2aa = WCAG 2.1 Level AA)
      tags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
    },
  },

  // CI/CD thresholds
  thresholds: {
    // Maximum violations allowed per level
    critical: 0,    // Must fix - blocks release
    serious: 0,     // Must fix - blocks release
    moderate: 5,    // Warning - review required
    minor: 10,      // Info - track over time

    // Maximum total violations
    total: 15,

    // Specific rule thresholds
    'color-contrast': { max: 0 },
    'keyboard': { max: 0 },
    'focus-visible': { max: 0 },
    'label': { max: 0 },
    'image-alt': { max: 0 },
    'heading-order': { max: 2 },
  },

  // Reporting
  reporting: {
    outputDir: './accessibility/reports',
    formats: ['html', 'json', 'junit'],
    includeScreenshots: true,
    screenshotOnFailure: true,
  },

  // Browser configuration
  browser: {
    headless: true,
    slowMo: 50,
    timeout: 30000,
  },

  // Test user states
  userStates: [
    { name: 'anonymous', cookies: [] },
    { name: 'authenticated', cookies: ['auth_token'] },
    { name: 'consultant', cookies: ['auth_token', 'consultant_role'] },
    { name: 'admin', cookies: ['auth_token', 'admin_role'] },
  ],
};