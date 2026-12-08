// k6 Load Test: Appointment Flows
// Tests create, read, update, cancel appointments

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { BASE_URL, APPOINTMENT_THRESHOLDS, SMOKE_STAGES, LOAD_STAGES, generateUser, generateAppointment, getHeaders } from './k6-config.js';

// Custom metrics
const createErrors = new Rate('appointment_create_errors');
const getErrors = new Rate('appointment_get_errors');
const cancelErrors = new Rate('appointment_cancel_errors');
const createDuration = new Trend('appointment_create_duration');
const getDuration = new Trend('appointment_get_duration');
const appointmentRequests = new Counter('appointment_requests_total');

export const options = {
  stages: __ENV.STRESS_TEST === 'true' ? LOAD_STAGES : SMOKE_STAGES,
  thresholds: APPOINTMENT_THRESHOLDS,
  tags: { test_type: 'appointments' },
};

const TEST_USERS = [];
const TEST_CONSULTANTS = [];
const USER_POOL_SIZE = 20;
const CONSULTANT_POOL_SIZE = 10;

export function setup() {
  console.log('Setting up appointment test data...');

  // Create test users (clients)
  for (let i = 0; i < USER_POOL_SIZE; i++) {
    const user = generateUser();
    TEST_USERS.push(user);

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

  // Create test consultants
  for (let i = 0; i < CONSULTANT_POOL_SIZE; i++) {
    const consultant = generateUser();
    consultant.name = `Consultant ${i}`;
    consultant.email = `consultant_${Date.now()}_${i}@astropro.com`;

    const res = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify(consultant), {
      headers: getHeaders(),
    });

    if (res.status === 201) {
      const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
        email: consultant.email,
        password: consultant.password,
      }), { headers: getHeaders() });

      if (loginRes.status === 200) {
        const data = loginRes.json();
        consultant.accessToken = data.accessToken;
        consultant.refreshToken = data.refreshToken;
        consultant.id = data.user?.id;

        // Set up consultant profile
        http.patch(`${BASE_URL}/api/v1/consultants/me`, JSON.stringify({
          bio: 'Load test consultant',
          specialties: ['career', 'business'],
          hourlyRate: 100,
          timezone: 'America/New_York',
        }), {
          headers: getHeaders(consultant.accessToken),
        });

        // Add availability
        http.post(`${BASE_URL}/api/v1/consultants/me/availability`, JSON.stringify({
          dayOfWeek: 1, // Monday
          startTime: '09:00',
          endTime: '17:00',
          timezone: 'America/New_York',
        }), {
          headers: getHeaders(consultant.accessToken),
        });

        TEST_CONSULTANTS.push(consultant);
      }
    }
  }

  console.log(`Created ${TEST_USERS.filter(u => u.accessToken).length} users and ${TEST_CONSULTANTS.length} consultants`);
  return { users: TEST_USERS, consultants: TEST_CONSULTANTS };
}

export default function (data) {
  const users = data.users.filter(u => u.accessToken);
  const consultants = data.consultants.filter(c => c.accessToken);

  if (users.length === 0 || consultants.length === 0) {
    console.log('Insufficient test data');
    return;
  }

  const user = users[Math.floor(Math.random() * users.length)];
  const consultant = consultants[Math.floor(Math.random() * consultants.length)];

  group('Appointment Operations', () => {
    // Weight: 40% create, 40% read, 15% reschedule, 5% cancel
    const rand = Math.random();

    if (rand < 0.4) {
      testCreateAppointment(user, consultant);
    } else if (rand < 0.8) {
      testGetAppointments(user);
    } else if (rand < 0.95) {
      testRescheduleAppointment(user);
    } else {
      testCancelAppointment(user);
    }
  });

  sleep(Math.random() * 3 + 1); // 1-4s think time
}

function testCreateAppointment(user, consultant) {
  const appointment = generateAppointment(consultant.id, user.id);

  const startTime = new Date();
  const res = http.post(`${BASE_URL}/api/v1/appointments`, JSON.stringify(appointment), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'create_appointment' },
  });
  const duration = new Date() - startTime;
  createDuration.add(duration);

  appointmentRequests.add(1);

  const success = check(res, {
    'create status 201': (r) => r.status === 201,
    'has appointment id': (r) => r.json('id') !== undefined,
    'response time < 800ms': (r) => r.timings.duration < 800,
  });

  createErrors.add(!success);

  if (success && res.status === 201) {
    const appointmentData = res.json();
    user.appointmentIds = user.appointmentIds || [];
    user.appointmentIds.push(appointmentData.id);
  }
}

function testGetAppointments(user) {
  const res = http.get(`${BASE_URL}/api/v1/appointments?limit=20`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'get_appointments' },
  });

  appointmentRequests.add(1);

  check(res, {
    'get status 200': (r) => r.status === 200,
    'returns array': (r) => Array.isArray(r.json('data')) || Array.isArray(r.json()),
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  getDuration.add(res.timings.duration);
  getErrors.add(res.status !== 200);
}

function testRescheduleAppointment(user) {
  if (!user.appointmentIds || user.appointmentIds.length === 0) {
    return testCreateAppointment(user, { id: 'dummy' });
  }

  const appointmentId = user.appointmentIds[Math.floor(Math.random() * user.appointmentIds.length)];
  const newStartTime = new Date(Date.now() + 48 * 60 * 60 * 1000);
  newStartTime.setHours(10, 0, 0, 0);
  const newEndTime = new Date(newStartTime.getTime() + 60 * 60 * 1000);

  const res = http.patch(`${BASE_URL}/api/v1/appointments/${appointmentId}`, JSON.stringify({
    startTime: newStartTime.toISOString(),
    endTime: newEndTime.toISOString(),
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'reschedule_appointment' },
  });

  appointmentRequests.add(1);

  check(res, {
    'reschedule status 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });
}

function testCancelAppointment(user) {
  if (!user.appointmentIds || user.appointmentIds.length === 0) {
    return;
  }

  const appointmentId = user.appointmentIds.pop();

  const res = http.delete(`${BASE_URL}/api/v1/appointments/${appointmentId}`, {
    headers: getHeaders(user.accessToken),
    tags: { name: 'cancel_appointment' },
  });

  appointmentRequests.add(1);

  const success = check(res, {
    'cancel status 200': (r) => r.status === 200 || r.status === 204,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  cancelErrors.add(!success);
}

export function teardown(data) {
  console.log('Cleaning up appointments...');
  // Note: In real scenario, we'd cancel all created appointments
  // For load test, we rely on test database cleanup
}