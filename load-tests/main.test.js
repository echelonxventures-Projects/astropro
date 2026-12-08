// k6 Main Load Test Runner
// Combined test suite that runs all scenarios together
// Usage: k6 run --env BASE_URL=https://api.astropro.com main.test.js

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { BASE_URL, COMMON_THRESHOLDS, LOAD_STAGES, SMOKE_STAGES, getHeaders, generateUser } from './k6-config.js';

// Import scenario functions (in k6, we run them as separate executors)
// This file demonstrates the combined approach

// Custom metrics for combined test
const combinedErrors = new Rate('combined_errors');
const combinedDuration = new Trend('combined_duration');
const combinedRequests = new Counter('combined_requests_total');

export const options = {
  scenarios: {
    // Authentication baseline (runs throughout)
    auth_baseline: {
      executor: 'ramping-vus',
      stages: [
        { duration: '30s', target: 10 },
        { duration: '2m', target: 20 },
        { duration: '1m', target: 10 },
      ],
      exec: 'authScenario',
      tags: { scenario: 'auth' },
    },

    // Appointment operations (ramped)
    appointments: {
      executor: 'ramping-vus',
      startTime: '30s',
      stages: [
        { duration: '1m', target: 15 },
        { duration: '2m', target: 30 },
        { duration: '1m', target: 15 },
      ],
      exec: 'appointmentScenario',
      tags: { scenario: 'appointments' },
    },

    // Consultant search (steady load)
    consultants: {
      executor: 'constant-vus',
      startTime: '1m',
      vus: 25,
      duration: '3m',
      exec: 'consultantScenario',
      tags: { scenario: 'consultants' },
    },

    // Payment operations (lower volume)
    payments: {
      executor: 'ramping-vus',
      startTime: '2m',
      stages: [
        { duration: '1m', target: 5 },
        { duration: '2m', target: 10 },
        { duration: '1m', target: 5 },
      ],
      exec: 'paymentScenario',
      tags: { scenario: 'payments' },
    },

    // Spike test (separate executor)
    spike: {
      executor: 'ramping-arrival-rate',
      startTime: '5m',
      preAllocatedVUs: 50,
      maxVUs: 200,
      stages: [
        { target: 100, duration: '30s' },  // Normal rate
        { target: 500, duration: '10s' },  // Spike!
        { target: 100, duration: '30s' },  // Recovery
      ],
      exec: 'spikeScenario',
      tags: { scenario: 'spike' },
    },
  },

  thresholds: {
    ...COMMON_THRESHOLDS,
    'http_req_duration{scenario:auth}': ['p(95)<800'],
    'http_req_duration{scenario:appointments}': ['p(95)<600'],
    'http_req_duration{scenario:consultants}': ['p(95)<500'],
    'http_req_duration{scenario:payments}': ['p(95)<2000'],
    'http_req_duration{scenario:spike}': ['p(95)<2000'],
    'checks{scenario:auth}': ['rate>0.99'],
    'checks{scenario:appointments}': ['rate>0.98'],
    'checks{scenario:consultants}': ['rate>0.99'],
    'checks{scenario:payments}': ['rate>0.95'],
  },

  tags: { test_type: 'combined' },
};

// Test data pool (shared across VUs)
const userPool = [];
const POOL_SIZE = 100;

// Setup: Create test users
export function setup() {
  console.log('Creating shared user pool...');

  for (let i = 0; i < POOL_SIZE; i++) {
    const user = generateUser();
    userPool.push(user);

    const res = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify(user), {
      headers: getHeaders(),
    });

    if (res.status === 201) {
      const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
        email: user.email,
        password: user.password,
      }), { headers: getHeaders() });

      if (loginRes.status === 200) {
        const data = loginRes.json();
        user.accessToken = data.accessToken;
        user.refreshToken = data.refreshToken;
        user.id = data.user?.id;
      }
    }
  }

  const authenticated = userPool.filter(u => u.accessToken).length;
  console.log(`Created ${authenticated} authenticated users for combined test`);

  return { userCount: authenticated };
}

// Scenario 1: Authentication operations
export function authScenario() {
  const user = getRandomUser();
  if (!user) return;

  group('Auth Operations', () => {
    // 70% token refresh, 30% profile
    if (Math.random() < 0.7) {
      testTokenRefresh(user);
    } else {
      testGetProfile(user);
    }
  });

  sleep(1);
}

function testTokenRefresh(user) {
  const res = http.post(`${BASE_URL}/api/v1/auth/refresh`, JSON.stringify({
    refreshToken: user.refreshToken,
  }), { headers: getHeaders(), tags: { name: 'refresh', scenario: 'auth' } });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);

  const success = check(res, {
    'refresh 200': (r) => r.status === 200,
    'has tokens': (r) => r.json('accessToken') && r.json('refreshToken'),
  });

  combinedErrors.add(!success);

  if (success) {
    const data = res.json();
    user.accessToken = data.accessToken;
    user.refreshToken = data.refreshToken;
  }
}

function testGetProfile(user) {
  const res = http.get(`${BASE_URL}/api/v1/users/me`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'get_profile', scenario: 'auth' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);

  check(res, {
    'profile 200': (r) => r.status === 200,
    'has user data': (r) => r.json('id'),
  });

  combinedErrors.add(res.status !== 200);
}

// Scenario 2: Appointment operations
export function appointmentScenario() {
  const user = getRandomUser();
  if (!user) return;

  group('Appointment Operations', () => {
    const rand = Math.random();

    if (rand < 0.5) {
      testListAppointments(user);
    } else if (rand < 0.8) {
      testCreateAppointment(user);
    } else {
      testCancelAppointment(user);
    }
  });

  sleep(2);
}

function testListAppointments(user) {
  const res = http.get(`${BASE_URL}/api/v1/appointments?limit=10`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'list_appointments', scenario: 'appointments' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);
  combinedErrors.add(res.status !== 200);
}

function testCreateAppointment(user) {
  // Need a consultant ID - use a fixed one for testing
  const consultantId = 'consultant_1';

  const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
  startTime.setHours(10, 0, 0, 0);
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

  const res = http.post(`${BASE_URL}/api/v1/appointments`, JSON.stringify({
    consultantId,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    timezone: 'America/New_York',
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'create_appointment', scenario: 'appointments' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);

  const success = check(res, {
    'create 201': (r) => r.status === 201,
    'has id': (r) => r.json('id'),
  });

  combinedErrors.add(!success);

  if (success) {
    user.appointmentIds = user.appointmentIds || [];
    user.appointmentIds.push(res.json('id'));
  }
}

function testCancelAppointment(user) {
  if (!user.appointmentIds || user.appointmentIds.length === 0) return;

  const id = user.appointmentIds.pop();

  const res = http.del(`${BASE_URL}/api/v1/appointments/${id}`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'cancel_appointment', scenario: 'appointments' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);
  combinedErrors.add(res.status !== 200 && res.status !== 204);
}

// Scenario 3: Consultant search
export function consultantScenario() {
  group('Consultant Search', () => {
    const rand = Math.random();

    if (rand < 0.6) {
      testSearch();
    } else if (rand < 0.9) {
      testProfile();
    } else {
      testAvailability();
    }
  });

  sleep(1.5);
}

function testSearch() {
  const params = new URLSearchParams();
  params.append('page', '1');
  params.append('limit', '20');

  if (Math.random() < 0.5) {
    params.append('specialty', ['career', 'business', 'finance'][Math.floor(Math.random() * 3)]);
  }
  if (Math.random() < 0.3) {
    params.append('minRate', '50');
    params.append('maxRate', '300');
  }

  const res = http.get(`${BASE_URL}/api/v1/consultants?${params.toString()}`, {
    headers: getHeaders(),
    tags: { name: 'search_consultants', scenario: 'consultants' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);

  check(res, {
    'search 200': (r) => r.status === 200,
    'has results': (r) => r.json('data') || r.json('consultants'),
  });

  combinedErrors.add(res.status !== 200);
}

function testProfile() {
  const res = http.get(`${BASE_URL}/api/v1/consultants/consultant_1`, {
    headers: getHeaders(),
    tags: { name: 'get_consultant', scenario: 'consultants' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);
  combinedErrors.add(res.status !== 200 && res.status !== 404);
}

function testAvailability() {
  const fromDate = new Date().toISOString().split('T')[0];
  const toDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const res = http.get(`${BASE_URL}/api/v1/consultants/consultant_1/availability?fromDate=${fromDate}&toDate=${toDate}`, {
    headers: getHeaders(),
    tags: { name: 'availability', scenario: 'consultants' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);
  combinedErrors.add(res.status !== 200 && res.status !== 404);
}

// Scenario 4: Payment operations
export function paymentScenario() {
  const user = getRandomUser();
  if (!user) return;

  group('Payment Operations', () => {
    if (Math.random() < 0.8) {
      testCreatePayment(user);
    } else {
      testRefund(user);
    }
  });

  sleep(3);
}

function testCreatePayment(user) {
  const res = http.post(`${BASE_URL}/api/v1/payments`, JSON.stringify({
    amount: 1000,
    currency: 'USD',
    gateway: 'stripe',
    description: 'Load test payment',
    paymentMethodId: 'pm_card_visa',
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'create_payment', scenario: 'payments' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);

  const success = check(res, {
    'payment 201': (r) => r.status === 201 || r.status === 200,
    'has clientSecret': (r) => r.json('clientSecret') || r.json('redirectUrl'),
  });

  combinedErrors.add(!success);

  if (success) {
    user.paymentIds = user.paymentIds || [];
    user.paymentIds.push(res.json('id'));
  }
}

function testRefund(user) {
  if (!user.paymentIds || user.paymentIds.length === 0) return;

  const id = user.paymentIds[Math.floor(Math.random() * user.paymentIds.length)];

  const res = http.post(`${BASE_URL}/api/v1/payments/${id}/refund`, JSON.stringify({
    amount: 1000,
    reason: 'Load test',
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'refund', scenario: 'payments' },
  });

  combinedRequests.add(1);
  combinedDuration.add(res.timings.duration);
  combinedErrors.add(res.status !== 200 && res.status !== 201);
}

// Scenario 5: Spike test - mixed operations
export function spikeScenario() {
  const user = getRandomUser();
  if (!user) return;

  group('Spike Test', () => {
    const ops = [
      () => testGetProfile(user),
      () => testListAppointments(user),
      () => testSearch(),
      () => testProfile(),
    ];

    // Execute random operation
    ops[Math.floor(Math.random() * ops.length)]();
  });

  sleep(0.1); // Very short think time for spike
}

// Helper: Get random authenticated user
function getRandomUser() {
  const authenticated = userPool.filter(u => u.accessToken);
  if (authenticated.length === 0) return null;
  return authenticated[Math.floor(Math.random() * authenticated.length)];
}

export function teardown(data) {
  console.log(`Combined test completed. Total users: ${data.userCount}`);
}