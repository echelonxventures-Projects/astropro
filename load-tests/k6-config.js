// k6 Configuration for AstroPro Load Testing
// Shared configuration, thresholds, and utilities

export const BASE_URL = __ENV.BASE_URL || 'https://api.astropro.com';
export const FRONTEND_URL = __ENV.FRONTEND_URL || 'https://astropro.com';

// Test stages for different load profiles
export const SMOKE_STAGES = [
  { duration: '30s', target: 5 },
  { duration: '1m', target: 5 },
  { duration: '30s', target: 0 },
];

export const LOAD_STAGES = [
  { duration: '2m', target: 50 },   // Ramp up
  { duration: '5m', target: 50 },   // Sustained load
  { duration: '2m', target: 100 },  // Stress
  { duration: '3m', target: 100 },  // Sustained stress
  { duration: '2m', target: 0 },    // Ramp down
];

export const STRESS_STAGES = [
  { duration: '2m', target: 100 },
  { duration: '5m', target: 200 },
  { duration: '3m', target: 300 },
  { duration: '2m', target: 400 },
  { duration: '5m', target: 400 },
  { duration: '2m', target: 0 },
];

export const SPIKE_STAGES = [
  { duration: '10s', target: 500 },  // Sudden spike
  { duration: '1m', target: 500 },
  { duration: '10s', target: 0 },
];

export const SOAK_STAGES = [
  { duration: '5m', target: 50 },
  { duration: '1h', target: 50 },
  { duration: '5m', target: 0 },
];

// Common thresholds for all tests
export const COMMON_THRESHOLDS = {
  http_req_duration: ['p(95)<500', 'p(99)<1000'],
  http_req_failed: ['rate<0.01'],
  http_reqs: ['rate>10'],
  checks: ['rate>0.99'],
};

// API-specific thresholds
export const AUTH_THRESHOLDS = {
  ...COMMON_THRESHOLDS,
  'http_req_duration{name:login}': ['p(95)<800'],
  'http_req_duration{name:register}': ['p(95)<1000'],
  'http_req_duration{name:refresh}': ['p(95)<300'],
};

export const APPOINTMENT_THRESHOLDS = {
  ...COMMON_THRESHOLDS,
  'http_req_duration{name:create_appointment}': ['p(95)<600'],
  'http_req_duration{name:get_appointments}': ['p(95)<400'],
  'http_req_duration{name:cancel_appointment}': ['p(95)<400'],
};

export const PAYMENT_THRESHOLDS = {
  ...COMMON_THRESHOLDS,
  'http_req_duration{name:create_payment}': ['p(95)<2000'],
  'http_req_duration{name:webhook}': ['p(95)<500'],
};

export const CONSULTANT_THRESHOLDS = {
  ...COMMON_THRESHOLDS,
  'http_req_duration{name:search_consultants}': ['p(95)<500'],
  'http_req_duration{name:get_consultant}': ['p(95)<300'],
  'http_req_duration{name:availability}': ['p(95)<400'],
};

// Test data generators
export function generateUser() {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  return {
    email: `loadtest_${timestamp}_${random}@example.com`,
    password: 'LoadTest123!',
    name: `Load Test User ${random}`,
    phone: `+1555${Math.floor(1000000 + Math.random() * 9000000)}`,
  };
}

export function generateAppointment(consultantId, userId) {
  const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000); // Tomorrow
  startTime.setHours(9 + Math.floor(Math.random() * 8), Math.random() > 0.5 ? 0 : 30, 0, 0);
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour

  return {
    consultantId,
    userId,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    timezone: 'America/New_York',
    notes: 'Load test appointment',
  };
}

// HTTP client helpers
export function getHeaders(token = null) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Request-ID': `loadtest-${Date.now()}-${Math.random().toString(36).substring(7)}`,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export function handleResponse(response, checkName) {
  const success = response.status >= 200 && response.status < 300;
  return {
    success,
    status: response.status,
    duration: response.timings.duration,
    checkName,
  };
}

// Retry logic for flaky endpoints
export function retryRequest(fn, retries = 3, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    const result = fn();
    if (result.success) return result;
    if (i < retries - 1) {
      sleep(delay);
    }
  }
  return { success: false, error: 'Max retries exceeded' };
}