// k6 Load Test: Authentication Flows
// Tests login, registration, token refresh, logout

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { BASE_URL, AUTH_THRESHOLDS, SMOKE_STAGES, LOAD_STAGES, generateUser, getHeaders, handleResponse } from './k6-config.js';

// Custom metrics
const loginErrors = new Rate('login_errors');
const registerErrors = new Rate('register_errors');
const refreshErrors = new Rate('refresh_errors');
const loginDuration = new Trend('login_duration');
const registerDuration = new Trend('register_duration');
const refreshDuration = new Trend('refresh_duration');
const authRequests = new Counter('auth_requests_total');

export const options = {
  stages: __ENV.STRESS_TEST === 'true' ? LOAD_STAGES : SMOKE_STAGES,
  thresholds: AUTH_THRESHOLDS,
  tags: { test_type: 'auth' },
};

const USERS_POOL = [];
const POOL_SIZE = 50;

export function setup() {
  // Pre-create test users
  console.log('Setting up test users...');
  for (let i = 0; i < POOL_SIZE; i++) {
    const user = generateUser();
    USERS_POOL.push(user);

    const res = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify(user), {
      headers: getHeaders(),
      tags: { name: 'register_setup' },
    });

    if (res.status === 201) {
      const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
        email: user.email,
        password: user.password,
      }), { headers: getHeaders(), tags: { name: 'login_setup' } });

      if (loginRes.status === 200) {
        const data = loginRes.json();
        user.accessToken = data.accessToken;
        user.refreshToken = data.refreshToken;
      }
    }
  }
  console.log(`Created ${USERS_POOL.filter(u => u.accessToken).length} authenticated users`);
  return { users: USERS_POOL };
}

export default function (data) {
  const users = data.users.filter(u => u.accessToken);
  if (users.length === 0) {
    console.log('No authenticated users available');
    return;
  }

  const user = users[Math.floor(Math.random() * users.length)];

  group('Authentication Flow', () => {
    // Test 1: Token Refresh (most frequent operation)
    if (Math.random() < 0.6) {
      testTokenRefresh(user);
    }

    // Test 2: Get current user profile
    if (Math.random() < 0.3) {
      testGetProfile(user);
    }

    // Test 3: Logout (less frequent)
    if (Math.random() < 0.1) {
      testLogout(user);
    }
  });

  sleep(Math.random() * 2 + 0.5); // 0.5-2.5s think time
}

function testTokenRefresh(user) {
  const startTime = new Date();

  const res = http.post(`${BASE_URL}/api/v1/auth/refresh`, JSON.stringify({
    refreshToken: user.refreshToken,
  }), {
    headers: getHeaders(),
    tags: { name: 'refresh' },
  });

  authRequests.add(1);
  const duration = new Date() - startTime;
  refreshDuration.add(duration);

  const success = check(res, {
    'refresh status 200': (r) => r.status === 200,
    'has new accessToken': (r) => r.json('accessToken') !== undefined,
    'has new refreshToken': (r) => r.json('refreshToken') !== undefined,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  refreshErrors.add(!success);

  if (success && res.status === 200) {
    const data = res.json();
    user.accessToken = data.accessToken;
    user.refreshToken = data.refreshToken;
  }
}

function testGetProfile(user) {
  const res = http.get(`${BASE_URL}/api/v1/users/me`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'get_profile' },
  });

  authRequests.add(1);

  check(res, {
    'profile status 200': (r) => r.status === 200,
    'has user data': (r) => r.json('id') !== undefined,
    'response time < 300ms': (r) => r.timings.duration < 300,
  });
}

function testLogout(user) {
  const res = http.post(`${BASE_URL}/api/v1/auth/logout`, JSON.stringify({
    refreshToken: user.refreshToken,
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'logout' },
  });

  authRequests.add(1);

  const success = check(res, {
    'logout status 200': (r) => r.status === 200,
    'response time < 300ms': (r) => r.timings.duration < 300,
  });

  if (success) {
    // Remove user from pool (simulate logout)
    user.accessToken = null;
    user.refreshToken = null;
  }
}

export function teardown(data) {
  console.log('Cleaning up test users...');
  const users = data.users.filter(u => u.accessToken);

  for (const user of users) {
    http.post(`${BASE_URL}/api/v1/auth/logout`, JSON.stringify({
      refreshToken: user.refreshToken,
    }), { headers: getHeaders(user.accessToken) });
  }

  console.log(`Logged out ${users.length} users`);
}