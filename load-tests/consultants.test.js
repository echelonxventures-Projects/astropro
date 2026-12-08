// k6 Load Test: Consultant Search & Discovery
// Tests search, filtering, profile views, availability

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { BASE_URL, CONSULTANT_THRESHOLDS, SMOKE_STAGES, LOAD_STAGES, getHeaders, generateUser } from './k6-config.js';

// Custom metrics
const searchErrors = new Rate('consultant_search_errors');
const profileErrors = new Rate('consultant_profile_errors');
const availabilityErrors = new Rate('consultant_availability_errors');
const searchDuration = new Trend('consultant_search_duration');
const profileDuration = new Trend('consultant_profile_duration');
const consultantRequests = new Counter('consultant_requests_total');

const SPECIALTIES = ['career', 'business', 'finance', 'health', 'relationships', 'spiritual', 'technology', 'creative'];
const LANGUAGES = ['en', 'es', 'fr', 'de', 'hi', 'zh', 'ja', 'pt'];

export const options = {
  stages: __ENV.STRESS_TEST === 'true' ? LOAD_STAGES : SMOKE_STAGES,
  thresholds: CONSULTANT_THRESHOLDS,
  tags: { test_type: 'consultants' },
};

export function setup() {
  console.log('Consultant search test - using existing consultants');
  // This test assumes consultants exist in the system
  // In real scenario, we'd create them in setup()
  return {};
}

export default function () {
  group('Consultant Discovery', () => {
    // Weight: 50% search, 30% profile view, 20% availability check
    const rand = Math.random();

    if (rand < 0.5) {
      testSearchConsultants();
    } else if (rand < 0.8) {
      testGetConsultantProfile();
    } else {
      testGetAvailability();
    }
  });

  sleep(Math.random() * 2 + 0.5);
}

function testSearchConsultants() {
  // Random search parameters
  const params = new URLSearchParams();

  // 70% chance to filter by specialty
  if (Math.random() < 0.7) {
    params.append('specialty', SPECIALTIES[Math.floor(Math.random() * SPECIALTIES.length)]);
  }

  // 30% chance to filter by language
  if (Math.random() < 0.3) {
    params.append('language', LANGUAGES[Math.floor(Math.random() * LANGUAGES.length)]);
  }

  // 40% chance to filter by price range
  if (Math.random() < 0.4) {
    const minRate = Math.floor(Math.random() * 50) * 10;
    const maxRate = minRate + Math.floor(Math.random() * 5 + 1) * 50;
    params.append('minRate', minRate.toString());
    params.append('maxRate', maxRate.toString());
  }

  // 20% chance to filter by rating
  if (Math.random() < 0.2) {
    params.append('minRating', (3 + Math.random() * 2).toFixed(1));
  }

  // Pagination
  params.append('page', '1');
  params.append('limit', '20');

  // Sort options
  const sortOptions = ['rating', 'price_asc', 'price_desc', 'reviews', 'newest'];
  params.append('sort', sortOptions[Math.floor(Math.random() * sortOptions.length)]);

  const startTime = new Date();
  const res = http.get(`${BASE_URL}/api/v1/consultants?${params.toString()}`, {
    headers: getHeaders(),
    tags: { name: 'search_consultants' },
  });
  const duration = new Date() - startTime;
  searchDuration.add(duration);

  consultantRequests.add(1);

  const success = check(res, {
    'search status 200': (r) => r.status === 200,
    'has results': (r) => {
      const data = r.json();
      return data && (data.data || data.consultants || data.items);
    },
    'response time < 600ms': (r) => r.timings.duration < 600,
    'results have required fields': (r) => {
      const data = r.json();
      const items = data.data || data.consultants || data.items || [];
      return items.length === 0 || items.every(item => item.id && item.name);
    },
  });

  searchErrors.add(!success);

  // Store consultant IDs for profile views
  if (success && res.status === 200) {
    const data = res.json();
    const items = data.data || data.consultants || data.items || [];
    if (items.length > 0) {
      // Store globally for other VUs to use (in real test, use shared array)
      __ENV.CONSULTANT_IDS = items.map(i => i.id).join(',');
    }
  }
}

function testGetConsultantProfile() {
  // Get a consultant ID from environment or use random
  let consultantId;

  if (__ENV.CONSULTANT_IDS) {
    const ids = __ENV.CONSULTANT_IDS.split(',');
    consultantId = ids[Math.floor(Math.random() * ids.length)];
  } else {
    // Fallback: use a known ID pattern
    consultantId = `consultant_${Math.floor(Math.random() * 100)}`;
  }

  const res = http.get(`${BASE_URL}/api/v1/consultants/${consultantId}`, {
    headers: getHeaders(),
    tags: { name: 'get_consultant' },
  });

  consultantRequests.add(1);

  const success = check(res, {
    'profile status 200': (r) => r.status === 200 || r.status === 404,
    'has consultant data': (r) => r.status === 200 && r.json('id') !== undefined,
    'response time < 400ms': (r) => r.timings.duration < 400,
  });

  profileErrors.add(!success && res.status !== 404);
  profileDuration.add(res.timings.duration);
}

function testGetAvailability() {
  // Get a consultant ID
  let consultantId;

  if (__ENV.CONSULTANT_IDS) {
    const ids = __ENV.CONSULTANT_IDS.split(',');
    consultantId = ids[Math.floor(Math.random() * ids.length)];
  } else {
    consultantId = `consultant_${Math.floor(Math.random() * 100)}`;
  }

  // Check availability for next 7 days
  const fromDate = new Date().toISOString().split('T')[0];
  const toDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const res = http.get(`${BASE_URL}/api/v1/consultants/${consultantId}/availability?fromDate=${fromDate}&toDate=${toDate}`, {
    headers: getHeaders(),
    tags: { name: 'availability' },
  });

  consultantRequests.add(1);

  const success = check(res, {
    'availability status 200': (r) => r.status === 200 || r.status === 404,
    'has availability data': (r) => r.status === 200 && (r.json('slots') || r.json('availability')),
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  availabilityErrors.add(!success && res.status !== 404);
}