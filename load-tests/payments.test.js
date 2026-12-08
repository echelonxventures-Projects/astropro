// k6 Load Test: Payment Flows
// Tests payment creation, webhook handling, refunds

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { BASE_URL, PAYMENT_THRESHOLDS, SMOKE_STAGES, LOAD_STAGES, generateUser, getHeaders } from './k6-config.js';

// Custom metrics
const createPaymentErrors = new Rate('payment_create_errors');
const webhookErrors = new Rate('payment_webhook_errors');
const refundErrors = new Rate('payment_refund_errors');
const createPaymentDuration = new Trend('payment_create_duration');
const paymentRequests = new Counter('payment_requests_total');

const GATEWAYS = ['stripe', 'razorpay', 'paypal'];
const AMOUNTS = [1000, 2500, 5000, 10000, 25000]; // in cents

export const options = {
  stages: __ENV.STRESS_TEST === 'true' ? LOAD_STAGES : SMOKE_STAGES,
  thresholds: PAYMENT_THRESHOLDS,
  tags: { test_type: 'payments' },
};

const TEST_USERS = [];
const USER_POOL_SIZE = 10;

export function setup() {
  console.log('Setting up payment test users...');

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

  console.log(`Created ${TEST_USERS.filter(u => u.accessToken).length} payment test users`);
  return { users: TEST_USERS };
}

export default function (data) {
  const users = data.users.filter(u => u.accessToken);

  if (users.length === 0) {
    console.log('No authenticated users available');
    return;
  }

  const user = users[Math.floor(Math.random() * users.length)];

  group('Payment Operations', () => {
    // Weight: 60% create payment, 30% webhook simulation, 10% refund
    const rand = Math.random();

    if (rand < 0.6) {
      testCreatePayment(user);
    } else if (rand < 0.9) {
      testWebhookSimulation();
    } else {
      testRefund(user);
    }
  });

  sleep(Math.random() * 3 + 1); // 1-4s think time
}

function testCreatePayment(user) {
  const gateway = GATEWAYS[Math.floor(Math.random() * GATEWAYS.length)];
  const amount = AMOUNTS[Math.floor(Math.random() * AMOUNTS.length)];

  const payload = {
    amount,
    currency: 'USD',
    gateway,
    description: `Load test payment - ${gateway}`,
    metadata: {
      loadTest: true,
      userId: user.id,
      timestamp: Date.now(),
    },
    // For Stripe: paymentMethodId would be provided by frontend
    // For test: we'll use test payment method
    paymentMethodId: 'pm_card_visa', // Stripe test card
  };

  const startTime = new Date();
  const res = http.post(`${BASE_URL}/api/v1/payments`, JSON.stringify(payload), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'create_payment' },
  });
  const duration = new Date() - startTime;
  createPaymentDuration.add(duration);

  paymentRequests.add(1);

  const success = check(res, {
    'create payment status 201': (r) => r.status === 201 || r.status === 200,
    'has payment id': (r) => r.json('id') !== undefined,
    'has clientSecret or redirectUrl': (r) => {
      const data = r.json();
      return data.clientSecret || data.redirectUrl || data.paymentUrl;
    },
    'response time < 3000ms': (r) => r.timings.duration < 3000,
  });

  createPaymentErrors.add(!success);

  if (success && (res.status === 201 || res.status === 200)) {
    const paymentData = res.json();
    user.paymentIds = user.paymentIds || [];
    user.paymentIds.push({
      id: paymentData.id,
      gateway,
      amount,
    });
  }
}

function testWebhookSimulation() {
  // Simulate incoming webhook from payment gateway
  // In real scenario, this would be triggered by the gateway
  const gateways = ['stripe', 'razorpay', 'paypal'];
  const gateway = gateways[Math.floor(Math.random() * gateways.length)];

  let payload, headers;

  switch (gateway) {
    case 'stripe':
      payload = {
        id: `evt_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: `pi_${Date.now()}`,
            amount: 1000,
            currency: 'usd',
            status: 'succeeded',
            metadata: { loadTest: 'true' },
          },
        },
      };
      headers = {
        'Content-Type': 'application/json',
        'Stripe-Signature': `t=${Math.floor(Date.now()/1000)},v1=test_signature`,
      };
      break;

    case 'razorpay':
      payload = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: 'payment',
            id: `pay_${Date.now()}`,
            amount: 100000,
            currency: 'INR',
            status: 'captured',
          },
        },
      };
      headers = {
        'Content-Type': 'application/json',
        'X-Razorpay-Signature': 'test_signature',
      };
      break;

    case 'paypal':
      payload = {
        id: `evt_${Date.now()}`,
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: {
          id: `capture_${Date.now()}`,
          amount: { value: '10.00', currency_code: 'USD' },
          status: 'COMPLETED',
        },
      };
      headers = {
        'Content-Type': 'application/json',
        'Paypal-Transmission-Sig': 'test_signature',
      };
      break;
  }

  const res = http.post(`${BASE_URL}/api/v1/payments/webhook/${gateway}`, JSON.stringify(payload), {
    headers,
    tags: { name: 'webhook' },
  });

  paymentRequests.add(1);

  const success = check(res, {
    'webhook status 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  webhookErrors.add(!success);
}

function testRefund(user) {
  if (!user.paymentIds || user.paymentIds.length === 0) {
    return testCreatePayment(user);
  }

  const payment = user.paymentIds[Math.floor(Math.random() * user.paymentIds.length)];

  const res = http.post(`${BASE_URL}/api/v1/payments/${payment.id}/refund`, JSON.stringify({
    amount: payment.amount, // Full refund
    reason: 'Load test refund',
  }), {
    headers: getHeaders(user.accessToken),
    tags: { name: 'refund' },
  });

  paymentRequests.add(1);

  const success = check(res, {
    'refund status 200': (r) => r.status === 200 || r.status === 201,
    'has refund id': (r) => r.json('id') !== undefined,
    'response time < 2000ms': (r) => r.timings.duration < 2000,
  });

  refundErrors.add(!success);
}

export function teardown(data) {
  console.log('Payment test cleanup complete');
}